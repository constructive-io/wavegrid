/**
 * OSC output adapters for Pangolin BEYOND and FB4 hardware.
 *
 * These adapters convert the internal HSB grid state to OSC messages
 * and send them via UDP. Each adapter implements the OutputAdapter
 * interface so it can be swapped into the receiver without modifying
 * the receiver core.
 *
 * OSC addressing follows Pangolin's documented schemas:
 *   BEYOND: /beyond/zone/{index}/livecontrol/{property}
 *   FB4:    /FB4-{serial}/{command}
 */

import { Client, Message } from 'node-osc';

import { hsbToRgb100, hsbToRgb255 } from './color';

/** When true, log every OSC message sent. Set via DEBUG_OSC=1 env var. */
export const DEBUG_OSC = !!process.env.DEBUG_OSC;

// ═══════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════

/** HSB state for a single cannon/beam. */
export interface CannonState {
  h: number; // hue 0–360
  s: number; // saturation 0–100
  b: number; // brightness 0–100
}

/** Cannon (single static beam) or projector (scanning head playing a BEYOND cue). */
export type FixtureKind = 'cannon' | 'projector';

/**
 * Projector-only live controls, one BEYOND zone livecontrol function each.
 * Ranges are Pangolin's documented ones (wiki `beyond:osc_commands`); values
 * are clamped on encode. Colour and brightness are NOT here — they ride the
 * ordinary HSB grid like a cannon's.
 */
export interface ProjectorControl {
  /** -400..400, all axes. */
  size?: number;
  sizex?: number;
  sizey?: number;
  /** 0..100 */
  zoom?: number;
  /** -32768..32768 (16-bit output coordinates). */
  posx?: number;
  posy?: number;
  /** Degrees, -2880..2880 (8 turns). */
  anglez?: number;
  /** Degrees per second, -1440..1440 (4 turns/s). */
  rotoz?: number;
  /** 0..400, 100 = authored speed. */
  anispeed?: number;
  /** 10..200, 100 = authored rate. */
  scanrate?: number;
  /** 0..100 */
  visiblepoints?: number;
  /** Effect slots 1–4: -1 stops, 0..47 picks an effect. */
  fx?: [number, number, number, number];
}

/** Show-level BEYOND commands (`/beyond/general/...`, integer arguments). */
export type ProjectorCueCommand =
  | { cueDown: { page: number; cue: number } }
  | { stopZone: number }
  | { stopAllNow: true };

/**
 * Generic output adapter interface. `sendProjector`/`sendCue`/`setAircraftInhibit`
 * are optional: only BEYOND-backed adapters can honour them, and the HSB `send`
 * path is untouched by their presence.
 */
export interface OutputAdapter {
  send(grid: CannonState[]): void;
  blackout?(grid: CannonState[]): void;
  /** Projector-only controls keyed by logical index. Non-projectors are ignored. */
  sendProjector?(controls: Record<number, ProjectorControl>): void;
  sendCue?(command: ProjectorCueCommand): void;
  /**
   * Aircraft inhibit for BEYOND: disable laser output and mute mapped zones
   * without stopping cues (`StopAllNow` / `BlackOut` are never used here).
   * `true` sends `/beyond/general/DisableLaserOutput` plus zone mute float `1`;
   * `false` restores livecontrol, unmutes (float `0`), then enables laser output
   * only if this adapter disabled it during the inhibit.
   */
  setAircraftInhibit?(inhibited: boolean): void;
  /** Resolve `true` once every send issued so far has gone out or failed, `false` if `timeoutMs` passed first. */
  flush?(timeoutMs?: number): Promise<boolean>;
  close(): void;
}

/** A single OSC message: address + one or more arguments (floats unless `ints`). */
export interface OscMessage {
  address: string;
  value: number | number[];
  /** Send the arguments as OSC int32 instead of float32 (PangoScript gateway commands). */
  ints?: boolean;
}

