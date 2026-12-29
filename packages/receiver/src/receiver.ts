/**
 * The Receiver — the brain of the Illuminate installation.
 *
 * A pure state engine that:
 *   1. Receives commands from an InputAdapter (upstream source)
 *   2. Runs animations locally at 60fps
 *   3. Applies a low-pass filter (smooth, never jolts)
 *   4. Falls back to 3D sine waves on signal loss
 *   5. Sends filtered output to an OutputAdapter (hardware target)
 *
 * Both input and output are pluggable adapters — swap them to connect
 * to any protocol or hardware without modifying the receiver core.
 */

import { setTarget } from '@wavegrid/animations';
import { type Layout, presets } from '@wavegrid/layout';
import { AIRCRAFT_PERMIT_POLL_MS, AIRCRAFT_PERMIT_REVOKE, AircraftPermitLease, type PermitVerifier } from '@wavegrid/lockout-permits';
import type { ProjectorControl } from '@wavegrid/osc';
import { createSandboxEngine, SandboxEngine } from '@wavegrid/sandbox';
import { compositeStationPaint, type StationCell } from '@wavegrid/stations';

import { ConsoleOutput, InputAdapter, OutputAdapter, WebSocketInput } from './adapters';
import { AnimationState, applyPaint, createDefaultAnimationState, handleCommand, remapGridForOutput, tickCommandMode } from './command-engine';
import { CommandMessage, EvalPatternCommand, SetPatternParamCommand } from './command-types';
import { computeFallbackFrame, DEFAULT_FALLBACK_CONFIG, FallbackConfig } from './fallback';
import {
  CannonState,
  createFilteredGrid,
  DEFAULT_RECEIVER_ALPHA,
  FilteredCannon,
  resetFilteredGrid,
  tickFilter
} from './filter';

export interface ShardConfig {
  /** First cannon index (inclusive). */
  start: number;
  /** Last cannon index (inclusive). */
  end: number;
}

export interface ReceiverConfig {
  /** Input adapter — where state comes from. */
  input: InputAdapter;
  /** Output adapter — where filtered state goes. */
  output: OutputAdapter;
  /** Low-pass filter alpha (lower = smoother). Default 0.06. */
  alpha: number;
  /** Ms of no data before switching to fallback. Default 3000. */
  fallbackDelay: number;
  /** Fallback animation config. */
  fallback: FallbackConfig;
  /** Tick rate in ms (default 1000/60 ~ 16.67ms). */
  tickMs: number;
  /**
   * Optional shard — only output cannons in this index range.
   * When omitted, the receiver outputs all cannons.
   * The LP filter still processes the full grid; sharding only
   * affects which cannons are sent to the output adapter.
   */
  shard?: ShardConfig;
  /** Resolved layout — the single source of geometry (fixtures, cols/rows, count). */
  layout: Layout;
  aircraftPolicy?: string;
  resumeRampMs?: number;
  verifyAircraftPermit?: PermitVerifier;
}

export const DEFAULT_RECEIVER_CONFIG: ReceiverConfig = {
  input: new WebSocketInput({ url: 'ws://localhost:3000' }),
  output: new ConsoleOutput(),
  alpha: DEFAULT_RECEIVER_ALPHA,
  fallbackDelay: 3000,
  fallback: DEFAULT_FALLBACK_CONFIG,
  tickMs: 1000 / 60,
  layout: presets['grid-7x7']()
};

export type ReceiverStatus = 'connected' | 'reconnecting' | 'fallback';

export interface ReceiverState {
  status: ReceiverStatus;
  grid: FilteredCannon[];
  tick: number;
  lastDataAt: number;
  fallbackActive: boolean;
  animationState: AnimationState;
}

