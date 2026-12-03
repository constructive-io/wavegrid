import { validateAircraftLockoutSettings } from '@wavegrid/aircraft-lockout/config';

export function parseAircraftPolicy(text: string, hasSavedPolicy: boolean) {
  if (!text.trim()) {
    return hasSavedPolicy ? { error: 'Set enabled to false to disable the existing aircraft policy.' } : {};
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { error: 'Enter valid aircraft policy JSON.' };
  }
  try {
    return { policy: validateAircraftLockoutSettings(value) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Invalid aircraft policy.' };
  }
}
