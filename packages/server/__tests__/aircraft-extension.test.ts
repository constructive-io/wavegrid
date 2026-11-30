import { aircraftPolicyId, validateAircraftLockout } from '@wavegrid/aircraft-lockout';
import { loadWavegridConfig } from '@wavegrid/layout';
import { mkdtempSync, renameSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { WebSocket } from 'ws';

import { signJwt } from '../src/jwt';
import { startServer, type ServerHandle } from '../src/server';

it('publishes connection-scoped permits and inhibits calibration preview and manual releases until fresh holds', async () => {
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
    delete process.env.WAVEGRID_PROJECT;
    const policy = validateAircraftLockout({
      enabled: true, site: { lat: 0, lon: 0 }, radiusNm: 2, pollIntervalMs: 250,
      maxSnapshotAgeMs: 1000, maxPositionAgeMs: 1000, clearHoldMs: 250,
      providers: [{ id: 'readsb', path: source }]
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
      return { ws, frames, permit: () => frames.filter(packet => packet.action === 'aircraftPermit').at(-1) };
    };
    async function until(predicate: () => boolean) {
      const deadline = Date.now() + 3000;
      while (!predicate()) {
        if (Date.now() >= deadline) throw new Error('Expected aircraft lockout transition was not delivered');
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    }
    const [receiver, operator] = await Promise.all([
      dial('key=test-aircraft-receiver'), dial(`token=${signJwt('operator')}`)
    ]);
    await until(() => receiver.permit()?.allowed === false);
    const initial = receiver.permit();
    expect(initial?.policy).toBe(aircraftPolicyId(policy));
    handle.send({ type: 'physical_preview', physicalIndex: 0 });
    await until(() => operator.frames.some(packet => packet.aircraftLockout?.reason === 'aircraft-nearby'));
    expect(operator.frames.filter(packet => packet.type === 'state').at(-1)?.grid.every((cell: { b: number }) => cell.b === 0)).toBe(true);
    expect(operator.permit()).toBeUndefined();

    clearInterval(updateTimer);
    update();
    updateTimer = setInterval(() => update(), 75);
    await until(() => receiver.permit()?.allowed === true);
    expect(receiver.permit()?.seq).toBeGreaterThan(initial?.seq);
    expect(receiver.permit()?.ttlMs).toBeGreaterThan(0);
    expect(receiver.permit()?.ttlMs).toBeLessThanOrEqual(policy.maxSnapshotAgeMs);
    operator.ws.send(JSON.stringify({ type: 'aircraft_manual_blackout', inhibited: true }));
    await until(() => receiver.permit()?.allowed === false && operator.frames.some(packet => packet.reason === 'manual'));
    const denySeq = receiver.permit()?.seq;
    operator.ws.send(JSON.stringify({ type: 'aircraft_manual_blackout', inhibited: false }));
    await until(() => operator.frames.some(packet => packet.reason === 'holding'));
    expect(receiver.permit()?.allowed).toBe(false);
    await until(() => receiver.permit()?.allowed === true && receiver.permit()?.seq > denySeq);
  } finally {
    clearInterval(updateTimer);
    for (const ws of sockets) ws.terminate();
    handle?.stop();
    process.env = env;
    rmSync(root, { recursive: true, force: true });
  }
});
