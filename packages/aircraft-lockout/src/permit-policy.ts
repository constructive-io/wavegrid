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
 *
 * Feed pause (`enabled: false`) does not disarm live automation: without data
 * there is no protection, so output must stay denied until the feed resumes
 * and a fresh clear snapshot meets the hold. The id is hashed as if monitoring
 * were on so pause/resume does not desynchronize brain and receiver permits.
 */
export function liveAircraftPolicyId(value: unknown): string | undefined {
  if (value === undefined) return;
  try {
    const config = validateAircraftLockout(value);
    if (config.liveAutomation && config.autoOff) return aircraftPolicyId({ ...config, enabled: true });
  } catch {
    return;
  }
}
