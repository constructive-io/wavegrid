import { readTargetCatalog } from '@wavegrid/fixture-bindings';
import type { Layout } from '@wavegrid/layout/client';
import { type BeamState, createDefaultBeams, createDefaultState, hsbToRgb, type InstallationConfig, type InstallationState, type TimeOfDay } from '@wavegrid/scene-viewer/preview';

function sameCoordinate(actual: unknown, expected: number): boolean {
  return typeof actual === 'number' && Number.isFinite(actual) &&
    Math.abs(actual - expected) <= 1e-12 * Math.max(1, Math.abs(expected));
}

export type StateChangeCallback = (state: InstallationState) => void;

/**
 * Manages installation state. Accepts messages from the Simulator
 * WebSocket (same protocol as the Canvas UI) and translates HSB grid
 * state into RGB beam state for the 3D renderer.
 */
export class StateController {
  state: InstallationState;
  liveFixtureCount: number | null = null;
  activeDevices?: ReadonlySet<string>;
  private readonly activePlugs = new Map<string, Set<string>>();
  targetRefs: readonly string[] = [];
  private calibrationMode?: boolean;
  private listeners: StateChangeCallback[] = [];
  private config: InstallationConfig;
  private serverLayout?: unknown;
  private layoutStatus: 'waiting' | 'matched' | 'mismatch';

  constructor(config: InstallationConfig, private previewLayout?: Layout) {
    this.config = config;
    this.state = createDefaultState(config);
    this.layoutStatus = this.compareLayouts();
  }

  get liveLayoutStatus(): 'waiting' | 'matched' | 'mismatch' {
    return this.layoutStatus;
  }

  get hasLiveFixtureState(): boolean {
    return this.liveLayoutStatus === 'matched' && this.liveFixtureCount === this.state.beams.length;
  }

  get canPaintFixtures(): boolean {
    return this.hasLiveFixtureState && this.calibrationMode === false;
  }

  private compareLayouts(): 'waiting' | 'matched' | 'mismatch' {
    if (!this.previewLayout) return 'matched';
    if (this.serverLayout === undefined) return 'waiting';
    const actual = this.serverLayout as Partial<Layout> | null;
    const expected = this.previewLayout;
    const fixtures = actual?.fixtures;
    if (!Array.isArray(fixtures) || fixtures.length !== expected.count || actual?.count !== expected.count ||
        actual.cols !== expected.cols || actual.rows !== expected.rows || actual.topology !== expected.topology ||
        actual.hasGridCoords !== expected.hasGridCoords) return 'mismatch';
    return expected.fixtures.every((f, i) => {
      const other = fixtures[i];
      return other && other.index === f.index && other.label === f.label && other.kind === f.kind &&
        sameCoordinate(other.x, f.x) && sameCoordinate(other.y, f.y) && other.row === f.row && other.col === f.col;
    }) ? 'matched' : 'mismatch';
  }

  setConfig(config: InstallationConfig, layout?: Layout): void {
    this.config = config;
    this.previewLayout = layout;
    this.layoutStatus = this.compareLayouts();
    this.resetLiveState();
  }

  resetLiveState(): void {
    this.liveFixtureCount = null;
    this.state.beams = createDefaultBeams(this.config);
    this.notify();
  }

  clearLiveConnection(): void {
    this.liveFixtureCount = null;
    this.serverLayout = undefined;
    this.layoutStatus = this.compareLayouts();
    this.targetRefs = [];
    this.calibrationMode = undefined;
    this.activeDevices = undefined;
    this.activePlugs.clear();
    this.notify();
  }

  onChange(cb: StateChangeCallback): () => void {
    this.listeners.push(cb);
    return () => {
      this.listeners = this.listeners.filter(l => l !== cb);
    };
  }

  private notify() {
    for (const cb of this.listeners) cb(this.state);
  }

  /**
   * Handle a message from the Simulator WebSocket.
   * The Simulator broadcasts `{ type: 'state', grid: [{h,s,b}, ...] }`.
   */
  handleMessage(msg: Record<string, unknown>): void {
    const refs = readTargetCatalog(msg);
    if (refs) {
      this.targetRefs = refs;
      this.notify();
      return;
    }
    if (msg.type === 'layout') {
      this.serverLayout = msg.layout ?? null;
      this.layoutStatus = this.compareLayouts();
      this.resetLiveState();
      return;
    }
    if ((msg.type === 'shelly_status' || msg.type === 'jetstream_status') && Array.isArray(msg.plugs)) {
      const active = new Set<string>();
      for (const plug of msg.plugs) {
        if (typeof plug?.id === 'string' && plug.online === true && plug.on === true) active.add(plug.id);
      }
      this.activePlugs.set(msg.type, active);
      this.activeDevices = new Set([...this.activePlugs.values()].flatMap(ids => [...ids]));
      this.notify();
      return;
    }
    if (msg.type === 'state' && Array.isArray(msg.grid)) {
      const grid = msg.grid as Array<{ h: number; s: number; b: number }>;
      const wasLive = this.hasLiveFixtureState;
      this.calibrationMode = typeof msg.calibrationMode === 'boolean' ? msg.calibrationMode : undefined;
      this.liveFixtureCount = grid.length;
      if (!this.hasLiveFixtureState) {
        if (wasLive) this.notify();
        return;
      }
      for (let i = 0; i < grid.length; i++) {
        const { h, s, b } = grid[i];
        const beam = this.state.beams[i];
        beam.color = hsbToRgb(h, s, b);
        beam.intensity = b / 100;
        beam.enabled = b > 1;
      }
      this.notify();
    }
  }

  /** Direct API: set a single beam */
  setBeam(id: number, update: Partial<BeamState>): void {
    const beam = this.state.beams[id];
    if (!beam) return;
    Object.assign(beam, update);
    this.notify();
  }

  /** Direct API: set all beams */
  setAllBeams(color: [number, number, number], intensity = 0.8): void {
    for (const beam of this.state.beams) {
      beam.color = color;
      beam.intensity = intensity;
      beam.enabled = true;
    }
    this.notify();
  }

  setGlobalBrightness(v: number): void {
    this.state.globalBrightness = Math.max(0, Math.min(2, v));
    this.notify();
  }

  setHaze(v: number): void {
    this.state.haze = Math.max(0, Math.min(1, v));
    this.notify();
  }

  setTimeOfDay(tod: TimeOfDay): void {
    this.state.timeOfDay = tod;
    this.notify();
  }

  getConfig(): InstallationConfig {
    return this.config;
  }
}