export class Receiver {
  private config: ReceiverConfig;
  private grid: FilteredCannon[] | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private tick = 0;
  private lastDataAt = Date.now();
  private _status: ReceiverStatus = 'reconnecting';
  private _fallbackActive = false;
  private _running = false;
  private stopping?: Promise<void>;
  private _animState: AnimationState = createDefaultAnimationState();
  private stationOverlay: StationCell[] = [];
  private stationBrightness = this._animState.brightness;
  private calibrationPreview: CannonState[] | null = null;
  private readonly permitLease?: AircraftPermitLease;
  private permitConnected = false;
  private permitTimer?: ReturnType<typeof setInterval>;
  private inputBound = false;
  private nextForcedBlackout = 0;
  private aircraftInhibited = false;
  private aircraftResumedAt?: number;
  private _sandbox: SandboxEngine | null = null;
  private _sandboxReady: Promise<SandboxEngine> | null = null;
  private _patternTime = 0;
  private _patternCode: string | null = null;
  private _patternFrame = 0;

  constructor(config: Partial<ReceiverConfig> = {}) {
    this.config = { ...DEFAULT_RECEIVER_CONFIG, ...config };
    if (config.aircraftPolicy) {
      this.permitLease = new AircraftPermitLease(config.aircraftPolicy, config.verifyAircraftPermit);
    }
  }

  get status(): ReceiverStatus { return this._status; }
  get fallbackActive(): boolean { return this._fallbackActive; }
  get animationState(): AnimationState { return this._animState; }

  /** Raw filtered grid — BEFORE orientation remap. For debug UI. */
  get rawGrid(): FilteredCannon[] | null { return this.grid; }

  /** Lazily create the grid on first command. */
  private ensureGrid(): FilteredCannon[] {
    if (!this.grid) {
      this.grid = createFilteredGrid(this.config.layout.count);
    }
    return this.grid;
  }

  /** Get the current output state (after filtering, orientation remap, station compositing, and sharding). */
  getOutputState(): CannonState[] {
    const live = Date.now() - this.lastDataAt <= this.config.fallbackDelay;
    const frame = this.calibrationPreview
      ? this.calibrationPreview.map(cell => ({ ...cell, b: live ? cell.b * this._animState.brightness / 100 : 0 }))
      : this.getShowFrame(live);
    const shard = this.config.shard;
    return shard ? frame.slice(shard.start, shard.end + 1) : frame;
  }

  private getShowFrame(live: boolean): CannonState[] {
    const g = this.ensureGrid();
    const full = g.map(c => ({
      h: c.h,
      s: c.s,
      b: c.b
    }));
    const brightnessScale = this.stationBrightness / 100;
    return compositeStationPaint(
      remapGridForOutput(full, this.config.layout.cols, this.config.layout.rows, this._animState),
      live ? this.stationOverlay.map(cell => ({ ...cell, b: cell.b * brightnessScale })) : []
    );
  }

  private acceptsAircraftOutput(): boolean {
    return !this.permitLease || this.permitLease.allowsOutput();
  }

  private markAircraftResumed(): void {
    if (this.aircraftInhibited) {
      this.aircraftResumedAt = performance.now();
      // Unmute even while idle (no visual command yet) so a BEYOND cue under mute resumes.
      this.config.output.setAircraftInhibit?.(false);
    }
    this.aircraftInhibited = false;
  }

  private aircraftOutputScale(): number {
    const duration = this.config.resumeRampMs;
    return duration && this.aircraftResumedAt !== undefined
      ? Math.min(1, Math.max(0, (performance.now() - this.aircraftResumedAt) / duration)) : 1;
  }

  private requestPermit(): void {
    if (!this._running || !this.permitConnected || !this.config.input.send) return;
    const request = this.permitLease?.request();
    if (request) this.config.input.send(request);
  }

  /**
   * Blank output for aircraft inhibit without stopping BEYOND cues.
   * Asks the OSC adapter to disable laser output and mute mapped zones once,
   * then keeps sending zero frames every 250 ms (adapter also re-sends Disable).
   * Shutdown leaves output disabled and zones muted (does not enable/unmute).
   */
  private sendAircraftBlackout(): void {
    const now = performance.now();
    if (!this.aircraftInhibited) {
      this.aircraftInhibited = true;
      this.aircraftResumedAt = undefined;
      this.nextForcedBlackout = 0;
      this.config.output.setAircraftInhibit?.(true);
    }
    if (now < this.nextForcedBlackout) return;
    this.nextForcedBlackout = now + 250;
    const shard = this.config.shard;
    const count = shard ? Math.max(0, Math.min(this.config.layout.count, shard.end + 1) - shard.start) : this.config.layout.count;
    const frame = Array.from({ length: count }, () => ({ h: 0, s: 0, b: 0 }));
    const output = this.config.output;
    if (output.blackout) output.blackout(frame);
    else output.send(frame, this.calibrationPreview !== null);
  }

