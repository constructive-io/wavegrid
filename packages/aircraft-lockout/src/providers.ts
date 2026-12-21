import { readFile, stat } from 'node:fs/promises';

import { type AircraftProvider, type AircraftSite, inRange, isPosition, isRecord } from './config';
import type { AircraftSnapshot, AircraftTrack } from './decision';

const EPOCH_SECONDS_MAX = 10_000_000_000;
const METERS_TO_FEET = 1 / 0.3048;
const MPS_TO_KT = 3600 / 1852;

export class ProviderRateLimit extends Error {
  constructor(readonly retryAtMs: number) { super('Aircraft provider rate limited'); }
}

export function normalizeReadsb(value: unknown): AircraftSnapshot {
  if (!isRecord(value)) throw new Error('Invalid aircraft response');
  const rows = value.aircraft ?? value.ac;
  if (!Array.isArray(rows) || !inRange(value.now, 1, 10_000_000_000_000)) throw new Error('Invalid aircraft snapshot');
  const generatedAtMs = value.now < EPOCH_SECONDS_MAX ? value.now * 1000 : value.now;
  const count = value.resultCount ?? value.total;
  if (typeof count === 'number' && count > rows.length) throw new Error('Incomplete aircraft snapshot');
  const tracks: AircraftTrack[] = [];
  let incomplete = false;
  for (const row of rows) {
    if (!isRecord(row)) throw new Error('Invalid aircraft record');
    if (row.lat == null && row.lon == null) { incomplete = true; continue; }
    if (!isPosition(row.lat, row.lon) || !inRange(row.seen_pos, 0, EPOCH_SECONDS_MAX) || typeof row.hex !== 'string') {
      throw new Error('Invalid aircraft position');
    }
    tracks.push({
      id: row.hex, lat: row.lat as number, lon: row.lon as number, positionAtMs: generatedAtMs - row.seen_pos * 1000,
      barometricFt: inRange(row.alt_baro, -4000, 150_000) ? row.alt_baro : undefined,
      geometricFt: inRange(row.alt_geom, -4000, 150_000) ? row.alt_geom : undefined,
      groundSpeedKt: inRange(row.gs, 0, 1500) ? row.gs : undefined,
      trackDeg: inRange(row.track, 0, 360) ? row.track : undefined
    });
  }
  return { generatedAtMs, tracks, ...(incomplete ? { incomplete } : {}) };
}

export function normalizeOpenSky(value: unknown): AircraftSnapshot {
  if (!isRecord(value) || !inRange(value.time, 1, EPOCH_SECONDS_MAX)) throw new Error('Invalid OpenSky snapshot');
  const rows = value.states === null ? [] : value.states;
  if (!Array.isArray(rows)) throw new Error('Invalid OpenSky snapshot');
  const tracks: AircraftTrack[] = [];
  let incomplete = false;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 14) throw new Error('Invalid OpenSky state vector');
    const [id, , , time, , lon, lat, baro, , velocity, bearing, , , geom] = row;
    if (lat == null && lon == null && time == null) { incomplete = true; continue; }
    if (!isPosition(lat, lon) || typeof id !== 'string') throw new Error('Invalid OpenSky position');
    const altitude = (v: unknown) => inRange(v, -1000, 45_000) ? v * METERS_TO_FEET : undefined;
    tracks.push({
      id, lat, lon, positionAtMs: inRange(time, 1, value.time) ? time * 1000 : 0,
      barometricFt: altitude(baro), geometricFt: altitude(geom),
      groundSpeedKt: inRange(velocity, 0, 1500 / MPS_TO_KT) ? velocity * MPS_TO_KT : undefined,
      trackDeg: inRange(bearing, 0, 360) ? bearing : undefined
    });
  }
  return { generatedAtMs: value.time * 1000, tracks, ...(incomplete ? { incomplete } : {}) };
}

export type FetchAircraft = (site: AircraftSite, radiusNm: number, signal: AbortSignal) => Promise<AircraftSnapshot>;
export const AIRCRAFT_SECRET_ENV = {
  adsbLolApiKey: 'ADSB_LOL_API_KEY',
  openSkyClientId: 'OPENSKY_CLIENT_ID',
  openSkyClientSecret: 'OPENSKY_CLIENT_SECRET'
} as const;
export type AircraftSecrets = Partial<Record<keyof typeof AIRCRAFT_SECRET_ENV, string>>;

