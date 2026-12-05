import { createHmac } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';

import { JetstreamPlug } from '../src/plug';
import { TuyaLanTransport, type TuyaVersion } from '../src/tuya';
import { decodeFrame, decrypt, encodeFrame, encrypt, hmac, readFrames, tuyaCommands as cmd } from '../src/tuya-frame';

const key = Buffer.from('0123456789abcdef');

test('55AA CRC and HMAC trailers verify against independent vectors and reject damage', () => {
  const data = Buffer.from('test');
  const crc = encodeFrame(1, 10, data);
  expect(crc.toString('hex')).toBe('000055aa000000010000000a0000000c74657374ad71ef530000aa55');
  const frame = encodeFrame(2, 16, data, key);
  expect(frame.subarray(-36, -4)).toEqual(createHmac('sha256', key).update(frame.subarray(0, -36)).digest());
  expect(decodeFrame(frame, key)).toEqual({ sequence: 2, command: 16, data });
  for (const [packet, secret] of [[crc, undefined], [frame, key]] as const) {
    packet[16] ^= 1;
    expect(() => decodeFrame(packet, secret)).toThrow('integrity');
  }
  expect(decrypt(key, encrypt(key, data))).toEqual(data);
});

test.each<{ version: TuyaVersion; customHeader: boolean }>([
  { version: '3.3', customHeader: false },
  { version: '3.4', customHeader: false },
  { version: '3.3', customHeader: true },
  { version: '3.4', customHeader: true }
])('reads and toggles an MSP150 via Tuya $version (custom header: $customHeader)', async ({ version, customHeader }) => {
  const modern = version === '3.4';
  const header = Buffer.concat([Buffer.from(version), Buffer.alloc(12)]);
  const responseHeader = customHeader ? Buffer.concat([Buffer.from(version), Buffer.alloc(12, 0xa5)]) : Buffer.alloc(0);
  let on = false;
  let serverFailure: unknown;
  const server = createServer(socket => {
    void (async () => {
      let wireKey: Buffer = key;
      const reply = (seq: number, command: number, plaintext?: Buffer, nextFrame?: Buffer) => {
        const payload = plaintext ? encrypt(wireKey, plaintext) : Buffer.alloc(0);
        const data = encodeFrame(seq, command, Buffer.concat([Buffer.alloc(4), payload]), modern ? wireKey : undefined);
        socket.write(data.subarray(0, 7));
        socket.write(Buffer.concat([data.subarray(7), nextFrame ?? Buffer.alloc(0)]));
      };
      const remote = Buffer.alloc(16, 2);
      if (modern) remote.write('3.4');
      let nonce: Buffer;
      for await (const frame of readFrames(socket)) {
        const { command, sequence, data } = decodeFrame(frame, modern ? wireKey : undefined);
        if (command === cmd.handshakeStart) {
          nonce = decrypt(key, data);
          reply(sequence, cmd.handshakeResponse, Buffer.concat([remote, hmac(key, nonce)]));
        } else if (command === cmd.handshakeFinish) {
          expect(decrypt(key, data)).toEqual(hmac(key, remote));
          wireKey = encrypt(key, Buffer.from(nonce.map((byte, index) => byte ^ remote[index])), false);
        } else if (command === cmd.control || command === cmd.controlNew) {
          const plain = modern ? decrypt(wireKey, data) : decrypt(wireKey, data.subarray(15));
          expect(modern ? plain.subarray(0, 15) : data.subarray(0, 15)).toEqual(header);
          const json = JSON.parse((modern ? plain.subarray(15) : plain).toString());
          expect(modern ? json.protocol : json.devId).toBe(modern ? 5 : 'fake-device');
          on = (modern ? json.data : json).dps[1];
          reply(sequence, command);
        } else {
          expect(command).toBe(modern ? cmd.queryNew : cmd.query);
          expect(JSON.parse(decrypt(wireKey, data).toString())).toMatchObject(modern ? {} : { gwId: 'fake-device' });
          const dps = { 1: on, 18: 250, 19: 450, 20: 1204 };
          const json = Buffer.from(JSON.stringify(modern ? { data: { dps } } : { dps }));
          const payload = modern ? encrypt(wireKey, Buffer.concat([responseHeader, json])) :
            Buffer.concat([responseHeader, encrypt(wireKey, json)]);
          const report = encodeFrame(sequence, command, Buffer.concat([Buffer.alloc(4), payload]),
            modern ? wireKey : undefined);
          reply(sequence, 9, undefined, report);
        }
      }
    })().catch(error => { serverFailure = error; socket.destroy(); });
  });
  await new Promise<void>(resolve => { server.listen(0, '127.0.0.1', resolve); });
  try {
    const plug = new JetstreamPlug(new TuyaLanTransport({
      host: '127.0.0.1', port: (server.address() as AddressInfo).port,
      deviceId: 'fake-device', readKey: () => key.toString(), version
    }));
    const meter = { watts: 45, volts: 120.4, amps: 0.25 };
    await expect(plug.getStatus()).resolves.toEqual({ on: false, ...meter });
    await expect(plug.toggle()).resolves.toEqual({ on: true, ...meter });
    await expect(plug.set(false)).resolves.toEqual({ on: false, ...meter });
    expect(serverFailure).toBeUndefined();
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
