import type { AircraftLockoutConfig, AircraftProvider, AircraftSite } from './config';

export interface AircraftTrack extends AircraftSite {
  id: string;
  positionAtMs: number;
  barometricFt?: number;
  geometricFt?: number;
  groundSpeedKt?: number;
  trackDeg?: number;
}

export interface AircraftSnapshot {
  generatedAtMs: number;
  tracks: AircraftTrack[];
  incomplete?: boolean;
}

export type LockoutReason = 'disabled' | 'monitoring-paused' | 'feed-unavailable' | 'aircraft-nearby' | 'holding' | 'clear' | 'manual';
export type AirspaceStatus = 'DISABLED' | 'UNKNOWN' | 'AIRCRAFT_DETECTED' | 'POTENTIAL_HAZARD' | 'AIRCRAFT_DEPARTED' | 'CLEAR';
type ProviderId = AircraftProvider['id'];
export type ProviderHealth =
  | 'starting'
  | 'healthy'
  | 'stale'
  | 'unavailable'
  | 'missing-credentials'
  | 'rate-limited'
  | 'quota-exhausted'
  | 'paused';
export interface ProviderStatus {
  id: ProviderId;
  health: ProviderHealth;
  /** When health is rate-limited or quota-exhausted, when polling may resume. */
  untilMs?: number;
}
export interface LockoutStatus {
  reason: LockoutReason;
  inhibited: boolean;
  airspace?: AirspaceStatus;
  insideProtectedRadius?: boolean;
  missingTrackIds?: string[];
  source?: ProviderId;
  lastSnapshotAtMs?: number;
  providers?: ProviderStatus[];
}

const RAD = Math.PI / 180;
const EARTH_NM = 3440.065;

export function distanceNm(a: AircraftSite, b: AircraftSite): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_NM * Math.asin(Math.sqrt(Math.min(1, h)));
}

function project(track: AircraftTrack, distance: number, bearing: number): AircraftSite {
  const lat = track.lat * RAD;
  const lon = track.lon * RAD;
  const d = distance / EARTH_NM;
  const nextLat = Math.asin(Math.sin(lat) * Math.cos(d) + Math.cos(lat) * Math.sin(d) * Math.cos(bearing));
  const nextLon = lon + Math.atan2(Math.sin(bearing) * Math.sin(d) * Math.cos(lat), Math.cos(d) - Math.sin(lat) * Math.sin(nextLat));
  return { lat: nextLat / RAD, lon: nextLon / RAD };
}

function threatens(track: AircraftTrack, cfg: AircraftLockoutConfig, now: number): boolean {
  const skew = cfg.maxFutureSkewMs;
  const age = now - track.positionAtMs;
  // Reject far-future positions; allow bounded clock skew so NTP jitter is not a hazard miss.
  if (age < -skew || age > cfg.maxPositionAgeMs) return false;
  const alt = cfg.altitudeReference === 'geometric' ? track.geometricFt : track.barometricFt;
  if (alt !== undefined && cfg.altitudeCeilingFt !== undefined && alt > cfg.altitudeCeilingFt) return false;
  if (distanceNm(cfg.site, track) <= cfg.radiusNm) return true;
  if (!cfg.lookaheadSec || !track.groundSpeedKt || track.trackDeg === undefined) return false;

  const d = distanceNm(track, cfg.site) / EARTH_NM;
  const a = track.lat * RAD;
  const b = cfg.site.lat * RAD;
  const deltaLon = (cfg.site.lon - track.lon) * RAD;
  const bearing = Math.atan2(Math.sin(deltaLon) * Math.cos(b),
    Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(deltaLon));
  const course = track.trackDeg * RAD;
  const along = Math.atan2(Math.sin(d) * Math.cos(bearing - course), Math.cos(d)) * EARTH_NM;
  const limit = track.groundSpeedKt * (cfg.lookaheadSec + Math.max(0, age) / 1000) / 3600;
  return along > 0 && distanceNm(cfg.site, project(track, Math.min(along, limit), course)) <= cfg.radiusNm;
}

