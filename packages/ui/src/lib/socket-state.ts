import { readTargetCatalog } from '@wavegrid/fixture-bindings';
import { type JetstreamStatusMessage, parseJetstreamStatus } from '@wavegrid/jetstream-ui';
import type { WavegridConfig } from '@wavegrid/layout';
import type { PoolSnapshot } from '@wavegrid/pool';
import { parseShellyStatus, type ShellyStatusMessage } from '@wavegrid/shelly-ui';
import { isStationMode, type StationMode, type StationProjection } from '@wavegrid/stations';
import { DEFAULT_PAINT } from '@wavegrid/tablet-controller';

/** The server-run pool, as broadcast for viewers to draw. */
export interface PoolState extends PoolSnapshot {
  active: boolean;
  touches: number;
}

export interface CannonColor {
  h: number;
  s: number;
  b: number;
}

export interface Orientation {
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
}

export interface PlaylistState {
  active: boolean;
  currentStep: number;
  playlist: {
    steps: Array<{ type: string; name?: string; code?: string; duration: number }>;
    loop: boolean;
    transition: 'cut' | 'fade';
    transitionDuration: number;
  } | null;
}

export interface Settings {
  alpha: number;
  attack: number;
  speed: number;
  animation: string | null;
  masterBrightness: number;
}

export interface PaintBrush extends CannonColor {
  brushSize: number;
  softEdge: boolean;
  trailFade: boolean;
  basicBlack: boolean;
}

export const DEFAULT_PAINT_BRUSH: Readonly<PaintBrush> = {
  ...DEFAULT_PAINT, brushSize: 1, softEdge: false, trailFade: false, basicBlack: false
};

export const DEFAULT_FADE = 50;
export const fadeToAlpha = (fade: number) => Math.pow(10, -2.7 * (fade / 100));
export const alphaToFade = (alpha: number) => Math.round(Math.max(0, Math.min(100, -100 * Math.log10(alpha) / 2.7)));

/** The pattern the brain is running (its source + live `ctx.p`), or inactive. */
export interface PatternState {
  active: boolean;
  code: string | null;
  params: Record<string, unknown>;
}

/** A GracePaint state saved on the brain. */
export interface Look {
  id: string;
  name: string;
  params: Record<string, unknown>;
  createdAt: number;
}

type WarningFlash = Required<NonNullable<NonNullable<WavegridConfig['aircraftLockout']>['warningFlash']>>;

export interface AircraftFeedUsage {
  id: string;
  health: string;
  untilMs?: number;
  requestsToday: number;
  dailyLimit?: number;
  remaining?: number;
  resetAtMs?: number;
  pollIntervalMs: number;
  pacedPollIntervalMs?: number;
  budgetMode: string;
  projection?: string;
  budgetWarning?: string;
  active: boolean;
}

export interface AircraftStatus {
  reason: string;
  inhibited: boolean;
  source?: string;
  lastSnapshotAtMs?: number;
  providers?: { id: string; health: string; untilMs?: number }[];
  airspace?: string;
  radiusNm?: number;
  warningFlash?: WarningFlash;
  proximityAlertsDisabled?: boolean;
  insideProtectedRadius?: boolean;
  mode?: string;
  configuredMode?: string;
  configurationError?: string;
  auditUnavailable?: boolean;
  falsePositiveReporting?: boolean;
  missingTrackIds?: string[];
  feedPaused?: boolean;
  primaryProvider?: string;
  activeProvider?: string;
  feedNotice?: string;
  budgetWarning?: string;
  feedUsage?: AircraftFeedUsage[];
  failover?: { active: boolean; primary: string; backup: string; reason?: string; untilMs?: number };
  warning?: {
    id: string;
    severity: 'advisory' | 'warning' | 'critical';
    notification: number;
    acknowledgementRequired: boolean;
    acknowledgedBy?: string;
  };
}

