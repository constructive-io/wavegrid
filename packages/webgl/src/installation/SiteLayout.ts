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

export interface SiteLayout {
  frames: SiteFrame[];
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

function asNumber(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${path} must be a finite number`);
  }
  return value;
}

export function parseSiteLayout(raw: unknown): SiteLayout {
  const site = asObject(raw, 'siteLayout');
  const reference = site.reference === undefined ? undefined : asObject(site.reference, 'siteLayout.reference');
  // Align the measured civic axis with the plaza model's +Z axis when supplied.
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

  const result: SiteLayout = { frames, cableRamp: [] };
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
