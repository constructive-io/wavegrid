import { createJetstreamReceiverHandler, directJetstreamExecutor } from '@wavegrid/jetstream';
import { loadWavegridConfig } from '@wavegrid/layout';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from 'ws';

import { signJwt } from '../src/jwt';
import { startServer, type ServerHandle } from '../src/server';

type Packet = Record<string, any>;

it.each(['direct', 'receiver'] as const)('routes Jetstream control and meter data in %s mode', async via => {
  const env = { ...process.env };
  const root = mkdtempSync(join(tmpdir(), 'wg-jetstream-'));
  const sockets: WebSocket[] = [];
  let brain: ServerHandle | undefined;
  let relay = false;
  const fake = createServer((req, res) => {
    const command = new URL(req.url, 'http://localhost').searchParams.get('cmnd');
    if (command === 'Power On') relay = true;
    if (command === 'Power Toggle') relay = !relay;
    const power = relay ? 'ON' : 'OFF';
    res.end(JSON.stringify(command === 'Status 0' ?
      { StatusSTS: { POWER: power }, StatusSNS: { ENERGY: { Power: relay ? 10 : 0, Total: 0.25 } } } : { POWER: power }));
  });
  await new Promise<void>(resolve => { fake.listen(0, '127.0.0.1', resolve); });
  try {
    process.env.APPSTASH_BASE_DIR = root;
    process.env.WG_STATE_DIR = root;
    process.env.WG_JWT_SECRET = 'jetstream-test-jwt';
    process.env.WG_RECEIVER_KEY = 'jetstream-test-receiver';
    delete process.env.WAVEGRID_PROJECT;
    const host = `127.0.0.1:${(fake.address() as AddressInfo).port}`;
    const plugs = [{ id: 'foh', label: 'Front of house', enabled: true, host }];
    brain = startServer(loadWavegridConfig({ overrides: {
      server: { host: '127.0.0.1', port: 0 }, jetstream: { plugs, via, receiverId: 'venue' }
    } }), { uiDir: null });
    await brain.ready;
    const origin = `127.0.0.1:${(brain.server.address() as AddressInfo).port}`;
    const config = await (await fetch(`http://${origin}/api/config`)).json();
    expect(config).toMatchObject({ jetstreamEnabled: true });
    expect(JSON.stringify(config)).not.toContain(host);

    const dial = async (query: string) => {
      const socket = new WebSocket(`ws://${origin}/?${query}`);
      const packets: Packet[] = [];
      sockets.push(socket);
      socket.on('message', raw => packets.push(JSON.parse(raw.toString())));
      await new Promise<void>((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
      return { socket, packets, send: (packet: Packet) => socket.send(JSON.stringify(packet)) };
    };
    const until = async (predicate: () => boolean) => {
      const deadline = Date.now() + 3500;
      while (!predicate()) {
        if (Date.now() >= deadline) throw new Error('Expected Jetstream status was not delivered');
        await delay(10);
      }
    };
    const drain = async (peer: Awaited<ReturnType<typeof dial>>) => {
      const count = () => peer.packets.filter(packet => packet.type === 'system_status').length;
      const before = count();
      peer.send({ type: 'system_status' });
      await until(() => count() > before);
    };
    const receiver = await dial('key=jetstream-test-receiver');
    const handler = createJetstreamReceiverHandler(directJetstreamExecutor(plugs), receiver.send);
    receiver.socket.on('message', raw => { void handler(JSON.parse(raw.toString())); });
    receiver.send({ type: 'hello', role: 'receiver', deviceId: 'venue' });
    await drain(receiver);
    const operator = await dial(`token=${signJwt('operator')}`);
    const status = () => operator.packets.filter(packet => packet.type === 'jetstream_status').at(-1)?.plugs[0];
    const control = { type: 'jetstream_control', id: 'foh' };
    operator.send({ ...control, action: 'refresh' });
    await until(() => status()?.online && status()?.on === false);
    expect(status()).toMatchObject({ id: 'foh', transport: 'tasmota', watts: 0, kWh: 0.25 });
    expect(JSON.stringify(status())).not.toContain(host);

    receiver.send({ ...control, action: 'set', on: true });
    operator.send({ ...control, action: 'set', on: 'true' });
    await Promise.all([drain(receiver), drain(operator)]);
    expect(relay).toBe(false);
    operator.send({ ...control, action: 'set', on: true });
    await until(() => status()?.on === true && !status()?.busy);
    expect(status()?.watts).toBe(10);
    operator.send({ ...control, action: 'toggle' });
    await until(() => status()?.on === false && !status()?.busy);
    expect(receiver.packets.some(p => p.type === 'jetstream_execute')).toBe(via === 'receiver');
    expect(receiver.packets.some(p => p.type === 'jetstream_status')).toBe(false);
  } finally {
    for (const socket of sockets) socket.terminate();
    brain?.stop();
    await new Promise<void>((resolve, reject) => fake.close(error => error ? reject(error) : resolve()));
    process.env = env;
    rmSync(root, { force: true, recursive: true });
  }
});
