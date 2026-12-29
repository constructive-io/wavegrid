import {
  AircraftLockout,
  type AircraftLockoutConfig,
  type AircraftSnapshot,
  createProvider,
  distanceNm,
  ProviderRateLimit,
  validateAircraftLockout
} from '@wavegrid/aircraft-lockout';

import {
  DEFAULT_CONFIG,
  type RadarConfig,
  type RadarState,
  type Scenario,
  YARDS_PER_NM
} from '../src/model';

interface Options {
  env?: NodeJS.ProcessEnv;
  clock?: () => number;
  fetcher?: typeof fetch;
}

function parseConfig(value: unknown): RadarConfig {
  const cfg = value as RadarConfig;
  if (!cfg || typeof cfg !== 'object')
    throw new Error('Invalid radar settings');
  for (const [key, min, max] of [
    ['lat', -90, 90],
    ['lon', -180, 180],
    ['radiusYards', 21, 20_000],
    ['searchRadiusNm', 1, 200],
    ['pollSeconds', 5, 120],
    ['holdMinutes', 0.1, 10]
  ] as const) {
    if (
      typeof cfg[key] !== 'number' ||
      !Number.isFinite(cfg[key]) ||
      cfg[key] < min ||
      cfg[key] > max
    ) {
      throw new Error(`${key} must be between ${min} and ${max}`);
    }
  }
  if (!['after-hold', 'on-exit'].includes(cfg.release))
    throw new Error('Invalid release behavior');
  if (cfg.radiusYards / YARDS_PER_NM > cfg.searchRadiusNm)
    throw new Error('Search area must contain the critical zone');
  // Copy known fields only: untrusted input must never become credentials/state.
  const {
    lat,
    lon,
    radiusYards,
    searchRadiusNm,
    pollSeconds,
    holdMinutes,
    release
  } = cfg;
  return {
    lat,
    lon,
    radiusYards,
    searchRadiusNm,
    pollSeconds,
    holdMinutes,
    release
  };
}

function lockoutConfig(cfg: RadarConfig): AircraftLockoutConfig {
  return validateAircraftLockout({
    enabled: true,
    site: { lat: cfg.lat, lon: cfg.lon },
    radiusNm: cfg.radiusYards / YARDS_PER_NM,
    warningRadiusNm: cfg.radiusYards / YARDS_PER_NM,
    lookaheadSec: 0,
    pollIntervalMs: cfg.pollSeconds * 1000,
    maxSnapshotAgeMs: cfg.pollSeconds * 3000,
    maxPositionAgeMs: 30_000,
    clearHoldMs: cfg.release === 'on-exit' ? 1 : cfg.holdMinutes * 60_000,
    providers: [{ id: 'adsb-lol' }]
  });
}

/** Local experiment only. No WaveGrid server, receiver, OSC, or hardware outputs. */
export class RadarService {
  private readonly env: NodeJS.ProcessEnv;
  private readonly clock: () => number;
  private readonly fetcher: typeof fetch;
  private config = { ...DEFAULT_CONFIG };
  private engine: AircraftLockout;
  private mode: 'demo' | 'live' = 'demo';
  private scenario: Scenario = 'clear';
  private demoTrackSeen = false;
  private snapshot?: AircraftSnapshot;
  private error?: string;
  private nextPollAtMs?: number;
  private lastPollAtMs?: number;
  private timer?: ReturnType<typeof setTimeout>;
  private request?: AbortController;
  private revision = 0;
  private liveRequests = 0;
  private holdingSince?: number;
  private manual = false;
  private events: RadarState['events'] = [];

  constructor(options: Options = {}) {
    this.env = options.env ?? process.env;
    this.clock = options.clock ?? Date.now;
    this.fetcher = options.fetcher ?? fetch;
    this.engine = new AircraftLockout(lockoutConfig(this.config), this.clock);
  }