export class AircraftLockout {
  private readonly snapshots = new Map<ProviderId, AircraftSnapshot | null>();
  private readonly latest = new Map<ProviderId, number>();
  private readonly missingCredentials = new Set<ProviderId>();
  private activeSource?: ProviderId;
  private clearSince?: number;
  private hazardousTracks = new Set<string>();
  private minLockoutUntil = -Infinity;
  private manual = false;
  private readonly observed = new Map<string, number>();
  private departureAt?: number;
  /** First local time each vanished track was missing during the current recovery window. */
  private readonly vanishedSince = new Map<string, number>();
  /** Consecutive fresh healthy hazard-free primary polls while tracks remain missing. */
  private vanishedHealthyPolls = 0;

  constructor(private readonly config: AircraftLockoutConfig, private readonly clock: () => number = Date.now) {}

  markMissingCredentials(id: ProviderId): void {
    this.missingCredentials.add(id);
  }

  resetFeedObservations(): void {
    this.snapshots.clear();
    this.missingCredentials.clear();
    this.activeSource = undefined;
    this.clearSince = undefined;
    this.departureAt = undefined;
    this.vanishedSince.clear();
    this.vanishedHealthyPolls = 0;
  }

  update(id: ProviderId, snapshot: AircraftSnapshot | null): LockoutStatus {
    this.status();
    const skew = this.config.maxFutureSkewMs;
    // Accept snapshots slightly ahead of the local clock (NTP/jitter); reject far-future ones.
    if (snapshot && snapshot.generatedAtMs <= this.clock() + skew) {
      if (snapshot.generatedAtMs > (this.latest.get(id) ?? -Infinity)) {
        this.snapshots.set(id, snapshot);
        this.latest.set(id, snapshot.generatedAtMs);
        return this.assess(id);
      }
    } else {
      this.snapshots.set(id, null);
      // Any feed failure or far-future rejection restarts vanished-track recovery.
      this.vanishedHealthyPolls = 0;
      this.vanishedSince.clear();
    }
    return this.status();
  }

  setManual(inhibited: boolean): LockoutStatus {
    this.manual = inhibited;
    this.clearSince = undefined;
    return this.status();
  }

  status(): LockoutStatus {
    return this.assess();
  }