function readWarningFlash(value: unknown): WarningFlash | undefined {
  if (!value || typeof value !== 'object') return;
  const { enabled, color, periodMs, opacity, count } = value as Record<string, unknown>;
  if (typeof enabled === 'boolean' && typeof color === 'string' && /^#[\da-f]{6}$/i.test(color) &&
    typeof periodMs === 'number' && periodMs >= 1000 && periodMs <= 5000 &&
    typeof opacity === 'number' && opacity >= 0.05 && opacity <= 0.5 &&
    typeof count === 'number' && Number.isInteger(count) && count >= 1 && count <= 3) {
    return { enabled, color, periodMs, opacity, count };
  }
}

function readFeedUsage(value: unknown): AircraftFeedUsage[] | undefined {
  if (!Array.isArray(value)) return;
  const rows = value.flatMap(entry => {
    if (!entry || typeof entry !== 'object') return [];
    const row = entry as Record<string, unknown>;
    if (typeof row.id !== 'string' || typeof row.health !== 'string' || typeof row.requestsToday !== 'number' ||
      typeof row.pollIntervalMs !== 'number' || typeof row.budgetMode !== 'string' || typeof row.active !== 'boolean') {
      return [];
    }
    const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : undefined;
    return [{
      id: row.id, health: row.health, requestsToday: row.requestsToday, pollIntervalMs: row.pollIntervalMs,
      budgetMode: row.budgetMode, active: row.active,
      untilMs: num(row.untilMs), dailyLimit: num(row.dailyLimit), remaining: num(row.remaining),
      resetAtMs: num(row.resetAtMs), pacedPollIntervalMs: num(row.pacedPollIntervalMs),
      projection: typeof row.projection === 'string' ? row.projection : undefined,
      budgetWarning: typeof row.budgetWarning === 'string' ? row.budgetWarning : undefined
    }];
  });
  return rows.length ? rows : undefined;
}

function aircraftStatus(value: unknown): AircraftStatus | undefined {
  if (!value || typeof value !== 'object') return;
  const data = value as Record<string, unknown>;
  if (typeof data.reason !== 'string' || typeof data.inhibited !== 'boolean') return;
  const providers = Array.isArray(data.providers) ? data.providers.flatMap(provider => {
    if (!provider || typeof provider !== 'object') return [];
    const row = provider as Record<string, unknown>;
    if (typeof row.id !== 'string' || typeof row.health !== 'string') return [];
    return [{
      id: row.id, health: row.health,
      ...(typeof row.untilMs === 'number' && Number.isFinite(row.untilMs) ? { untilMs: row.untilMs } : {})
    }];
  }) : undefined;
  const warning = data.warning as Record<string, unknown> | undefined;
  const text = (value: unknown) => typeof value === 'string' ? value : undefined;
  const failover = data.failover && typeof data.failover === 'object' ? data.failover as Record<string, unknown> : undefined;
  return {
    reason: data.reason, inhibited: data.inhibited,
    source: typeof data.source === 'string' ? data.source : undefined,
    lastSnapshotAtMs: typeof data.lastSnapshotAtMs === 'number' && Number.isFinite(data.lastSnapshotAtMs) ? data.lastSnapshotAtMs : undefined,
    providers,
    airspace: text(data.airspace),
    radiusNm: typeof data.radiusNm === 'number' && Number.isFinite(data.radiusNm) && data.radiusNm > 0 ? data.radiusNm : undefined,
    warningFlash: readWarningFlash(data.warningFlash),
    proximityAlertsDisabled: data.proximityAlertsDisabled === true,
    insideProtectedRadius: typeof data.insideProtectedRadius === 'boolean' ? data.insideProtectedRadius : undefined,
    mode: text(data.mode),
    configuredMode: text(data.configuredMode),
    configurationError: text(data.configurationError),
    auditUnavailable: data.auditUnavailable === true,
    falsePositiveReporting: data.falsePositiveReporting === true,
    feedPaused: data.feedPaused === true || data.reason === 'monitoring-paused',
    primaryProvider: text(data.primaryProvider),
    activeProvider: text(data.activeProvider) ?? text(data.source),
    feedNotice: text(data.feedNotice),
    budgetWarning: text(data.budgetWarning),
    feedUsage: readFeedUsage(data.feedUsage),
    failover: failover && failover.active === true && typeof failover.primary === 'string' && typeof failover.backup === 'string'
      ? {
        active: true, primary: failover.primary, backup: failover.backup,
        reason: text(failover.reason),
        untilMs: typeof failover.untilMs === 'number' && Number.isFinite(failover.untilMs) ? failover.untilMs : undefined
      } : undefined,
    missingTrackIds: Array.isArray(data.missingTrackIds)
      ? data.missingTrackIds.filter((id): id is string => typeof id === 'string') : undefined,
    warning: warning && typeof warning.id === 'string' &&
      (warning.severity === 'advisory' || warning.severity === 'warning' || warning.severity === 'critical') &&
      typeof warning.notification === 'number' && Number.isSafeInteger(warning.notification)
      ? {
        id: warning.id, severity: warning.severity, notification: warning.notification,
        acknowledgementRequired: warning.acknowledgementRequired === true, acknowledgedBy: text(warning.acknowledgedBy)
      } : undefined
  };
}