  /** Start the receiver — connects input and begins the tick loop. */
  start() {
    if (this._running || this.stopping) return;
    this._running = true;
    if (!this.acceptsAircraftOutput()) this.sendAircraftBlackout();
    if (!this.inputBound) {
      this.bindInput();
      this.inputBound = true;
    }
    this.config.input.connect();
    this.startTickLoop();
    console.log('  \u25C8 Receiver started');
  }

  /** Stop the receiver — disconnects and stops the tick loop. */
  stop(): Promise<void> {
    if (this.stopping) return this.stopping;
    if (!this._running) return Promise.resolve();
    this.stopping = this.finishStop().finally(() => { this.stopping = undefined; });
    return this.stopping;
  }

  private async finishStop(): Promise<void> {
    this._running = false;
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    clearInterval(this.permitTimer);
    this.permitLease?.reset();
    this.permitConnected = false;
    const { aircraftPolicy, input, output } = this.config;
    try {
      input.disconnect();
      if (aircraftPolicy) {
        this.nextForcedBlackout = 0;
        this.sendAircraftBlackout();
        if (output.flush && !await output.flush()) console.warn('  ⚠ Receiver blackout flush did not complete');
      }
    } finally {
      output.close();
      console.log('  \u25C8 Receiver stopped');
    }
  }

