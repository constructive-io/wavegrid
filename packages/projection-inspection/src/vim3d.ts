import { type CompiledScene, evaluateFrame, type Heightfield, type Vec3 } from '@vim3d/core';

import { mergeContacts } from './contacts';
import type { AuthoredBeam, InspectBeam, LayerEvidence, SampledClearance, SceneLocation } from './index';

export interface BeamFootprint {
  readonly objectId: string;
  readonly rings: ReadonlyArray<ReadonlyArray<readonly [x: number, z: number]>>;
  readonly minY: number;
  readonly maxY: number;
}

export type Vim3dInspectBeam = (options: {
  origin: Vec3;
  direction: Vec3;
  lengthM: number;
  envelope?: AuthoredBeam['envelope'];
  height: (x: number, z: number) => number | null;
  objects?: readonly BeamFootprint[];
  includeSamples?: boolean;
}) => {
  readonly intersections: ReadonlyArray<SceneLocation & { kind: 'terrain' | 'object' }>;
  readonly minClearanceM: number;
  readonly minClearanceAt: Omit<SceneLocation, 'objectId'>;
  readonly missingDataRanges: ReadonlyArray<readonly [startM: number, endM: number]>;
  readonly samples?: ReadonlyArray<Omit<SampledClearance, 'objectId'>>;
};

export function createVim3dQuery(
  inspect: Vim3dInspectBeam,
  field: Pick<Heightfield, 'sampleHeight'>,
  { terrainObjectId, buildings }: { terrainObjectId: string; buildings?: readonly BeamFootprint[] }
): InspectBeam {
  return (beam, { fromM, toM }) => {
    const { direction, envelope } = beam;
    const options = {
      origin: [
        beam.origin[0] + direction[0] * fromM,
        beam.origin[1] + direction[1] * fromM,
        beam.origin[2] + direction[2] * fromM
      ] as Vec3,
      direction,
      lengthM: toM - fromM,
      envelope: { ...envelope, radiusM: envelope.radiusM + fromM * Math.tan(envelope.spreadDeg * Math.PI / 180) }
    };
    const sampled = inspect({ ...options, height: (x, z) => field.sampleHeight(x, z), includeSamples: true });
    let minimum = Number.isFinite(sampled.minClearanceM)
      ? { ...sampled.minClearanceAt, clearanceM: sampled.minClearanceM } : undefined;
    if (!minimum) {
      for (const sample of sampled.samples ?? []) {
        if (Number.isFinite(sample.clearanceM) && (!minimum || sample.clearanceM < minimum.clearanceM)) minimum = sample;
      }
    }
    const offsetDistance = <T extends { distanceM: number }>(location: T): T =>
      ({ ...location, distanceM: location.distanceM + fromM });
    const terrain: LayerEvidence = {
      coverage: sampled.missingDataRanges.length
        ? (minimum || Number.isFinite(sampled.minClearanceAt.distanceM) ? 'partial' : 'unavailable')
        : 'sampled',
      intersections: sampled.intersections.filter(hit => hit.kind === 'terrain').map(({ point, distanceM }) =>
        ({ point, distanceM: distanceM + fromM, objectId: terrainObjectId })),
      ...(minimum && {
        minimumClearance: {
          ...offsetDistance(minimum), objectId: terrainObjectId
        }
      }),
      missingDataRanges: sampled.missingDataRanges.map(([start, end]) => [start + fromM, end + fromM])
    };
    if (!buildings) return { terrain };
    const objects = inspect({ ...options, height: () => null, objects: buildings });
    return {
      terrain,
      building: {
        coverage: 'sampled',
        intersections: objects.intersections.filter(hit => hit.kind === 'object').map(({ point, distanceM, objectId }) =>
          ({ point, distanceM: distanceM + fromM, objectId }))
      }
    };
  };
}