const sendErrorHandlers = new WeakMap<Client, (err: unknown) => void>();

/**
 * Open a UDP OSC client whose failures are logged, not thrown. A target that
 * cannot be resolved or reached (a placeholder host, a laptop off the network)
 * must not take the receiver, and with it the server and UI, down. Each
 * distinct error is logged once per client so a bad host does not flood the log.
 */
export function createOscClient(
  host: string,
  port: number,
  label = 'OSC',
  onSendError?: (err: Error) => void
): Client {
  const client = new Client(host, port);
  const seen = new Set<string>();
  const report = (err: unknown): void => {
    const error = err instanceof Error ? err : new Error(String(err));
    onSendError?.(error);
    if (seen.has(error.message)) return;
    seen.add(error.message);
    console.warn(`  [${label}] send to ${host}:${port} failed: ${error.message}`);
  };
  client.on('error', report);
  sendErrorHandlers.set(client, report);
  return client;
}

const pendingSends = new WeakMap<Client, Set<Promise<void>>>();

function deliver(client: Client, msg: Message): void {
  const onError = sendErrorHandlers.get(client);
  try {
    const pending = client.send(msg);
    if (!pending || typeof pending.catch !== 'function') return;
    let inFlight = pendingSends.get(client);
    if (!inFlight) pendingSends.set(client, (inFlight = new Set()));
    const set = inFlight;
    const tracked: Promise<void> = pending
      .catch((err: unknown) => onError?.(err))
      .finally(() => set.delete(tracked));
    set.add(tracked);
  } catch (err) {
    if (!onError) throw err;
    onError(err);
  }
}

/**
 * Wait until every send issued on `client` so far has gone out or failed, or
 * `timeoutMs` passes, so a caller can judge success (or close the socket)
 * without dropping the last frame or missing a late DNS failure. Resolves
 * `false` when the timeout passed with sends still in flight.
 */
export async function flushOscClient(client: Client, timeoutMs = 2000): Promise<boolean> {
  const inFlight = pendingSends.get(client);
  if (!inFlight || inFlight.size === 0) return true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => { timer = setTimeout(() => resolve(false), timeoutMs); });
  const settled = Promise.allSettled([...inFlight]).then(() => true as const);
  const result = await Promise.race([settled, timeout]);
  clearTimeout(timer);
  return result;
}

/** Send an OSC message with explicit int typing. */
function sendInts(client: Client, address: string, value: number | number[]): void {
  const msg = new Message(address);
  const values = Array.isArray(value) ? value : [value];
  for (const v of values) {
    msg.append({ type: 'integer', value: Math.round(v) });
  }
  deliver(client, msg);
}

function sendOsc(client: Client, msg: OscMessage): void {
  if (msg.ints) sendInts(client, msg.address, msg.value);
  else sendFloats(client, msg.address, msg.value);
}

/** Send an OSC message with explicit float typing (single or multi-value). */
function sendFloats(client: Client, address: string, value: number | number[]): void {
  const msg = new Message(address);
  const values = Array.isArray(value) ? value : [value];
  for (const v of values) {
    msg.append({ type: 'float', value: v });
  }
  deliver(client, msg);
}

// ═══════════════════════════════════════════════════
// BEYOND OSC Output Adapter
// ═══════════════════════════════════════════════════

export interface BeyondOscConfig {
  /** UDP target host (IP or hostname). */
  host: string;
  /** UDP target port (BEYOND OSC receive port, configurable in BEYOND). */
  port: number;
  /**
   * Map of logical grid index → BEYOND projector list index.
   * Only mapped cannons are sent; unmapped indices are skipped.
   */
  projectorMap: Record<number, number>;
  /** Number of shard-local zones addressable directly during calibration. */
  directCalibrationZoneCount?: number;
  /**
   * Send rate throttle — only send every N frames.
   * At 60fps tick rate, sendEveryNFrames=2 gives 30Hz output.
   * Default: 2 (30Hz).
   */
  sendEveryNFrames?: number;
  /** Called for every failed send (unresolvable host, socket error). Failures are logged either way. */
  onSendError?: (err: Error) => void;
}

