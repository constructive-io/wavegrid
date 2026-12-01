import type { AircraftTrack, LockoutStatus } from '@wavegrid/aircraft-lockout';

export const YARDS_PER_NM = 1852 / 0.9144;
export interface RadarConfig {
  lat: number;
  lon: number;
  radiusYards: number;
  searchRadiusNm: number;
  pollSeconds: number;
  holdMinutes: number;
  release: 'after-hold' | 'on-exit';
}
// Civic Center Plaza, immediately east of SF City Hall (not the BART station).
export const DEFAULT_CONFIG: RadarConfig = {
  lat: 37.7795,
  lon: -122.4176,
  radiusYards: 100,
  searchRadiusNm: 25,
  pollSeconds: 30,
  holdMinutes: 10,
  release: 'after-hold'
};
export type Scenario = 'clear' | 'inside' | 'outage';
export interface RadarTrack extends AircraftTrack {
  distanceYards: number;
  inZone: boolean;
  stale: boolean;
}
export interface RadarState {
  mode: 'demo' | 'live';
  scenario: Scenario;
  config: RadarConfig;
  keyConfigured: boolean;
  liveAllowed: boolean;
  status: LockoutStatus;
  tracks: RadarTrack[];
  snapshotAtMs?: number;
  nextPollAtMs?: number;
  holdRemainingMs: number;
  liveRequests: number;
  error?: string;
  events: { atMs: number; reason: string }[];
}
