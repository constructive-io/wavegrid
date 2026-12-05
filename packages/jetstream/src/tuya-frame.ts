import { createCipheriv, createDecipheriv, createHmac, timingSafeEqual } from 'node:crypto';

const prefix = 0x55aa;
const suffix = 0xaa55;
const headerSize = 16;
const maxFrame = 64 * 1024;

export const tuyaCommands = { handshakeStart: 3, handshakeResponse: 4, handshakeFinish: 5,
  control: 7, status: 8, query: 10, controlNew: 13, queryNew: 16 } as const;

export function hmac(key: Buffer, data: Buffer): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

function crc(data: Buffer): Buffer {
  let value = 0xffffffff;
  for (const byte of data) {
    value ^= byte;
    for (let i = 0; i < 8; i++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  const result = Buffer.alloc(4);
  result.writeUInt32BE((value ^ 0xffffffff) >>> 0);
  return result;
}

export function encrypt(key: Buffer, data: Buffer, padding = true): Buffer {
  const cipher = createCipheriv('aes-128-ecb', key, null).setAutoPadding(padding);
  return Buffer.concat([cipher.update(data), cipher.final()]);
}

export function decrypt(key: Buffer, data: Buffer): Buffer {
  const cipher = createDecipheriv('aes-128-ecb', key, null);
  return Buffer.concat([cipher.update(data), cipher.final()]);
}

export function encodeFrame(sequence: number, command: number, data: Buffer, key?: Buffer): Buffer {
  const header = Buffer.alloc(headerSize);
  header.writeUInt32BE(prefix);
  header.writeUInt32BE(sequence, 4);
  header.writeUInt32BE(command, 8);
  header.writeUInt32BE(data.length + (key ? 36 : 8), 12);
  const body = Buffer.concat([header, data]);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(suffix);
  return Buffer.concat([body, key ? hmac(key, body) : crc(body), tail]);
}

export function decodeFrame(frame: Buffer, key?: Buffer) {
  const trailerSize = key ? 36 : 8;
  if (frame.length < headerSize + trailerSize || frame.readUInt32BE() !== prefix ||
      frame.length !== headerSize + frame.readUInt32BE(12) || frame.readUInt32BE(frame.length - 4) !== suffix) {
    throw new Error('Invalid Tuya frame');
  }
  const trailer = frame.length - trailerSize;
  const body = frame.subarray(0, trailer);
  if (!timingSafeEqual(key ? hmac(key, body) : crc(body), frame.subarray(trailer, -4))) {
    throw new Error('Invalid Tuya frame integrity');
  }
  return { sequence: frame.readUInt32BE(4), command: frame.readUInt32BE(8), data: frame.subarray(headerSize, trailer) };
}

export async function* readFrames(stream: AsyncIterable<Buffer>) {
  let buffered: Buffer<ArrayBufferLike> = Buffer.alloc(0);
  for await (const chunk of stream) {
    buffered = Buffer.concat([buffered, chunk]);
    while (buffered.length >= headerSize) {
      const size = headerSize + buffered.readUInt32BE(12);
      if (buffered.readUInt32BE() !== prefix || size < headerSize + 8 || size > maxFrame) throw new Error('Invalid Tuya header');
      if (buffered.length < size) break;
      yield buffered.subarray(0, size);
      buffered = buffered.subarray(size);
    }
  }
  if (buffered.length) throw new Error('Incomplete Tuya frame');
}
