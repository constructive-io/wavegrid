import { generateKeyPairSync } from 'node:crypto';

import { AIRCRAFT_PERMIT_POLL_MS, AircraftPermitLease, createPermitSigner, createPermitVerifier } from '../src';

const pair = () => generateKeyPairSync('ed25519', {
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' }
});
const keys = pair();
const sign = createPermitSigner(keys.privateKey);
const verify = createPermitVerifier(keys.publicKey);

it('authenticates the complete decision and rejects unsigned, malformed, or wrong-key packets', () => {
  const decision = { policy: 'policy', challenge: 'ab'.repeat(32), allowed: true, ttlMs: 500 };
  const permit = sign(decision);
  expect(verify(permit)).toBe(true);
  expect(verify({ ...permit, policy: 'other' })).toBe(false);
  expect(verify({ ...permit, challenge: 'ba'.repeat(32) })).toBe(false);
  expect(verify({ ...permit, ttlMs: 501 })).toBe(false);
  expect(verify({ ...sign({ ...decision, allowed: false, ttlMs: 0 }), allowed: true, ttlMs: 500 })).toBe(false);
  expect(verify({ ...permit, signature: '' })).toBe(false);
  expect(verify(sign({ ...decision, ttlMs: 1501 }))).toBe(false);
  expect(createPermitVerifier(pair().publicKey)(permit)).toBe(false);
  expect(() => createPermitVerifier(keys.privateKey)).toThrow();
  expect(() => createPermitVerifier('bad key')).toThrow();
});

it('expires from request time and rejects replays after use, reconnect, or delivery to another shard', () => {
  let now = 10;
  const lease = new AircraftPermitLease('policy', verify, () => now);
  const other = new AircraftPermitLease('policy', verify, () => now);
  const current = lease.request()!;
  other.request();
  const permit = sign({ ...current, allowed: true, ttlMs: 300 });
  now += 290;
  other.receive(permit);
  expect(other.allowsOutput()).toBe(false);
  lease.receive(permit);
  expect(lease.allowsOutput()).toBe(true);
  now += 10;
  expect(lease.allowsOutput()).toBe(false);
  lease.receive(permit);
  expect(lease.allowsOutput()).toBe(false);
  lease.reset();
  const next = lease.request()!;
  expect(next.challenge).not.toBe(current.challenge);
  lease.receive(permit);
  expect(lease.allowsOutput()).toBe(false);
  now += 300;
  lease.receive(sign({ ...next, allowed: true, ttlMs: 300 }));
  expect(lease.allowsOutput()).toBe(false);
});

it('never opens a lease without a trust anchor', () => {
  const lease = new AircraftPermitLease('policy');
  expect(lease.request()).toBeUndefined();
  lease.receive(sign({ policy: 'policy', challenge: 'ab'.repeat(32), allowed: true, ttlMs: 500 }));
  expect(lease.allowsOutput()).toBe(false);
});

it('overlaps short leases when a steady round trip exceeds the renewal interval', () => {
  let now = 0;
  const lease = new AircraftPermitLease('policy', verify, () => now);
  const first = lease.request()!;
  now += AIRCRAFT_PERMIT_POLL_MS;
  const second = lease.request()!;
  now = 150;
  lease.receive(sign({ ...first, allowed: true, ttlMs: 300 }));
  expect(lease.allowsOutput()).toBe(true);
  now += AIRCRAFT_PERMIT_POLL_MS;
  expect(lease.allowsOutput()).toBe(true);
  lease.receive(sign({ ...second, allowed: true, ttlMs: 300 }));
  now = 300;
  expect(lease.allowsOutput()).toBe(true);
  now = AIRCRAFT_PERMIT_POLL_MS + 300;
  expect(lease.allowsOutput()).toBe(false);
});
