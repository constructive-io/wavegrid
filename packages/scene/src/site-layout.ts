import type { Fixture, Layout } from '@wavegrid/layout/client';

import type { Vector3 } from './types';

export interface SitePoint {
  x: number;
  z: number;
}

export interface SiteFootprint extends SitePoint {
  width: number;
  depth: number;
  yaw: number;
}

export interface SiteFrame extends SiteFootprint {
  id: string;
}

export interface SiteBubbleMachine extends SitePoint {
  id: string;
  plugId: string;
  yaw: number;
}

export interface SiteLayout {
  frames: SiteFrame[];
  bubbleMachines: SiteBubbleMachine[];
  generator?: { center: SitePoint; fence: SiteFootprint };
  cableRamp: SitePoint[][];
  tent?: SiteFootprint;
  barricade?: SiteFootprint;
  holidayTree?: SitePoint;
  photoZone?: SitePoint;
}

export const FRAME_DECK_HEIGHT = 0.75;

export function asObject(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${path} must be an object`);
  }
  return value as Record<string, unknown>;
}

export function asNumber(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${path} must be a finite number`);
  }
  return value;
}

export function parseSiteLayout(raw: unknown): SiteLayout {
  const site = asObject(raw, 'siteLayout');
  const reference = site.reference === undefined ? undefined : asObject(site.reference, 'siteLayout.reference');
  // Align the measured frame row with the scene's +Z axis.
  const axis = asNumber(reference?.frameRowBearingDegTrue ?? 180, 'frame row bearing') * Math.PI / 180;
  const sin = Math.sin(axis);
  const cos = Math.cos(axis);

  function point(rawPoint: unknown, path: string): SitePoint {
    const p = asObject(rawPoint, path);
    const east = asNumber(p.eastM, `${path}.eastM`);
    const north = asNumber(p.northM, `${path}.northM`);
    return { x: north * sin - east * cos, z: east * sin + north * cos };
  }

  function metres(value: unknown, path: string): number {
    const size = asNumber(asObject(value, path).m, `${path}.m`);
    if (size <= 0) throw new Error(`${path}.m must be positive`);
    return size;
  }

  function footprint(value: unknown, path: string): SiteFootprint {
    const box = asObject(value, path);
    return {
      ...point(box.center, `${path}.center`),
      width: metres(box.width, `${path}.width`),
      depth: metres(box.depth, `${path}.depth`),
      yaw: axis - asNumber(box.depthBearingDegTrue, `${path}.depthBearingDegTrue`) * Math.PI / 180
    };
  }

  function route(value: unknown, path: string): SitePoint[] {
    const { points } = asObject(value, path);
    if (!Array.isArray(points) || points.length < 2) {
      throw new Error(`${path}.points must contain at least two points`);
    }
    return points.map((p, i) => point(p, `${path}.points[${i}]`));
  }

  const frames: SiteFrame[] = [];
  const ids = new Set<string>();
  if (site.frames !== undefined) {
    if (!Array.isArray(site.frames)) throw new Error('siteLayout.frames must be a list');
    site.frames.forEach((value, i) => {
      const path = `siteLayout.frames[${i}]`;
      const frame = asObject(value, path);
      if (typeof frame.id !== 'string' || !frame.id || ids.has(frame.id)) {
        throw new Error(`${path}.id must be a unique frame ID`);
      }
      ids.add(frame.id);
      frames.push({ id: frame.id, ...footprint(frame, path) });
    });
  }

  const result: SiteLayout = { frames, bubbleMachines: [], cableRamp: [] };
  if (site.bubbleMachines !== undefined) {
    if (!Array.isArray(site.bubbleMachines)) throw new Error('siteLayout.bubbleMachines must be a list');
    const machineIds = new Set<string>();
    site.bubbleMachines.forEach((value, i) => {
      const path = `siteLayout.bubbleMachines[${i}]`;
      const machine = asObject(value, path);
      if (typeof machine.id !== 'string' || !machine.id.trim() || machineIds.has(machine.id)) {
        throw new Error(`${path}.id must be a unique machine ID`);
      }
      const plugId = machine.plugId ?? machine.id;
      if (typeof plugId !== 'string' || !plugId.trim()) throw new Error(`${path}.plugId must be a non-empty string`);
      const frame = frames.find(frame => frame.id === machine.frameId);
      if (!frame) throw new Error(`${path}.frameId must name a site frame`);
      const right = asNumber(machine.rightM, `${path}.rightM`);
      const depth = asNumber(machine.depthM, `${path}.depthM`);
      machineIds.add(machine.id);
      result.bubbleMachines.push({ id: machine.id, plugId, yaw: frame.yaw, ...offsetPoint(frame, right, depth) });
    });
  }
  if (site.generator !== undefined) {
    const generator = asObject(site.generator, 'siteLayout.generator');
    result.generator = {
      center: point(generator.center, 'siteLayout.generator.center'),
      fence: footprint(generator.fence, 'siteLayout.generator.fence')
    };
  }
  if (site.cableRamp !== undefined) {
    const ramp = asObject(site.cableRamp, 'siteLayout.cableRamp');
    result.cableRamp.push(route(ramp.trunkFromFence, 'siteLayout.cableRamp.trunkFromFence'));
    if (ramp.drops !== undefined) {
      if (!Array.isArray(ramp.drops)) throw new Error('siteLayout.cableRamp.drops must be a list');
      ramp.drops.forEach((drop, i) => result.cableRamp.push(route(drop, `siteLayout.cableRamp.drops[${i}]`)));
    }
  }
  if (site.tent !== undefined) result.tent = footprint(site.tent, 'siteLayout.tent');
  if (site.barricade !== undefined) result.barricade = footprint(site.barricade, 'siteLayout.barricade');
  if (site.holidayTree !== undefined) {
    result.holidayTree = point(asObject(site.holidayTree, 'siteLayout.holidayTree').center, 'siteLayout.holidayTree.center');
  }
  if (site.photoZone !== undefined) {
    result.photoZone = point(asObject(site.photoZone, 'siteLayout.photoZone').labelPosition, 'siteLayout.photoZone.labelPosition');
  }
  return result;
}

