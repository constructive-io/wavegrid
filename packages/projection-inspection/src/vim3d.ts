import { type BeamFootprint, type CompiledScene, evaluateFrame, type Heightfield, inspectBeam, type Vec3 } from '@vim3d/core';

import { clearStations, contactStations } from './contacts';
import type { AuthoredBeam, InspectBeam, LayerEvidence } from './index';

export function createVim3dQuery(
  field: Pick<Heightfield, 'sampleHeight'>,
  { terrainObjectId, buildings, stepM }: { terrainObjectId: string; buildings?: readonly BeamFootprint[]; stepM?: number }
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
      stepM,
      envelope: { ...envelope, radiusM: envelope.radiusM + fromM * Math.tan(envelope.spreadDeg * Math.PI / 180) }
    };
    const sampled = inspectBeam({ ...options, height: (x, z) => field.sampleHeight(x, z), includeSamples: true });
    let minimum = Number.isFinite(sampled.minClearanceM)
      ? { ...sampled.minClearanceAt, clearanceM: sampled.minClearanceM } : undefined;
    if (!minimum) {
      for (const sample of sampled.samples ?? []) {
        if (Number.isFinite(sample.clearanceM) && (!minimum || sample.clearanceM < minimum.clearanceM)) minimum = sample;
      }
    }
    const offsetDistance = <T extends { distanceM: number }>(location: T): T =>
      ({ ...location, distanceM: location.distanceM + fromM });
    const samples = sampled.samples ?? [];
    const clear: number[] = [];
    const missingRanges = sampled.missingDataRanges;
    let rangeIndex = 0;
    const fullyClear = samples.map(({ distanceM, clearanceM }) => {
      while (rangeIndex < missingRanges.length && missingRanges[rangeIndex][1] < distanceM) rangeIndex++;
      const missing = rangeIndex < missingRanges.length && missingRanges[rangeIndex][0] <= distanceM;
      const knownClear = clearanceM > 0 && !missing;
      if (knownClear) clear.push(distanceM + fromM);
      return knownClear;
    });
    let sampleIndex = 0;
    const terrain: LayerEvidence = {
      coverage: sampled.missingDataRanges.length
        ? (minimum || Number.isFinite(sampled.minClearanceAt.distanceM) ? 'partial' : 'unavailable')
        : 'sampled',
      intersections: sampled.intersections.map(({ point, distanceM }) => {
        while (sampleIndex < samples.length && samples[sampleIndex].distanceM <= distanceM) sampleIndex++;
        const stations = [distanceM + fromM];
        while (sampleIndex < samples.length) {
          const sample = samples[sampleIndex];
          if (fullyClear[sampleIndex]) break;
          // Vim3D keeps contact active through unknown stations, but only covered hits extend its confirmed end.
          if (sample.clearanceM <= 0) stations.push(sample.distanceM + fromM);
          sampleIndex++;
        }
        const location = { point, distanceM: stations[0], endDistanceM: stations[stations.length - 1], objectId: terrainObjectId };
        contactStations.set(location, stations);
        return location;
      }),
      ...(minimum && {
        minimumClearance: {
          ...offsetDistance(minimum), objectId: terrainObjectId
        }
      }),
      missingDataRanges: sampled.missingDataRanges.map(([start, end]) => [start + fromM, end + fromM])
    };
    clearStations.set(terrain, clear);
    if (!buildings) return { terrain };
    const objects = inspectBeam({ ...options, height: () => null, objects: buildings });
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
