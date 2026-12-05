import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { readFileSync } from 'fs';

export const BRAIN_AUTH_CHALLENGE = 'x-wavegrid-brain-challenge';
export const BRAIN_AUTH_PROOF = 'x-wavegrid-brain-proof';

export interface BrainAuthenticator {
  prove(challenge: string): string;
  verify(challenge: string, proof: string): boolean;
}

export function createBrainChallenge(): string {
  return randomBytes(32).toString('hex');
}

export function isBrainChallenge(value: unknown): value is string {
  return typeof value === 'string' && value.length === 64 && /^[0-9a-f]+$/.test(value);
}

export function createHmacBrainAuthenticator(secret: string | Buffer): BrainAuthenticator {
  if (Buffer.byteLength(secret) < 32) {
    throw new Error('Brain authentication requires a secret of at least 32 bytes');
  }

  const key = Buffer.from(secret);
  const digest = (challenge: string) =>
    createHmac('sha256', key).update('wavegrid:brain-auth:v1:').update(challenge).digest();

  return {
    prove: challenge => digest(challenge).toString('hex'),
    verify: (challenge, proof) => isBrainChallenge(proof) &&
      timingSafeEqual(digest(challenge), Buffer.from(proof, 'hex'))
  };
}

export function loadBrainAuthenticator(env: NodeJS.ProcessEnv = process.env): BrainAuthenticator | undefined {
  const mode = env.WG_BRAIN_AUTH;
  if (mode === undefined || mode === 'off') return undefined;
  if (mode !== 'required') throw new Error('WG_BRAIN_AUTH must be off or required');

  const { WG_BRAIN_AUTH_SECRET: secret, WG_BRAIN_AUTH_SECRET_FILE: file } = env;
  if ((!secret && !file) || (secret && file)) {
    throw new Error('Set exactly one of WG_BRAIN_AUTH_SECRET or WG_BRAIN_AUTH_SECRET_FILE');
  }

  return createHmacBrainAuthenticator((file ? readFileSync(file, 'utf8') : secret!).trimEnd());
}