export interface SocketSnapshot {
  grid: CannonColor[];
  targetRefs: string[];
  stationLayout?: StationProjection;
  stationMode?: StationMode;
  stationOpen?: boolean;
  aircraftLockout?: AircraftStatus;
  shelly?: ShellyStatusMessage;
  jetstream?: JetstreamStatusMessage;
  orientation: Orientation;
  playlistState: PlaylistState | null;
  settings: Settings | null;
  paintBrush: PaintBrush;
  pool: PoolState | null;
  pattern: PatternState | null;
  looks: Look[];
  epoch: number;
  lastMessageAt: number;
}

// State is broadcast every frame by the brain, so 8 seconds allows temporary
// event-loop stalls without masking a genuinely dead socket.
export const SOCKET_FEED_STALE_MS = 8_000;

export function createSocketSnapshot(now = 0): SocketSnapshot {
  return {
    grid: [],
    targetRefs: [],
    orientation: { rotation: 0, flipH: false, flipV: false },
    playlistState: null,
    settings: null,
    paintBrush: DEFAULT_PAINT_BRUSH,
    pool: null,
    pattern: null,
    looks: [],
    epoch: 0,
    lastMessageAt: now
  };
}

/** Start a fresh connection epoch instead of carrying forward stale state. */
export function beginConnection(snapshot: SocketSnapshot, now = Date.now()): SocketSnapshot {
  return {
    ...createSocketSnapshot(now),
    epoch: snapshot.epoch + 1
  };
}

/** True for messages that mean the replicated config document moved on. */
export function isSyncConfigMessage(msg: unknown): boolean {
  if (!msg || typeof msg !== 'object') return false;
  const type = (msg as Record<string, unknown>).type;
  return type === 'sync_update' || type === 'sync_state';
}

