// What the aircraft feed has been doing, read back from the brain's own audit
// log. Pure (text in, summary out) so it is unit-checkable without a store.
import type { AircraftFeedActivity, AircraftMapTrack } from '@/types/ipc';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** Providers that read a file or loopback URL on the brain: no quota to spend. */
const LOCAL_SOURCES = new Set(['readsb']);
/** Far more than a busy sky near one site; bounds what crosses to the renderer. */
const MAX_MAP_TRACKS = 400;
/** How far back an aircraft's path is drawn, and the most points kept for one. */
const TRAIL_MS = 10 * 60 * 1000;
const MAX_TRAIL_POINTS = 60;

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

interface Snapshot { atMs: number; tracks: unknown[] }

/** Where each aircraft was in the snapshots before the newest, oldest first. */
function trails(earlier: Snapshot[]): Map<string, [number, number][]> {
  const paths = new Map<string, [number, number][]>();
  for (const snapshot of earlier) {
    for (const raw of snapshot.tracks) {
      if (!raw || typeof raw !== 'object') continue;
      const t = raw as Record<string, unknown>;
      if (typeof t.id !== 'string' || !finite(t.lat) || !finite(t.lon)) continue;
      const path = paths.get(t.id) ?? [];
      const last = path[path.length - 1];
      // A parked or unchanged position adds nothing to a path.
      if (last && last[0] === t.lat && last[1] === t.lon) continue;
      path.push([t.lat, t.lon]);
      if (path.length > MAX_TRAIL_POINTS) path.shift();
      paths.set(t.id, path);
    }
  }
  return paths;
}

function mapTracks(tracks: unknown[], earlier: Snapshot[]): AircraftMapTrack[] {
  const paths = trails(earlier);
  const points: AircraftMapTrack[] = [];
  for (const raw of tracks) {
    if (points.length >= MAX_MAP_TRACKS) break;
    if (!raw || typeof raw !== 'object') continue;
    const t = raw as Record<string, unknown>;
    if (typeof t.id !== 'string' || !finite(t.lat) || !finite(t.lon)) continue;
    const altitudeFt = finite(t.barometricFt) ? t.barometricFt : finite(t.geometricFt) ? t.geometricFt : undefined;
    points.push({
      id: t.id, lat: t.lat, lon: t.lon,
      ...(altitudeFt === undefined ? {} : { altitudeFt }),
      ...(finite(t.groundSpeedKt) ? { speedKt: t.groundSpeedKt } : {}),
      ...(finite(t.trackDeg) ? { headingDeg: t.trackDeg } : {}),
      ...(paths.get(t.id)?.length ? { trail: paths.get(t.id) } : {})
    });
  }
  return points;
}

interface AuditLine {
  atMs?: unknown;
  type?: unknown;
  source?: unknown;
  snapshot?: { tracks?: unknown } | null;
  diagnostic?: unknown;
  airspace?: unknown;
  reason?: unknown;
}

/** Remote providers reset their daily quotas at 00:00 UTC. */
export function quotaWindowStart(nowMs: number): number {
  return Math.floor(nowMs / DAY_MS) * DAY_MS;
}

/**
 * Summarise `aircraft-safety.jsonl`. Every successful poll is one audit line,
 * so counting them since the quota-window start is the number of requests the
 * brain has spent. Repeated failures are logged at most once per minute, so
 * rate-limited retries count as sparse episodes rather than every backoff tick.
 */
export function summarizeAircraftAudit(text: string, nowMs: number): AircraftFeedActivity {
  const windowStartMs = quotaWindowStart(nowMs);
  const hourStartMs = Math.floor(nowMs / HOUR_MS) * HOUR_MS;
  const activity: AircraftFeedActivity = { windowStartMs, requestsToday: {}, rateLimitedToday: 0 };
  // Successful snapshots from the last TRAIL_MS before the newest one, oldest first.
  const recent: Snapshot[] = [];
  for (const raw of text.split('\n')) {
    // Snapshots make these lines large; skip the ones that cannot matter early.
    if (!raw.includes('"detection"') && !raw.includes('"airspace"')) continue;
    let line: AuditLine;
    try {
      line = JSON.parse(raw) as AuditLine;
    } catch {
      continue; // A torn first line when only the tail of the file was read.
    }
    if (typeof line.atMs !== 'number') continue;
    if (line.type === 'airspace') {
      activity.airspace = typeof line.airspace === 'string' ? line.airspace : undefined;
      activity.reason = typeof line.reason === 'string' ? line.reason : undefined;
      activity.airspaceAtMs = line.atMs;
    } else if (line.type === 'detection' && typeof line.source === 'string') {
      const ok = !!line.snapshot;
      const tracks = line.snapshot?.tracks;
      activity.lastPoll = {
        atMs: line.atMs,
        source: line.source,
        ok,
        ...(ok && Array.isArray(tracks) ? { tracks: tracks.length } : {}),
        ...(!ok && typeof line.diagnostic === 'string' ? { diagnostic: line.diagnostic } : {})
      };
      if (ok && Array.isArray(tracks)) {
        recent.push({ atMs: line.atMs, tracks });
        while (recent[0].atMs < line.atMs - TRAIL_MS) recent.shift();
        activity.tracksAtMs = line.atMs;
      }
      if (line.atMs < windowStartMs || line.atMs > nowMs || LOCAL_SOURCES.has(line.source)) continue;
      activity.attemptsToday = (activity.attemptsToday ?? 0) + 1;
      if (line.atMs >= hourStartMs) activity.attemptsThisHour = (activity.attemptsThisHour ?? 0) + 1;
      if (ok) activity.requestsToday[line.source] = (activity.requestsToday[line.source] ?? 0) + 1;
      else if (line.diagnostic === 'rate-limited') activity.rateLimitedToday++;
    }
  }
  const newest = recent.pop();
  if (newest) activity.tracks = mapTracks(newest.tracks, recent);
  return activity;
}
