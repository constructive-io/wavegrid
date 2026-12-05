import { loadWavegridConfig } from '@wavegrid/layout';
import { Receiver, WebSocketInput } from '@wavegrid/receiver';
import {
  BRAIN_AUTH_CHALLENGE, BRAIN_AUTH_PROOF, createBrainChallenge, createHmacBrainAuthenticator, isBrainChallenge,
  loadBrainAuthenticator
} from '@wavegrid/receiver-auth';
import { execFileSync } from 'child_process';
import { once } from 'events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { createServer } from 'https';
import { connect } from 'net';
import { tmpdir } from 'os';
import { join } from 'path';
import { createServer as createTlsServer } from 'tls';
import { WebSocket, WebSocketServer } from 'ws';

import { startServer } from '../src/server';

const secret = 'receiver-auth-integration-test-only';
const wrongSecret = 'different-integration-test-secret-only';
const receiverKey = 'receiver-upgrade-integration-test-only';
const auth = createHmacBrainAuthenticator(secret);

describe('brain authentication over WebSocket', () => {
  const cleanup: Array<() => void | Promise<void>> = [];
  let root: string;
  let key: Buffer;
  let cert: Buffer;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'wg-brain-auth-'));
    const keyPath = join(root, 'key.pem');
    const certPath = join(root, 'cert.pem');
    execFileSync('openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
      '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1',
      '-keyout', keyPath, '-out', certPath
    ], { stdio: 'ignore' });
    key = readFileSync(keyPath);
    cert = readFileSync(certPath);
  });

  afterEach(async () => {
    for (const stop of cleanup.splice(0).reverse()) await stop();
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  async function listen(server: ReturnType<typeof createServer> | ReturnType<typeof createTlsServer>) {
    cleanup.push(() => { server.close(); });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected TCP address');
    return `wss://127.0.0.1:${address.port}`;
  }

  it('allows a proven brain to drive a receiver and denies a client without a receiver key', async () => {
    const env = process.env;
    process.env = {
      ...env, APPSTASH_BASE_DIR: root, WG_STATE_DIR: root, WG_RECEIVER_KEY: receiverKey,
      WG_BRAIN_AUTH: 'required', WG_BRAIN_AUTH_SECRET: secret
    };
    delete process.env.WG_BRAIN_AUTH_SECRET_FILE;
    cleanup.push(() => { process.env = env; });
    const config = loadWavegridConfig({ cwd: root, overrides: { server: { host: '127.0.0.1', port: 0 } } });
    const brain = startServer(config, { uiDir: null });
    cleanup.push(brain.stop);
    await brain.ready;
    const address = brain.server.address();
    if (!address || typeof address === 'string') throw new Error('Expected TCP address');

    const proxy = createTlsServer({ key, cert }, front => {
      const back = connect(address.port, '127.0.0.1');
      front.on('error', () => back.destroy());
      back.on('error', () => front.destroy());
      front.on('close', () => back.destroy());
      back.on('close', () => front.destroy());
      front.pipe(back).pipe(front);
    });
    const url = await listen(proxy);
    const anonymous = new WebSocket(url, { ca: cert, headers: { [BRAIN_AUTH_CHALLENGE]: createBrainChallenge() } });
    cleanup.push(() => anonymous.terminate());
    const denied = once(anonymous, 'error');
    await expect(denied).resolves.toEqual([new Error('Unexpected server response: 401')]);

    const input = new WebSocketInput({ url: `${url}/?key=${receiverKey}`, brainAuthenticator: auth, ca: cert });
    const output = { send: jest.fn(), close: jest.fn() };
    const receiver = new Receiver({ input, output, layout: config.layout, fallbackDelay: 10_000 });
    cleanup.push(() => receiver.stop());
    const connected = once(input, 'connected');
    receiver.start();
    await connected;
    const painted = new Promise<void>(resolve => {
      output.send.mockImplementation(grid => {
        if (grid.some((cell: { b: number }) => cell.b > 0)) resolve();
      });
    });
    brain.send({ type: 'selection', indices: [0], h: 120, s: 80, b: 25 });
    await painted;
    expect(receiver.status).toBe('connected');
  });

  it.each(['missing', 'wrong', 'replayed'])('blocks all inbound receiver messages when proof is %s', async mode => {
    const upstream = createServer({ key, cert });
    const wss = new WebSocketServer({ server: upstream });
    cleanup.push(() => {
      for (const socket of wss.clients) socket.terminate();
      wss.close();
    });

    const oldChallenge = createBrainChallenge();
    const oldProof = auth.prove(oldChallenge);
    const other = createHmacBrainAuthenticator(wrongSecret);
    wss.on('headers', (headers, req) => {
      const challenge = req.headers[BRAIN_AUTH_CHALLENGE];
      if (!isBrainChallenge(challenge) || mode === 'missing') return;
      headers.push(`${BRAIN_AUTH_PROOF}: ${mode === 'replayed' ? oldProof : other.prove(challenge)}`);
    });

    const packets = [
      { type: 'state', grid: [{ h: 0, s: 0, b: 100 }] },
      { type: 'command', action: 'clear' },
      { type: 'shelly_execute' },
      { type: 'jetstream_execute' }
    ];
    const sent = jest.fn();
    wss.on('connection', socket => {
      socket.on('error', () => {});
      for (const packet of packets) socket.send(JSON.stringify(packet));
      sent();
    });

    const url = await listen(upstream);
    const input = new WebSocketInput({ url, brainAuthenticator: auth, ca: cert });
    cleanup.push(() => input.disconnect());
    const dispatched = jest.fn();
    for (const type of [...packets.map(packet => packet.type), 'connected']) input.on(type, dispatched);
    const disconnected = once(input, 'disconnected');
    input.connect();
    await disconnected;
    expect(sent).toHaveBeenCalledTimes(1);
    expect(dispatched).not.toHaveBeenCalled();
    expect(input.connected).toBe(false);
  });

  it('rejects a plaintext upstream in required mode', () => {
    expect(() => new WebSocketInput({ url: 'ws://127.0.0.1', brainAuthenticator: auth })).toThrow('require a wss://');
  });

  it('produces matching proofs from newline-terminated environment and file secrets', () => {
    const value = `${secret}\n`;
    const file = join(root, 'brain-secret');
    writeFileSync(file, value);
    const fromEnv = loadBrainAuthenticator({ WG_BRAIN_AUTH: 'required', WG_BRAIN_AUTH_SECRET: value });
    const fromFile = loadBrainAuthenticator({ WG_BRAIN_AUTH: 'required', WG_BRAIN_AUTH_SECRET_FILE: file });
    const challenge = createBrainChallenge();
    const expected = auth.prove(challenge);
    expect(fromEnv?.prove(challenge)).toBe(expected);
    expect(fromFile?.prove(challenge)).toBe(expected);
  });
});
