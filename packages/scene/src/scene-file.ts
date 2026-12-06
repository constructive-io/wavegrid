import { getPresetNames, type Layout, type LayoutSpec, resolveLayout } from '@wavegrid/layout/client';

import { asNumber, asObject, parseSiteLayout, placeFixturesOnFrames } from './site-layout';
import type { ParsedFixtureAim, ParsedSceneContent, ParsedSceneFile, SceneNode, SceneView, Vector3 } from './types';

export const DEFAULT_TARGET_CLEARANCE_M = 152.4;

export function parseSceneFile(raw: unknown, { ignoreFixtureAim = false } = {}): ParsedSceneFile {
  const file = asObject(raw, 'scene');
  if (file.wavegrid !== 'scene' || file.version !== 1) {
    throw new Error('Expected a Wavegrid scene file (version 1).');
  }
  const fixtureAims: ParsedSceneFile['fixtureAims'] = ignoreFixtureAim ? undefined : {};
  const layout = parseLayout(file.layout, fixtureAims);
  if (file.siteLayout !== undefined && file.fixturePositions !== undefined) {
    throw new Error('Specify siteLayout or fixturePositions, not both.');
  }
  const site = file.siteLayout === undefined ? undefined : parseSiteLayout(file.siteLayout);
  const positions = file.fixturePositions === undefined ? undefined : list(file.fixturePositions, 'fixturePositions', vector);
  if (positions && positions.length !== layout.count) {
    throw new Error(`fixturePositions must have one entry per fixture (expected ${layout.count}).`);
  }
  return {
    ...parseSceneContent(file), layout, siteLayout: site,
    fixturePositions: positions ?? placeFixturesOnFrames(layout, site?.frames ?? []),
    ...(fixtureAims && Object.keys(fixtureAims).length > 0 && { fixtureAims })
  };
}

export function parseSceneContent(raw: unknown): ParsedSceneContent {
  const file = asObject(raw, 'scene');
  const name = nonEmptyString(file.name, 'name');
  const nodes = file.nodes === undefined ? [] : list(file.nodes, 'nodes', parseNode);
  const camera = file.camera === undefined ? undefined : list(file.camera, 'camera', parseView);
  if (camera?.length === 0) throw new Error('camera must have at least one view.');
  const environment = file.environment === undefined ? undefined : asObject(file.environment, 'environment');
  const groundColor = environment?.groundColor === undefined ? undefined : color(environment.groundColor, 'environment.groundColor');
  return { name, nodes, camera, environment: { groundColor } };
}

function parseLayout(raw: unknown, fixtureAims: ParsedSceneFile['fixtureAims']): Layout {
  const layout = asObject(raw, 'layout');
  if (layout.kind === undefined && typeof layout.preset === 'string' && getPresetNames().includes(layout.preset)) {
    return resolveLayout({ preset: layout.preset });
  }
  if (layout.kind !== 'fixtures' || layout.preset !== undefined) {
    throw new Error('layout must specify a known preset or kind "fixtures".');
  }
  const { topology } = layout;
  if (topology !== undefined && topology !== 'grid' && topology !== 'ring' && topology !== 'filledRing' && topology !== 'rings') {
    throw new Error('layout.topology must be grid, ring, filledRing or rings.');
  }
  const spec: LayoutSpec = {
    kind: 'fixtures', topology,
    id: optionalString(layout.id, 'layout.id'),
    name: optionalString(layout.name, 'layout.name'),
    perimeter: layout.perimeter === undefined ? undefined : list(layout.perimeter, 'layout.perimeter', index),
    fixtures: list(layout.fixtures, 'layout.fixtures', (raw, path, fixtureIndex) => {
      const fixture = asObject(raw, path);
      const { kind } = fixture;
      if (kind !== undefined && kind !== 'cannon' && kind !== 'projector') {
        throw new Error(`${path}.kind must be cannon or projector.`);
      }
      const row = optionalIndex(fixture.row, `${path}.row`);
      const col = optionalIndex(fixture.col, `${path}.col`);
      if ((row === undefined) !== (col === undefined)) throw new Error(`${path} must give both row and col or neither.`);
      const label = optionalString(fixture.label, `${path}.label`);
      if (fixtureAims && fixture.aim !== undefined) {
        if (label === undefined) throw new Error(`${path}.aim requires a fixture label.`);
        fixtureAims[fixtureIndex] = parseFixtureAim(fixture.aim, `${path}.aim`);
      }
      return {
        x: asNumber(fixture.x, `${path}.x`), y: asNumber(fixture.y, `${path}.y`), row, col, kind,
        label,
        ring: optionalIndex(fixture.ring, `${path}.ring`)
      };
    })
  };
  return resolveLayout(spec);
}

