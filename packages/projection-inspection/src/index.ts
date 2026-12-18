import { type GeoOrigin, sceneToGeodetic, type Vec3 } from '@constructive-3d/core';

import { clearStations, clipContactAtClearStation, mergeContacts } from './contacts';

export { createC3dQuery, evaluateFixtureBeams } from './c3d';
export type { BeamFootprint } from '@constructive-3d/core';

export const evidenceNotice = 'Simulation / scene evidence only. Not laser safety certification.';

export interface AuthoredBeam {
  readonly id: string;
  readonly origin: Vec3;
  readonly direction: Vec3;
  readonly lengthM: number;
  readonly envelope: { readonly radiusM: number; readonly spreadDeg: number };
}

export type SceneLayer = 'terrain' | 'building' | 'aircraft' | 'airspace';

export interface InspectionWindow {
  readonly fromM: number;
  readonly toM: number;
}

export interface SceneLocation {
  readonly point: Vec3;
  readonly distanceM: number;
  readonly objectId: string;
  readonly endDistanceM?: number;
}

export interface SampledClearance extends SceneLocation {
  readonly clearanceM: number;
}

export interface LayerEvidence {
  readonly coverage: 'sampled' | 'partial' | 'unavailable';
  readonly intersections: readonly SceneLocation[];
  readonly minimumClearance?: SampledClearance;
  readonly missingDataRanges?: ReadonlyArray<readonly [startM: number, endM: number]>;
}

export type InspectBeam = (
  beam: AuthoredBeam,
  window: InspectionWindow
) => Partial<Record<SceneLayer, LayerEvidence>>;

export interface InspectionRule {
  readonly layer: SceneLayer;
  readonly marginM: number;
  readonly window?: InspectionWindow;
}

export interface Finding {
  readonly layer: SceneLayer;
  readonly kind: 'intersection' | 'insufficient-clearance' | 'incomplete-coverage';
  readonly location?: SceneLocation;
  readonly clearanceM?: number;
  readonly marginM: number;
}

export interface ProjectionReport {
  readonly notice: typeof evidenceNotice;
  readonly beam: AuthoredBeam;
  readonly status: 'issue' | 'unknown' | 'no-issues-in-sampled-scope';
  readonly checks: ReadonlyArray<{ rule: InspectionRule; window: InspectionWindow; evidence: LayerEvidence }>;
  readonly findings: readonly Finding[];
}

function beamDirection(beam: AuthoredBeam): Vec3 {
  const norm = Math.hypot(...beam.direction);
  const { radiusM, spreadDeg } = beam.envelope;
  if (!beam.id || !beam.origin.every(Number.isFinite) || !Number.isFinite(norm) || norm <= 0 ||
      !Number.isFinite(beam.lengthM) || beam.lengthM <= 0 || !Number.isFinite(radiusM) || radiusM < 0 ||
      !Number.isFinite(spreadDeg) || spreadDeg < 0 || spreadDeg >= 90) {
    throw new Error('Invalid authored beam.');
  }
  return [beam.direction[0] / norm, beam.direction[1] / norm, beam.direction[2] / norm];
}