function boxes(site: AircraftSite, radius: number): URLSearchParams[] {
  const arc = radius / 3440.065;
  const deltaLat = arc * 180 / Math.PI;
  const minLat = Math.max(-90, site.lat - deltaLat);
  const maxLat = Math.min(90, site.lat + deltaLat);
  const params = (minLon: number, maxLon: number) => new URLSearchParams({
    lamin: String(minLat), lamax: String(maxLat), lomin: String(minLon), lomax: String(maxLon)
  });
  if (minLat === -90 || maxLat === 90) return [params(-180, 180)];
  const deltaLon = Math.asin(Math.sin(arc) / Math.cos(site.lat * Math.PI / 180)) * 180 / Math.PI;
  const west = site.lon - deltaLon;
  const east = site.lon + deltaLon;
  if (west < -180) return [params(west + 360, 180), params(-180, east)];
  if (east > 180) return [params(west, 180), params(-180, east - 360)];
  return [params(west, east)];
}

type ReadJson = (url: string, signal: AbortSignal, options?: RequestInit) => Promise<unknown>;
interface ProviderDefinition {
  keys: (keyof AircraftSecrets)[];
  create(provider: AircraftProvider, readJson: ReadJson, secrets: AircraftSecrets, clock: () => number): FetchAircraft;
}

export const providerRegistry: Record<AircraftProvider['id'], ProviderDefinition> = {
  readsb: { keys: [], create: (provider, json) => async (_site, _radius, signal) => {
    if (provider.id !== 'readsb') throw new Error('Invalid readsb provider');
    if (provider.path) {
      const info = await stat(provider.path);
      if (!info.isFile() || info.size > 8_000_000) throw new Error('Invalid local aircraft file');
      return normalizeReadsb(JSON.parse(await readFile(provider.path, { encoding: 'utf8', signal })));
    }
    return normalizeReadsb(await json(provider.url!, signal));
  } },
  'adsb-lol': { keys: ['adsbLolApiKey'], create: (_provider, json, secrets) => async ({ lat, lon }, radius, signal) => {
    return normalizeReadsb(await json(`https://api.adsb.lol/v2/point/${lat}/${lon}/${radius}`, signal,
      { headers: { 'x-api-key': secrets.adsbLolApiKey! } }));
  } },
  'adsb-fi': { keys: [], create: (_provider, json) => async ({ lat, lon }, radius, signal) =>
    normalizeReadsb(await json(`https://opendata.adsb.fi/api/v3/lat/${lat}/lon/${lon}/dist/${radius}`, signal)) },
  opensky: { keys: ['openSkyClientId', 'openSkyClientSecret'], create(_provider, json, secrets, clock) {
    let token: string | undefined;
    let refreshAt = 0;
    return async (site, radius, signal) => {
      if (!token || refreshAt <= clock()) {
        const auth = await json('https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token', signal, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'client_credentials', client_id: secrets.openSkyClientId!, client_secret: secrets.openSkyClientSecret! })
        });
        if (!isRecord(auth) || typeof auth.access_token !== 'string' || !inRange(auth.expires_in, 1, 86_400)) {
          throw new Error('Invalid OpenSky OAuth response');
        }
        token = auth.access_token;
        refreshAt = clock() + Math.max(0, auth.expires_in - 30) * 1000;
      }
      const snapshots = await Promise.all(boxes(site, radius).map(async params =>
        normalizeOpenSky(await json(`https://opensky-network.org/api/states/all?${params}`, signal,
          token ? { headers: { Authorization: `Bearer ${token}` } } : undefined))));
      return {
        generatedAtMs: Math.min(...snapshots.map(s => s.generatedAtMs)),
        tracks: snapshots.flatMap(s => s.tracks),
        incomplete: snapshots.some(s => s.incomplete)
      };
    };
  } }
};

export function createProvider(
  provider: AircraftProvider,
  secrets: AircraftSecrets = {},
  fetcher: typeof fetch = fetch,
  clock = Date.now
): FetchAircraft | undefined {
  const definition = providerRegistry[provider.id];
  if (!definition.keys.every(key => secrets[key])) return undefined;
  const json: ReadJson = async (url, signal, options) => {
    signal.throwIfAborted();
    const response = await fetcher(url, { ...options, signal, redirect: 'error', cache: 'no-store' });
    if (response.status === 429) {
      const retry = response.headers.get('Retry-After')?.trim();
      const at = retry && /^\d+$/.test(retry) ? clock() + Number(retry) * 1000 : Date.parse(retry ?? '');
      throw new ProviderRateLimit(Number.isFinite(at) ? at : 0);
    }
    if (!response.ok) throw new Error(`Aircraft provider returned HTTP ${response.status}`);
    return response.json();
  };
  return definition.create(provider, json, secrets, clock);
}