function parseFixtureAim(raw: unknown, path: string): ParsedFixtureAim {
  const aim = asObject(raw, path);
  if (aim.mode !== 'terrain-clearance') throw new Error(`${path}.mode must be terrain-clearance.`);
  const targetPath = `${path}.target`;
  const target = asObject(aim.target, targetPath);
  const geographic = 'longitude' in target || 'latitude' in target;
  const local = 'x' in target || 'z' in target;
  if (geographic === local) throw new Error(`${targetPath} must use either longitude/latitude or x/z.`);
  const targetClearanceM = aim.targetClearanceM === undefined
    ? DEFAULT_TARGET_CLEARANCE_M
    : asNumber(aim.targetClearanceM, `${path}.targetClearanceM`);
  if (targetClearanceM < 0) throw new Error(`${path}.targetClearanceM must be non-negative.`);
  if (local) return {
    mode: aim.mode, target: { x: asNumber(target.x, `${targetPath}.x`), z: asNumber(target.z, `${targetPath}.z`) },
    targetClearanceM
  };
  const longitude = asNumber(target.longitude, `${targetPath}.longitude`);
  const latitude = asNumber(target.latitude, `${targetPath}.latitude`);
  if (Math.abs(longitude) > 180 || Math.abs(latitude) > 90) {
    throw new Error(`${targetPath} longitude/latitude are out of range.`);
  }
  return { mode: aim.mode, target: { longitude, latitude }, targetClearanceM };
}

function parseView(raw: unknown, path: string): SceneView {
  const view = asObject(raw, path);
  const position = vector(view.position, `${path}.position`);
  const target = vector(view.target, `${path}.target`);
  if (position.every((value, i) => value === target[i])) throw new Error(`${path}.target must differ from position.`);
  return { name: nonEmptyString(view.name, `${path}.name`), position, target };
}

function parseNode(raw: unknown, path: string): SceneNode {
  const node = asObject(raw, path);
  return {
    name: optionalString(node.name, `${path}.name`),
    position: node.position === undefined ? undefined : vector(node.position, `${path}.position`),
    rotation: node.rotation === undefined ? undefined : vector(node.rotation, `${path}.rotation`),
    scale: node.scale === undefined ? undefined : vector(node.scale, `${path}.scale`),
    mesh: node.mesh === undefined ? undefined : parseMesh(node.mesh, `${path}.mesh`),
    children: node.children === undefined ? undefined : list(node.children, `${path}.children`, parseNode)
  };
}

function parseMesh(raw: unknown, path: string): NonNullable<SceneNode['mesh']> {
  const mesh = asObject(raw, path);
  const unlit = mesh.unlit;
  if (unlit !== undefined && typeof unlit !== 'boolean') throw new Error(`${path}.unlit must be a boolean.`);
  const doubleSided = mesh.doubleSided;
  if (doubleSided !== undefined && typeof doubleSided !== 'boolean') throw new Error(`${path}.doubleSided must be a boolean.`);
  const powerId = optionalString(mesh.powerId, `${path}.powerId`);
  if (unlit && powerId) throw new Error(`${path}.powerId requires a lit material.`);
  return { color: color(mesh.color, `${path}.color`), unlit, powerId, doubleSided, shape: parseShape(mesh.shape, `${path}.shape`) };
}

function parseShape(raw: unknown, path: string): NonNullable<SceneNode['mesh']>['shape'] {
  const shape = asObject(raw, path);
  switch (shape.kind) {
  case 'box': {
    const size = vector(shape.size, `${path}.size`);
    if (size.some(n => n <= 0)) throw new Error(`${path}.size must be positive on every axis.`);
    return { kind: shape.kind, size };
  }
  case 'cone': {
    const segments = index(shape.segments, `${path}.segments`);
    if (segments < 3 || segments > 256) throw new Error(`${path}.segments must be between 3 and 256.`);
    return {
      kind: shape.kind, segments,
      radius: positive(shape.radius, `${path}.radius`), height: positive(shape.height, `${path}.height`)
    };
  }
  case 'ring': {
    const innerRadius = positive(shape.innerRadius, `${path}.innerRadius`);
    const outerRadius = positive(shape.outerRadius, `${path}.outerRadius`);
    if (innerRadius >= outerRadius) throw new Error(`${path}.outerRadius must be greater than innerRadius.`);
    return { kind: shape.kind, innerRadius, outerRadius };
  }
  default:
    throw new Error(`${path}.kind must be box, cone or ring.`);
  }
}

function nonEmptyString(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${path} must be a non-empty string.`);
  return value;
}

function optionalString(value: unknown, path: string): string | undefined {
  return value === undefined ? undefined : nonEmptyString(value, path);
}

function list<T>(value: unknown, path: string, parse: (entry: unknown, path: string, index: number) => T): T[] {
  if (!Array.isArray(value)) throw new Error(`${path} must be an array.`);
  return value.map((entry, i) => parse(entry, `${path}[${i}]`, i));
}

function vector(value: unknown, path: string): Vector3 {
  const entries = list(value, path, asNumber);
  if (entries.length !== 3) throw new Error(`${path} must have three coordinates.`);
  return [entries[0], entries[1], entries[2]];
}

function index(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${path} must be a non-negative integer.`);
  }
  return value;
}

function optionalIndex(value: unknown, path: string): number | undefined {
  return value === undefined ? undefined : index(value, path);
}

function color(value: unknown, path: string): number {
  const rgb = index(value, path);
  if (rgb > 0xffffff) throw new Error(`${path} must be a 24-bit RGB integer.`);
  return rgb;
}

function positive(value: unknown, path: string): number {
  const size = asNumber(value, path);
  if (size <= 0) throw new Error(`${path} must be positive.`);
  return size;
}
