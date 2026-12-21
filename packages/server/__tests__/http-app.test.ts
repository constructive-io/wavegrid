import type { AircraftLockoutSettings } from '@wavegrid/aircraft-lockout';
import { bindingLayoutKey } from '@wavegrid/fixture-bindings';
import { loadWavegridConfig, resolveLayout } from '@wavegrid/layout';
import { openStore } from '@wavegrid/settings';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import * as http from 'http';
import { tmpdir } from 'os';
import { join } from 'path';

import { createHttpApp, type HttpAppOptions } from '../src/http-app';

/** Boot the handler on an ephemeral port and return its base URL + a closer. */
async function boot(uiDir: string | null, onAircraftMonitoringChanged?: HttpAppOptions['onAircraftMonitoringChanged']) {
  const resolved = loadWavegridConfig();
  const handle = createHttpApp(resolved, { uiDir, onAircraftMonitoringChanged });
  const server = http.createServer((req, res) => {
    handle(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  await new Promise<void>((r) => server.listen(0, r));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    base: `http://127.0.0.1:${port}`,
    layout: resolved.layout,
    close: () => new Promise<void>((r) => server.close(() => r()))
  };
}

describe('createHttpApp', () => {
  const saved = { ...process.env };
  let base: string;
  let close: () => Promise<void>;
  let layout: { count: number };
  const applyMonitoring = jest.fn(() => ({ monitoringApplied: true }));

  beforeAll(async () => {
    const store = mkdtempSync(join(tmpdir(), 'wg-http-store-'));
    const state = mkdtempSync(join(tmpdir(), 'wg-http-state-'));
    const ui = mkdtempSync(join(tmpdir(), 'wg-http-ui-'));

    process.env.APPSTASH_BASE_DIR = store;
    process.env.WAVEGRID_PROJECT = 'demo';
    process.env.WG_STATE_DIR = state;
    process.env.WG_JWT_SECRET = 'test-secret';
    delete process.env.WAVEGRID_LAYOUT;
    delete process.env.WAVEGRID_MODE;
    delete process.env.LIGHT_MAP_CONFIG;

    const s = openStore();
    s.createProject('demo', { layout: { preset: 'grid-7x7' } });
    s.setActiveProject('demo');
    s.addUser('demo', 'admin', 'secretpw'); // first user → admin
    s.addUser('demo', 'op', 'operatorpw'); // second → operator

    mkdirSync(join(ui, 'assets'), { recursive: true });
    writeFileSync(join(ui, 'index.html'), '<!doctype html><div id="root"></div>');
    writeFileSync(join(ui, 'assets', 'app.js'), 'console.log("hi")');
    cpSync(join(__dirname, '../../ui/public'), ui, { recursive: true });

    ({ base, close, layout } = await boot(ui, applyMonitoring));
  });

  afterAll(async () => {
    await close();
    process.env = { ...saved };
  });

  it('GET /api/config reports a same-origin ws URL + the resolved layout', async () => {
    const res = await fetch(`${base}/api/config`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.simulatorUrl).toMatch(/^ws:\/\/127\.0\.0\.1:\d+$/);
    expect(body.numCannons).toBe(layout.count);
    expect(body.layout).toBeDefined();
    expect(body.plugins).toEqual([]);
    expect(body.features).toEqual({ aircraft: true, outlets: true });
  });

  it('GET /api/config leaves hidden outlet panels and power tabs out of the UI config', async () => {
    const resolved = loadWavegridConfig();
    const outletPanels = [{ id: 'bubbles', label: 'Bubble machines', outlets: [{ label: 'Frame 1', driver: 'shelly' as const, plugId: 'b1' }] }];
    const configFor = async (features: { aircraft?: boolean; outlets?: boolean }) => {
      const handle = createHttpApp({ ...resolved, config: { ...resolved.config, outletPanels, ui: { ...resolved.config.ui, features } } },
        { uiDir: null, shellyEnabled: true, jetstreamEnabled: true });
      const server = http.createServer((req, res) => { void handle(req, res); });
      await new Promise<void>(r => server.listen(0, r));
      const addr = server.address();
      try {
        return await (await fetch(`http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}/api/config`)).json();
      } finally {
        await new Promise<void>(r => server.close(() => r()));
      }
    };
    const shown = await configFor({});
    expect(shown).toMatchObject({ features: { aircraft: true, outlets: true }, shellyEnabled: true, jetstreamEnabled: true, outletPanels });
    const hidden = await configFor({ aircraft: false, outlets: false });
    expect(hidden.features).toEqual({ aircraft: false, outlets: false });
    expect(hidden).not.toHaveProperty('outletPanels');
    expect(hidden).not.toHaveProperty('shellyEnabled');
    expect(hidden).not.toHaveProperty('jetstreamEnabled');
  });

  it('serves generated FBP forms to project admins without exposing the project document', async () => {
    const path = `${base}/api/admin/fbp-definitions`;
    expect((await fetch(path)).status).toBe(401);
    const op = await login('op', 'operatorpw');
    expect((await fetch(path, { headers: { Authorization: `Bearer ${op.token}` } })).status).toBe(403);
    const store = openStore();
    store.saveLightMap('demo', 'Stage left', { numCannons: 2, gridColumns: 2, physicalLights: [1, 0] });
    store.setActiveLightMap('demo', 'Stage left');
    try {
      const admin = await login('admin', 'secretpw');
      const response = await fetch(path, { headers: { Authorization: `Bearer ${admin.token}` } });
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      const body = await response.json();
      expect(body).not.toHaveProperty('config');
      expect(body).toMatchObject({
        project: 'demo', definitions: [{ type: 'wavegrid:light-map', instances: [{
          title: 'Stage left', path: '/rig/light-map-0', active: true,
          form: { document: { page: { type: 'Page' } }, values: { physicalLights: [1, 0] } }
        }] }]
      });
    } finally {
      store.deleteLightMap('demo', 'Stage left');
    }
  });

  it('serves FBP forms when a layout change leaves stale fixture bindings', async () => {
    const store = openStore();
    const previous = store.getProjectConfig('demo')!;
    const bindings = {
      layout: bindingLayoutKey(resolveLayout(previous.layout!)),
      targets: [{ ref: 'stage', fixtures: 0 }]
    };
    store.saveProjectConfig('demo', { ...previous, layout: { kind: 'ring', count: 2 }, bindings });
    store.saveLightMap('demo', 'Stage left', { numCannons: 2, gridColumns: 2, physicalLights: [1, 0] });
    try {
      const admin = await login('admin', 'secretpw');
      const response = await fetch(`${base}/api/admin/fbp-definitions`, {
        headers: { Authorization: `Bearer ${admin.token}` }
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ definitions: [{
        type: 'wavegrid:light-map', instances: [{ title: 'Stage left', form: { values: { physicalLights: [1, 0] } } }]
      }] });
      expect(store.getProjectConfig('demo')?.bindings).toEqual(bindings);
    } finally {
      store.deleteLightMap('demo', 'Stage left');
      store.saveProjectConfig('demo', previous);
    }
  });

  it('shows available definitions and warns when a reused card id has a conflicting schema', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'wg-fbp-conflict-'));
    const plugin = join(folder, 'pulse');
    const project = 'card-conflict';
    const store = openStore();
    const previousProject = process.env.WAVEGRID_PROJECT;
    try {
      mkdirSync(plugin);
      writeFileSync(join(plugin, 'plugin.json'), JSON.stringify({
        id: 'pulse', name: 'Pulse', version: '1.0.0', apiVersion: 1, tabs: ['first.json', 'second.json']
      }));
      for (const [tab, param] of [['first', 'enabled'], ['second', 'running']]) {
        writeFileSync(join(plugin, `${tab}.json`), JSON.stringify({
          id: tab, label: tab, cards: [{ id: 'shared', title: 'Pulse', controls: [{ type: 'toggle', param, default: true }] }]
        }));
      }
      store.openProjectFile(join(folder, 'test.wavegrid'), {
        wavegrid: 'project', version: 1, name: project, config: {}, plugins: [{ path: 'pulse' }]
      });
      store.saveLightMap(project, 'Stage left', { numCannons: 2, gridColumns: 2, physicalLights: [1, 0] });
      store.addUser(project, 'admin', 'secretpw');
      process.env.WAVEGRID_PROJECT = project;
      const admin = await login('admin', 'secretpw');
      const response = await fetch(`${base}/api/admin/fbp-definitions`, {
        headers: { Authorization: `Bearer ${admin.token}` }
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ pluginsUnavailable: true, definitions: [
        { type: 'wavegrid:light-map', instances: [{ title: 'Stage left' }] },
        { type: 'wavegrid-plugin-pulse:shared', instances: [{ source: 'pulse · first', form: { values: { enabled: true } } }] }
      ] });
    } finally {
      process.env.WAVEGRID_PROJECT = previousProject;
      if (store.hasProject(project)) store.deleteProject(project);
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('limits aircraft settings to admins and masks credentials without exporting them', async () => {
    const path = `${base}/api/admin/aircraft-lockout`;
    const op = await login('op', 'operatorpw');
    expect((await fetch(path)).status).toBe(401);
    expect((await fetch(path, { headers: { Authorization: `Bearer ${op.token}` } })).status).toBe(403);
    const admin = await login('admin', 'secretpw');
    const headers = { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' };
    const fixture = 'test-only-adapter-1234';
    const config = {
      enabled: true, site: { lat: 0, lon: 0 }, radiusNm: 2, pollIntervalMs: 1000,
      maxSnapshotAgeMs: 3000, maxPositionAgeMs: 3000, clearHoldMs: 3000,
      providers: [{ id: 'adsb-lol' }], autoOff: false, autoOn: false
    };
    const patch = (body: unknown) => fetch(path, { method: 'PATCH', headers, body: JSON.stringify(body) });
    const res = await patch({ config, secrets: { adsbLolApiKey: fixture, openSkyClientId: 'tiny' } });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const raw = await res.text();
    expect(raw).not.toContain(fixture);
    expect(raw).not.toContain('tiny');
    expect(JSON.parse(raw)).toMatchObject({ config, secrets: { adsbLolApiKey: { set: true, last4: '1234' } } });
    const store = openStore();
    expect(store.getIntegrationSecret('demo', 'adsbLolApiKey')).toBe(fixture);
    expect(JSON.stringify(store.exportProject('demo', { includeSecrets: true }))).not.toContain(fixture);
    const disabled = await patch({ enabled: false, secrets: { adsbLolApiKey: null, openSkyClientId: null } });
    expect(disabled.status).toBe(200);
    expect(await disabled.json()).toMatchObject({ monitoringApplied: true });
    expect(applyMonitoring).toHaveBeenLastCalledWith('demo', false, expect.objectContaining({ enabled: false }));
    expect(store.getIntegrationSecret('demo', 'adsbLolApiKey')).toBeUndefined();
    expect(store.getProjectConfig('demo')?.aircraftLockout?.enabled).toBe(false);
    const audit = readFileSync(join(store.logsDir('demo'), 'aircraft-safety.jsonl'), 'utf8');
    expect(audit).toContain('save-requested');
    expect(audit).toContain('credentials-update-requested');
    expect(audit).not.toContain(fixture);
  });

  it('preserves automatic proximity when saving a larger protected radius, but retains explicit values', async () => {
    const admin = await login('admin', 'secretpw');
    const path = `${base}/api/admin/aircraft-lockout`;
    const headers = { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' };
    const patch = (body: unknown) => fetch(path, { method: 'PATCH', headers, body: JSON.stringify(body) });
    const store = openStore();
    const previous = store.getProjectConfig('demo')!;
    try {
      const config = { site: { lat: 0, lon: 0 }, radiusNm: 2, providers: [] as const };
      expect((await patch({ config })).status).toBe(200);
      expect((await patch({ enabled: false })).status).toBe(200);
      const current = (await (await fetch(path, { headers })).json()).config;
      expect((await patch({ config: { ...current, radiusNm: 4 } })).status).toBe(200);
      expect(store.getProjectConfig('demo')?.aircraftLockout?.warningRadiusNm).toBeUndefined();

      expect((await patch({ config: { ...config, warningRadiusNm: 3 } })).status).toBe(200);
      const custom = (await (await fetch(path, { headers })).json()).config;
      expect(custom.warningRadiusNm).toBe(3);
      expect((await patch({ config: { ...custom, radiusNm: 4 } })).status).toBe(400);
    } finally {
      store.saveProjectConfig('demo', previous);
    }
  });

  it('saves only basic aircraft fields and leaves omitted advanced values automatic', async () => {
    const admin = await login('admin', 'secretpw');
    const store = openStore();
    const previous = store.getProjectConfig('demo')!;
    const saved = { site: { lat: 0, lon: 0 }, radiusNm: 2, autoOff: true, notificationIntervalMs: 20000 };
    const basics = { enabled: true, site: { lat: 1, lon: 2 }, radiusNm: 3 };
    try {
      store.saveProjectConfig('demo', { ...previous, aircraftLockout: saved });
      const response = await fetch(`${base}/api/admin/aircraft-lockout`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ basics })
      });
      expect(response.status).toBe(200);
      expect(store.getProjectConfig('demo')?.aircraftLockout).toEqual({ ...saved, ...basics });
    } finally {
      store.saveProjectConfig('demo', previous);
    }
  });

  it('preserves unrelated config edits made while an aircraft policy PATCH is uploading', async () => {
    const admin = await login('admin', 'secretpw');
    const config: AircraftLockoutSettings = {
      enabled: false, site: { lat: 0, lon: 0 }, radiusNm: 2, pollIntervalMs: 1000,
      maxSnapshotAgeMs: 3000, maxPositionAgeMs: 3000, clearHoldMs: 3000, providers: []
    };
    const store = openStore();
    const previous = store.getProjectConfig('demo')!;
    const body = JSON.stringify({ config });
    try {
      const status = await new Promise<number | undefined>((resolve, reject) => {
        const request = http.request(`${base}/api/admin/aircraft-lockout`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${admin.token}`, Expect: '100-continue',
            'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body)
          }
        }, response => {
          response.resume();
          response.once('end', () => resolve(response.statusCode));
        });
        request.once('error', reject);
        request.once('continue', () => {
          store.saveProjectConfig('demo', { ...previous, simpleModeMax: 42 });
          request.end(body);
        });
        request.flushHeaders();
      });
      expect(status).toBe(200);
      expect(store.getProjectConfig('demo')).toMatchObject({ simpleModeMax: 42, aircraftLockout: config });
    } finally {
      store.saveProjectConfig('demo', previous);
    }
  });

  it('serves index.html at / and for extensionless SPA routes', async () => {
    for (const path of ['/', '/some/deep/route']) {
      const res = await fetch(`${base}${path}`);
      expect(res.status).toBe(200);
      expect(await res.text()).toContain('id="root"');
    }
  });

  it('serves static assets with the right content-type', async () => {
    const res = await fetch(`${base}/assets/app.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('javascript');
    expect(await res.text()).toContain('hi');
  });

  it('serves the fullscreen home-screen manifest and icons without a session', async () => {
    const res = await fetch(`${base}/manifest.webmanifest`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^application\/manifest\+json\b/);
    const manifest = await res.json();
    expect(manifest).toMatchObject({
      start_url: '/',
      scope: '/',
      display: 'fullscreen',
      display_override: ['fullscreen', 'standalone'],
      icons: expect.arrayContaining([
        { src: expect.any(String), sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: expect.any(String), sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: expect.any(String), sizes: '192x192', type: 'image/png', purpose: 'maskable' },
        { src: expect.any(String), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        { src: expect.any(String), sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
      ])
    });
    for (const { src, type } of [
      ...manifest.icons,
      { src: '/apple-touch-icon.png', type: 'image/png' },
      { src: '/favicon.ico', type: 'image/x-icon' }
    ]) {
      const icon = await fetch(new URL(src, base), { method: 'HEAD' });
      expect(icon.status).toBe(200);
      expect(icon.headers.get('content-type')).toBe(type);
    }
  });

  it('rejects bad credentials and accepts good ones', async () => {
    const bad = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'nope' })
    });
    expect(bad.status).toBe(401);

    const good = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'secretpw' })
    });
    expect(good.status).toBe(200);
    const body = await good.json();
    expect(body.ok).toBe(true);
    expect(body.token.split('.')).toHaveLength(3);
    expect(body.role).toBe('admin');
    expect(typeof body.expiresAt).toBe('number');
  });

  /** Helper: log in and return the JWT. */
  async function login(username: string, password: string): Promise<{ token: string; role: string }> {
    const res = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const body = await res.json();
    return { token: body.token, role: body.role };
  }

  /** Helper: attempt a login and return only the status code. */
  async function loginStatus(username: string, password: string): Promise<number> {
    const res = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    return res.status;
  }

  it('login records a session an admin can list and revoke', async () => {
    const admin = await login('admin', 'secretpw');
    await login('op', 'operatorpw'); // operator session exists too

    const list = await fetch(`${base}/api/admin/sessions`, {
      headers: { authorization: `Bearer ${admin.token}` }
    });
    expect(list.status).toBe(200);
    const { sessions } = await list.json();
    expect(sessions.length).toBeGreaterThanOrEqual(2);
    expect(sessions.some((s: { username: string }) => s.username === 'op')).toBe(true);

    const opSession = sessions.find((s: { username: string }) => s.username === 'op');
    const del = await fetch(`${base}/api/admin/sessions/${opSession.id}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${admin.token}` }
    });
    expect(del.status).toBe(200);
  });

  it('rejects admin endpoints for operators and anonymous callers', async () => {
    const op = await login('op', 'operatorpw');
    expect(op.role).toBe('operator');

    const forbidden = await fetch(`${base}/api/admin/sessions`, {
      headers: { authorization: `Bearer ${op.token}` }
    });
    expect(forbidden.status).toBe(403);

    const anon = await fetch(`${base}/api/admin/sessions`);
    expect(anon.status).toBe(401);
  });

  it('admin can list users with roles, add operators, promote and demote', async () => {
    const admin = await login('admin', 'secretpw');
    const authz = { authorization: `Bearer ${admin.token}` };

    const created = await fetch(`${base}/api/admin/users`, {
      method: 'POST',
      headers: { ...authz, 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'charlie', password: 'pw123456', role: 'operator' })
    });
    expect(created.status).toBe(200);
    const { users } = await created.json();
    expect(users.find((u: { username: string }) => u.username === 'charlie').role).toBe('operator');

    const promoted = await fetch(`${base}/api/admin/users/charlie/role`, {
      method: 'POST',
      headers: { ...authz, 'content-type': 'application/json' },
      body: JSON.stringify({ role: 'admin' })
    });
    expect(promoted.status).toBe(200);

    const meRes = await fetch(`${base}/api/me`, { headers: authz });
    expect(meRes.status).toBe(200);
    expect((await meRes.json()).role).toBe('admin');

    const del = await fetch(`${base}/api/admin/users/charlie`, {
      method: 'DELETE',
      headers: authz
    });
    expect(del.status).toBe(200);
  });

  /** Helper: mint an access key as the admin, returning its cleartext. */
  async function mintKey(
    authz: Record<string, string>,
    name: string,
    role?: string
  ): Promise<string> {
    const res = await fetch(`${base}/api/admin/keys`, {
      method: 'POST',
      headers: { ...authz, 'content-type': 'application/json' },
      body: JSON.stringify({ name, role })
    });
    expect(res.status).toBe(200);
    return (await res.json()).passphrase;
  }

  it('admin mints access keys; a holder logs in as the key with its role', async () => {
    const admin = await login('admin', 'secretpw');
    const authz = { authorization: `Bearer ${admin.token}` };

    // None by default.
    const initial = await (await fetch(`${base}/api/admin/keys`, { headers: authz })).json();
    expect(initial.keys).toEqual([]);

    const passphrase = await mintKey(authz, 'friday-guests');
    expect(passphrase).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);

    // The passphrase alone logs in, whatever username is typed, as the key's
    // own identity and role.
    const holder = await login('whoever', passphrase);
    expect(holder.role).toBe('operator');
    const me = await (
      await fetch(`${base}/api/me`, { headers: { authorization: `Bearer ${holder.token}` } })
    ).json();
    expect(me.username).toBe('friday-guests');

    // An operator key can't administer.
    const forbidden = await fetch(`${base}/api/admin/keys`, {
      headers: { authorization: `Bearer ${holder.token}` }
    });
    expect(forbidden.status).toBe(403);

    await fetch(`${base}/api/admin/keys/friday-guests`, { method: 'DELETE', headers: authz });
  });

  it('manages many keys independently — disable, revoke one, revoke all', async () => {
    const admin = await login('admin', 'secretpw');
    const authz = { authorization: `Bearer ${admin.token}` };

    const crew = await mintKey(authz, 'crew');
    const ipad = await mintKey(authz, 'dan-ipad');

    const { keys } = await (await fetch(`${base}/api/admin/keys`, { headers: authz })).json();
    expect(keys.map((k: { name: string }) => k.name)).toEqual(['crew', 'dan-ipad']);

    // Disabling one leaves the other working.
    const off = await fetch(`${base}/api/admin/keys/crew/enabled`, {
      method: 'POST',
      headers: { ...authz, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: false })
    });
    expect(off.status).toBe(200);
    expect(await loginStatus('whoever', crew)).toBe(401);
    expect((await login('whoever', ipad)).role).toBe('operator');

    // Revoking one is independent too.
    const delOne = await fetch(`${base}/api/admin/keys/dan-ipad`, { method: 'DELETE', headers: authz });
    expect(delOne.status).toBe(200);
    expect(await loginStatus('whoever', ipad)).toBe(401);

    // And they can all be dropped at once.
    const delAll = await fetch(`${base}/api/admin/keys`, { method: 'DELETE', headers: authz });
    expect((await delAll.json()).keys).toEqual([]);

    expect(
      (await fetch(`${base}/api/admin/keys/nobody`, { method: 'DELETE', headers: authz })).status
    ).toBe(404);
  });

  it('an admin-role key can administer, and losing the role revokes it', async () => {
    const admin = await login('admin', 'secretpw');
    const authz = { authorization: `Bearer ${admin.token}` };

    const passphrase = await mintKey(authz, 'tech-lead', 'admin');
    const lead = await login('whoever', passphrase);
    expect(lead.role).toBe('admin');
    const leadAuthz = { authorization: `Bearer ${lead.token}` };
    expect((await fetch(`${base}/api/admin/keys`, { headers: leadAuthz })).status).toBe(200);

    // Demoting the key takes effect on the next call — the store is
    // authoritative, so the already-issued token stops granting admin.
    await fetch(`${base}/api/admin/keys/tech-lead/role`, {
      method: 'POST',
      headers: { ...authz, 'content-type': 'application/json' },
      body: JSON.stringify({ role: 'operator' })
    });
    expect((await fetch(`${base}/api/admin/keys`, { headers: leadAuthz })).status).toBe(403);

    await fetch(`${base}/api/admin/keys/tech-lead`, { method: 'DELETE', headers: authz });
  });

  it('operators cannot manage access keys', async () => {
    const op = await login('op', 'operatorpw');
    const res = await fetch(`${base}/api/admin/keys`, {
      method: 'POST',
      headers: { authorization: `Bearer ${op.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'sneaky', role: 'admin' })
    });
    expect(res.status).toBe(403);
  });

  it('round-trips the light map through per-project state', async () => {
    expect((await fetch(`${base}/api/light-map`)).status).toBe(401);
    const admin = await login('admin', 'secretpw');
    const authz = { authorization: `Bearer ${admin.token}` };
    const initial = await (await fetch(`${base}/api/light-map`, { headers: authz })).json();
    expect(initial.physicalLights).toHaveLength(layout.count);

    const swapped = initial.physicalLights.slice();
    [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
    const post = await fetch(`${base}/api/light-map`, {
      method: 'POST',
      headers: { ...authz, 'content-type': 'application/json' },
      body: JSON.stringify({ ...initial, physicalLights: swapped })
    });
    expect(post.status).toBe(200);

    const reread = await (await fetch(`${base}/api/light-map`, { headers: authz })).json();
    expect(reread.physicalLights[0]).toBe(swapped[0]);
    expect(reread.physicalLights[1]).toBe(swapped[1]);
    const onDisk = JSON.parse(readFileSync(join(process.env.WG_STATE_DIR!, 'light-map.json'), 'utf8'));
    expect(onDisk.physicalLights[0]).toBe(swapped[0]);
  });

  it('returns JSON 404 for unknown /api routes', async () => {
    const res = await fetch(`${base}/api/nope`);
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
  });
});
