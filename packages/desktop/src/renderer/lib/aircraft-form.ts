// The Aircraft screen's form model: the stored policy as the strings and
// friendly units the fields bind to, and back again. Pure, so the round trip
// and its validation are unit-checkable.
import { type AircraftLockoutSettings, validateAircraftLockoutSettings } from '@wavegrid/aircraft-lockout/config';

const MILES_PER_NM = 1852 / 1609.344;

export const PROVIDER_IDS = ['readsb', 'adsb-lol', 'adsb-fi', 'opensky'] as const;
export type ProviderId = typeof PROVIDER_IDS[number];

export const PROVIDER_INFO: Record<ProviderId, { label: string; note: string }> = {
  readsb: { label: 'Local receiver (readsb)', note: 'An ADS-B receiver on the brain. No key, no quota.' },
  'adsb-lol': { label: 'adsb.lol', note: 'Needs an API key. The free key allows 1,000 requests a day.' },
  'adsb-fi': { label: 'adsb.fi', note: 'No key. Public access is for personal, non-commercial use.' },
  opensky: { label: 'OpenSky', note: 'Needs a client ID and secret, and a licence for live or commercial use.' }
};

export interface AircraftDraft {
  enabled: boolean;
  lat: string;
  lon: string;
  radiusMi: string;
  warningRadiusNm: string;
  altitudeCeilingFt: string;
  altitudeReference: '' | 'barometric' | 'geometric';
  pollSec: string;
  feedAgeSec: string;
  positionAgeSec: string;
  clearHoldSec: string;
  lookaheadSec: string;
  reminderSec: string;
  proximitySeverity: 'advisory' | 'warning';
  unknownSeverity: 'warning' | 'critical';
  acknowledgementRequired: boolean;
  falsePositiveReporting: boolean;
  autoOff: boolean;
  autoOn: boolean;
  liveAutomation: boolean;
  providers: ProviderId[];
  readsb: string;
}

/** Stored values are shown exactly; only a unit conversion is rounded for display. */
const text = (value: number | undefined) => value === undefined ? '' : String(value);
const seconds = (ms: number | undefined) => ms === undefined ? '' : String(Number((ms / 1000).toFixed(3)));
const miles = (nm: number) => String(Number((nm * MILES_PER_NM).toFixed(3)));

export function draftFrom(policy?: AircraftLockoutSettings): AircraftDraft {
  const readsb = policy?.providers?.find(p => p.id === 'readsb');
  return {
    enabled: !!policy && policy.enabled !== false,
    lat: text(policy?.site?.lat),
    lon: text(policy?.site?.lon),
    radiusMi: policy?.radiusNm === undefined ? '' : miles(policy.radiusNm),
    warningRadiusNm: text(policy?.warningRadiusNm),
    altitudeCeilingFt: text(policy?.altitudeCeilingFt),
    altitudeReference: policy?.altitudeReference ?? '',
    pollSec: seconds(policy?.pollIntervalMs),
    feedAgeSec: seconds(policy?.maxSnapshotAgeMs),
    positionAgeSec: seconds(policy?.maxPositionAgeMs),
    clearHoldSec: seconds(policy?.clearHoldMs),
    lookaheadSec: text(policy?.lookaheadSec),
    reminderSec: seconds(policy?.notificationIntervalMs),
    proximitySeverity: policy?.proximitySeverity ?? 'advisory',
    unknownSeverity: policy?.unknownSeverity ?? 'warning',
    acknowledgementRequired: policy?.acknowledgementRequired ?? true,
    falsePositiveReporting: policy?.falsePositiveReporting ?? true,
    autoOff: policy?.autoOff ?? false,
    autoOn: policy?.autoOn ?? false,
    liveAutomation: policy?.liveAutomation ?? false,
    providers: policy?.providers?.map(p => p.id) ?? ['adsb-fi'],
    readsb: (readsb && 'path' in readsb ? readsb.path : readsb && 'url' in readsb ? readsb.url : '') ?? ''
  };
}