  private assess(updatedSource?: ProviderId): LockoutStatus {
    if (!this.config.enabled) return { reason: 'disabled', inhibited: false, airspace: 'DISABLED' };
    const now = this.clock();
    const skew = this.config.maxFutureSkewMs;
    const providers = this.config.providers.map(({ id }) => {
      const sample = this.snapshots.get(id);
      const health: ProviderHealth = this.missingCredentials.has(id) ? 'missing-credentials'
        : sample === undefined ? 'starting'
          : sample === null ? 'unavailable'
            : sample.incomplete || now + skew < sample.generatedAtMs || now - sample.generatedAtMs >= this.config.maxSnapshotAgeMs ||
              sample.tracks.some(t => t.positionAtMs > now + skew || (
                now - t.positionAtMs > this.config.maxPositionAgeMs && distanceNm(t, this.config.site) <= this.config.warningRadiusNm))
              ? 'stale' : 'healthy';
      return { id, health };
    });
    const source = providers.find(p => p.health === 'healthy')?.id;
    const snapshot = source && this.snapshots.get(source);
    const metadata = { source, lastSnapshotAtMs: snapshot?.generatedAtMs, providers };
    let insideProtectedRadius = false;
    if (source !== this.activeSource) {
      this.activeSource = source;
      this.clearSince = undefined;
    }
    const lock = (reason: LockoutReason, airspace: AirspaceStatus, missingTrackIds?: string[]): LockoutStatus => {
      this.clearSince = undefined;
      return { ...metadata, reason, inhibited: true, airspace, missingTrackIds, insideProtectedRadius };
    };
    const tracks = new Map<string, AircraftTrack>();
    const relevant = new Set<string>();
    const hazardous = new Set<string>();
    for (const { id, health } of providers) {
      const sample = this.snapshots.get(id);
      if ((health !== 'healthy' && health !== 'stale') || !sample || now + skew < sample.generatedAtMs ||
        now - sample.generatedAtMs >= this.config.maxSnapshotAgeMs) continue;
      for (const t of sample.tracks) {
        if (t.positionAtMs > now + skew || now - t.positionAtMs > this.config.maxPositionAgeMs) continue;
        const threat = threatens(t, this.config, now);
        const distance = distanceNm(t, this.config.site);
        if (distance <= this.config.radiusNm) insideProtectedRadius = true;
        if (threat) hazardous.add(t.id);
        if (threat || distance <= this.config.warningRadiusNm) {
          relevant.add(t.id);
          this.observed.set(t.id, Math.max(this.observed.get(t.id) ?? 0, t.positionAtMs));
        }
        if (id === updatedSource && health === 'healthy' && t.positionAtMs > (tracks.get(t.id)?.positionAtMs ?? -Infinity)) tracks.set(t.id, t);
      }
    }
    if (snapshot) for (const [id, lastSeen] of this.observed) {
      const outward = tracks.get(id);
      if (!relevant.has(id) && outward && outward.positionAtMs > lastSeen) {
        this.observed.delete(id);
        this.departureAt = snapshot.generatedAtMs;
      }
    }
    let missing = [...this.observed.keys()].filter(id => !relevant.has(id)).sort();
    if (this.config.minLockoutMs > 0 && [...hazardous].some(id => !this.hazardousTracks.has(id))) {
      this.minLockoutUntil = Math.max(this.minLockoutUntil, now + this.config.minLockoutMs);
    }
    this.hazardousTracks = hazardous;
    const hazard = hazardous.size > 0;

    // Vanished-track retirement: advance only on a fresh healthy hazard-free primary poll.
    // Hazards and unhealthy observations reset the recovery window; secondary-only updates
    // neither advance nor reset (null/far-future feed failures also reset in update()).
    if (updatedSource) {
      const updatedHealthy = providers.find(p => p.id === updatedSource)?.health === 'healthy';
      const primaryPoll = updatedHealthy && source === updatedSource && !!snapshot;
      if (hazard || !updatedHealthy) {
        this.vanishedHealthyPolls = 0;
        this.vanishedSince.clear();
      } else if (primaryPoll && missing.length) {
        for (const id of missing) {
          if (!this.vanishedSince.has(id)) this.vanishedSince.set(id, now);
        }
        for (const id of [...this.vanishedSince.keys()]) {
          if (!missing.includes(id)) this.vanishedSince.delete(id);
        }
        this.vanishedHealthyPolls += 1;
        for (const [id, since] of this.vanishedSince) {
          if (now - since >= this.config.vanishedTrackMs
            && this.vanishedHealthyPolls >= this.config.vanishedTrackHealthyPolls) {
            this.observed.delete(id);
            this.vanishedSince.delete(id);
          }
        }
        missing = [...this.observed.keys()].filter(id => !relevant.has(id)).sort();
        if (!missing.length) {
          this.vanishedHealthyPolls = 0;
          this.vanishedSince.clear();
        }
      } else if (primaryPoll) {
        this.vanishedHealthyPolls = 0;
        this.vanishedSince.clear();
      }
    }

    if (this.manual) return lock('manual', hazard ? 'POTENTIAL_HAZARD' : 'UNKNOWN');
    if (hazard) return lock('aircraft-nearby', 'POTENTIAL_HAZARD');
    if (!snapshot || missing.length) return lock('feed-unavailable', 'UNKNOWN', missing);
    this.clearSince ??= now;
    // Never complete a hold solely by repeatedly reading one snapshot.
    const clearAfter = this.config.clearHoldMs === 0 ? -Infinity : this.clearSince + this.config.clearHoldMs;
    const clear = snapshot.generatedAtMs >= Math.max(clearAfter, this.minLockoutUntil);
    const airspace = relevant.size ? 'AIRCRAFT_DETECTED'
      : this.departureAt === snapshot.generatedAtMs ? 'AIRCRAFT_DEPARTED' : clear ? 'CLEAR' : 'UNKNOWN';
    return { ...metadata, reason: clear ? 'clear' : 'holding', inhibited: !clear, airspace, insideProtectedRadius };
  }
}