/**
 * Encode a grid snapshot into BEYOND OSC messages.
 * Exported for testing — the adapter calls this internally.
 *
 * BEYOND livecontrol uses zone-level addressing (case-sensitive).
 * Sends 5 messages per changed cannon:
 *   /beyond/zone/{n}/livecontrol/alpha      (255 = full override)
 *   /beyond/zone/{n}/livecontrol/red        (0–255 float)
 *   /beyond/zone/{n}/livecontrol/green      (0–255 float)
 *   /beyond/zone/{n}/livecontrol/blue       (0–255 float)
 *   /beyond/zone/{n}/livecontrol/Brightness (0–100 float)
 */
export function encodeBeyondMessages(
  grid: CannonState[],
  projectorMap: Record<number, number>,
  prevGrid?: CannonState[]
): OscMessage[] {
  const messages: OscMessage[] = [];

  for (let i = 0; i < grid.length; i++) {
    const projIndex = projectorMap[i];
    if (projIndex === undefined) continue;

    const cannon = grid[i];

    // Skip if state hasn't changed since last frame
    if (prevGrid && prevGrid[i]) {
      const prev = prevGrid[i];
      if (cannon.h === prev.h && cannon.s === prev.s && cannon.b === prev.b) continue;
    }

    const prefix = `/beyond/zone/${projIndex}/livecontrol`;

    const rgb = hsbToRgb255(cannon.h, cannon.s, cannon.b);
    messages.push({ address: `${prefix}/alpha`, value: 255 });
    messages.push({ address: `${prefix}/red`, value: rgb.r });
    messages.push({ address: `${prefix}/green`, value: rgb.g });
    messages.push({ address: `${prefix}/blue`, value: rgb.b });
    messages.push({ address: `${prefix}/Brightness`, value: Math.round(cannon.b) });
  }

  return messages;
}

const PROJECTOR_RANGES: Record<Exclude<keyof ProjectorControl, 'fx'>, [number, number]> = {
  size: [-400, 400],
  sizex: [-400, 400],
  sizey: [-400, 400],
  zoom: [0, 100],
  posx: [-32768, 32768],
  posy: [-32768, 32768],
  anglez: [-2880, 2880],
  rotoz: [-1440, 1440],
  anispeed: [0, 400],
  scanrate: [10, 200],
  visiblepoints: [0, 100]
};