  private bindInput() {
    const input = this.config.input;

    input.on('connected', () => {
      this.permitConnected = true;
      this.permitLease?.reset();
      if (this._running && this.permitLease) {
        clearInterval(this.permitTimer);
        this.sendAircraftBlackout();
        this.requestPermit();
        this.permitTimer = setInterval(() => this.requestPermit(), AIRCRAFT_PERMIT_POLL_MS);
      }
      this.stationOverlay = [];
      this._status = 'connected';
      this.lastDataAt = Date.now();
      console.log('  \u25C8 Input connected');
    });

    input.on('command', (cmd: CommandMessage) => {
      if (cmd.action === 'aircraftPermit' || cmd.action === AIRCRAFT_PERMIT_REVOKE.action) {
        if (this._running && this.permitConnected && this.permitLease) {
          if (!this.acceptsAircraftOutput()) this.sendAircraftBlackout();
          if (cmd.action === AIRCRAFT_PERMIT_REVOKE.action) this.permitLease.reset();
          else this.permitLease.receive(cmd);
          if (this.acceptsAircraftOutput()) this.markAircraftResumed();
          else this.sendAircraftBlackout();
        }
        return;
      }
      this.lastDataAt = Date.now();
      if (this._fallbackActive) {
        console.log('\n  \u25C8 Signal restored \u2014 exiting fallback');
        this._fallbackActive = false;
      }

      // Config-only commands: update state but do NOT create the grid.
      // The receiver must produce zero output until a visual command arrives.
      if (cmd.action === 'keepalive') return;
      if (cmd.action === 'calibrationPreview') {
        this.calibrationPreview = cmd.grid;
        if (cmd.grid) this.ensureGrid();
        return;
      }
      if (cmd.action === 'stationOverlay') {
        if (!this.stationOverlay.length) this.stationBrightness = this._animState.brightness;
        this.stationOverlay = cmd.cells;
        if (cmd.cells.length) this.ensureGrid();
        return;
      }
      // Projector controls bypass the HSB grid entirely: re-base global
      // indices to this shard and hand them to the output adapters.
      if (cmd.action === 'projector') {
        const start = this.config.shard?.start ?? 0;
        const end = this.config.shard?.end ?? Number.POSITIVE_INFINITY;
        const local: Record<number, ProjectorControl> = {};
        for (const [key, control] of Object.entries(cmd.controls ?? {})) {
          const idx = Number(key);
          if (idx < start || idx > end) continue;
          local[idx - start] = control;
        }
        if (this.acceptsAircraftOutput() && Object.keys(local).length > 0) this.config.output.sendProjector?.(local);
        return;
      }
      if (cmd.action === 'projector_cue') {
        if (cmd.command && (!('cueDown' in cmd.command) ||
          (this.acceptsAircraftOutput() && this.aircraftOutputScale() === 1))) this.config.output.sendCue?.(cmd.command);
        return;
      }
      if (cmd.action === 'setSmoothness') {
        this.config.alpha = Math.max(0.01, Math.min(1, cmd.value));
        return;
      }
      if (cmd.action === 'setAttack' || cmd.action === 'setOrientation' || cmd.action === 'setShift' ||
          cmd.action === 'setSpeed' || cmd.action === 'setBrightness') {
        handleCommand(this._animState, cmd);
        return;
      }
      if (cmd.action === 'setPatternParam') {
        this.handleSetPatternParam(cmd);
        return;
      }
      if (cmd.action === 'stop' || cmd.action === 'stopPattern') {
        handleCommand(this._animState, cmd);
        this.disposeSandbox();
        return;
      }

      // Visual commands: create the grid (if needed) and start output
      const grid = this.ensureGrid();

      if (cmd.action === 'paint') {
        handleCommand(this._animState, cmd);
        applyPaint(grid, cmd.cells, this._animState.attack);
      } else if (cmd.action === 'evalPattern') {
        // Only a full param set counts as a re-send: an evalPattern with no params
        // (a playlist, a restart) still reloads and resets the clock.
        const sameCode =
          this._animState.patternActive &&
          this._sandbox?.loaded &&
          cmd.code === this._patternCode &&
          Object.keys(cmd.params ?? {}).length > 0;
        handleCommand(this._animState, cmd);
        if (sameCode) {
          // The same pattern again (a UI restarting it, a reconnect): take its
          // params without resetting the pattern clock.
          for (const [name, value] of Object.entries(cmd.params ?? {})) {
            this.handleSetPatternParam({ type: 'command', action: 'setPatternParam', name, value });
          }
        } else {
          this.handleEvalPattern(cmd);
        }
      } else if (cmd.action === 'clear') {
        handleCommand(this._animState, cmd);
        this.disposeSandbox();
        resetFilteredGrid(grid);
      } else {
        // setAnimation, setScene — LP filter handles smooth transition
        handleCommand(this._animState, cmd);
      }
    });

    input.on('disconnected', () => {
      this.permitConnected = false;
      clearInterval(this.permitTimer);
      this.permitLease?.reset();
      if (this._running && this.permitLease) this.sendAircraftBlackout();
      this.stationOverlay = [];
      if (this.calibrationPreview) {
        this.calibrationPreview = this.calibrationPreview.map(cell => ({ ...cell, b: 0 }));
      }
      this._status = 'reconnecting';
      console.log('\n  \u25C8 Input disconnected');
    });
  }

  private _tickErrors = 0;

