// How much notice the monitor can give, worked out from the numbers on the
// Aircraft screen. The brain only sees the sky once per poll, so the gap
// between polls is distance an aircraft covers unseen. Pure and unit-checked.

export interface TimingInput {
  /** Protected radius, nautical miles. */
  protectedNm: number;
  /** Warning radius, nautical miles; omitted when warning-zone alerts are off. */
  warningNm?: number;
  pollSec: number;
  /** Seconds the brain projects each aircraft forward along its heading. */
  lookaheadSec: number;
  /** Ground speed of the aircraft being considered, knots. */
  speedKt: number;
}

export interface Timing {
  /** Distance covered between two polls. */
  nmPerPoll: number;
  /**
   * Distance from the site at which a directly inbound aircraft first raises
   * an alert: inside the warning ring, or projected inside the protected ring.
   */
  alertAtNm: number;
  /**
   * Worst-case seconds between the first alert and the aircraft reaching the
   * protected ring: it was just outside `alertAtNm` at one poll and is only
   * seen again a whole poll later. Zero or less means it can be inside the
   * protected ring before any alert.
   */
  worstNoticeSec: number;
}

export function timing({ protectedNm, warningNm, pollSec, lookaheadSec, speedKt }: TimingInput): Timing {
  const nmPerSec = speedKt / 3600;
  const alertAtNm = Math.max(warningNm ?? protectedNm, protectedNm + nmPerSec * lookaheadSec);
  return {
    nmPerPoll: nmPerSec * pollSec,
    alertAtNm,
    worstNoticeSec: (alertAtNm - protectedNm) / nmPerSec - pollSec
  };
}

/**
 * The smallest warning radius that still gives `noticeSec` of worst-case
 * notice at this speed and poll rate, rounded up to a tenth of a mile.
 */
export function warningRadiusFor(input: Omit<TimingInput, 'warningNm'>, noticeSec: number): number {
  const needed = input.protectedNm + (input.speedKt / 3600) * (noticeSec + input.pollSec);
  return Math.ceil(needed * 10 - 1e-9) / 10;
}

/** Aircraft worth planning for near a city site, slowest first. */
export const PLANNING_SPEEDS = [
  { label: 'Helicopter', speedKt: 100 },
  { label: 'Light aircraft', speedKt: 140 },
  { label: 'Jet on approach', speedKt: 250 }
];