function clamp(v: number, [lo, hi]: [number, number]): number {
  if (!Number.isFinite(v)) return lo;
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Encode projector controls into BEYOND zone livecontrol messages. Only
 * indices present in `projectorMap` are emitted; the caller decides which
 * indices are projectors (see `RoutedOscOutput`).
 */
export function encodeBeyondProjectorMessages(
  controls: Record<number, ProjectorControl>,
  projectorMap: Record<number, number>
): OscMessage[] {
  const messages: OscMessage[] = [];
  for (const [key, control] of Object.entries(controls)) {
    const zone = projectorMap[Number(key)];
    if (zone === undefined || !control) continue;
    const prefix = `/beyond/zone/${zone}/livecontrol`;
    for (const name of Object.keys(PROJECTOR_RANGES) as Array<keyof typeof PROJECTOR_RANGES>) {
      const v = control[name];
      if (v === undefined) continue;
      messages.push({ address: `${prefix}/${name}`, value: clamp(v, PROJECTOR_RANGES[name]) });
    }
    if (control.fx) {
      control.fx.slice(0, 4).forEach((v, i) => {
        messages.push({ address: `${prefix}/fx${i + 1}`, value: clamp(Math.round(v), [-1, 47]) });
      });
    }
  }
  return messages;
}

/** Encode a show-level command into its `/beyond/general/...` message. */
export function encodeBeyondCueMessage(command: ProjectorCueCommand): OscMessage {
  if ('cueDown' in command) {
    return { address: '/beyond/general/CueDown', value: [command.cueDown.page, command.cueDown.cue], ints: true };
  }
  if ('stopZone' in command) {
    return { address: '/beyond/general/StopZone', value: [command.stopZone, 0], ints: true };
  }
  return { address: '/beyond/general/StopAllNow', value: [], ints: true };
}

/**
 * Encode BEYOND laser-output enable/disable for aircraft inhibit.
 * No arguments. Never use `/beyond/general/BlackOut` here — it breaks cue resume.
 */
export function encodeBeyondLaserOutputMessage(enable: boolean): OscMessage {
  return {
    address: enable ? '/beyond/general/EnableLaserOutput' : '/beyond/general/DisableLaserOutput',
    value: [],
    ints: true
  };
}

/**
 * Encode zone mute/unmute for aircraft inhibit.
 * Pangolin: float `1` mutes, float `0` unmutes. Never send `2` (toggle).
 */
export function encodeBeyondMuteMessages(
  projectorMap: Record<number, number>,
  muted: boolean,
  extraZones = 0
): OscMessage[] {
  const zones = new Set<number>(Object.values(projectorMap));
  for (let zone = 0; zone < extraZones; zone++) zones.add(zone);
  return [...zones].sort((a, b) => a - b).map(zone => ({
    address: `/beyond/zone/${zone}/mute`,
    value: muted ? 1 : 0
  }));
}

/** Sorted unique BEYOND zones covered by a projector map (+ optional direct-cal extras). */
function beyondMuteZones(projectorMap: Record<number, number>, extraZones = 0): number[] {
  const zones = new Set<number>(Object.values(projectorMap));
  for (let zone = 0; zone < extraZones; zone++) zones.add(zone);
  return [...zones].sort((a, b) => a - b);
}

/** Re-send DisableLaserOutput at most this often while inhibited (UDP may drop). */
const AIRCRAFT_DISABLE_RESEND_MS = 1000;

export class BeyondOscOutput implements OutputAdapter {
  private client: Client | null = null;
  private config: BeyondOscConfig;
  private frameCount = 0;
  private sendInterval: number;
  private prevGrid: CannonState[] | undefined;
  /** Last non-blackout HSB frame — restored on aircraft unmute so cues can resume. */
  private restorableGrid: CannonState[] | undefined;
  private lastProjectorControls: Record<number, ProjectorControl> = {};
  private aircraftInhibited = false;
  /** True only after this adapter sent DisableLaserOutput for the current inhibit. */
  private laserOutputDisabledByUs = false;
  private lastDisableLaserAt = 0;
  private wasDirectCalibration = false;

  constructor(config: BeyondOscConfig) {
    this.config = config;
    this.sendInterval = config.sendEveryNFrames ?? 2;
  }

  /** Initialize the UDP client. Call before receiver.start(). */
  connect(): void {
    this.client = createOscClient(this.config.host, this.config.port, 'OSC→BEYOND', this.config.onSendError);
  }

  send(grid: CannonState[], calibration = false): void {
    this.restorableGrid = grid.map(c => ({ h: c.h, s: c.s, b: c.b }));
    this.sendFrame(grid, calibration, false);
  }

  blackout(grid: CannonState[]): void {
    // Blackout frames blank output but must not replace restorable livecontrol.
    if (this.aircraftInhibited) this.sendDisableLaserOutput(true);
    this.sendFrame(grid, this.config.directCalibrationZoneCount !== undefined, true);
  }

  /**
   * Disable laser output and mute mapped zones on inhibit; on release restore
   * livecontrol, unmute, then EnableLaserOutput only if we disabled it.
   * Does not stop cues (`StopAllNow` / `BlackOut` remain unused for aircraft).
   */
  setAircraftInhibit(inhibited: boolean): void {
    if (!this.client || inhibited === this.aircraftInhibited) return;
    this.aircraftInhibited = inhibited;
    if (inhibited) {
      this.sendDisableLaserOutput(false);
      this.laserOutputDisabledByUs = true;
      this.sendMute(true);
      const zones = beyondMuteZones(this.config.projectorMap, this.config.directCalibrationZoneCount ?? 0);
      console.log(`  aircraft inhibit: sent DisableLaserOutput + zone ${zones.join(',')} mute`);
      return;
    }
    if (this.restorableGrid) this.sendFrame(this.restorableGrid, false, true);
    if (Object.keys(this.lastProjectorControls).length > 0) {
      const messages = encodeBeyondProjectorMessages(this.lastProjectorControls, this.config.projectorMap);
      for (const msg of messages) sendOsc(this.client, msg);
    }
    this.sendMute(false);
    if (this.laserOutputDisabledByUs) {
      this.sendEnableLaserOutput();
      this.laserOutputDisabledByUs = false;
      console.log('  aircraft resume: restored livecontrol, unmuted, sent EnableLaserOutput');
    } else {
      console.log('  aircraft resume: restored livecontrol and unmuted (laser output left unchanged)');
    }
  }

  private sendDisableLaserOutput(periodic: boolean): void {
    if (!this.client) return;
    const now = Date.now();
    if (periodic && now - this.lastDisableLaserAt < AIRCRAFT_DISABLE_RESEND_MS) return;
    this.lastDisableLaserAt = now;
    sendOsc(this.client, encodeBeyondLaserOutputMessage(false));
    if (periodic) console.log('  aircraft inhibit: re-sent DisableLaserOutput');
  }

  private sendEnableLaserOutput(): void {
    if (!this.client) return;
    sendOsc(this.client, encodeBeyondLaserOutputMessage(true));
  }

  private sendMute(muted: boolean): void {
    if (!this.client) return;
    const messages = encodeBeyondMuteMessages(
      this.config.projectorMap, muted, this.config.directCalibrationZoneCount ?? 0
    );
    if (DEBUG_OSC) {
      console.log(`  [OSC→BEYOND] aircraft ${muted ? 'mute' : 'unmute'} | ${messages.length} zones`);
    }
    for (const msg of messages) sendFloats(this.client, msg.address, msg.value);
  }

  private sendFrame(grid: CannonState[], calibration: boolean, force: boolean): void {
    this.frameCount++;
    if (!force && this.frameCount % this.sendInterval !== 0) return;
    if (!this.client) return;

    const zoneCount = this.config.directCalibrationZoneCount;
    const direct = calibration && zoneCount !== undefined;
    let projectorMap = this.config.projectorMap;
    if (zoneCount !== undefined && (direct || this.wasDirectCalibration)) {
      const previousMap = projectorMap;
      projectorMap = { ...previousMap };
      const black = { h: 0, s: 0, b: 0 };
      const boundedGrid = Array.from({ length: zoneCount }, (_, i) => grid[i] ?? black);
      const mappedZones = new Set(boundedGrid.map((_, i) => previousMap[i]));
      const frame = boundedGrid.map((cell, i) => direct ? (boundedGrid[previousMap[i]] ?? black) : cell);
      // A sliced column-major show may not address every shard-local zone.
      // Keep extra slots stable through the return to show so they receive black.
      for (let zone = 0; zone < zoneCount; zone++) {
        if (mappedZones.has(zone)) continue;
        projectorMap[frame.length] = zone;
        frame.push(direct ? boundedGrid[zone] : black);
      }
      grid = frame;
    }
    const messages = encodeBeyondMessages(grid, projectorMap, force ? undefined : this.prevGrid);

    // Snapshot current state for next-frame diff
    this.prevGrid = grid.map(c => ({ h: c.h, s: c.s, b: c.b }));
    this.wasDirectCalibration = direct;

    if (messages.length === 0) return;

    if (DEBUG_OSC) {
      const sample = messages.slice(0, 2);
      const lines = sample.map(m => {
        const v = Array.isArray(m.value) ? m.value.join(', ') : m.value;
        return `    ${m.address} = ${v}`;
      });
      console.log(`  [OSC→BEYOND] frame ${this.frameCount} | ${messages.length} msgs (rgb) to ${this.config.host}:${this.config.port}`);
      for (const line of lines) console.log(line);
      if (messages.length > 2) console.log(`    ... +${messages.length - 2} more`);
    }
    for (const msg of messages) {
      sendFloats(this.client, msg.address, msg.value);
    }
  }

  sendProjector(controls: Record<number, ProjectorControl>): void {
    if (!this.client) return;
    this.lastProjectorControls = { ...this.lastProjectorControls, ...controls };
    const messages = encodeBeyondProjectorMessages(controls, this.config.projectorMap);
    if (DEBUG_OSC && messages.length) {
      console.log(`  [OSC→BEYOND] projector | ${messages.length} msgs to ${this.config.host}:${this.config.port}`);
    }
    for (const msg of messages) sendOsc(this.client, msg);
  }

  sendCue(command: ProjectorCueCommand): void {
    if (!this.client) return;
    const msg = encodeBeyondCueMessage(command);
    if (DEBUG_OSC) console.log(`  [OSC→BEYOND] ${msg.address} ${Array.isArray(msg.value) ? msg.value.join(' ') : msg.value}`);
    sendOsc(this.client, msg);
  }

  flush(timeoutMs?: number): Promise<boolean> {
    return this.client ? flushOscClient(this.client, timeoutMs) : Promise.resolve(true);
  }

  close(): void {
    if (this.client) {
      this.client.close();
      this.client = null;
    }
  }
}

// ═══════════════════════════════════════════════════
// FB4 OSC Output Adapter
// ═══════════════════════════════════════════════════

export interface FB4OscConfig {
  /** UDP target host (FB4 device IP). */
  host: string;
  /** UDP target port (FB4 listens on 8000). Default: 8000. */
  port?: number;
  /**
   * Map of logical grid index → 5-digit FB4 serial string.
   * Only mapped cannons are sent; unmapped indices are skipped.
   */
  serialMap: Record<number, string>;
  /** Send rate throttle. Default: 2 (30Hz at 60fps). */
  sendEveryNFrames?: number;
  /** Called for every failed send (unresolvable host, socket error). Failures are logged either way. */
  onSendError?: (err: Error) => void;
}

/**
 * Encode a grid snapshot into FB4 OSC messages.
 * Exported for testing.
 *
 * FB4 uses serial-number-based addresses:
 *   /FB4-{serial}/color_red   (0–100)
 *   /FB4-{serial}/color_green (0–100)
 *   /FB4-{serial}/color_blue  (0–100)
 */
export function encodeFB4Messages(
  grid: CannonState[],
  serialMap: Record<number, string>,
  prevGrid?: CannonState[]
): OscMessage[] {
  const messages: OscMessage[] = [];

  for (let i = 0; i < grid.length; i++) {
    const serial = serialMap[i];
    if (serial === undefined) continue;

    const cannon = grid[i];

    if (prevGrid && prevGrid[i]) {
      const prev = prevGrid[i];
      if (cannon.h === prev.h && cannon.s === prev.s && cannon.b === prev.b) continue;
    }

    const rgb = hsbToRgb100(cannon.h, cannon.s, cannon.b);

    messages.push({ address: `/FB4-${serial}/color_red`, value: rgb.r });
    messages.push({ address: `/FB4-${serial}/color_green`, value: rgb.g });
    messages.push({ address: `/FB4-${serial}/color_blue`, value: rgb.b });
  }

  return messages;
}

export class FB4OscOutput implements OutputAdapter {
  private client: Client | null = null;
  private config: Required<Pick<FB4OscConfig, 'host' | 'port' | 'serialMap'>> & Pick<FB4OscConfig, 'sendEveryNFrames' | 'onSendError'>;
  private frameCount = 0;
  private sendInterval: number;
  private prevGrid: CannonState[] | undefined;

  constructor(config: FB4OscConfig) {
    this.config = {
      ...config,
      port: config.port ?? 8000
    };
    this.sendInterval = config.sendEveryNFrames ?? 2;
  }

  connect(): void {
    this.client = createOscClient(this.config.host, this.config.port, 'OSC→FB4', this.config.onSendError);
  }

  send(grid: CannonState[]): void {
    this.sendFrame(grid, false);
  }

  blackout(grid: CannonState[]): void {
    this.sendFrame(grid, true);
  }

  private sendFrame(grid: CannonState[], force: boolean): void {
    this.frameCount++;
    if (!force && this.frameCount % this.sendInterval !== 0) return;
    if (!this.client) return;

    const messages = encodeFB4Messages(grid, this.config.serialMap, force ? undefined : this.prevGrid);
    this.prevGrid = grid.map(c => ({ h: c.h, s: c.s, b: c.b }));

    if (messages.length === 0) return;

    if (DEBUG_OSC) {
      const sample = messages.slice(0, 3);
      const lines = sample.map(m => `    ${m.address} = ${m.value}`);
      console.log(`  [OSC→FB4] frame ${this.frameCount} | ${messages.length} msgs to ${this.config.host}:${this.config.port}`);
      for (const line of lines) console.log(line);
      if (messages.length > 3) console.log(`    ... +${messages.length - 3} more`);
    }
    for (const msg of messages) {
      sendFloats(this.client, msg.address, msg.value);
    }
  }

  flush(timeoutMs?: number): Promise<boolean> {
    return this.client ? flushOscClient(this.client, timeoutMs) : Promise.resolve(true);
  }

  close(): void {
    if (this.client) {
      this.client.close();
      this.client = null;
    }
  }
}

// ═══════════════════════════════════════════════════
// Routed OSC Output — dispatches by per-cannon routing config
// ═══════════════════════════════════════════════════

/**
 * Declares a named OSC target (a BEYOND instance or FB4 device).
 */
export interface OscTarget {
  type: 'beyond' | 'fb4';
  host: string;
  port: number;
}

/**
 * Maps a single logical cannon to its physical target.
 */
export interface CannonRoute {
  /** Logical grid index. */
  logical: number;
  /** Name of the target in the targets map. */
  target: string;
  /** Grid coordinates for debugging. */
  row?: number;
  col?: number;
  /** Human-readable label. */
  label?: string;
  /** BEYOND projector list index (required when target type is 'beyond'). */
  projectorIndex?: number;
  /** Cannon (default) or projector. Only projectors receive `sendProjector` controls. */
  kind?: FixtureKind;
  /** FB4 5-digit serial (required when target type is 'fb4'). */
  fb4Serial?: string;
  /** If true, this cannon is intentionally disabled in software. */
  safeDisabled?: boolean;
}

/**
 * Full routing configuration loaded from a JSON file.
 */
export interface RoutingConfig {
  targets: Record<string, OscTarget>;
  cannons: CannonRoute[];
  /** Global send rate (Hz). Default: 30. */
  flushHz?: number;
}

/**
 * Creates an OutputAdapter from a routing config.
 * Internally builds BEYOND and FB4 adapters for each target
 * and dispatches per-cannon state to the right adapter.
 */
export function createRoutedOutput(config: RoutingConfig): RoutedOscOutput {
  return new RoutedOscOutput(config);
}

export class RoutedOscOutput implements OutputAdapter {
  private adapters: Map<string, BeyondOscOutput | FB4OscOutput> = new Map();
  private beyondAdapters: BeyondOscOutput[] = [];
  private projectorIndices = new Set<number>();
  private frameCount = 0;
  private sendInterval: number;

  constructor(config: RoutingConfig) {
    const flushHz = config.flushHz ?? 30;
    this.sendInterval = Math.max(1, Math.round(60 / flushHz));

    const beyondMaps: Record<string, Record<number, number>> = {};
    const fb4Maps: Record<string, Record<number, string>> = {};

    for (const cannon of config.cannons) {
      if (cannon.safeDisabled) continue;
      const target = config.targets[cannon.target];
      if (!target) continue;
      if (cannon.kind === 'projector') this.projectorIndices.add(cannon.logical);

      if (target.type === 'beyond' && cannon.projectorIndex !== undefined) {
        if (!beyondMaps[cannon.target]) beyondMaps[cannon.target] = {};
        beyondMaps[cannon.target][cannon.logical] = cannon.projectorIndex;
      } else if (target.type === 'fb4' && cannon.fb4Serial !== undefined) {
        if (!fb4Maps[cannon.target]) fb4Maps[cannon.target] = {};
        fb4Maps[cannon.target][cannon.logical] = cannon.fb4Serial;
      }
    }

    for (const [name, projectorMap] of Object.entries(beyondMaps)) {
      const target = config.targets[name];
      const adapter = new BeyondOscOutput({
        host: target.host,
        port: target.port,
        projectorMap,
        sendEveryNFrames: 1
      });
      this.adapters.set(name, adapter);
      this.beyondAdapters.push(adapter);
    }

    for (const [name, serialMap] of Object.entries(fb4Maps)) {
      const target = config.targets[name];
      this.adapters.set(name, new FB4OscOutput({
        host: target.host,
        port: target.port,
        serialMap,
        sendEveryNFrames: 1
      }));
    }
  }

  /** Initialize all sub-adapter UDP clients. */
  connect(): void {
    for (const adapter of this.adapters.values()) {
      adapter.connect();
    }
  }

  send(grid: CannonState[]): void {
    this.frameCount++;
    if (this.frameCount % this.sendInterval !== 0) return;

    for (const adapter of this.adapters.values()) {
      adapter.send(grid);
    }
  }

  blackout(grid: CannonState[]): void {
    for (const adapter of this.adapters.values()) adapter.blackout(grid);
  }

  /** Projector controls go only to BEYOND adapters, and only for `kind: 'projector'` routes. */
  sendProjector(controls: Record<number, ProjectorControl>): void {
    const filtered: Record<number, ProjectorControl> = {};
    for (const [key, control] of Object.entries(controls)) {
      const idx = Number(key);
      if (this.projectorIndices.has(idx)) filtered[idx] = control;
    }
    if (Object.keys(filtered).length === 0) return;
    for (const adapter of this.beyondAdapters) adapter.sendProjector(filtered);
  }

  sendCue(command: ProjectorCueCommand): void {
    for (const adapter of this.beyondAdapters) adapter.sendCue(command);
  }

  setAircraftInhibit(inhibited: boolean): void {
    for (const adapter of this.beyondAdapters) adapter.setAircraftInhibit(inhibited);
  }

  /** Logical indices routed as projectors. */
  get projectorLogicals(): number[] {
    return [...this.projectorIndices].sort((a, b) => a - b);
  }

  async flush(timeoutMs?: number): Promise<boolean> {
    const settled = await Promise.all([...this.adapters.values()].map((adapter) => adapter.flush(timeoutMs)));
    return settled.every(Boolean);
  }

  close(): void {
    for (const adapter of this.adapters.values()) {
      adapter.close();
    }
    this.adapters.clear();
    this.beyondAdapters = [];
  }

  /** Returns the list of active target names for inspection. */
  get targetNames(): string[] {
    return [...this.adapters.keys()];
  }
}
