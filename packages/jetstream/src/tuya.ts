import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createConnection, isIP } from 'node:net';

import { finite, type JetstreamStatus, type JetstreamTransport, record } from './plug.js';
import { decodeFrame, decrypt, encodeFrame, encrypt, hmac, readFrames, tuyaCommands as cmd } from './tuya-frame.js';

export type TuyaVersion = '3.3' | '3.4';

export function validateTuyaHost(host: string): void {
  if (!isIP(host) && !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(host)) throw new Error('Invalid Tuya host');
}

export interface TuyaLanOptions {
  host: string;
  port?: number;
  deviceId: string;
  version?: TuyaVersion;
  readKey: () => string | undefined;
  timeoutMs?: number;
}

function stripHeader(data: Buffer, header: Buffer): Buffer {
  return data.length >= header.length && data.subarray(0, 3).equals(header.subarray(0, 3)) ?
    data.subarray(header.length) : data;
}

function divide(value: unknown, factor: number): number | undefined {
  const number = finite(value);
  return number === undefined ? undefined : number / factor;
}

export class TuyaLanTransport implements JetstreamTransport {
  constructor(private readonly options: TuyaLanOptions) {
    validateTuyaHost(options.host);
  }

  read(): Promise<JetstreamStatus> {
    return this.exchange();
  }

  set(on: boolean): Promise<JetstreamStatus> {
    return this.exchange(on);
  }

  private async exchange(on?: boolean): Promise<JetstreamStatus> {
    const { host, port = 6668, deviceId, version = '3.3', timeoutMs = 4000 } = this.options;
    const localKey = Buffer.from(this.options.readKey() ?? '');
    if (localKey.length !== 16) throw new Error('Tuya requires a 16-byte local key');
    const modern = version === '3.4';
    const header = Buffer.concat([Buffer.from(version), Buffer.alloc(12)]);
    const socket = createConnection({ host, port });
    const deadline = setTimeout(() => socket.destroy(new Error('Tuya request timed out')), timeoutMs);
    let key: Buffer = localKey;
    let sequence = 0;
    const frames = readFrames(socket);

    const send = (command: number, data: Buffer, withHeader = false) => {
      const plaintext = withHeader && modern ? Buffer.concat([header, data]) : data;
      const ciphertext = encrypt(key, plaintext);
      socket.write(encodeFrame(++sequence, command, withHeader && !modern ?
        Buffer.concat([header, ciphertext]) : ciphertext, modern ? key : undefined));
    };

    const receive = async (commands: number[], allowEmpty = false): Promise<Buffer> => {
      for (;;) {
        const next = await frames.next();
        if (next.done === true) throw new Error('Tuya connection closed');
        const frame = decodeFrame(next.value, modern ? key : undefined);
        if (!commands.includes(frame.command)) continue;
        if (frame.data.length < 4 || frame.data.readUInt32BE() !== 0) throw new Error('Tuya request failed');
        const data = frame.data.subarray(4);
        if (!data.length) {
          if (allowEmpty) return data;
          continue;
        }
        if (modern) {
          const plaintext = decrypt(key, data);
          return frame.command === cmd.handshakeResponse ? plaintext : stripHeader(plaintext, header);
        }
        return decrypt(key, data.length % 16 === 0 ? data : stripHeader(data, header));
      }
    };

    try {
      // Tuya 3.4 negotiates a new AES/HMAC key on every TCP session (TinyTuya's XenonDevice reference).
      if (modern) {
        const nonce = randomBytes(16);
        send(cmd.handshakeStart, nonce);
        const reply = await receive([cmd.handshakeResponse]);
        if (reply.length !== 48 || !timingSafeEqual(reply.subarray(16), hmac(localKey, nonce))) {
          throw new Error('Tuya session verification failed');
        }
        const remoteNonce = reply.subarray(0, 16);
        send(cmd.handshakeFinish, hmac(localKey, remoteNonce));
        const mixed = Buffer.from(nonce.map((byte, index) => byte ^ remoteNonce[index]));
        key = encrypt(localKey, mixed, false);
      }

      const t = Math.floor(Date.now() / 1000);
      const ids = { devId: deviceId, uid: deviceId, t: String(t) };
      const json = (data: object) => Buffer.from(JSON.stringify(data));
      if (on !== undefined) {
        const dps = { 1: on };
        const control = modern ? cmd.controlNew : cmd.control;
        send(control, json(modern ? { protocol: 5, t, data: { dps } } : { ...ids, dps }), true);
        await receive([control, cmd.status], true);
      }

      const query = modern ? cmd.queryNew : cmd.query;
      send(query, json(modern ? {} : { gwId: deviceId, ...ids }));
      let response = await receive([query, cmd.status]);
      // Tuya 3.3 "device22" firmware asks for an explicit DP list using command 0x0d.
      if (!modern && response.includes('data unvalid')) {
        send(cmd.controlNew, json({ ...ids, dps: { 1: null, 18: null, 19: null, 20: null } }), true);
        response = await receive([cmd.controlNew, cmd.status]);
      }

      const status = record(JSON.parse(response.toString('utf8')));
      const dps = record(status.dps ?? record(status.data).dps);
      if (typeof dps[1] !== 'boolean') throw new Error('Tuya response missing relay state');
      // Tuya's standard metering socket uses cur_current (mA), cur_power and cur_voltage (tenths).
      return { on: dps[1], amps: divide(dps[18], 1000), watts: divide(dps[19], 10), volts: divide(dps[20], 10) };
    } finally {
      clearTimeout(deadline);
      socket.destroy();
      await frames.return(undefined);
    }
  }
}
