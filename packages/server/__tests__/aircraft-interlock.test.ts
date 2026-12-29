import { generateKeyPairSync } from 'node:crypto';

import { aircraftPolicyId, liveAircraftPolicyId, validateAircraftLockout } from '@wavegrid/aircraft-lockout';
import type { BrainConnection } from '@wavegrid/extensions';
import {
  AIRCRAFT_PERMIT_REVOKE, type AircraftPermit, createPermitSigner, createPermitVerifier
} from '@wavegrid/lockout-permits';

import { createAircraftInterlock } from '../src/aircraft-interlock';

it('controls live output only when the policy asks for it', () => {
  const base = { site: { lat: 0, lon: 0 }, radiusNm: 2 };
  for (const flags of [{}, { autoOff: true }, { autoOff: true, autoOn: true }]) {
    expect(aircraftPolicyId({ ...base, ...flags })).toMatch(/^[a-f0-9]{64}$/);
    expect(liveAircraftPolicyId({ ...base, ...flags })).toBeUndefined();
  }
  for (const flags of [{ autoOff: true }, { autoOff: true, autoOn: true }]) {
    const live = { ...base, ...flags, liveAutomation: true };
    expect(liveAircraftPolicyId(live)).toBe(aircraftPolicyId(live));
    // Pausing the feed must not disarm live automation — no data means no output.
    expect(liveAircraftPolicyId({ ...live, enabled: false })).toBe(aircraftPolicyId(live));
  }
  expect(() => validateAircraftLockout({ ...base, liveAutomation: true })).toThrow('liveAutomation requires autoOff');
});

it('resumes by itself when auto-on is chosen, but not past an operator suspension', () => {
  const config = validateAircraftLockout({ site: { lat: 0, lon: 0 }, radiusNm: 2, autoOff: true, autoOn: true, liveAutomation: true });
  const { privateKey } = generateKeyPairSync('ed25519', {
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' }
  });
  const sign = createPermitSigner(privateKey);
  const interlock = createAircraftInterlock(aircraftPolicyId(config), config, jest.fn(), jest.fn(), sign, () => 16000, () => 0);
  const clear = { reason: 'clear', airspace: 'CLEAR', inhibited: false, lastSnapshotAtMs: 1500 } as const;
  const unsafe = { ...clear, reason: 'aircraft-nearby', airspace: 'POTENTIAL_HAZARD', inhibited: true } as const;

  expect(interlock.assess(clear)).toBe(false);
  expect(interlock.assess(unsafe)).toBe(true);
  expect(interlock.assess(clear)).toBe(false);
  interlock.setSuspended(true, 'operator', clear);
  expect(interlock.assess(clear)).toBe(true);
  interlock.setSuspended(false, 'operator', clear);
  expect(interlock.assess(clear)).toBe(false);
  // No signing key: never resumes.
  const keyless = createAircraftInterlock(aircraftPolicyId(config), config, jest.fn(), jest.fn(), undefined, () => 16000, () => 0);
  expect(keyless.assess(clear)).toBe(true);
});

it('grants signed permits only after an operator confirms resume', () => {
  const config = validateAircraftLockout({ site: { lat: 0, lon: 0 }, radiusNm: 2, autoOff: true });
  const policy = aircraftPolicyId(config);
  const { privateKey, publicKey } = generateKeyPairSync('ed25519', {
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' }
  });
  const revoke = jest.fn();
  const audit = jest.fn();
  const clock = () => 16000;
  const interlock = createAircraftInterlock(policy, config, audit, revoke, createPermitSigner(privateKey), clock, () => 0);
  const clear = { reason: 'clear', airspace: 'CLEAR', inhibited: false, lastSnapshotAtMs: 1500 } as const;
  const unsafe = { ...clear, reason: 'aircraft-nearby', airspace: 'POTENTIAL_HAZARD', inhibited: true } as const;
  const receiver: BrainConnection = { url: new URL('ws://localhost'), request: { headers: {} }, principal: null };
  const otherReceiver = { ...receiver };
  const request = (challenge: string) => ({ type: 'aircraft_permit_request', version: 1, policy, challenge });

  expect(interlock.assess(clear)).toBe(true);
  expect(interlock.request(request('ab'.repeat(32)), receiver, clear)).toEqual(AIRCRAFT_PERMIT_REVOKE);
  interlock.setSuspended(false, 'operator', unsafe);
  expect(interlock.assess(clear)).toBe(true);
  interlock.setSuspended(false, 'operator', clear);
  expect(interlock.assess(clear)).toBe(false);
  const reply = interlock.request(request('cd'.repeat(32)), receiver, clear);
  expect(reply).toMatchObject({ policy, challenge: 'cd'.repeat(32), allowed: true, ttlMs: 500 });
  expect(createPermitVerifier(publicKey)(reply as unknown as AircraftPermit)).toBe(true);
  for (let count = 1; count <= 6; count++) {
    const reply = interlock.request(request(String(count).repeat(64)), otherReceiver, clear);
    expect(reply?.allowed).toBe(count <= 4 ? true : undefined);
  }
  expect(interlock.assess(unsafe)).toBe(true);
  expect(revoke).toHaveBeenCalledTimes(2);
  expect(interlock.assess(clear)).toBe(true);
  expect(interlock.request(request('ef'.repeat(32)), receiver, clear)).toEqual(AIRCRAFT_PERMIT_REVOKE);
  expect(audit).toHaveBeenCalledWith(expect.objectContaining({ type: 'operator', actor: 'operator', action: 'confirm-resume', accepted: false }));
  expect(audit).toHaveBeenCalledWith(expect.objectContaining({ type: 'hardware', command: 'grant-permit' }));
});
