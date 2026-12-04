import { createHash, randomBytes } from 'node:crypto';

export function digestFields(header: string): Record<string, string> {
  const fields: Record<string, string> = Object.create(null);
  for (const match of header.matchAll(/([\w-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^,\s]+))/g)) {
    fields[match[1].toLowerCase()] = match[2]?.replace(/\\(.)/g, '$1') ?? match[3];
  }
  return fields;
}

export function digestAuthorization(challenge: string, uri: string, password: string): string {
  const { realm, nonce, opaque, algorithm = 'MD5', qop } = digestFields(challenge);
  const algorithmName = algorithm.toUpperCase();
  if (!realm || !nonce || !['MD5', 'SHA-256'].includes(algorithmName) ||
      (qop && !qop.split(',').some(value => value.trim() === 'auth'))) {
    throw new Error('Unsupported Shelly digest challenge');
  }

  const hash = (value: string) => createHash(algorithmName === 'MD5' ? 'md5' : 'sha256').update(value).digest('hex');
  const nc = '00000001';
  const cnonce = randomBytes(16).toString('hex');
  const a1 = hash(`admin:${realm}:${password}`);
  const a2 = hash(`GET:${uri}`);
  const proof = hash(qop ? `${a1}:${nonce}:${nc}:${cnonce}:auth:${a2}` : `${a1}:${nonce}:${a2}`);
  const fields = [
    'username="admin"', `realm=${JSON.stringify(realm)}`, `nonce=${JSON.stringify(nonce)}`,
    `uri=${JSON.stringify(uri)}`, `response="${proof}"`, `algorithm=${algorithmName}`
  ];
  if (opaque !== undefined) fields.push(`opaque=${JSON.stringify(opaque)}`);
  if (qop) fields.push('qop=auth', `nc=${nc}`, `cnonce="${cnonce}"`);
  return `Digest ${fields.join(', ')}`;
}
