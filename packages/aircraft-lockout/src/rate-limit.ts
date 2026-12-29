/** Parse provider rate-limit headers and compute poll pacing / usage projections. */

export interface RateLimitInfo {
  limit?: number;
  remaining?: number;
  /** Epoch ms when the current quota window resets. */
  resetAtMs?: number;
  /** Absolute epoch ms from Retry-After, when present. */
  retryAtMs?: number;
}

const HEADER_NAMES = ['x-ratelimit-limit', 'x-ratelimit-remaining', 'x-ratelimit-reset', 'retry-after'] as const;

/** Collect the rate-limit related response headers we care about for logs and UI. */
export function rateLimitHeaders(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of HEADER_NAMES) {
    const value = headers.get(name)?.trim();
    if (value) out[name] = value;
  }
  return out;
}

/**
 * `x-ratelimit-limit` may be a plain number or Cloudflare-style
 * `500, 500;w=86400`. Prefer the windowed value when present.
 */
export function parseRateLimitLimit(raw: string | null | undefined): number | undefined {
  if (!raw?.trim()) return;
  const windowed = raw.match(/(\d+)\s*;\s*w=\d+/i);
  if (windowed) {
    const n = Number(windowed[1]);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }
  const first = raw.split(',')[0]?.trim();
  const n = Number(first);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function parseRateLimitRemaining(raw: string | null | undefined): number | undefined {
  if (!raw?.trim()) return;
  const n = Number(raw.trim().split(',')[0]?.trim());
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/**
 * `x-ratelimit-reset` is usually seconds until reset (adsb.lol) or an epoch
 * second/ms. Heuristic: values below 1e10 are treated as delays or epoch
 * seconds; larger values are epoch milliseconds.
 */
export function parseRateLimitReset(raw: string | null | undefined, nowMs: number): number | undefined {
  if (!raw?.trim()) return;
  const n = Number(raw.trim().split(',')[0]?.trim());
  if (!Number.isFinite(n) || n < 0) return;
  if (n > 10_000_000_000) return n; // epoch ms
  if (n > 1_000_000_000) return n * 1000; // epoch seconds
  return nowMs + n * 1000; // seconds until reset
}

export function parseRetryAfter(raw: string | null | undefined, nowMs: number): number | undefined {
  if (!raw?.trim()) return;
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) return nowMs + Number(trimmed) * 1000;
  const at = Date.parse(trimmed);
  return Number.isFinite(at) ? at : undefined;
}

export function parseRateLimitHeaders(headers: Headers, nowMs: number): RateLimitInfo {
  const limit = parseRateLimitLimit(headers.get('x-ratelimit-limit'));
  const remaining = parseRateLimitRemaining(headers.get('x-ratelimit-remaining'));
  const resetAtMs = parseRateLimitReset(headers.get('x-ratelimit-reset'), nowMs);
  const retryAtMs = parseRetryAfter(headers.get('Retry-After') ?? headers.get('retry-after'), nowMs);
  return {
    ...(limit !== undefined ? { limit } : {}),
    ...(remaining !== undefined ? { remaining } : {}),
    ...(resetAtMs !== undefined ? { resetAtMs } : {}),
    ...(retryAtMs !== undefined ? { retryAtMs } : {})
  };
}

export function isQuotaExhausted(info: RateLimitInfo, httpStatus?: number): boolean {
  return httpStatus === 429 || info.remaining === 0;
}

/** ±10% jitter; never above pollMs×1.1; never long enough to go stale. */
export function pollDelayMs(
  pollMs: number,
  maxSnapshotAgeMs: number,
  random: () => number = Math.random
): number {
  const factor = 1 + (random() * 0.2 - 0.1);
  const jittered = pollMs * factor;
  const capped = Math.min(jittered, pollMs * 1.1);
  // Leave a little room for the HTTP round-trip so the snapshot cannot age out.
  const staleCap = Math.max(pollMs * 0.5, maxSnapshotAgeMs - Math.min(5_000, pollMs));
  return Math.max(0, Math.min(capped, staleCap));
}

export interface PaceInput {
  remaining: number;
  reserveRequests: number;
  resetAtMs: number;
  nowMs: number;
  pollMs: number;
  maxPollMs: number;
  maxSnapshotAgeMs: number;
}

export interface PaceResult {
  /** Interval to use for the next poll (may equal pollMs when pacing is inactive). */
  pollMs: number;
  /** True when remaining budget cannot cover the window even at maxPollMs. */
  overBudget: boolean;
}

/**
 * In pace mode, stretch the interval so the usable remaining budget lasts until
 * reset, without exceeding maxPollMs or the stale-safe ceiling.
 */
export function pacedPollMs(input: PaceInput): PaceResult {
  const usable = Math.max(0, input.remaining - input.reserveRequests);
  const windowMs = Math.max(0, input.resetAtMs - input.nowMs);
  if (usable <= 0 || windowMs <= 0) {
    return { pollMs: input.pollMs, overBudget: usable <= 0 && windowMs > input.pollMs };
  }
  const needed = windowMs / usable;
  const staleCap = Math.max(input.pollMs, input.maxSnapshotAgeMs - Math.min(5_000, input.pollMs));
  const ceiling = Math.min(input.maxPollMs, staleCap);
  if (needed <= input.pollMs) return { pollMs: input.pollMs, overBudget: false };
  if (needed > ceiling) return { pollMs: input.pollMs, overBudget: true };
  return { pollMs: Math.min(ceiling, Math.max(input.pollMs, needed)), overBudget: false };
}

export interface UsageProjection {
  requestsPerDay: number;
  exhaustAtMs?: number;
  summary: string;
  overDailyLimit: boolean;
}

/** Plain-English projection of today's polling against a daily limit. */
export function projectUsage(pollMs: number, dailyLimit: number, used: number, nowMs: number, resetAtMs: number): UsageProjection {
  const requestsPerDay = pollMs > 0 ? (86_400_000 / pollMs) : Infinity;
  const remaining = Math.max(0, dailyLimit - used);
  const overDailyLimit = requestsPerDay > dailyLimit;
  const intervalLabel = pollMs >= 1000 && pollMs % 1000 === 0
    ? `${pollMs / 1000}s`
    : `${(pollMs / 1000).toFixed(1)}s`;
  const rateLabel = Number.isFinite(requestsPerDay)
    ? `~${Math.round(requestsPerDay).toLocaleString('en-US')}/day`
    : 'unknown rate';
  if (!overDailyLimit) {
    return {
      requestsPerDay,
      overDailyLimit: false,
      summary: `At ${intervalLabel} polling: ${rateLabel} — within your ${dailyLimit.toLocaleString('en-US')}/day limit`
    };
  }
  const msUntilEmpty = remaining <= 0 || pollMs <= 0 ? 0 : remaining * pollMs;
  const exhaustAtMs = remaining <= 0 ? nowMs : Math.min(resetAtMs, nowMs + msUntilEmpty);
  const local = new Date(exhaustAtMs).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return {
    requestsPerDay,
    exhaustAtMs,
    overDailyLimit: true,
    summary: remaining <= 0
      ? `At ${intervalLabel} polling: ${rateLabel} — over your ${dailyLimit.toLocaleString('en-US')}/day limit; exhausted`
      : `At ${intervalLabel} polling: ${rateLabel} — over your ${dailyLimit.toLocaleString('en-US')}/day limit; runs out around ${local}`
  };
}

export function reserveForLimit(dailyLimit: number, reserveRequests?: number): number {
  if (reserveRequests !== undefined) return Math.max(0, reserveRequests);
  return Math.max(1, Math.ceil(dailyLimit * 0.05));
}

export function lowBudget(remaining: number | undefined, limit: number | undefined): boolean {
  if (remaining === undefined || limit === undefined || limit <= 0) return false;
  return remaining / limit < 0.15;
}

/**
 * Next boundary of the fixed 24h quota bucket aligned to the Unix epoch
 * (multiples of 86_400_000 ms). Prefer `x-ratelimit-reset` / `Retry-After` from
 * the provider when present — this is only a fallback when headers are absent.
 */
export function nextEpochDayBoundaryMs(nowMs: number): number {
  const day = Math.floor(nowMs / 86_400_000);
  return (day + 1) * 86_400_000;
}

/** @deprecated Use nextEpochDayBoundaryMs — quota windows follow the provider, not local midnight. */
export const nextUtcMidnightMs = nextEpochDayBoundaryMs;

/** Stable key for the current epoch-aligned 24h bucket (also the UTC calendar date). */
export function utcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/** Known adsb.lol sponsor daily caps (requests / epoch day). Free/feeder keys are non-commercial. */
export const ADSB_LOL_SPONSOR_LIMITS = {
  tower: 7_200,
  approach: 18_000
} as const;
