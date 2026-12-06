import { type CompiledScene, evaluateFrame, type Heightfield, type Vec3 } from '@vim3d/core';

import type { AuthoredBeam, InspectBeam, SampledClearance, SceneLocation } from './index';

export function evaluateFixtureBeams(
  scene: CompiledScene,
  frame: number,
  isFixture: (path: string) => boolean,
  evaluate: typeof evaluateFrame = evaluateFrame
): AuthoredBeam[] {
  const result = evaluate(scene, frame);
  if ('diagnostics' in result) throw new Error(result.diagnostics.map(({ message }) => message).join('\n'));
  return result.value.objects.flatMap(({ path, beam }) => beam?.enabled && isFixture(path) ? [{
    id: path,
    origin: beam.origin,
    direction: beam.direction,
    lengthM: beam.length,
    envelope: { radiusM: beam.width / 2, halfAngleDeg: beam.spread }
  }] : []);
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function createHeightfieldQuery(field: Pick<Heightfield, 'sampleHeight' | 'segmentBreaks'>, objectId: string): InspectBeam {
  return (beam, { fromM, toM }) => {
    const { direction, origin, envelope } = beam;
    const side = cross(direction, Math.abs(direction[1]) < 0.99 ? [0, 1, 0] : [1, 0, 0]);
    const norm = Math.hypot(...side);
    const right: Vec3 = [side[0] / norm, side[1] / norm, side[2] / norm];
    const up = cross(right, direction);
    const offsets: Vec3[] = [[0, 0, 0], right, up, [-right[0], -right[1], -right[2]], [-up[0], -up[1], -up[2]]];
    const spread = Math.tan(envelope.halfAngleDeg * Math.PI / 180);
    const missing: [number, number][] = [];
    let minimumClearance: SampledClearance | undefined;
    let nearest: SceneLocation | undefined;

    for (const offset of offsets) {
      const pointAt = (distanceM: number): Vec3 => {
        const radius = envelope.radiusM + distanceM * spread;
        return [
          origin[0] + direction[0] * distanceM + offset[0] * radius,
          origin[1] + direction[1] * distanceM + offset[1] * radius,
          origin[2] + direction[2] * distanceM + offset[2] * radius
        ];
      };
      const breaks = field.segmentBreaks(pointAt(fromM), pointAt(toM));
      const samples = breaks.flatMap((t, i) => i ? [(breaks[i - 1] + t) / 2, t] : [t]);
      let previous: SampledClearance | undefined;
      let priorDistance = fromM;
      for (const t of samples) {
        const distanceM = fromM + t * (toM - fromM);
        const [x, y, z] = pointAt(distanceM);
        const ground = field.sampleHeight(x, z);
        if (ground === null || (!previous && distanceM > fromM)) missing.push([priorDistance, distanceM]);
        priorDistance = distanceM;
        if (ground === null) {
          previous = undefined;
          continue;
        }
        const clearanceM = y - ground;
        const current: SampledClearance = { point: [x, ground, z], distanceM, clearanceM, objectId };
        if (!minimumClearance || clearanceM < minimumClearance.clearanceM) minimumClearance = current;
        if (clearanceM <= 0) {
          const hitDistance = previous && previous.clearanceM > 0
            ? previous.distanceM + (distanceM - previous.distanceM) * previous.clearanceM / (previous.clearanceM - clearanceM)
            : distanceM;
          if (!nearest || hitDistance < nearest.distanceM) {
            nearest = { point: hitDistance === distanceM ? current.point : pointAt(hitDistance), distanceM: hitDistance, objectId };
          }
        }
        previous = current;
      }
    }
    const missingDataRanges: [number, number][] = [];
    for (const range of missing.sort((a, b) => a[0] - b[0])) {
      const last = missingDataRanges[missingDataRanges.length - 1];
      if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
      else missingDataRanges.push(range);
    }
    return {
      terrain: {
        coverage: minimumClearance ? (missing.length ? 'partial' : 'sampled') : 'unavailable',
        intersections: nearest ? [nearest] : [],
        minimumClearance,
        missingDataRanges
      }
    };
  };
}
