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
}

export type LockoutReason = 'disabled' | 'feed-unavailable' | 'aircraft-nearby' | 'holding' | 'clear' | 'manual';
type ProviderId = AircraftProvider['id'];
export type ProviderHealth = 'starting' | 'healthy' | 'stale' | 'unavailable' | 'missing-credentials';
export interface LockoutStatus {
  reason: LockoutReason;
  inhibited: boolean;
  source?: ProviderId;
  lastSnapshotAtMs?: number;
  providers?: { id: ProviderId; health: ProviderHealth }[];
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
  const age = now - track.positionAtMs;
  if (age < 0 || age > cfg.maxPositionAgeMs) return false;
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
  const limit = track.groundSpeedKt * (cfg.lookaheadSec + age / 1000) / 3600;
  return along > 0 && distanceNm(cfg.site, project(track, Math.min(along, limit), course)) <= cfg.radiusNm;
}

export class AircraftLockout {
  private readonly snapshots = new Map<ProviderId, AircraftSnapshot | null>();
  private readonly latest = new Map<ProviderId, number>();
  private readonly missingCredentials = new Set<ProviderId>();
  private activeSource?: ProviderId;
  private clearSince?: number;
  private manual = false;

  constructor(private readonly config: AircraftLockoutConfig, private readonly clock: () => number = Date.now) {}

  markMissingCredentials(id: ProviderId): void {
    this.missingCredentials.add(id);
  }

  update(id: ProviderId, snapshot: AircraftSnapshot | null): LockoutStatus {
    this.status();
    if (snapshot && snapshot.generatedAtMs <= this.clock()) {
      if (snapshot.generatedAtMs > (this.latest.get(id) ?? -Infinity)) {
        this.snapshots.set(id, snapshot);
        this.latest.set(id, snapshot.generatedAtMs);
      }
    } else {
      this.snapshots.set(id, null);
    }
    return this.status();
  }

  setManual(inhibited: boolean): LockoutStatus {
    this.manual = inhibited;
    this.clearSince = undefined;
    return this.status();
  }

  status(): LockoutStatus {
    if (!this.config.enabled) return { reason: 'disabled', inhibited: false };
    const now = this.clock();
    const providers = this.config.providers.map(({ id }) => {
      const sample = this.snapshots.get(id);
      const health: ProviderHealth = this.missingCredentials.has(id) ? 'missing-credentials'
        : sample === undefined ? 'starting'
          : sample === null ? 'unavailable'
            : now < sample.generatedAtMs || now - sample.generatedAtMs >= this.config.maxSnapshotAgeMs ||
              sample.tracks.some(t => now - t.positionAtMs > this.config.maxPositionAgeMs && distanceNm(t, this.config.site) <= this.config.radiusNm)
              ? 'stale' : 'healthy';
      return { id, health };
    });
    const source = providers.find(p => p.health === 'healthy')?.id;
    const snapshot = source && this.snapshots.get(source);
    const metadata = { source, lastSnapshotAtMs: snapshot?.generatedAtMs, providers };
    if (source !== this.activeSource) {
      this.activeSource = source;
      this.clearSince = undefined;
    }
    const lock = (reason: LockoutReason): LockoutStatus => {
      this.clearSince = undefined;
      return { ...metadata, reason, inhibited: true };
    };
    if (this.manual) return lock('manual');
    if (!snapshot) return lock('feed-unavailable');
    if (providers.some(({ id, health }) => {
      const sample = this.snapshots.get(id);
      return (health === 'healthy' || health === 'stale') && sample && now >= sample.generatedAtMs &&
        now - sample.generatedAtMs < this.config.maxSnapshotAgeMs &&
        sample.tracks.some(t => threatens(t, this.config, now));
    })) {
      return lock('aircraft-nearby');
    }
    this.clearSince ??= now;
    // Never complete a hold solely by repeatedly reading one snapshot.
    const clear = snapshot.generatedAtMs >= this.clearSince + this.config.clearHoldMs;
    return { ...metadata, reason: clear ? 'clear' : 'holding', inhibited: !clear };
  }
}
