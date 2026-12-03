import {
  type AircraftAuditEvent, type AircraftLockoutSettings, aircraftMode, AircraftMonitor, type AircraftOperatorAction, type AircraftProvider,
  type AircraftSnapshot, inRange, isPosition, isRecord, validateAircraftLockout
} from '@wavegrid/aircraft-lockout';

import { SimulatedActuator } from './hardware';

export * from './hardware';

type Source = AircraftProvider['id'];
type ReplayStep =
  | { atMs: number; source: Source; snapshot: AircraftSnapshot | null }
  | { atMs: number; actor?: string; action: AircraftOperatorAction['type'] | 'resume' | 'emergency-stop' | 'reset-emergency'; note?: string }
  | { atMs: number };

export function parseAircraftRecording(input: unknown): ReplayStep[] {
  if (!isRecord(input) || input.version !== 1 || !Array.isArray(input.steps)) throw new Error('Expected aircraft recording version 1');
  let previous = -1;
  return input.steps.map((step: unknown, index: number) => {
    const fail = (): never => { throw new Error(`Invalid aircraft recording step ${index + 1}`); };
    if (!isRecord(step) || !inRange(step.atMs, Math.max(0, previous), Number.MAX_SAFE_INTEGER)) return fail();
    previous = step.atMs;
    const atMs = step.atMs;
    if ('source' in step || 'snapshot' in step) {
      const { source, snapshot } = step;
      if (source !== 'readsb' && source !== 'adsb-fi' && source !== 'adsb-lol' && source !== 'opensky') return fail();
      if (snapshot === null) return { atMs, source, snapshot };
      if (!isRecord(snapshot) || !inRange(snapshot.generatedAtMs, 0, atMs) || !Array.isArray(snapshot.tracks) ||
        (snapshot.incomplete !== undefined && typeof snapshot.incomplete !== 'boolean')) return fail();
      const generatedAtMs = snapshot.generatedAtMs;
      const tracks = snapshot.tracks.map((track: unknown) => {
        if (!isRecord(track) || typeof track.id !== 'string' || !track.id || track.id.length > 64 ||
          !isPosition(track.lat, track.lon) || !inRange(track.positionAtMs, 0, atMs)) return fail();
        for (const [key, min, max] of [['barometricFt', -4000, 150000], ['geometricFt', -4000, 150000],
          ['groundSpeedKt', 0, 1500], ['trackDeg', 0, 360]] as const) {
          if (track[key] !== undefined && !inRange(track[key], min, max)) return fail();
        }
        return track as unknown as AircraftSnapshot['tracks'][number];
      });
      return { atMs, source, snapshot: { generatedAtMs, tracks, incomplete: snapshot.incomplete } };
    }
    if ('action' in step) {
      const { action, actor, note } = step;
      if (action !== 'acknowledge' && action !== 'false-positive' && action !== 'resume' &&
        action !== 'emergency-stop' && action !== 'reset-emergency') return fail();
      if ((actor !== undefined && (typeof actor !== 'string' || !actor.trim() || actor.length > 96)) ||
        (note !== undefined && (typeof note !== 'string' || note.length > 500))) return fail();
      return { atMs, action, actor, note };
    }
    return { atMs };
  });
}

export function replayAircraft(recording: unknown, settings: AircraftLockoutSettings) {
  const steps = parseAircraftRecording(recording);
  const config = validateAircraftLockout(settings);
  const mode = aircraftMode(config);
  const audit: AircraftAuditEvent[] = [];
  let now = steps[0]?.atMs ?? 0;
  const record = (event: AircraftAuditEvent) => audit.push({ ...event, simulation: true });
  record({ type: 'configuration', atMs: now, config, mode });
  const monitor = new AircraftMonitor(config, () => now, record, 'replay');
  const actuator = new SimulatedActuator(command => record({ type: 'hardware', atMs: now, command }));
  const timeline = steps.map(step => {
    now = step.atMs;
    if ('action' in step && step.action === 'emergency-stop') actuator.command('emergency-stop');
    if ('source' in step && !config.providers.some(provider => provider.id === step.source)) {
      throw new Error(`Recording source ${step.source} is not configured`);
    }
    let assessment = 'source' in step ? monitor.observe(step.source, step.snapshot) : monitor.assess();
    const canResume = config.enabled && !assessment.inhibited && !actuator.emergencyLatched;
    if (config.enabled && config.autoOff && assessment.inhibited && !actuator.suspended) actuator.command('suspend');
    if (config.autoOn && canResume && actuator.suspended) actuator.command('resume');
    if ('action' in step) {
      const { action, actor } = step;
      if (action === 'acknowledge' || action === 'false-positive') {
        monitor.act(actor, action === 'acknowledge' ? { type: action, warningId: assessment.warning?.id ?? '' }
          : { type: action, warningId: assessment.warning?.id ?? '', note: step.note ?? '' });
        assessment = monitor.assess();
      } else {
        const accepted = action === 'emergency-stop' || (!!actor && (
          action === 'reset-emergency' ? actuator.emergencyLatched : config.autoOff && canResume && actuator.suspended));
        record({ type: 'operator', atMs: now, actor, action, accepted });
        if (accepted && action === 'reset-emergency') actuator.emergencyLatched = false;
        if (accepted && action === 'resume') actuator.command('resume');
      }
    }
    return { atMs: now, assessment, suspended: actuator.suspended, emergencyLatched: actuator.emergencyLatched };
  });
  return { mode, timeline, audit };
}