export function inspectProjection(input: AuthoredBeam, rules: readonly InspectionRule[], inspectBeam: InspectBeam): ProjectionReport {
  if (!rules.length) throw new Error('At least one inspection rule is required.');
  const beam = { ...input, direction: beamDirection(input) };
  const findings: Finding[] = [];
  const clearByLayer = new Map<SceneLayer, Set<number>>();
  const results = new Map<string, ReturnType<InspectBeam>>();
  const checks = rules.map(rule => {
    const { layer, marginM, window = { fromM: 0, toM: beam.lengthM } } = rule;
    const { fromM, toM } = window;
    if (!Number.isFinite(marginM) || marginM < 0 || !Number.isFinite(fromM) ||
        !Number.isFinite(toM) || fromM < 0 || fromM >= toM || toM > beam.lengthM) {
      throw new Error('Invalid inspection rule margin or distance window.');
    }

    const key = `${fromM}:${toM}`;
    let layers = results.get(key);
    if (!layers) {
      layers = inspectBeam(beam, window);
      results.set(key, layers);
    }
    const evidence: LayerEvidence = layers[layer] ?? {
      coverage: 'unavailable', intersections: [], missingDataRanges: [[fromM, toM]]
    };
    const clear = clearStations.get(evidence);
    if (clear?.length) {
      const distances = clearByLayer.get(layer) ?? new Set<number>();
      for (const distance of clear) distances.add(distance);
      clearByLayer.set(layer, distances);
    }
    for (const location of evidence.intersections) {
      findings.push({ kind: 'intersection', layer, location, marginM });
    }
    const minimum = evidence.minimumClearance;
    if (minimum && minimum.clearanceM < marginM && (marginM > 0 || !evidence.intersections.length)) {
      findings.push({ kind: 'insufficient-clearance', layer, location: minimum, clearanceM: minimum.clearanceM, marginM });
    }
    if (evidence.coverage !== 'sampled' || evidence.missingDataRanges?.length || (!minimum && marginM > 0)) {
      findings.push({ kind: 'incomplete-coverage', layer, marginM });
    }
    return { rule, window, evidence };
  });

  const status = findings.some(finding => finding.kind !== 'incomplete-coverage') ? 'issue'
    : findings.length ? 'unknown' : 'no-issues-in-sampled-scope';
  return { notice: evidenceNotice, beam, status, checks,
    findings: mergeContactFindings(findings, beam.envelope, clearByLayer) };
}

function mergeContactFindings(
  findings: readonly Finding[], envelope: AuthoredBeam['envelope'], clearByLayer: ReadonlyMap<SceneLayer, Set<number>>
): Finding[] {
  const sortedClear = new Map([...clearByLayer].map(([layer, clear]) => [layer, [...clear].sort((a, b) => a - b)]));
  const groups = new Map<string, { index: number; location: SceneLocation }[]>();
  const merged = [...findings];
  const retained = new Set<number>();
  findings.forEach(({ kind, layer, location }, index) => {
    if (kind !== 'intersection' || !location) return;
    const key = `${layer}:${location.objectId}`;
    const contact = { index, location: clipContactAtClearStation(location, sortedClear.get(layer) ?? []) };
    const group = groups.get(key);
    if (group) group.push(contact);
    else groups.set(key, [contact]);
  });
  for (const contacts of groups.values()) {
    for (const { index, location } of mergeContacts(contacts, envelope)) {
      retained.add(index);
      merged[index] = { ...merged[index], location };
    }
  }
  return merged.filter(({ kind }, index) => kind !== 'intersection' || retained.has(index));
}

export function findingsGeoJson(reports: readonly ProjectionReport[], origin: GeoOrigin) {
  return {
    type: 'FeatureCollection' as const,
    features: reports.flatMap(({ beam, findings, notice }) => findings.flatMap(finding => {
      if (!finding.location) return [];
      const { point, distanceM, objectId } = finding.location;
      const { lon, lat, elevation } = sceneToGeodetic(origin, point);
      return [{
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [lon, lat, elevation] },
        properties: {
          beamId: beam.id, kind: finding.kind, layer: finding.layer, objectId, distanceM, marginM: finding.marginM,
          ...(finding.clearanceM === undefined ? {} : { clearanceM: finding.clearanceM }), notice
        }
      }];
    }))
  };
}

export function issueMarkerCommands(reports: readonly ProjectionReport[]): string[] {
  const vector = (point: Vec3) => point.map(value => value.toFixed(6)).join(' ');
  return [
    `# ${evidenceNotice}`,
    ...reports.flatMap(({ beam, findings }, index) => {
      const locations = findings.flatMap(({ kind, location }) => location ? [{ kind, ...location }] : []);
      const location = locations.filter(({ kind }) => kind === 'intersection')
        .sort((a, b) => a.distanceM - b.distanceM)[0] ?? locations[0];
      if (!location) return [];
      const { distanceM, point } = location;
      return [
        ...(distanceM > 0 ? [
          'add beam', `name projection-issue-${index + 1}-segment`, `position ${vector(beam.origin)}`,
          `beam aim ${vector(beam.direction)}`, `beam length ${distanceM}`,
          'beam width 3', 'beam intensity 0.6', 'diffuse 1 0.02 0.02 1'
        ] : []),
        'add sphere 16 16 24', `name projection-issue-${index + 1}-point`, `position ${vector(point)}`,
        'diffuse 1 0.02 0.02 1', 'ambient 1 0.02 0.02 1'
      ];
    })
  ];
}
