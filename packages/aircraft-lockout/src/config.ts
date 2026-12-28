export type AircraftProvider =
  | { id: 'readsb'; path?: string; url?: string }
  | { id: 'adsb-lol' | 'adsb-fi' | 'opensky' };

export interface AircraftSite { lat: number; lon: number }

export type AircraftMode = 'WARNING_ONLY' | 'AUTO_OFF_MANUAL_ON' | 'AUTO_OFF_AUTO_ON';

export interface AircraftWarningFlash {
  enabled: boolean;
  color: string;
  periodMs: number;
  opacity: number;
  count: number;
}

export interface AircraftLockoutConfig {
  enabled: boolean;
  autoOff: boolean;
  autoOn: boolean;
  /** Apply `autoOff`/`autoOn` to live output. Off: they only drive replays. */
  liveAutomation: boolean;
  site: AircraftSite;
  radiusNm: number;
  warningRadiusNm: number;
  altitudeCeilingFt?: number;
  altitudeReference?: 'barometric' | 'geometric';
  pollIntervalMs: number;
  maxSnapshotAgeMs: number;
  maxPositionAgeMs: number;
  clearHoldMs: number;
  minLockoutMs: number;
  resumeRampMs: number;
  /**
   * Retire a vanished nearby track after this many ms of consecutive healthy,
   * hazard-free snapshots (default 150 s). Still subject to `clearHoldMs`.
   */
  vanishedTrackMs: number;
  /** Consecutive healthy hazard-free polls required before vanished-track retirement. */
  vanishedTrackHealthyPolls: number;
  /**
   * Accept provider timestamps up to this many ms ahead of the local clock
   * (default 2000) so millisecond NTP/clock jitter does not invalidate feeds.
   */
  maxFutureSkewMs: number;
  warningFlash?: AircraftWarningFlash;
  lookaheadSec: number;
  notificationIntervalMs: number;
  proximitySeverity: 'none' | 'advisory' | 'warning';
  unknownSeverity: 'warning' | 'critical';
  acknowledgementRequired: boolean;
  falsePositiveReporting: boolean;
  providers: AircraftProvider[];
}

export type AircraftLockoutSettings = Pick<AircraftLockoutConfig, 'site' | 'radiusNm'> &
  Partial<Omit<AircraftLockoutConfig, 'warningFlash'>> & { warningFlash?: Partial<AircraftWarningFlash> };
export type AircraftBasics = Pick<AircraftLockoutConfig, 'enabled' | 'site' | 'radiusNm'>;

export const MIN_PROTECTED_RADIUS_NM = 0.01;

export function updateAircraftBasics(previous: AircraftLockoutSettings | undefined, basics: unknown): AircraftLockoutSettings {
  if (!isRecord(basics) || typeof basics.enabled !== 'boolean' || basics.radiusNm === undefined) {
    throw new Error('aircraftLockout: specify monitoring, site and protected radius');
  }
  const { enabled, site, radiusNm } = validateAircraftLockout({ ...previous, enabled: basics.enabled, site: basics.site, radiusNm: basics.radiusNm });
  return { ...previous, enabled, site, radiusNm };
}

