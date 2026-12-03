import { createHash } from 'node:crypto';

import { aircraftMode, validateAircraftLockout } from './config';

const LIVE_AIRCRAFT_AUTOMATION_APPROVED = false;

export function aircraftPolicyId(value: unknown): string {
  try {
    return createHash('sha256').update(JSON.stringify(validateAircraftLockout(value))).digest('hex');
  } catch {
    return 'invalid';
  }
}

export function liveAircraftPolicyId(value: unknown): string | undefined {
  if (!LIVE_AIRCRAFT_AUTOMATION_APPROVED || value === undefined) return;
  try {
    const config = validateAircraftLockout(value);
    if (config.enabled && aircraftMode(config) === 'AUTO_OFF_MANUAL_ON') return aircraftPolicyId(config);
  } catch {
    return;
  }
}
