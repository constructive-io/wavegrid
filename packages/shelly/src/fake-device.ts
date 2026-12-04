import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';

import type { ShellyGeneration } from '@wavegrid/layout';

import { digestFields } from './digest.js';

export interface FakeShellyOptions {
  generation?: ShellyGeneration;
  password?: string;
  port?: number;
  delayMs?: number;
}

export interface FakeShellyDevice {
  host: string;
  close(): Promise<void>;
}

export async function startFakeShelly(options: FakeShellyOptions = {}): Promise<FakeShellyDevice> {
  const { generation = 2, port = 0, password, delayMs = 0 } = options;
  const realm = 'shelly-fake';
  const nonce = randomBytes(16).toString('hex');
  let on = false;
  let timer: ReturnType<typeof setTimeout>;
  const model = generation === 1 ? { type: 'SHPLG-S' } : { gen: generation, model: 'Fake Shelly Plug' };
  const hash = (value: string) => createHash('sha256').update(value).digest('hex');
  const equal = (left: string, right: string) => {
    const a = Buffer.from(left);
    const b = Buffer.from(right);
    return a.length === b.length && timingSafeEqual(a, b);
  };
  const authenticated = (req: IncomingMessage) => {
    if (!password) return true;
    const header = req.headers.authorization ?? '';
    if (generation === 1) return equal(header, `Basic ${Buffer.from(`admin:${password}`).toString('base64')}`);
    if (!header.startsWith('Digest ')) return false;
    const fields = digestFields(header);
    if (fields.username !== 'admin' || fields.realm !== realm || fields.nonce !== nonce ||
        fields.uri !== req.url || fields.qop !== 'auth' || fields.algorithm !== 'SHA-256' ||
        !fields.cnonce || !/^[a-f0-9]{8}$/.test(fields.nc)) return false;
    const a1 = hash(`admin:${realm}:${password}`);
    const a2 = hash(`GET:${req.url}`);
    return equal(fields.response ?? '', hash(`${a1}:${nonce}:${fields.nc}:${fields.cnonce}:auth:${a2}`));
  };

  const server = createServer(async (req, res) => {
    if (delayMs > 0) await delay(delayMs, undefined, { ref: false });
    if (res.destroyed) return;
    const url = new URL(req.url ?? '/', 'http://localhost');
    const { pathname, searchParams } = url;
    const reply = (status: number, body: object) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'GET') return reply(405, {});
    if (pathname === '/shelly' || (generation !== 1 && pathname === '/rpc/Shelly.GetDeviceInfo')) return reply(200, model);

    const relay = generation === 1 && pathname === '/relay/0';
    const status = generation !== 1 && pathname === '/rpc/Switch.GetStatus';
    const set = generation !== 1 && pathname === '/rpc/Switch.Set';
    if ((!relay && !status && !set) || (!relay && searchParams.get('id') !== '0')) return reply(404, {});
    if (!authenticated(req)) {
      res.setHeader('WWW-Authenticate', generation === 1 ? `Basic realm="${realm}"` :
        `Digest realm="${realm}", nonce="${nonce}", qop="auth", algorithm=SHA-256`);
      return reply(401, {});
    }
    const wasOn = on;
    const value = relay ? searchParams.get('turn') : set ? searchParams.get('on') : null;
    if (set || value !== null) {
      const valid = relay ? ['on', 'off'] : ['true', 'false'];
      const seconds = searchParams.get(relay ? 'timer' : 'toggle_after');
      const duration = Number(seconds);
      if (!valid.includes(value) || (seconds !== null && (!Number.isFinite(duration) || duration <= 0))) return reply(400, {});
      clearTimeout(timer);
      on = value === 'on' || value === 'true';
      if (seconds !== null) {
        timer = setTimeout(() => { on = !on; }, duration * 1000);
        timer.unref();
      }
    }
    return reply(200, relay ? { ison: on } : set ? { was_on: wasOn } : { id: 0, output: on });
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Could not bind fake Shelly');
  return {
    host: `127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => {
      clearTimeout(timer);
      server.close(error => error ? reject(error) : resolve());
      server.closeAllConnections();
    })
  };
}