  private get liveAllowed(): boolean {
    return !this.env.CI && !this.env.GITHUB_ACTIONS;
  }

  async control(value: unknown): Promise<RadarState> {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('Invalid request');
    const body = value as Record<string, unknown>;
    if (body.mode !== undefined && body.mode !== 'demo' && body.mode !== 'live')
      throw new Error('Invalid mode');
    if (
      body.scenario !== undefined &&
      (typeof body.scenario !== 'string' ||
        !['clear', 'inside', 'outage'].includes(body.scenario))
    )
      throw new Error('Invalid scenario');
    if (body.manual !== undefined && typeof body.manual !== 'boolean')
      throw new Error('Invalid manual blackout');
    const config =
      body.config === undefined ? this.config : parseConfig(body.config);
    const mode =
      body.mode === undefined ? this.mode : (body.mode as 'demo' | 'live');
    if (mode === 'live') {
      if (!this.liveAllowed)
        throw new Error('Live provider calls are disabled in CI');
      if (!this.env.ADSB_LOL_API_KEY?.trim())
        throw new Error(
          'Set ADSB_LOL_API_KEY on the local server, then restart it'
        );
      if (body.scenario !== undefined)
        throw new Error('Demo scenarios are unavailable in live mode');
    }
    const reset = mode !== this.mode || body.config !== undefined;
    if (reset) {
      this.dispose();
      if (this.lastPollAtMs !== undefined) {
        // Recalculate for a longer interval, but never shorten an outstanding
        // interval or provider Retry-After when settings/mode change.
        this.nextPollAtMs = Math.max(
          this.nextPollAtMs ?? 0,
          this.lastPollAtMs + config.pollSeconds * 1000
        );
      }
      this.config = config;
      this.mode = mode;
      this.snapshot = undefined;
      this.error = undefined;
      this.holdingSince = undefined;
      this.demoTrackSeen = false;
      this.engine = new AircraftLockout(lockoutConfig(config), this.clock);
      this.engine.setManual(this.manual);
    }
    if (body.scenario !== undefined) this.scenario = body.scenario as Scenario;
    if (typeof body.manual === 'boolean') {
      this.manual = body.manual;
      this.engine.setManual(this.manual);
    }
    if (mode === 'live' && reset) await this.poll();
    return this.state();
  }

  async poll(): Promise<void> {
    if (this.mode !== 'live' || !this.liveAllowed || this.request) return;
    if (this.nextPollAtMs && this.clock() < this.nextPollAtMs) {
      this.schedulePoll();
      return;
    }
    clearTimeout(this.timer);
    // Reserve the interval before awaiting fetch so resetting settings while a
    // request is in flight cannot immediately issue another provider request.
    this.lastPollAtMs = this.clock();
    this.nextPollAtMs = this.lastPollAtMs + this.config.pollSeconds * 1000;
    const revision = this.revision;
    const request = new AbortController();
    this.request = request;
    const timeout = setTimeout(() => request.abort(), 8000);
    try {
      const provider = createProvider(
        { id: 'adsb-lol' },
        { adsbLolApiKey: this.env.ADSB_LOL_API_KEY },
        this.fetcher,
        this.clock
      );
      if (!provider) throw new Error('Missing credentials');
      this.liveRequests++;
      const result = await provider(
        { lat: this.config.lat, lon: this.config.lon },
        this.config.searchRadiusNm,
        request.signal
      );
      if (revision !== this.revision) return;
      this.snapshot = result.snapshot;
      this.engine.update('adsb-lol', result.snapshot);
      this.error = undefined;
      this.lastPollAtMs = this.clock();
      this.nextPollAtMs = this.lastPollAtMs + this.config.pollSeconds * 1000;
    } catch (error) {
      if (revision !== this.revision) return;
      this.engine.update('adsb-lol', null);
      // Do not forward arbitrary exception messages: fetchers may include headers.
      this.error =
        error instanceof ProviderRateLimit
          ? 'Rate limited by adsb.lol; waiting before retry.'
          : 'Feed unavailable: check the key, connectivity, or provider response.';
      this.lastPollAtMs = this.clock();
      this.nextPollAtMs = Math.max(
        this.lastPollAtMs + this.config.pollSeconds * 1000,
        error instanceof ProviderRateLimit ? error.retryAtMs : 0
      );
    } finally {
      clearTimeout(timeout);
      if (revision === this.revision) {
        this.request = undefined;
        this.schedulePoll();
      }
    }
  }

