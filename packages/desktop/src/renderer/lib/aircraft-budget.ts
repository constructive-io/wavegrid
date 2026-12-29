// Request-budget arithmetic for remote aircraft feeds. A remote provider is
// polled on a fixed interval for as long as monitoring is on, so its plan's
// limits translate directly into how long a day's allowance lasts.

export interface RequestLimits {
  /** Requests allowed per quota day (resets 00:00 UTC). */
  perDay: number;
  /** Requests allowed per clock hour; 0 when the plan has no hourly cap. */
  perHour: number;
}

/** adsb.lol tower sponsor plan (commercial). Free/feeder keys are personal/non-commercial only. */
export const ADSB_LOL_TOWER: RequestLimits = { perDay: 7_200, perHour: 0 };
/** adsb.lol approach sponsor plan (commercial). */
export const ADSB_LOL_APPROACH: RequestLimits = { perDay: 18_000, perHour: 0 };
/** @deprecated Use ADSB_LOL_TOWER — free keys are not licensed for commercial shows. */
export const ADSB_LOL_FREE: RequestLimits = ADSB_LOL_TOWER;

/** Providers that spend a remote quota. `readsb` reads the brain's own receiver. */
export const REMOTE_PROVIDERS = ['adsb-lol', 'adsb-fi', 'opensky'];

export interface PollBudget {
  requestsPerHour: number;
  /** Hours a full day's allowance lasts at this rate; Infinity when it never runs out. */
  hoursOfCoverage: number;
  /** The hourly cap is hit before the hour ends, leaving a blind gap each hour. */
  overHourlyCap: boolean;
  /** Minutes of each hour the feed answers before the hourly cap, when over it. */
  minutesPerHour: number;
}

export function pollBudget(pollIntervalMs: number, limits: RequestLimits): PollBudget {
  const requestsPerHour = 3_600_000 / pollIntervalMs;
  const overHourlyCap = limits.perHour > 0 && requestsPerHour > limits.perHour;
  const minutesPerHour = overHourlyCap ? (limits.perHour * pollIntervalMs) / 60_000 : 60;
  const effectivePerHour = overHourlyCap ? limits.perHour : requestsPerHour;
  const perDay = effectivePerHour * 24;
  return {
    requestsPerHour,
    hoursOfCoverage: perDay <= limits.perDay ? Infinity : limits.perDay / effectivePerHour,
    overHourlyCap,
    minutesPerHour
  };
}

/**
 * The fastest whole-second poll that makes `requests` last `hours` without
 * touching the hourly cap. Never faster than one second, the floor remote
 * providers accept.
 */
export function pollSecondsFor(requests: number, hours: number, limits: RequestLimits): number {
  const forDay = requests > 0 ? (hours * 3600) / requests : Infinity;
  const forHour = limits.perHour > 0 ? 3600 / limits.perHour : 0;
  return Math.max(1, Math.ceil(Math.max(forDay, forHour)));
}

/** Requests left in the quota day after `used`. */
export function requestsLeft(limits: RequestLimits, used: number): number {
  return Math.max(0, limits.perDay - used);
}

/**
 * A slower poll needs longer freshness windows, or the status flips to unknown
 * between polls. Returns the minimums that keep one missed poll from doing so.
 */
export function freshnessFor(pollIntervalMs: number): { maxSnapshotAgeMs: number; maxPositionAgeMs: number } {
  return {
    maxSnapshotAgeMs: Math.max(15_000, 3 * pollIntervalMs),
    maxPositionAgeMs: Math.max(15_000, Math.round(1.5 * pollIntervalMs))
  };
}