export function evaluateFixtureBeams(
  scene: CompiledScene,
  frame: number,
  isFixture: (path: string) => boolean,
  evaluate: typeof evaluateFrame = evaluateFrame
): AuthoredBeam[] {
  const result = evaluate(scene, frame);
  if ('diagnostics' in result) throw new Error(result.diagnostics.map(({ message }) => message).join('\n'));
  return result.value.objects.flatMap(({ path, beam }) => {
    if (!beam?.enabled || beam.length <= 0 || !Number.isFinite(beam.length) || !isFixture(path)) return [];
    return [{
      id: path,
      origin: beam.origin,
      direction: beam.direction,
      lengthM: beam.length,
      envelope: { radiusM: beam.width / 2, spreadDeg: beam.spread }
    }];
  });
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
    const spread = Math.tan(envelope.spreadDeg * Math.PI / 180);
    const missing: [number, number][] = [];
    let minimumClearance: SampledClearance | undefined;
    const contacts: { entry: SceneLocation; endM: number; track: number }[] = [];

    for (const [track, offset] of offsets.entries()) {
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
      const distanceAt = (t: number) => fromM + t * (toM - fromM);
      const sampleAt = (t: number) => {
        const [x, , z] = pointAt(distanceAt(t));
        return field.sampleHeight(x, z);
      };
      const heights = samples.map(sampleAt);
      let previous: SampledClearance | undefined;
      let contact: typeof contacts[number] | undefined;
      let priorDistance = fromM;
      for (const [index, t] of samples.entries()) {
        const distanceM = distanceAt(t);
        const [x, y, z] = pointAt(distanceM);
        let ground = heights[index];
        if (ground === null && index % 2 === 0) {
          // Recover a rounded boundary from two interior samples on the same planar triangle.
          for (const adjacent of [index - 1, index + 1]) {
            const midpoint = heights[adjacent];
            if (midpoint == null) continue;
            const quarter = sampleAt((t + samples[adjacent]) / 2);
            if (quarter === null) continue;
            ground = 2 * quarter - midpoint;
            break;
          }
        }
        if (ground === null || (!previous && distanceM > fromM)) missing.push([priorDistance, distanceM]);
        priorDistance = distanceM;
        if (ground === null) {
          previous = undefined;
          contact = undefined;
          continue;
        }
        const clearanceM = y - ground;
        const current: SampledClearance = { point: [x, ground, z], distanceM, clearanceM, objectId };
        if (!minimumClearance || clearanceM < minimumClearance.clearanceM) minimumClearance = current;
        if (clearanceM <= 0 && !contact) {
          const hitDistance = previous ? crossingDistance(previous, current) : distanceM;
          contact = {
            entry: { point: pointAt(hitDistance), distanceM: hitDistance, objectId },
            endM: distanceM,
            track
          };
          contacts.push(contact);
        } else if (contact) {
          if (clearanceM <= 0) contact.endM = distanceM;
          else {
            contact.endM = crossingDistance(previous!, current);
            contact = undefined;
          }
        }
        previous = current;
      }
    }
    const intersections = mergeContacts(contacts.map(({ entry, endM, track }) => ({
      location: {
        ...entry, endDistanceM: endM,
        traces: [{ id: track, fromM: entry.distanceM, toM: endM, clippedEntry: entry.distanceM === fromM && endM > fromM }]
      }
    })), envelope).map(({ location }) => location);
    const missingDataRanges: [number, number][] = [];
    for (const range of missing.sort((a, b) => a[0] - b[0])) {
      const last = missingDataRanges[missingDataRanges.length - 1];
      if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
      else missingDataRanges.push(range);
    }
    return {
      terrain: {
        coverage: minimumClearance ? (missing.length ? 'partial' : 'sampled') : 'unavailable',
        intersections,
        minimumClearance,
        missingDataRanges
      }
    };
  };
}

function crossingDistance(a: SampledClearance, b: SampledClearance): number {
  return a.distanceM + (b.distanceM - a.distanceM) * a.clearanceM / (a.clearanceM - b.clearanceM);
}