export function offsetPoint({ x, z, yaw }: SiteFootprint, right: number, depth: number): SitePoint {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return { x: x + right * cos + depth * sin, z: z - right * sin + depth * cos };
}

export function fixturesByFrame(layout: Layout, frames: readonly SiteFrame[]): Map<SiteFrame, Fixture[]> {
  const sorted = [...frames].sort((a, b) => b.id.length - a.id.length);
  const mounts = new Map(sorted.map(frame => [frame, [] as Fixture[]]));
  for (const fixture of layout.fixtures) {
    const frame = sorted.find(({ id }) => fixture.label === id || fixture.label.startsWith(`${id}-`));
    if (!frame) throw new Error(`Fixture "${fixture.label}" has no matching site frame.`);
    mounts.get(frame)!.push(fixture);
  }
  return mounts;
}

export function placeFixturesOnFrames(layout: Layout, frames: readonly SiteFrame[]): Vector3[] | undefined {
  if (!frames.length) return undefined;
  const positions: Vector3[] = [];
  for (const [frame, mounted] of fixturesByFrame(layout, frames)) {
    const xOffset = slotOffset(mounted.map(f => f.x), frame.width);
    const depthOffset = slotOffset(mounted.map(f => f.y), frame.depth);
    for (const f of mounted) {
      const { x, z } = offsetPoint(frame, xOffset(f.x), -depthOffset(f.y));
      if (!Number.isFinite(x) || !Number.isFinite(z)) {
        throw new Error('The preview needs a layout with finite fixture positions.');
      }
      positions[f.index] = [x, FRAME_DECK_HEIGHT, z];
    }
  }
  return positions;
}

function slotOffset(values: number[], length: number): (value: number) => number {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const slots = new Set(values).size;
  if (slots <= 1) return () => 0;
  const span = length * (slots - 1) / slots;
  return value => ((value - min) / (max - min) - 0.5) * span;
}
