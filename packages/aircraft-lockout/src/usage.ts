import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { RateLimitInfo } from './rate-limit';
import { nextEpochDayBoundaryMs, utcDayKey } from './rate-limit';

export interface ProviderUsageRecord {
  requests: number;
  limit?: number;
  remaining?: number;
  resetAtMs?: number;
  fromHeaders?: boolean;
}

export interface AircraftUsageState {
  dayUtc: string;
  providers: Record<string, ProviderUsageRecord>;
}

export interface AircraftUsageStore {
  read(nowMs: number): AircraftUsageState;
  recordRequest(providerId: string, nowMs: number, rateLimit?: RateLimitInfo): AircraftUsageState;
  snapshot(providerId: string, nowMs: number): ProviderUsageRecord;
}

const EMPTY: AircraftUsageState = { dayUtc: '', providers: {} };

function normalize(state: AircraftUsageState | null | undefined, nowMs: number): AircraftUsageState {
  const day = utcDayKey(nowMs);
  if (!state || state.dayUtc !== day || typeof state.providers !== 'object' || !state.providers) {
    return { dayUtc: day, providers: {} };
  }
  return state;
}

function writeAtomic(file: string, data: string): void {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, data, { mode: 0o600 });
  renameSync(tmp, file);
}

/** Persist per-provider request counts per UTC day under a project state directory. */
export function createFileUsageStore(stateDir: string): AircraftUsageStore {
  const file = join(stateDir, 'aircraft-usage.json');
  const load = (nowMs: number): AircraftUsageState => {
    try {
      return normalize(JSON.parse(readFileSync(file, 'utf8')) as AircraftUsageState, nowMs);
    } catch {
      return normalize(EMPTY, nowMs);
    }
  };
  const save = (state: AircraftUsageState) => {
    try { writeAtomic(file, JSON.stringify(state)); } catch { /* best-effort; polling continues */ }
  };
  return {
    read: load,
    recordRequest(providerId, nowMs, rateLimit) {
      const state = load(nowMs);
      const prior = state.providers[providerId] ?? { requests: 0 };
      const next: ProviderUsageRecord = {
        requests: prior.requests + 1,
        ...(rateLimit?.limit !== undefined ? { limit: rateLimit.limit, fromHeaders: true }
          : prior.limit !== undefined ? { limit: prior.limit, fromHeaders: prior.fromHeaders } : {}),
        ...(rateLimit?.remaining !== undefined ? { remaining: rateLimit.remaining, fromHeaders: true }
          : prior.remaining !== undefined && rateLimit?.limit === undefined
            ? { remaining: Math.max(0, prior.remaining - 1), fromHeaders: prior.fromHeaders } : {}),
        resetAtMs: rateLimit?.resetAtMs ?? prior.resetAtMs ?? nextEpochDayBoundaryMs(nowMs)
      };
      if (rateLimit?.remaining === undefined && next.limit !== undefined && next.remaining === undefined) {
        next.remaining = Math.max(0, next.limit - next.requests);
      }
      // Configured dailyRequestLimit (passed as info.limit by the caller) may cap below the header.
      state.providers[providerId] = next;
      save(state);
      return state;
    },
    snapshot(providerId, nowMs) {
      const state = load(nowMs);
      return state.providers[providerId] ?? { requests: 0, resetAtMs: nextEpochDayBoundaryMs(nowMs) };
    }
  };
}

/** In-memory usage store for unit tests. */
export function createMemoryUsageStore(initial?: AircraftUsageState): AircraftUsageStore {
  let state = initial ?? { dayUtc: '', providers: {} };
  return {
    read(nowMs) {
      state = normalize(state, nowMs);
      return state;
    },
    recordRequest(providerId, nowMs, rateLimit) {
      state = normalize(state, nowMs);
      const prior = state.providers[providerId] ?? { requests: 0 };
      const next: ProviderUsageRecord = {
        requests: prior.requests + 1,
        ...(rateLimit?.limit !== undefined ? { limit: rateLimit.limit, fromHeaders: true }
          : prior.limit !== undefined ? { limit: prior.limit, fromHeaders: prior.fromHeaders } : {}),
        ...(rateLimit?.remaining !== undefined ? { remaining: rateLimit.remaining, fromHeaders: true }
          : prior.remaining !== undefined
            ? { remaining: Math.max(0, prior.remaining - 1), fromHeaders: prior.fromHeaders } : {}),
        resetAtMs: rateLimit?.resetAtMs ?? prior.resetAtMs ?? nextEpochDayBoundaryMs(nowMs)
      };
      if (rateLimit?.remaining === undefined && next.limit !== undefined && next.remaining === undefined) {
        next.remaining = Math.max(0, next.limit - next.requests);
      }
      state.providers[providerId] = next;
      return state;
    },
    snapshot(providerId, nowMs) {
      state = normalize(state, nowMs);
      return state.providers[providerId] ?? { requests: 0, resetAtMs: nextEpochDayBoundaryMs(nowMs) };
    }
  };
}