  private startTickLoop() {
    this.tickTimer = setInterval(() => {
      try {
        this.tick++;

        if (!this.acceptsAircraftOutput()) this.sendAircraftBlackout();
        else this.markAircraftResumed();

        // No grid yet — receiver is idle, waiting for first command
        if (!this.grid) return;

        const now = Date.now();
        const timeSinceData = now - this.lastDataAt;

        // Check if we should switch to fallback — only when nothing is
        // running locally.  If an animation, scene, or pattern is active the
        // receiver keeps playing it autonomously without the server.
        const hasLocalContent =
          !!this._animState.currentAnimation ||
          !!this._animState.currentScene ||
          this._animState.patternActive;

        if (timeSinceData > this.config.fallbackDelay && !this._fallbackActive) {
          if (!hasLocalContent) {
            this._fallbackActive = true;
            this._status = 'fallback';
            console.log('\n  \u25C8 Signal lost \u2014 entering sine wave fallback');
          } else if (this._status === 'connected') {
            this._status = 'reconnecting';
            console.log('\n  \u25C8 Signal lost \u2014 continuing current content autonomously');
          }
        }

        if (this._fallbackActive) {
          computeFallbackFrame(this.grid, this.tick, this.config.fallback, this.config.layout);
        } else {
          if (this._animState.patternActive && this._sandbox?.loaded) {
            this.tickPattern();
          }
          tickCommandMode(this.grid, this._animState, this.config.layout);
        }

        // Always tick the low-pass filter — this ensures smooth output
        // whether receiving data, transitioning to fallback, or in fallback
        tickFilter(this.grid, this.config.alpha, this._fallbackActive ? 1 : this._animState.brightness / 100);
        const brightnessDelta = this._animState.brightness - this.stationBrightness;
        this.stationBrightness = Math.abs(brightnessDelta) > 0.3
          ? this.stationBrightness + brightnessDelta * this.config.alpha
          : this._animState.brightness;

        // Send filtered output to the output adapter
        if (this.acceptsAircraftOutput()) {
          const frame = this.getOutputState();
          const scale = this.aircraftOutputScale();
          this.config.output.send(scale < 1 ? frame.map(cell => ({ ...cell, b: cell.b * scale })) : frame, this.calibrationPreview !== null);
        } else this.sendAircraftBlackout();
        this._tickErrors = 0;
      } catch (err) {
        this._tickErrors++;
        if (this._tickErrors <= 3) {
          console.error(`  ✖ Tick error (${this._tickErrors}):`, err instanceof Error ? err.message : String(err));
        }
        if (this._tickErrors === 3) {
          console.error('  ✖ Suppressing further tick errors (still running)');
        }
      }
    }, this.config.tickMs);
  }

  // ── QuickJS sandbox pattern methods ─────────────────────────

  private async ensureSandbox(): Promise<SandboxEngine> {
    if (this._sandbox) return this._sandbox;
    if (this._sandboxReady) return this._sandboxReady;

    this._sandboxReady = createSandboxEngine(this.config.layout, undefined, (msg) => {
      console.log('  ◈ [pattern]', msg);
    });

    this._sandbox = await this._sandboxReady;
    this._sandboxReady = null;
    return this._sandbox;
  }

  private handleEvalPattern(cmd: EvalPatternCommand): void {
    this.ensureSandbox()
      .then((sb) => {
        try {
          const meta = sb.loadPattern(cmd.code, cmd.params);
          this._patternCode = cmd.code;
          this._patternTime = 0;
          this._patternFrame = 0;
          console.log('  ◈ Pattern loaded:', meta.name || '(anonymous)');
        } catch (e: unknown) {
          this._animState.patternActive = false;
          console.error('  ◈ Pattern load error:', e instanceof Error ? e.message : String(e));
        }
      })
      .catch((e: unknown) => {
        this._animState.patternActive = false;
        console.error('  ◈ Sandbox init error:', e instanceof Error ? e.message : String(e));
      });
  }

  private handleSetPatternParam(cmd: SetPatternParamCommand): void {
    if (this._sandbox?.loaded) {
      try {
        this._sandbox.setParam(cmd.name, cmd.value);
      } catch (e: unknown) {
        console.error('  ◈ setParam error:', e instanceof Error ? e.message : String(e));
      }
    }
  }

  private tickPattern(): void {
    if (!this._sandbox?.loaded) return;

    const dt = (1 / 60) * this._animState.speed;
    this._patternTime += dt;
    this._patternFrame++;

    const frame = this._sandbox.renderFrame(this._patternTime, dt, this._patternFrame);
    if (!frame) return;

    const attack = this._animState.attack;
    for (let i = 0; i < frame.length && i < this.grid.length; i++) {
      setTarget(this.grid, i, frame[i].h, frame[i].s, frame[i].b, attack);
    }
  }

  private disposeSandbox(): void {
    if (this._sandbox) {
      this._sandbox.dispose();
      this._sandbox = null;
    }
    this._sandboxReady = null;
  }
}
