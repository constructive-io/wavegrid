import { DEFAULT_TARGET_CLEARANCE_M, type FixtureAim, type Vector3 } from '@wavegrid/scene';

type SceneTarget = { x: number; z: number };
type GeographicTarget = { longitude: number; latitude: number };

export interface AimForClearanceInput {
  origin: Vector3;
  target: Vector3 | SceneTarget;
  targetClearanceM: number;
  height: (x: number, z: number) => number | null;
  obstacle?: (x: number, z: number, ground: number) => number | null;
  stepM?: number;
}

export interface AimForClearanceResult {
  direction: Vector3;
  elevationDeg: number;
  bearingDeg: number;
  achievedClearanceM: number;
  minCorridorClearanceM: number;
  obstruction?: { x: number; z: number; distanceM: number; heightM: number };
  missingDataRanges: [startM: number, endM: number][];
  profile: { distanceM: number; groundM: number; beamM: number }[];
}

export type AimForClearance = (input: AimForClearanceInput) => AimForClearanceResult;

export interface ResolveFixtureAimOptions extends Omit<AimForClearanceInput, 'target' | 'targetClearanceM'> {
  aim: FixtureAim;
  solver?: AimForClearance;
  projectTarget?: (target: GeographicTarget) => SceneTarget;
}

export type ResolvedFixtureAim =
  | (AimForClearanceResult & { corridorChecked: true })
  | (Pick<AimForClearanceResult, 'direction' | 'elevationDeg' | 'bearingDeg' | 'achievedClearanceM'> & { corridorChecked: false });

export function resolveFixtureAim({
  aim, solver, projectTarget, ...input
}: ResolveFixtureAimOptions): ResolvedFixtureAim | null {
  const target = 'longitude' in aim.target ? projectTarget?.(aim.target) : aim.target;
  if (!target) throw new Error('Geographic fixture aim needs a scene target projection.');
  const targetClearanceM = aim.targetClearanceM ?? DEFAULT_TARGET_CLEARANCE_M;
  const { origin, height } = input;
  const { x, z } = target;
  const dx = x - origin[0], dz = z - origin[2];
  const run = Math.hypot(dx, dz);
  if (!origin.every(Number.isFinite) || !Number.isFinite(run) || run === 0) {
    throw new Error('Fixture aim needs finite positions with distinct horizontal coordinates.');
  }
  if (!Number.isFinite(targetClearanceM) || targetClearanceM < 0) {
    throw new Error('Fixture aim needs a finite, non-negative target clearance.');
  }
  if (solver) return { ...solver({ ...input, target, targetClearanceM }), corridorChecked: true };

  const ground = height(x, z);
  if (ground === null || !Number.isFinite(ground)) return null;
  const endpointY = ground + targetClearanceM;
  const dy = endpointY - origin[1];
  const length = Math.hypot(dx, dy, dz);
  if (!Number.isFinite(length)) return null;
  const degrees = 180 / Math.PI;
  return {
    direction: [dx / length, dy / length, dz / length],
    elevationDeg: Math.atan2(dy, run) * degrees,
    bearingDeg: (Math.atan2(dx, -dz) * degrees + 360) % 360,
    achievedClearanceM: endpointY - ground,
    corridorChecked: false
  };
}
