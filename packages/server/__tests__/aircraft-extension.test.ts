import { generateKeyPairSync, randomBytes } from 'node:crypto';

import { aircraftPolicyId, validateAircraftLockout } from '@wavegrid/aircraft-lockout';
import { loadWavegridConfig } from '@wavegrid/layout';
import { AIRCRAFT_PRIVATE_KEY_FILE, createPermitVerifier } from '@wavegrid/lockout-permits';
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
  let requestTimer: ReturnType<typeof setInterval> | undefined;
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
    const verify = createPermitVerifier(keys.publicKey);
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
    const [receiver, otherReceiver, operator] = await Promise.all([
      dial('key=test-aircraft-receiver'), dial('key=test-aircraft-receiver'), dial(`token=${signJwt('operator')}`)
    ]);
    const policyId = aircraftPolicyId(policy);
    const request = (challenge: string) => JSON.stringify({
      type: 'aircraft_permit_request', version: 1, policy: policyId, challenge
    });
    const countRevokes = (client: typeof receiver) => client.frames.filter(packet => packet.action === 'aircraftPermitRevoke').length;
    const drain = async (client: typeof receiver) => {
      const count = () => client.frames.filter(packet => packet.type === 'system_status').length;
      const previous = count();
      client.ws.send(JSON.stringify({ type: 'system_status' }));
      await until(() => count() > previous);
    };
    operator.ws.send(request(randomBytes(32).toString('hex')));
    const challenges = new Set<string>();
    const requestPermit = () => {
      const challenge = randomBytes(32).toString('hex');
      challenges.add(challenge);
      receiver.ws.send(request(challenge));
    };
    requestTimer = setInterval(requestPermit, 125);
    await until(() => countRevokes(receiver) > 0);
    expect(receiver.permit()).toBeUndefined();
    handle.send({ type: 'physical_preview', physicalIndex: 0 });
    await until(() => operator.frames.some(packet => packet.aircraftLockout?.reason === 'aircraft-nearby'));
    expect(operator.frames.filter(packet => packet.type === 'state').at(-1)?.grid.every((cell: { b: number }) => cell.b === 0)).toBe(true);
    expect(operator.permit()).toBeUndefined();
    expect(otherReceiver.permit()).toBeUndefined();

    clearInterval(updateTimer);
    update();
    updateTimer = setInterval(() => update(), 75);
    await until(() => receiver.permit()?.allowed === true);
    expect(receiver.permit()?.policy).toBe(policyId);
    expect(challenges.has(receiver.permit()?.challenge)).toBe(true);
    expect(verify(receiver.permit() as Parameters<typeof verify>[0])).toBe(true);
    expect(receiver.permit()?.ttlMs).toBeGreaterThan(0);
    expect(receiver.permit()?.ttlMs).toBeLessThanOrEqual(policy.maxSnapshotAgeMs);
    clearInterval(requestTimer);
    await drain(receiver);
    const coalesced = Array.from({ length: 6 }, () => randomBytes(32).toString('hex'));
    for (const challenge of coalesced) otherReceiver.ws.send(request(challenge));
    await drain(otherReceiver);
    const burstPermits = otherReceiver.frames.filter(packet => packet.action === 'aircraftPermit');
    expect(burstPermits.map(packet => packet.challenge)).toEqual(coalesced.slice(0, 4));
    expect(burstPermits.every(packet => verify(packet as Parameters<typeof verify>[0]))).toBe(true);

    const previousRevokes = countRevokes(receiver);
    const otherPreviousRevokes = countRevokes(otherReceiver);
    operator.ws.send(JSON.stringify({ type: 'aircraft_manual_blackout', inhibited: true }));
    await until(() => countRevokes(receiver) > previousRevokes && countRevokes(otherReceiver) > otherPreviousRevokes);
    expect(countRevokes(operator)).toBe(0);
    expect(receiver.permit()?.allowed).toBe(true);
    const lastClearChallenge = receiver.permit()?.challenge;
    requestTimer = setInterval(requestPermit, 125);
    await until(() => countRevokes(receiver) > previousRevokes + 1 && operator.frames.some(packet => packet.reason === 'manual'));
    expect(receiver.permit()?.challenge).toBe(lastClearChallenge);
    operator.ws.send(JSON.stringify({ type: 'aircraft_manual_blackout', inhibited: false }));
    await until(() => operator.frames.some(packet => packet.reason === 'holding'));
    expect(receiver.permit()?.challenge).toBe(lastClearChallenge);
    await until(() => receiver.permit()?.allowed === true && receiver.permit()?.challenge !== lastClearChallenge);
  } finally {
    clearInterval(requestTimer);
    clearInterval(updateTimer);
    for (const ws of sockets) ws.terminate();
    handle?.stop();
    process.env = env;
    rmSync(root, { recursive: true, force: true });
  }
});