export function aircraftMode({ autoOff, autoOn }: Pick<AircraftLockoutConfig, 'autoOff' | 'autoOn'>): AircraftMode {
  return !autoOff ? 'WARNING_ONLY' : autoOn ? 'AUTO_OFF_AUTO_ON' : 'AUTO_OFF_MANUAL_ON';
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

export function validateWarningFlash(value: unknown): AircraftWarningFlash {
  if (!isRecord(value)) throw new Error('aircraftLockout: warningFlash must be an object');
  const { enabled = true, color = '#fbbf24', periodMs = 1600, opacity = 0.35, count = 2 } = value;
  if (typeof enabled !== 'boolean' || typeof color !== 'string' || !/^#[\da-f]{6}$/i.test(color) ||
      !inRange(periodMs, 1000, 5000) || !inRange(opacity, 0.05, 0.5) ||
      !inRange(count, 1, 3) || !Number.isInteger(count)) {
    throw new Error('aircraftLockout: warningFlash needs a boolean enabled, hex color, periodMs (1000–5000), opacity (0.05–0.5) and count (1–3)');
  }
  return { enabled, color, periodMs, opacity, count };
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
  const { site, altitudeCeilingFt, altitudeReference } = value;
  const providers = value.providers === undefined ? [{ id: 'adsb-fi' }] : value.providers;
  if (!isRecord(site) || !isPosition(site.lat, site.lon)) return fail('site must have valid latitude and longitude');
  const boolean = (key: string, fallback: boolean) => {
    const b = value[key];
    return b === undefined ? fallback : typeof b === 'boolean' ? b : fail(`${key} must be a boolean`);
  };
  const enabled = boolean('enabled', true);
  const autoOff = boolean('autoOff', false);
  const autoOn = boolean('autoOn', false);
  if (autoOn && !autoOff) return fail('autoOn requires autoOff');
  const liveAutomation = boolean('liveAutomation', false);
  if (liveAutomation && !autoOff) return fail('liveAutomation requires autoOff');
  const number = (key: string, min: number, max: number, fallback?: number) => {
    const n = value[key] === undefined ? fallback : value[key];
    return inRange(n, min, max) ? n : fail(`${key} must be between ${min} and ${max}`);
  };
  const radiusNm = number('radiusNm', MIN_PROTECTED_RADIUS_NM, 200);
  const warningRadiusNm = number('warningRadiusNm', radiusNm, 200, Math.min(200, radiusNm * 1.5));
  const pollIntervalMs = number('pollIntervalMs', 250, 300_000, 5_000);
  const maxSnapshotAgeMs = number('maxSnapshotAgeMs', 2 * pollIntervalMs, 600_000, Math.max(15_000, 2 * pollIntervalMs));
  const maxPositionAgeMs = number('maxPositionAgeMs', 1, 600_000, 15_000);
  const clearHoldMs = number('clearHoldMs', 0, 600_000, 10_000);
  const minLockoutMs = number('minLockoutMs', 0, 600_000, 0);
  const resumeRampMs = number('resumeRampMs', 0, 600_000, 0);
  const vanishedTrackMs = number('vanishedTrackMs', 30_000, 600_000, 150_000);
  const vanishedTrackHealthyPolls = number('vanishedTrackHealthyPolls', 1, 10, 3);
  if (!Number.isInteger(vanishedTrackHealthyPolls)) return fail('vanishedTrackHealthyPolls must be an integer');
  const maxFutureSkewMs = number('maxFutureSkewMs', 0, 5_000, 2_000);
  const warningFlash = value.warningFlash === undefined ? undefined : validateWarningFlash(value.warningFlash);
  const lookaheadSec = number('lookaheadSec', 0, 120, 30);
  const notificationIntervalMs = number('notificationIntervalMs', 5_000, 300_000, 30_000);
  const proximitySeverity = value.proximitySeverity === undefined ? 'advisory' : value.proximitySeverity;
  const unknownSeverity = value.unknownSeverity === undefined ? 'warning' : value.unknownSeverity;
  if (proximitySeverity !== 'none' && proximitySeverity !== 'advisory' && proximitySeverity !== 'warning') {
    return fail('proximitySeverity must be none, advisory or warning');
  }
  if (unknownSeverity !== 'warning' && unknownSeverity !== 'critical') return fail('unknownSeverity must be warning or critical');
  const acknowledgementRequired = boolean('acknowledgementRequired', true);
  const falsePositiveReporting = boolean('falsePositiveReporting', true);
  if (altitudeReference !== undefined && altitudeReference !== 'barometric' && altitudeReference !== 'geometric') {
    return fail('altitudeReference must be barometric or geometric');
  }
  if (altitudeCeilingFt !== undefined && (!altitudeReference || !inRange(altitudeCeilingFt, -2_000, 100_000))) {
    return fail('altitudeCeilingFt requires an explicit altitudeReference and a valid ceiling');
  }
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
    enabled, autoOff, autoOn, liveAutomation, site: { lat: site.lat as number, lon: site.lon as number }, radiusNm, warningRadiusNm,
    altitudeCeilingFt: typeof altitudeCeilingFt === 'number' ? altitudeCeilingFt : undefined,
    altitudeReference: altitudeReference === 'barometric' || altitudeReference === 'geometric' ? altitudeReference : undefined,
    pollIntervalMs, maxSnapshotAgeMs, maxPositionAgeMs,
    clearHoldMs, minLockoutMs, resumeRampMs, vanishedTrackMs, vanishedTrackHealthyPolls, maxFutureSkewMs,
    warningFlash, lookaheadSec, notificationIntervalMs, proximitySeverity, unknownSeverity,
    acknowledgementRequired, falsePositiveReporting,
    providers: normalized
  };
}

export function aircraftLockoutRequired(value: unknown): boolean {
  return value !== undefined && (!isRecord(value) || value.enabled !== false);
}

export function validateAircraftLockoutSettings(value: unknown): AircraftLockoutSettings {
  const settings: AircraftLockoutSettings = validateAircraftLockout(value);
  if (isRecord(value) && value.warningRadiusNm === undefined) delete settings.warningRadiusNm;
  return settings;
}
