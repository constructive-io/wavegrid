export type AircraftProvider =
  | { id: 'readsb'; path?: string; url?: string }
  | { id: 'adsb-lol' | 'adsb-fi' | 'opensky' };

export interface AircraftSite { lat: number; lon: number }

export interface AircraftLockoutConfig {
  enabled: boolean;
  site: AircraftSite;
  radiusNm: number;
  altitudeCeilingFt?: number;
  altitudeReference?: 'barometric' | 'geometric';
  pollIntervalMs: number;
  maxSnapshotAgeMs: number;
  maxPositionAgeMs: number;
  clearHoldMs: number;
  lookaheadSec?: number;
  providers: AircraftProvider[];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

export function isPosition(lat: unknown, lon: unknown): boolean {
  return inRange(lat, -90, 90) && inRange(lon, -180, 180);
}

function isLoopback(value: string): boolean {
  try {
    const u = new URL(value);
    return ['http:', 'https:'].includes(u.protocol) && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) &&
      !u.username && !u.password && !u.hash && !u.search;
  } catch {
    return false;
  }
}

export function validateAircraftLockout(value: unknown): AircraftLockoutConfig {
  const fail = (message: string): never => { throw new Error(`aircraftLockout: ${message}`); };
  if (!isRecord(value)) return fail('must be an object');
  const { enabled, site, providers, altitudeCeilingFt, altitudeReference, lookaheadSec } = value;
  if (typeof enabled !== 'boolean') return fail('enabled must be a boolean');
  if (!isRecord(site) || !isPosition(site.lat, site.lon)) return fail('site must have valid latitude and longitude');
  const number = (key: string, min: number, max: number) => {
    const n = value[key];
    return inRange(n, min, max) ? n : fail(`${key} must be between ${min} and ${max}`);
  };
  const radiusNm = number('radiusNm', 0.01, 200);
  const pollIntervalMs = number('pollIntervalMs', 250, 600_000);
  const maxSnapshotAgeMs = number('maxSnapshotAgeMs', 2 * pollIntervalMs, 600_000);
  const maxPositionAgeMs = number('maxPositionAgeMs', 1, 600_000);
  const clearHoldMs = number('clearHoldMs', 1, 600_000);
  if (altitudeReference !== undefined && altitudeReference !== 'barometric' && altitudeReference !== 'geometric') {
    return fail('altitudeReference must be barometric or geometric');
  }
  if (altitudeCeilingFt !== undefined && (!altitudeReference || !inRange(altitudeCeilingFt, -2_000, 100_000))) {
    return fail('altitudeCeilingFt requires an explicit altitudeReference and a valid ceiling');
  }
  if (lookaheadSec !== undefined && !inRange(lookaheadSec, 0, 120)) return fail('lookaheadSec must be between 0 and 120');
  if (!Array.isArray(providers) || providers.length > 4) return fail('configure up to 4 providers');
  const normalized: AircraftProvider[] = [];
  for (const p of providers) {
    if (!isRecord(p)) return fail('invalid provider');
    const { id, path, url } = p;
    if (normalized.some(entry => entry.id === id)) return fail('duplicate provider');
    if (id === 'readsb') {
      if (typeof path === 'string' && /^(?:\/[^/]|[A-Za-z]:[\\/])/.test(path) && url === undefined) normalized.push({ id, path });
      else if (typeof url === 'string' && isLoopback(url) && path === undefined) normalized.push({ id, url });
      else return fail('readsb needs exactly one absolute file path or loopback HTTP URL');
    } else if (id === 'adsb-lol' || id === 'adsb-fi' || id === 'opensky') {
      if (pollIntervalMs < 1000) return fail('remote providers require pollIntervalMs >= 1000');
      normalized.push({ id });
    } else return fail('unknown provider');
  }
  return {
    enabled, site: { lat: site.lat as number, lon: site.lon as number }, radiusNm,
    altitudeCeilingFt: typeof altitudeCeilingFt === 'number' ? altitudeCeilingFt : undefined,
    altitudeReference: altitudeReference === 'barometric' || altitudeReference === 'geometric' ? altitudeReference : undefined,
    pollIntervalMs, maxSnapshotAgeMs, maxPositionAgeMs,
    clearHoldMs, lookaheadSec: typeof lookaheadSec === 'number' ? lookaheadSec : undefined, providers: normalized
  };
}

export function aircraftLockoutRequired(value: unknown): boolean {
  return value !== undefined && (!isRecord(value) || value.enabled !== false);
}