/** Apply one server message without mutating the previous connection snapshot. */
export function applySocketMessage(
  snapshot: SocketSnapshot,
  msg: unknown,
  now = Date.now()
): SocketSnapshot {
  if (!msg || typeof msg !== 'object') return snapshot;
  const message = msg as Record<string, unknown>;
  switch (message.type) {
  case 'target_catalog': {
    const targetRefs = readTargetCatalog(message);
    return targetRefs ? { ...snapshot, targetRefs, lastMessageAt: now } : snapshot;
  }
  case 'aircraft_lockout':
    return { ...snapshot, aircraftLockout: aircraftStatus(message), lastMessageAt: now };
  case 'shelly_status': {
    const shelly = parseShellyStatus(message);
    return shelly ? { ...snapshot, shelly, lastMessageAt: now } : snapshot;
  }
  case 'jetstream_status': {
    const jetstream = parseJetstreamStatus(message);
    return jetstream ? { ...snapshot, jetstream, lastMessageAt: now } : snapshot;
  }
  case 'station_layout':
    return { ...snapshot, stationLayout: message.layout as StationProjection, lastMessageAt: now };
  case 'state':
    if (!Array.isArray(message.grid)) return snapshot;
    return {
      ...snapshot,
      grid: message.grid as CannonColor[],
      ...(isStationMode(message.stationMode) ? { stationMode: message.stationMode } : {}),
      ...(typeof message.stationOpen === 'boolean' ? { stationOpen: message.stationOpen } : {}),
      aircraftLockout: aircraftStatus(message.aircraftLockout) ?? snapshot.aircraftLockout,
      lastMessageAt: now
    };
  case 'orientation':
    return {
      ...snapshot,
      orientation: {
        rotation: message.rotation === 90 || message.rotation === 180 || message.rotation === 270 ? message.rotation : 0,
        flipH: !!message.flipH,
        flipV: !!message.flipV
      },
      lastMessageAt: now
    };
  case 'playlist_state':
    return {
      ...snapshot,
      playlistState: {
        active: !!message.active,
        currentStep: typeof message.currentStep === 'number' ? message.currentStep : 0,
        playlist: (message.playlist as PlaylistState['playlist']) ?? null
      },
      lastMessageAt: now
    };
  case 'settings':
    return {
      ...snapshot,
      settings: {
        alpha: typeof message.alpha === 'number' ? message.alpha : fadeToAlpha(DEFAULT_FADE),
        attack: typeof message.attack === 'number' ? message.attack : 1.0,
        speed: typeof message.speed === 'number' ? message.speed : 1.0,
        animation: typeof message.animation === 'string' ? message.animation : null,
        masterBrightness: typeof message.masterBrightness === 'number' && Number.isFinite(message.masterBrightness)
          ? Math.max(0, Math.min(100, message.masterBrightness)) : 100
      },
      lastMessageAt: now
    };
  case 'paint_brush': {
    const brush = message.brush as Partial<PaintBrush> | undefined;
    if (!brush || typeof brush !== 'object' ||
      ![brush.h, brush.s, brush.b, brush.brushSize].every(Number.isFinite) ||
      typeof brush.softEdge !== 'boolean' || typeof brush.trailFade !== 'boolean' || typeof brush.basicBlack !== 'boolean') return snapshot;
    return { ...snapshot, paintBrush: brush as PaintBrush, lastMessageAt: now };
  }
  case 'pool':
    if (!Array.isArray(message.sources) || !message.settings) return snapshot;
    return {
      ...snapshot,
      pool: {
        active: !!message.active,
        touches: typeof message.touches === 'number' ? message.touches : 0,
        settings: message.settings as PoolState['settings'],
        sources: message.sources as PoolState['sources'],
        spiral: (message.spiral as PoolState['spiral']) ?? { cx: 0.5, cy: 0.5, omega: 0 },
        current: Array.isArray(message.current) ? (message.current as number[]) : (snapshot.pool?.current ?? [])
      },
      lastMessageAt: now
    };
  case 'pattern_state':
    return {
      ...snapshot,
      pattern: {
        active: !!message.active,
        code: typeof message.code === 'string' ? message.code : null,
        params: message.params && typeof message.params === 'object' ? (message.params as Record<string, unknown>) : {}
      },
      lastMessageAt: now
    };
  case 'looks_state':
    return {
      ...snapshot,
      looks: Array.isArray(message.looks)
        ? (message.looks as unknown[]).filter(
          (l): l is Look => !!l && typeof l === 'object' && typeof (l as Look).id === 'string' && typeof (l as Look).name === 'string'
              && !!(l as Look).params && typeof (l as Look).params === 'object'
        )
        : [],
      lastMessageAt: now
    };
  case 'sync_update':
  case 'sync_state':
    return { ...snapshot, lastMessageAt: now };
  default:
    return snapshot;
  }
}

export function isFeedStale(
  snapshot: SocketSnapshot,
  now = Date.now(),
  thresholdMs = SOCKET_FEED_STALE_MS
): boolean {
  return now - snapshot.lastMessageAt > thresholdMs;
}
