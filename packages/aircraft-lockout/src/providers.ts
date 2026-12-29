import { readFile, stat } from 'node:fs/promises';

import { type AircraftProvider, type AircraftSite, inRange, isPosition, isRecord } from './config';
import type { AircraftSnapshot, AircraftTrack } from './decision';
import { isQuotaExhausted, parseRateLimitHeaders, rateLimitHeaders,type RateLimitInfo } from './rate-limit';

const EPOCH_SECONDS_MAX = 10_000_000_000;
const METERS_TO_FEET = 1 / 0.3048;
const MPS_TO_KT = 3600 / 1852;

export class ProviderRateLimit extends Error {
  constructor(
    readonly retryAtMs: number,
    readonly info: RateLimitInfo = {},
    readonly httpStatus = 429,
    readonly headers: Record<string, string> = {}
  ) {
    super(isQuotaExhausted(info, httpStatus)
      ? 'Aircraft provider quota exhausted'
      : 'Aircraft provider rate limited');
  }

  get quotaExhausted(): boolean {
    return isQuotaExhausted(this.info, this.httpStatus);
  }
}

export class ProviderHttpError extends Error {
  constructor(
    readonly httpStatus: number,
    readonly headers: Record<string, string> = {},
    readonly info: RateLimitInfo = {}
  ) {
    super(`Aircraft provider returned HTTP ${httpStatus}`);
  }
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

export interface AircraftFetchResult {
  snapshot: AircraftSnapshot;
  rateLimit?: RateLimitInfo;
  httpStatus: number;
  headers: Record<string, string>;
}

export type FetchAircraft = (site: AircraftSite, radiusNm: number, signal: AbortSignal) => Promise<AircraftFetchResult>;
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

interface HttpJson {
  body: unknown;
  rateLimit?: RateLimitInfo;
  httpStatus: number;
  headers: Record<string, string>;
}

type ReadJson = (url: string, signal: AbortSignal, options?: RequestInit) => Promise<HttpJson>;
interface ProviderDefinition {
  keys: (keyof AircraftSecrets)[];
  create(provider: AircraftProvider, readJson: ReadJson, secrets: AircraftSecrets, clock: () => number): FetchAircraft;
}

function withMeta(snapshot: AircraftSnapshot, meta: Pick<HttpJson, 'rateLimit' | 'httpStatus' | 'headers'>): AircraftFetchResult {
  return {
    snapshot,
    httpStatus: meta.httpStatus,
    headers: meta.headers,
    ...(meta.rateLimit && Object.keys(meta.rateLimit).length ? { rateLimit: meta.rateLimit } : {})
  };
}

export const providerRegistry: Record<AircraftProvider['id'], ProviderDefinition> = {
  readsb: { keys: [], create: (provider, json) => async (_site, _radius, signal) => {
    if (provider.id !== 'readsb') throw new Error('Invalid readsb provider');
    if (provider.path) {
      const info = await stat(provider.path);
      if (!info.isFile() || info.size > 8_000_000) throw new Error('Invalid local aircraft file');
      return {
        snapshot: normalizeReadsb(JSON.parse(await readFile(provider.path, { encoding: 'utf8', signal }))),
        httpStatus: 200, headers: {}
      };
    }
    const meta = await json(provider.url!, signal);
    return withMeta(normalizeReadsb(meta.body), meta);
  } },
  'adsb-lol': { keys: ['adsbLolApiKey'], create: (_provider, json, secrets) => async ({ lat, lon }, radius, signal) => {
    const meta = await json(`https://api.adsb.lol/v2/point/${lat}/${lon}/${radius}`, signal,
      { headers: { 'x-api-key': secrets.adsbLolApiKey! } });
    return withMeta(normalizeReadsb(meta.body), meta);
  } },
  'adsb-fi': { keys: [], create: (_provider, json) => async ({ lat, lon }, radius, signal) => {
    const meta = await json(`https://opendata.adsb.fi/api/v3/lat/${lat}/lon/${lon}/dist/${radius}`, signal);
    return withMeta(normalizeReadsb(meta.body), meta);
  } },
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
        if (!isRecord(auth.body) || typeof auth.body.access_token !== 'string' || !inRange(auth.body.expires_in, 1, 86_400)) {
          throw new Error('Invalid OpenSky OAuth response');
        }
        token = auth.body.access_token;
        refreshAt = clock() + Math.max(0, auth.body.expires_in - 30) * 1000;
      }
      const results = await Promise.all(boxes(site, radius).map(async params =>
        json(`https://opensky-network.org/api/states/all?${params}`, signal,
          token ? { headers: { Authorization: `Bearer ${token}` } } : undefined)));
      const snapshots = results.map(r => normalizeOpenSky(r.body));
      return withMeta({
        generatedAtMs: Math.min(...snapshots.map(s => s.generatedAtMs)),
        tracks: snapshots.flatMap(s => s.tracks),
        incomplete: snapshots.some(s => s.incomplete)
      }, {
        httpStatus: results[0]?.httpStatus ?? 200,
        headers: results[0]?.headers ?? {},
        rateLimit: results.map(r => r.rateLimit).find(info => info && Object.keys(info).length)
      });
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
    const headers = rateLimitHeaders(response.headers);
    const info = parseRateLimitHeaders(response.headers, clock());
    if (response.status === 429 || (info.remaining === 0 && response.status !== 200)) {
      throw new ProviderRateLimit(info.retryAtMs ?? info.resetAtMs ?? 0, info, response.status, headers);
    }
    // A 200 with remaining=0 is still a usable snapshot; callers mark quota after recording it.
    if (!response.ok) throw new ProviderHttpError(response.status, headers, info);
    return {
      body: await response.json(),
      httpStatus: response.status,
      headers,
      ...(Object.keys(info).length ? { rateLimit: info } : {})
    };
  };
  return definition.create(provider, json, secrets, clock);
}
