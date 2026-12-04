import { getPresetNames, resolveLayout } from './presets';
import { asNumber, asObject, findFixtureFrame, fixtureFrames, parseSiteLayout, type SiteLayout } from './site-layout';
import type { Layout, LayoutSpec } from './types';

export type Vector3 = [number, number, number];

export interface SceneView {
  name: string;
  position: Vector3;
  target: Vector3;
}

export interface SceneEnvironment {
  groundColor?: number;
}

export interface SceneNode {
  name?: string;
  position?: Vector3;
  rotation?: Vector3;
  scale?: Vector3;
  children?: SceneNode[];
  mesh?: {
    shape:
      | { kind: 'box'; size: Vector3 }
      | { kind: 'cone'; radius: number; height: number; segments: number }
      | { kind: 'ring'; innerRadius: number; outerRadius: number };
    color: number;
    powerId?: string;
    unlit?: boolean;
  };
}

export interface ParsedSceneFile {
  name: string;
  layout: Layout;
  site?: SiteLayout;
  positions?: Vector3[];
  nodes: SceneNode[];
  camera?: SceneView[];
  environment: SceneEnvironment;
}

export function parseSceneFile(raw: unknown): ParsedSceneFile {
  const file = asObject(raw, 'scene');
  if (file.wavegrid !== 'scene' || file.version !== 1) {
    throw new Error('Expected a Wavegrid scene file (version 1).');
  }
  const name = nonEmptyString(file.name, 'name');
  const layout = parseLayout(file.layout);
  if (file.siteLayout !== undefined && file.fixturePositions !== undefined) {
    throw new Error('Specify siteLayout or fixturePositions, not both.');
  }
  const site = file.siteLayout === undefined ? undefined : parseSiteLayout(file.siteLayout);
  const positions = file.fixturePositions === undefined ? undefined : list(file.fixturePositions, 'fixturePositions', vector);
  if (positions && positions.length !== layout.count) {
    throw new Error(`fixturePositions must have one entry per fixture (expected ${layout.count}).`);
  }
  const nodes = file.nodes === undefined ? [] : list(file.nodes, 'nodes', parseNode);
  const camera = file.camera === undefined ? undefined : list(file.camera, 'camera', parseView);
  if (camera?.length === 0) throw new Error('camera must have at least one view.');
  const environment = file.environment === undefined ? undefined : asObject(file.environment, 'environment');
  const groundColor = environment?.groundColor === undefined ? undefined : color(environment.groundColor, 'environment.groundColor');
  if (site?.frames.length) {
    const frames = fixtureFrames(site.frames);
    for (const fixture of layout.fixtures) {
      if (!findFixtureFrame(fixture.label, frames)) {
        throw new Error(`Fixture "${fixture.label}" has no matching site frame.`);
      }
    }
  }
  return { name, layout, site, positions, nodes, camera, environment: { groundColor } };
}

function parseLayout(raw: unknown): Layout {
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
    kind: 'fixtures', topology: topology as LayoutSpec['topology'],
    id: optionalString(layout.id, 'layout.id'),
    name: optionalString(layout.name, 'layout.name'),
    perimeter: layout.perimeter === undefined ? undefined : list(layout.perimeter, 'layout.perimeter', index),
    fixtures: list(layout.fixtures, 'layout.fixtures', (raw, path) => {
      const fixture = asObject(raw, path);
      const { kind } = fixture;
      if (kind !== undefined && kind !== 'cannon' && kind !== 'projector') {
        throw new Error(`${path}.kind must be cannon or projector.`);
      }
      const row = optionalIndex(fixture.row, `${path}.row`);
      const col = optionalIndex(fixture.col, `${path}.col`);
      if ((row === undefined) !== (col === undefined)) throw new Error(`${path} must give both row and col or neither.`);
      return {
        x: asNumber(fixture.x, `${path}.x`), y: asNumber(fixture.y, `${path}.y`), row, col,
        kind: kind as 'cannon' | 'projector' | undefined,
        label: optionalString(fixture.label, `${path}.label`),
        ring: optionalIndex(fixture.ring, `${path}.ring`)
      };
    })
  };
  return resolveLayout(spec);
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
  const powerId = optionalString(mesh.powerId, `${path}.powerId`);
  if (unlit && powerId) throw new Error(`${path}.powerId requires a lit material.`);
  return { color: color(mesh.color, `${path}.color`), unlit: unlit as boolean | undefined, powerId, shape: parseShape(mesh.shape, `${path}.shape`) };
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

function list<T>(value: unknown, path: string, parse: (entry: unknown, path: string) => T): T[] {
  if (!Array.isArray(value)) throw new Error(`${path} must be an array.`);
  return value.map((entry, i) => parse(entry, `${path}[${i}]`));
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
