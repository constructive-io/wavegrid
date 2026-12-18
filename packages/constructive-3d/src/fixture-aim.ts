import {
  aimForClearance, type AimForClearanceOptions, type AimForClearanceResult
} from '@constructive-3d/core';
import { DEFAULT_TARGET_CLEARANCE_M, type FixtureAim } from '@wavegrid/scene';

type SceneTarget = { x: number; z: number };
type GeographicTarget = { longitude: number; latitude: number };

export type AimForClearanceInput = AimForClearanceOptions;
export type { AimForClearanceResult };

export type AimForClearance = (input: AimForClearanceInput) => AimForClearanceResult;

export interface ResolveFixtureAimOptions extends Omit<AimForClearanceInput, 'target' | 'targetClearanceM' | 'height'> {
  aim: FixtureAim;
  height?: AimForClearanceInput['height'];
  solver?: AimForClearance;
  projectTarget?: (target: GeographicTarget) => SceneTarget;
}

export type ResolvedFixtureAim =
  | (AimForClearanceResult & { corridorChecked: true })
  | (Pick<AimForClearanceResult, 'direction' | 'elevationDeg' | 'bearingDeg' | 'achievedClearanceM'> & { corridorChecked: false });

export function resolveFixtureAim({
  aim, solver = aimForClearance, projectTarget, height, ...input
}: ResolveFixtureAimOptions): ResolvedFixtureAim | null {
  const target = 'longitude' in aim.target ? projectTarget?.(aim.target) : aim.target;
  if (!target) throw new Error('Geographic fixture aim needs a scene target projection.');
  const targetClearanceM = aim.targetClearanceM ?? DEFAULT_TARGET_CLEARANCE_M;
  const { origin } = input;
  const { x, z } = target;
  const dx = x - origin[0], dz = z - origin[2];
  const run = Math.hypot(dx, dz);
  if (!origin.every(Number.isFinite) || !Number.isFinite(run) || run === 0) {
    throw new Error('Fixture aim needs finite positions with distinct horizontal coordinates.');
  }
  if (!Number.isFinite(targetClearanceM) || targetClearanceM < 0) {
    throw new Error('Fixture aim needs a finite, non-negative target clearance.');
  }
  if (height) {
    const result = solver({ ...input, height, target, targetClearanceM });
    return result.direction.every(Number.isFinite) ? { ...result, corridorChecked: true } : null;
  }

  const dy = targetClearanceM - origin[1];
  const length = Math.hypot(dx, dy, dz);
  if (!Number.isFinite(length)) return null;
  const degrees = 180 / Math.PI;
  return {
    direction: [dx / length, dy / length, dz / length],
    elevationDeg: Math.atan2(dy, run) * degrees,
    bearingDeg: (Math.atan2(dx, -dz) * degrees + 360) % 360,
    achievedClearanceM: targetClearanceM,
    corridorChecked: false
  };
}
