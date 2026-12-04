import { setTimeout as delay } from 'node:timers/promises';

import {
  createShellyReceiverHandler, directShellyExecutor, receiverShellyExecutor, ShellyPlugManager, startFakeShelly
} from '../src';
import { parseShellySequence, ShellySequenceController } from '../src/sequence';

const plug = (id: string, order: number, host: string) => ({ id, order, host, label: id, channel: 0, enabled: true });

it('keeps receiver wave order while the earlier plug is still authenticating', async () => {
  const slow = await startFakeShelly({ password: 'test-password' });
  const fast = await startFakeShelly();
  const plugs = [plug('slow', 1, slow.host), plug('fast', 2, fast.host)];
  const direct = directShellyExecutor(plugs, { readPassword: id => id === 'slow' ? 'test-password' : undefined });
  const issued: string[] = [];
  let releaseChallenge!: () => void;
  const challenge = new Promise<void>(resolve => { releaseChallenge = resolve; });
  let releaseReply!: () => void;
  const reply = new Promise<void>(resolve => { releaseReply = resolve; });
  let markFastIssued!: () => void;
  const fastIssued = new Promise<boolean>(resolve => { markFastIssued = () => resolve(true); });
  const fetchDevice = globalThis.fetch;
  const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname === '/rpc/Switch.Set' && url.searchParams.get('on') === 'true') {
      if (url.host === slow.host && !new Headers(init?.headers).has('Authorization')) {
        const response = await fetchDevice(input, init);
        await challenge;
        return response;
      }
      issued.push(url.host === slow.host ? 'slow' : 'fast');
      if (url.host === slow.host) {
        const response = await fetchDevice(input, init);
        await reply;
        return response;
      }
      markFastIssued();
    }
    return fetchDevice(input, init);
  });
  const remote = receiverShellyExecutor('venue', (_id, packet) => {
    void handle(packet);
    return true;
  });
  const handle = createShellyReceiverHandler(direct, message => remote.receive(message, 'venue'));
  const manager = new ShellyPlugManager(plugs, { execute: remote.execute });
  const sequence = new ShellySequenceController(plugs, manager, () => {});
  const wave = sequence.start(parseShellySequence({ action: 'wave', pulseSeconds: 0.25, stepSeconds: 0.25 }));
  try {
    await delay(350);
    expect(issued).toEqual([]);
    releaseChallenge();
    expect(await Promise.race([fastIssued, delay(800, false, { ref: false })])).toBe(true);
    expect(issued).toEqual(['slow', 'fast']);
  } finally {
    releaseChallenge();
    releaseReply();
    await wave;
    remote.stop();
    fetchSpy.mockRestore();
    await Promise.all([slow.close(), fast.close()]);
  }
});

it('marks a receiver operation without an acknowledgment or result offline and continues the wave', async () => {
  const plugs = [plug('silent', 1, 'localhost'), plug('available', 2, 'localhost')];
  const issued: unknown[] = [];
  const remote = receiverShellyExecutor('venue', (_id, packet) => {
    if (packet.on === true) issued.push(packet.id);
    if (packet.id === 'available' || packet.on === undefined) {
      remote.receive({ type: 'shelly_result', requestId: packet.requestId, generation: 2, on: packet.on ?? false }, 'venue');
    }
    return true;
  }, 50);
  const manager = new ShellyPlugManager(plugs, { execute: remote.execute });
  const sequence = new ShellySequenceController(plugs, manager, () => {});
  try {
    await manager.run('silent', { action: 'refresh' });
    expect(manager.snapshot()[0].online).toBe(true);
    await sequence.start(parseShellySequence({ action: 'wave', pulseSeconds: 0.25, stepSeconds: 0.25 }));
    expect(issued).toEqual(['silent', 'available']);
    expect(manager.snapshot()[0]).toMatchObject({ online: false, on: null, busy: false });
  } finally {
    remote.stop();
  }
});
