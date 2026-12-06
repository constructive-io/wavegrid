import { loadWavegridConfig } from '@wavegrid/layout';
import { openStore } from '@wavegrid/settings';
import { createShellyReceiverHandler, directShellyExecutor, startFakeShelly } from '@wavegrid/shelly';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from 'ws';

import { signJwt } from '../src/jwt';
import { startServer, type ServerHandle } from '../src/server';

type Packet = Record<string, any>;

it.each(['direct', 'receiver'] as const)('controls configured plugs and isolates operators in %s mode', async via => {
  const env = { ...process.env };
  const root = mkdtempSync(join(tmpdir(), 'wg-shelly-'));
  const sockets: WebSocket[] = [];
  let brain: ServerHandle | undefined;
  const fake = await startFakeShelly({ password: 'fixture-password' });
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    process.env.APPSTASH_BASE_DIR = root;
    process.env.WG_STATE_DIR = root;
    process.env.WG_JWT_SECRET = 'shelly-test-jwt';
    process.env.WG_RECEIVER_KEY = 'shelly-test-receiver';
    delete process.env.WAVEGRID_PROJECT;
    const store = openStore();
    store.createProject('test-shelly', {}, { activate: true });
    store.setActiveProject('test-shelly');
    store.setShellyPassword('test-shelly', 'plug', 'fixture-password');
    const plugs = [
      { id: 'plug', label: 'First plug', host: fake.host, channel: 0, enabled: true, group: 'one' },
      { id: 'disabled', label: 'Disabled', host: fake.host, channel: 0, enabled: false }
    ];
    const outletPanel = { id: 'effects', label: 'Effects', outlets: [{ driver: 'shelly' as const, plugId: 'plug', label: 'Frame 1' }] };
    const outletWithHost = { ...outletPanel.outlets[0], host: fake.host };
    const malformed = { driver: 'shelly', label: 'Typo', plugID: 'wrong' } as unknown as typeof outletWithHost;
    brain = startServer(loadWavegridConfig({ overrides: {
      server: { host: '127.0.0.1', port: 0 }, shelly: { plugs, via, receiverId: 'venue' },
      outletPanels: [{ ...outletPanel, outlets: [malformed, outletWithHost, outletWithHost] }]
    } }), { uiDir: null });
    await brain.ready;
    const address = brain.server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP listener');
    const origin = `127.0.0.1:${address.port}`;
    const config = await (await fetch(`http://${origin}/api/config`)).json();
    expect(config).toMatchObject({ shellyEnabled: true });
    expect(config.outletPanels).toEqual([outletPanel]);
    expect(warn).toHaveBeenCalledWith('Outlet panel configuration: config.outletPanels[0].outlets[0].plugId must be a non-empty string');
    expect(warn).toHaveBeenCalledWith('Outlet panel configuration: config.outletPanels[0].outlets[2].plugId repeats a target in this panel');
    expect(JSON.stringify(config)).not.toContain(fake.host);

    const dial = async (query: string) => {
      const socket = new WebSocket(`ws://${origin}/?${query}`);
      sockets.push(socket);
      const packets: Packet[] = [];
      socket.on('message', data => packets.push(JSON.parse(data.toString())));
      await new Promise<void>((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
      return { socket, packets, send: (packet: Packet) => socket.send(JSON.stringify(packet)) };
    };
    const until = async (predicate: () => boolean) => {
      const deadline = Date.now() + 4000;
      while (!predicate()) {
        if (Date.now() >= deadline) throw new Error('Expected Shelly status was not delivered');
        await delay(10);
      }
    };
    const drain = async (peer: Awaited<ReturnType<typeof dial>>) => {
      const count = () => peer.packets.filter(packet => packet.type === 'system_status').length;
      const n = count();
      peer.send({ type: 'system_status' });
      await until(() => count() > n);
    };
    const site = await dial('key=shelly-test-receiver');
    const other = await dial('key=shelly-test-receiver');
    const execute = directShellyExecutor(plugs, { readPassword: () => 'fixture-password' });
    const handle = createShellyReceiverHandler(execute, site.send);
    site.socket.on('message', data => {
      if (via === 'receiver') void handle(JSON.parse(data.toString()));
    });
    const hello = (deviceId: string) => ({ type: 'hello', role: 'receiver', deviceId });
    site.send(hello('venue'));
    other.send(hello('other'));
    await Promise.all([drain(site), drain(other)]);
    const operator = await dial(`token=${signJwt('operator')}`);
    const status = () => operator.packets.filter(packet => packet.type === 'shelly_status').at(-1);
    const control = (packet: Packet) => operator.send({ type: 'shelly_control', ...packet });
    control({ id: 'plug', action: 'refresh' });
    await until(() => status()?.plugs[0]?.online && status()?.plugs[0]?.on === false);
    expect(status()?.plugs).toEqual([expect.objectContaining({ id: 'plug', label: 'First plug', group: 'one' })]);
    expect(JSON.stringify(status())).not.toContain(fake.host);

    site.send({ type: 'shelly_control', action: 'set', id: 'plug', on: true });
    brain.send({ type: 'shelly_control', action: 'set', id: 'plug', on: true });
    control({ action: 'set', id: 'disabled', on: true, host: fake.host });
    control({ action: 'set', id: 'plug', on: 'true' });
    await Promise.all([drain(site), drain(operator)]);
    expect(await execute('plug', {})).toMatchObject({ on: false });

    control({ action: 'set', id: 'plug', on: true });
    await until(() => status()?.plugs[0]?.on === true && !status()?.plugs[0]?.busy);
    control({ action: 'toggle', id: 'plug' });
    await until(() => status()?.plugs[0]?.on === false && !status()?.plugs[0]?.busy);
    control({ action: 'burst', group: 'one', pulseSeconds: 2 });
    await until(() => status()?.running === 'burst' && status()?.plugs[0]?.on === true);
    control({ action: 'stopAll' });
    await until(() => status()?.running === null && status()?.plugs[0]?.on === false);
    await Promise.all([drain(site), drain(other)]);
    expect(site.packets.some(packet => packet.type === 'shelly_execute')).toBe(via === 'receiver');
    expect(site.packets.every(packet => packet.type !== 'shelly_status')).toBe(true);
    expect(other.packets.every(packet => packet.type !== 'shelly_execute' && packet.type !== 'shelly_status')).toBe(true);
  } finally {
    warn.mockRestore();
    for (const socket of sockets) socket.terminate();
    brain?.stop();
    await fake.close();
    process.env = env;
    rmSync(root, { recursive: true, force: true });
  }
});
