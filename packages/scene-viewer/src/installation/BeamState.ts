import type { FixtureKind } from '@wavegrid/layout/client';
import type { Vector3 } from '@wavegrid/scene';

export interface BeamState {
  id: number;
  row: number;
  col: number;
  label?: string;
  kind?: FixtureKind;
  enabled: boolean;
  color: [number, number, number]; // RGB 0–1
  intensity: number; // 0–1+
  width: number;     // beam diameter scale
}

export type TimeOfDay = 'day' | 'dusk' | 'night';

export interface InstallationState {
  beams: BeamState[];
  globalBrightness: number;
  haze: number;
  timeOfDay: TimeOfDay;
}

export interface InstallationConfig {
  numCannons: number;
  gridColumns: number;
  footprintFt: number;     // total footprint width/depth in feet
  trussHeightFt: number;   // height of truss above ground
  beamHeightFt: number;    // visible beam length
  fixtures?: BeamFixture[];
}

export interface BeamFixture {
  x: number;
  y: number;
  z: number;
  row: number;
  col: number;
  label?: string;
  kind?: FixtureKind;
  direction?: Vector3;
}

export const FT = 0.3048;

export const DEFAULT_CONFIG: InstallationConfig = {
  numCannons: 49,
  gridColumns: 7,
  footprintFt: 60,
  trussHeightFt: 14,
  beamHeightFt: 1500
};

/** Convert HSB (h:0-360, s:0-100, b:0-100) → RGB (0-1) */
export function hsbToRgb(h: number, s: number, b: number): [number, number, number] {
  const sat = s / 100;
  const val = b / 100;
  const c = val * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = val - c;
  let r = 0, g = 0, bl = 0;
  if (h < 60)       { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; bl = x; }
  else if (h < 240) { g = x; bl = c; }
  else if (h < 300) { r = x; bl = c; }
  else              { r = c; bl = x; }
  return [r + m, g + m, bl + m];
}

export function createDefaultBeams(config: InstallationConfig = DEFAULT_CONFIG): BeamState[] {
  return getBeamFixtures(config).map(({ row, col, label, kind }, i) => ({
    id: i,
    row,
    col,
    ...(label === undefined ? {} : { label }),
    ...(kind === undefined ? {} : { kind }),
    enabled: true,
    color: [1, 1, 1] as [number, number, number],
    intensity: 0.8,
    width: 1
  }));
}

export function getBeamFixtures(config: InstallationConfig): BeamFixture[] {
  if (config.fixtures) return config.fixtures;
  const cols = config.gridColumns;
  const rows = Math.ceil(config.numCannons / cols);
  const spacing = config.footprintFt * FT / Math.max(1, cols - 1);
  return Array.from({ length: config.numCannons }, (_, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    return {
      x: (col - (cols - 1) / 2) * spacing,
      y: config.trussHeightFt * FT,
      z: (row - (rows - 1) / 2) * spacing,
      row,
      col
    };
  });
}

export function createDefaultState(config?: InstallationConfig): InstallationState {
  return {
    beams: createDefaultBeams(config),
    globalBrightness: 1,
    haze: 0.4,
    timeOfDay: 'night'
  };
}