  private schedulePoll(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => void this.poll(),
      Math.max(1, (this.nextPollAtMs ?? this.clock()) - this.clock())
    );
    this.timer.unref();
  }

  state(): RadarState {
    const now = this.clock();
    if (this.mode === 'demo') {
      if (this.scenario === 'inside') this.demoTrackSeen = true;
      this.snapshot =
        this.scenario === 'outage'
          ? undefined
          : {
            generatedAtMs: now,
            tracks: [
              {
                id: 'DEMO-A1',
                lat: this.config.lat + 0.045,
                lon: this.config.lon - 0.04,
                positionAtMs: now,
                barometricFt: 3400,
                groundSpeedKt: 170,
                trackDeg: 140
              },
              {
                id: 'DEMO-B2',
                lat: this.config.lat - 0.032,
                lon: this.config.lon + 0.065,
                positionAtMs: now,
                barometricFt: 7100,
                groundSpeedKt: 230,
                trackDeg: 310
              },
              ...(this.demoTrackSeen
                ? [
                  {
                    id: 'DEMO-ZONE',
                    lat: this.scenario === 'inside' ? this.config.lat
                      : this.config.lat + (this.config.lat > 0 ? -0.3 : 0.3),
                    lon: this.config.lon,
                    positionAtMs: now,
                    barometricFt: 1200,
                    groundSpeedKt: 90,
                    trackDeg: 85
                  }
                ]
                : [])
            ].filter(track =>
              track.id === 'DEMO-ZONE' ||
              distanceNm(this.config, track) * YARDS_PER_NM > this.config.radiusYards
            )
          };
      this.engine.update('adsb-lol', this.snapshot ?? null);
    }
    const status = this.engine.status();
    if (status.reason === 'holding') this.holdingSince ??= now;
    else this.holdingSince = undefined;
    if (this.events[0]?.reason !== status.reason) {
      this.events.unshift({ atMs: now, reason: status.reason });
      this.events = this.events.slice(0, 12);
    }
    return {
      mode: this.mode,
      scenario: this.scenario,
      config: { ...this.config },
      keyConfigured: Boolean(this.env.ADSB_LOL_API_KEY?.trim()),
      liveAllowed: this.liveAllowed,
      status,
      tracks: (this.snapshot?.tracks ?? [])
        .map((track) => {
          const distanceYards =
            distanceNm({ lat: this.config.lat, lon: this.config.lon }, track) *
            YARDS_PER_NM;
          const stale =
            now - track.positionAtMs > 30_000 || now < track.positionAtMs;
          return {
            ...track,
            distanceYards,
            inZone: !stale && distanceYards <= this.config.radiusYards,
            stale
          };
        })
        .sort((a, b) => a.distanceYards - b.distanceYards),
      snapshotAtMs: this.snapshot?.generatedAtMs,
      nextPollAtMs: this.mode === 'live' ? this.nextPollAtMs : undefined,
      holdRemainingMs:
        this.holdingSince === undefined
          ? 0
          : Math.max(
            0,
            (this.config.release === 'on-exit'
              ? 1
              : this.config.holdMinutes * 60_000) -
                (now - this.holdingSince)
          ),
      liveRequests: this.liveRequests,
      error: this.error,
      events: [...this.events]
    };
  }

  dispose(): void {
    this.revision++;
    clearTimeout(this.timer);
    this.request?.abort();
    this.request = undefined;
  }
}
