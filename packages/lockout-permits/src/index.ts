import { createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, verify } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const AIRCRAFT_PERMIT_MS = 1500;
export const AIRCRAFT_PERMIT_POLL_MS = 125;
export const AIRCRAFT_PRIVATE_KEY_FILE = 'WG_AIRCRAFT_PERMIT_PRIVATE_KEY_FILE';
export const AIRCRAFT_PUBLIC_KEY_FILE = 'WG_AIRCRAFT_PERMIT_PUBLIC_KEY_FILE';
export const AIRCRAFT_PERMIT_REVOKE = { type: 'command', action: 'aircraftPermitRevoke' } as const;

const VERSION = 1;
const CHALLENGE = /^[0-9a-f]{64}$/;
const SIGNATURE = /^[0-9a-f]{128}$/;
const MAX_PENDING_REQUESTS = Math.ceil(AIRCRAFT_PERMIT_MS / AIRCRAFT_PERMIT_POLL_MS);

export interface AircraftPermitRequest {
  type: 'aircraft_permit_request';
  version: typeof VERSION;
  challenge: string;
  policy: string;
}

interface PermitDecision {
  policy: string;
  challenge: string;
  allowed: boolean;
  ttlMs: number;
}

export interface AircraftPermit extends PermitDecision {
  type: 'command';
  action: 'aircraftPermit';
  version: typeof VERSION;
  signature: string;
}

export type PermitSigner = (decision: PermitDecision) => AircraftPermit;
export type PermitVerifier = (permit: AircraftPermit) => boolean;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object';
}

export function isAircraftPermitRequest(value: unknown, policy: string): value is AircraftPermitRequest {
  return record(value) && value.type === 'aircraft_permit_request' && value.version === VERSION &&
    value.policy === policy && typeof value.challenge === 'string' && CHALLENGE.test(value.challenge);
}

function isAircraftPermit(value: unknown): value is AircraftPermit {
  return record(value) && value.type === 'command' && value.action === 'aircraftPermit' &&
    value.version === VERSION && typeof value.policy === 'string' &&
    typeof value.challenge === 'string' && CHALLENGE.test(value.challenge) &&
    typeof value.signature === 'string' && SIGNATURE.test(value.signature) &&
    typeof value.allowed === 'boolean' && typeof value.ttlMs === 'number' && Number.isFinite(value.ttlMs) &&
    (value.allowed ? value.ttlMs > 0 && value.ttlMs <= AIRCRAFT_PERMIT_MS : value.ttlMs === 0);
}

function payload({ policy, challenge, allowed, ttlMs }: PermitDecision) {
  return Buffer.from(JSON.stringify(['wavegrid:aircraftPermit', VERSION, policy, challenge, allowed, ttlMs]));
}

export function createPermitSigner(pem: string | Buffer): PermitSigner {
  const key = createPrivateKey(pem);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('Expected an Ed25519 private key');
  return decision => ({
    ...decision,
    type: 'command',
    action: 'aircraftPermit',
    version: VERSION,
    signature: sign(null, payload(decision), key).toString('hex')
  });
}

export function createPermitVerifier(pem: string | Buffer): PermitVerifier {
  if (!pem.toString().startsWith('-----BEGIN PUBLIC KEY-----')) throw new Error('Expected a PEM public key');
  const key = createPublicKey(pem);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('Expected an Ed25519 public key');
  return permit => isAircraftPermit(permit) && verify(null, payload(permit), key, Buffer.from(permit.signature, 'hex'));
}

/** Where a brain keeps its permit keys when no key file is configured. */
export function permitKeyFiles(dir: string) {
  return { privateKey: join(dir, 'aircraft-permit.key'), publicKey: join(dir, 'aircraft-permit.pub') };
}

/** The brain's permit keys in `dir`, created on first use. Receivers need a copy of the public one. */
export function ensurePermitKeys(dir: string) {
  const files = permitKeyFiles(dir);
  if (!existsSync(files.privateKey)) {
    const pair = generateKeyPairSync('ed25519', {
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' }
    });
    mkdirSync(dir, { recursive: true });
    writeFileSync(files.privateKey, pair.privateKey, { mode: 0o600 });
    writeFileSync(files.publicKey, pair.publicKey);
  }
  return files;
}

export function loadPermitSigner(filename: string): PermitSigner {
  return createPermitSigner(readFileSync(filename));
}

export function loadPermitVerifier(filename: string): PermitVerifier {
  return createPermitVerifier(readFileSync(filename));
}

export class AircraftPermitLease {
  private readonly pending = new Map<string, number>();
  private until = 0;

  constructor(
    private readonly policy: string,
    private readonly verifyPermit?: PermitVerifier,
    private readonly clock = () => performance.now()
  ) {}

  reset(): void {
    this.pending.clear();
    this.until = 0;
  }

  request(): AircraftPermitRequest | undefined {
    if (!this.verifyPermit) return;
    const now = this.clock();
    for (const [challenge, sentAt] of this.pending) {
      if (this.pending.size < MAX_PENDING_REQUESTS && now < sentAt + AIRCRAFT_PERMIT_MS) break;
      this.pending.delete(challenge);
    }
    const challenge = randomBytes(32).toString('hex');
    this.pending.set(challenge, now);
    return { type: 'aircraft_permit_request', version: VERSION, policy: this.policy, challenge };
  }

  receive(value: unknown): void {
    this.until = 0;
    if (!isAircraftPermit(value) || value.policy !== this.policy) return;
    const sentAt = this.pending.get(value.challenge);
    if (sentAt === undefined || !this.verifyPermit?.(value)) return;
    for (const challenge of this.pending.keys()) {
      this.pending.delete(challenge);
      if (challenge === value.challenge) break;
    }
    if (value.allowed) this.until = sentAt + value.ttlMs;
  }

  allowsOutput(): boolean { return this.clock() < this.until; }
}
