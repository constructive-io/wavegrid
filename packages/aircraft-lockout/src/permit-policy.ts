import { createHash } from 'node:crypto';

import { validateAircraftLockout } from './config';

export function aircraftPolicyId(value: unknown): string {
  try {
    return createHash('sha256').update(JSON.stringify(validateAircraftLockout(value))).digest('hex');
  } catch {
    return 'invalid';
  }
}

/**
 * The policy id when the saved policy asks for live output control, which is
 * off unless `liveAutomation` is set. Brain and receivers both derive it from
 * their own copy of the policy, so the copies must match exactly.
 */
export function liveAircraftPolicyId(value: unknown): string | undefined {
  if (value === undefined) return;
  try {
    const config = validateAircraftLockout(value);
    if (config.enabled && config.liveAutomation && config.autoOff) return aircraftPolicyId(config);
  } catch {
    return;
  }
}
