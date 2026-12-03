import { generateKeyPairSync } from 'node:crypto';

import { aircraftPolicyId, validateAircraftLockout } from '@wavegrid/aircraft-lockout';
import { loadWavegridConfig } from '@wavegrid/layout';
import { AIRCRAFT_PRIVATE_KEY_FILE } from '@wavegrid/lockout-permits';
import { openStore } from '@wavegrid/settings';
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { WebSocket } from 'ws';

import { signJwt } from '../src/jwt';
import { startServer, type ServerHandle } from '../src/server';

it.each([{}, { autoOff: true }, { autoOff: true, autoOn: true }])('warns, audits operator actions, and never controls live output (%j)', async flags => {
  const env = { ...process.env };
  const root = mkdtempSync(join(tmpdir(), 'wg-aircraft-'));
  const source = join(root, 'aircraft.json');
  const sockets: WebSocket[] = [];
  let updateTimer: ReturnType<typeof setInterval> | undefined;
  let handle: ServerHandle | undefined;
  const update = (inside = false) => {
    writeFileSync(source + '.tmp', JSON.stringify({
      now: Date.now() / 1000, aircraft: inside ? [{ hex: 'test', lat: 0, lon: 0, seen_pos: 0 }] : []
    }));
    renameSync(source + '.tmp', source);
  };
  try {
    process.env.APPSTASH_BASE_DIR = root;
    process.env.WG_STATE_DIR = root;
    process.env.WG_JWT_SECRET = 'test-aircraft-jwt';
    process.env.WG_RECEIVER_KEY = 'test-aircraft-receiver';
    const keys = generateKeyPairSync('ed25519', {
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' }
    });
    process.env[AIRCRAFT_PRIVATE_KEY_FILE] = join(root, 'brain.pem');
    writeFileSync(process.env[AIRCRAFT_PRIVATE_KEY_FILE], keys.privateKey);
    delete process.env.WAVEGRID_PROJECT;
    const policy = validateAircraftLockout({
      enabled: true, site: { lat: 0, lon: 0 }, radiusNm: 2, pollIntervalMs: 250,
      maxSnapshotAgeMs: 1000, maxPositionAgeMs: 1000, clearHoldMs: 250,
      providers: [{ id: 'readsb', path: source }], ...flags
    });
    update(true);
    updateTimer = setInterval(() => update(true), 75);
    handle = startServer(loadWavegridConfig({ overrides: {
      server: { host: '127.0.0.1', port: 0 }, aircraftLockout: policy
    } }), { uiDir: null });
    await handle.ready;
    const addr = handle.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP port');
    const dial = async (query: string) => {
      const ws = new WebSocket(`ws://127.0.0.1:${addr.port}/?${query}`);
      sockets.push(ws);
      const frames: Record<string, any>[] = [];
      ws.on('message', raw => frames.push(JSON.parse(raw.toString())));
      await new Promise<void>((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
      return { ws, frames };
    };
    async function until(predicate: () => boolean) {
      const deadline = Date.now() + 3000;
      while (!predicate()) {
        if (Date.now() >= deadline) throw new Error('Expected aircraft lockout transition was not delivered');
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    }
    const [receiver, otherReceiver, operator] = await Promise.all([
      dial('key=test-aircraft-receiver'), dial('key=test-aircraft-receiver'), dial(`token=${signJwt('operator')}`)
    ]);
    const request = JSON.stringify({
      type: 'aircraft_permit_request', version: 1, policy: aircraftPolicyId(policy), challenge: 'cd'.repeat(32)
    });
    const drain = async (client: typeof receiver) => {
      const count = () => client.frames.filter(packet => packet.type === 'system_status').length;
      const previous = count();
      client.ws.send(JSON.stringify({ type: 'system_status' }));
      await until(() => count() > previous);
    };
    for (const client of [receiver, otherReceiver, operator]) client.ws.send(request);
    const latest = () => operator.frames.filter(packet => packet.type === 'aircraft_lockout').at(-1);
    await until(() => latest()?.airspace === 'POTENTIAL_HAZARD');
    expect(latest()).toMatchObject({ mode: 'WARNING_ONLY', inhibited: false, warning: { severity: 'critical' } });
    handle.send({ type: 'physical_preview', physicalIndex: 0 });
    await until(() => operator.frames.some(packet => packet.type === 'state' && packet.aircraftLockout?.reason === 'aircraft-nearby' &&
      packet.grid.some((cell: { b: number }) => cell.b > 0)));
    const warningId = latest()?.warning.id;
    const acknowledge = JSON.stringify({ type: 'aircraft_acknowledge', warningId });
    operator.ws.send(JSON.stringify({ type: 'aircraft_manual_blackout', inhibited: true }));
    receiver.ws.send(acknowledge);
    await drain(receiver);
    expect(latest()?.warning.acknowledgedBy).toBeUndefined();
    operator.ws.send(JSON.stringify({ type: 'aircraft_false_positive', warningId, note: 'Test track' }));
    operator.ws.send(acknowledge);
    await until(() => latest()?.warning?.acknowledgedBy === 'operator');
    expect(latest()?.airspace).toBe('POTENTIAL_HAZARD');
    const afterAcknowledgment = await dial('key=test-aircraft-receiver');
    await until(() => afterAcknowledgment.frames.some(packet => packet.type === 'state'));
    expect(afterAcknowledgment.frames.find(packet => packet.type === 'state')).not.toHaveProperty('aircraftLockout');

    clearInterval(updateTimer);
    update();
    updateTimer = setInterval(() => update(), 75);
    await until(() => latest()?.airspace === 'UNKNOWN' && latest()?.missingTrackIds?.includes('test'));
    const [afterDisappearance, lateOperator] = await Promise.all([
      dial('key=test-aircraft-receiver'), dial(`token=${signJwt('operator')}`)
    ]);
    await until(() => [afterDisappearance, lateOperator].every(client => client.frames.some(packet => packet.type === 'state')));
    expect(afterDisappearance.frames.find(packet => packet.type === 'state')).not.toHaveProperty('aircraftLockout');
    expect(lateOperator.frames.find(packet => packet.type === 'state')).toMatchObject({
      aircraftLockout: { missingTrackIds: ['test'] }
    });
    await Promise.all([receiver, otherReceiver, operator].map(drain));
    expect([receiver, otherReceiver, operator].flatMap(client => client.frames)
      .filter(packet => packet.action === 'aircraftPermit' || packet.action === 'aircraftPermitRevoke')).toEqual([]);
    const audit = readFileSync(join(openStore().paths.logs, 'aircraft-safety.jsonl'), 'utf8')
      .trim().split('\n').map(line => JSON.parse(line));
    expect(audit).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'configuration', effectiveMode: 'WARNING_ONLY' }),
      expect.objectContaining({ type: 'detection', source: 'readsb' }),
      expect.objectContaining({ type: 'warning', warning: expect.objectContaining({ severity: 'critical' }) }),
      expect.objectContaining({ type: 'operator', actor: 'operator', action: 'false-positive', accepted: true }),
      expect.objectContaining({ type: 'operator', actor: 'operator', action: 'acknowledge', accepted: true })
    ]));
    expect(audit.some(event => event.type === 'hardware')).toBe(false);
  } finally {
    clearInterval(updateTimer);
    for (const ws of sockets) ws.terminate();
    handle?.stop();
    process.env = env;
    rmSync(root, { recursive: true, force: true });
  }
});