/** Blank means "use the default"; anything else must be a number. */
const optional = (value: string, scale = 1) => value.trim() === '' ? undefined : Number(value) * scale;

/**
 * The policy a draft describes, validated exactly as the brain will validate
 * it. An unchanged radius keeps its stored nautical-mile value, so a save that
 * did not touch it cannot drift through the miles round trip.
 */
export function policyFrom(draft: AircraftDraft, saved?: AircraftLockoutSettings): { policy?: AircraftLockoutSettings; error?: string } {
  const radiusNm = saved?.radiusNm !== undefined && draft.radiusMi === miles(saved.radiusNm)
    ? saved.radiusNm : Number(draft.radiusMi) / MILES_PER_NM;
  const location = draft.readsb.trim();
  const raw = {
    enabled: draft.enabled,
    site: { lat: draft.lat.trim() === '' ? NaN : Number(draft.lat), lon: draft.lon.trim() === '' ? NaN : Number(draft.lon) },
    radiusNm: draft.radiusMi.trim() === '' ? NaN : radiusNm,
    warningRadiusNm: optional(draft.warningRadiusNm),
    altitudeCeilingFt: optional(draft.altitudeCeilingFt),
    altitudeReference: draft.altitudeReference || undefined,
    pollIntervalMs: optional(draft.pollSec, 1000),
    maxSnapshotAgeMs: optional(draft.feedAgeSec, 1000),
    maxPositionAgeMs: optional(draft.positionAgeSec, 1000),
    clearHoldMs: optional(draft.clearHoldSec, 1000),
    lookaheadSec: optional(draft.lookaheadSec),
    notificationIntervalMs: optional(draft.reminderSec, 1000),
    proximitySeverity: draft.proximitySeverity,
    unknownSeverity: draft.unknownSeverity,
    acknowledgementRequired: draft.acknowledgementRequired,
    falsePositiveReporting: draft.falsePositiveReporting,
    autoOff: draft.autoOff,
    autoOn: draft.autoOn,
    liveAutomation: draft.liveAutomation && draft.autoOff,
    providers: draft.providers.map(id => id !== 'readsb' ? { id }
      : /^https?:/i.test(location) ? { id, url: location } : { id, path: location })
  };
  try {
    return { policy: validateAircraftLockoutSettings(raw) };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid aircraft settings.';
    return { error: message.replace(/^aircraftLockout:\s*/, '') };
  }
}

/**
 * The draft with every optional setting put back to the product default. The
 * site, its protected radius, the on/off switch and the chosen feeds are the
 * installation's own facts, not preferences, so they are kept.
 */
export function withDefaults(draft: AircraftDraft): AircraftDraft {
  const blank = draftFrom();
  return {
    ...blank,
    enabled: draft.enabled, lat: draft.lat, lon: draft.lon, radiusMi: draft.radiusMi,
    providers: draft.providers, readsb: draft.readsb
  };
}

/** The value each optional field takes when it is left blank. */
export const FIELD_DEFAULTS = {
  warningRadiusNm: '1.5 × the protected radius',
  pollSec: '5 s',
  feedAgeSec: '15 s, or twice the poll if longer',
  positionAgeSec: '15 s',
  clearHoldSec: '10 s',
  lookaheadSec: '30 s',
  reminderSec: '30 s',
  altitudeCeilingFt: 'no ceiling'
};

/** Add or remove a provider, keeping the conventional order for a new one. */
export function toggleProvider(providers: ProviderId[], id: ProviderId, on: boolean): ProviderId[] {
  if (!on) return providers.filter(p => p !== id);
  if (providers.includes(id)) return providers;
  const index = providers.findIndex(p => PROVIDER_IDS.indexOf(p) > PROVIDER_IDS.indexOf(id));
  return index === -1 ? [...providers, id] : [...providers.slice(0, index), id, ...providers.slice(index)];
}

export function moveProvider(providers: ProviderId[], index: number, offset: number): ProviderId[] {
  const target = index + offset;
  if (target < 0 || target >= providers.length) return providers;
  const next = [...providers];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
