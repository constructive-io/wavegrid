import type { SceneNode } from '../scene/SceneSource';
import { type BeamFixture } from './BeamState';
import { FRAME_DECK_HEIGHT, type SiteFootprint, type SiteLayout } from './SiteLayout';

type Group = SceneNode & { children: SceneNode[] };

export function createSiteNodes(site: SiteLayout | undefined, fixtures: BeamFixture[]): SceneNode[] {
  const group: Group = { children: [] };
  const metal = 0xaab6c1;
  const deck = 0x424b57;
  const rubber = 0x313038;
  const yellow = 0xf5ae29;
  const white = 0xefeadb;

  function box(parent: Group, color: number, w: number, h: number, d: number, x: number, y: number, z: number): SceneNode {
    const node: SceneNode = { position: [x, y, z], mesh: { color, shape: { kind: 'box', size: [w, h, d] } } };
    parent.children.push(node);
    return node;
  }

  function footprint(name: string, { x, z, yaw }: Pick<SiteFootprint, 'x' | 'z' | 'yaw'>): Group {
    const root: Group = { name, position: [x, 0, z], rotation: [0, yaw, 0], children: [] };
    group.children.push(root);
    return root;
  }

  function barrier(name: string, bounds: SiteFootprint, mat: number, height: number): void {
    const root = footprint(name, bounds);
    const { width, depth } = bounds;
    const interval = 2.5;
    for (const side of [-1, 1]) {
      for (const y of [height * 0.35, height]) {
        box(root, mat, width, 0.06, 0.06, 0, y, side * depth / 2);
        box(root, mat, 0.06, 0.06, depth, side * width / 2, y, 0);
      }
      const across = Math.ceil(width / interval);
      const along = Math.ceil(depth / interval);
      for (let i = 0; i <= across; i++) {
        box(root, mat, 0.07, height, 0.07, width * (i / across - 0.5), height / 2, side * depth / 2);
      }
      for (let i = 1; i < along; i++) {
        box(root, mat, 0.07, height, 0.07, side * width / 2, height / 2, depth * (i / along - 0.5));
      }
    }
  }

  for (const frame of site?.frames ?? []) {
    const root = footprint(frame.id, frame);
    const { width, depth } = frame;
    box(root, deck, width, 0.12, depth, 0, FRAME_DECK_HEIGHT - 0.06, 0);
    for (const x of [-width / 2 + 0.07, width / 2 - 0.07]) {
      box(root, metal, 0.14, 0.18, depth, x, FRAME_DECK_HEIGHT - 0.14, 0);
      for (const z of [-depth / 2 + 0.07, depth / 2 - 0.07]) {
        box(root, metal, 0.14, FRAME_DECK_HEIGHT, 0.14, x, FRAME_DECK_HEIGHT / 2, z);
        box(root, rubber, 0.27, 0.08, 0.27, x, 0.06, z);
      }
    }
  }
  if (!site?.frames.length) {
    for (const { x, y, z } of fixtures) box(group, deck, 0.3, y, 0.3, x, y / 2, z);
  }

  for (const machine of site?.bubbleMachines ?? []) {
    const root = footprint(`Bubble machine ${machine.id}`, machine);
    box(root, 0x4a91aa, 0.46, 0.34, 0.38, 0, 0.21, 0);
    box(root, rubber, 0.36, 0.25, 0.012, 0, 0.21, 0.193);
    box(root, rubber, 0.22, 0.09, 0.11, 0, 0.42, -0.03);
    root.children.push({
      position: [0, 0.21, 0.202],
      mesh: {
        color: metal,
        powerId: machine.plugId,
        shape: { kind: 'ring', innerRadius: 0.083, outerRadius: 0.106 }
      }
    });
  }

  if (site?.generator) {
    const { center, fence } = site.generator;
    barrier('Generator fence', fence, metal, 1.6);
    const root = footprint('Generator', { ...fence, ...center });
    box(root, yellow, 1.45, 1.2, 2.5, 0, 0.85, 0);
    box(root, rubber, 1.55, 0.24, 2.6, 0, 0.16, 0);
    for (const x of [-0.73, 0.73]) box(root, rubber, 0.05, 0.55, 0.68, x, 0.98, 0.54);
  }

  for (const [routeIndex, route] of (site?.cableRamp ?? []).entries()) {
    const run: Group = { name: routeIndex === 0 ? 'Cable ramp trunk' : `Cable ramp drop ${routeIndex}`, children: [] };
    group.children.push(run);
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1];
      const b = route[i];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length === 0) continue;
      const x = (a.x + b.x) / 2;
      const z = (a.z + b.z) / 2;
      const yaw = Math.atan2(dx, dz);
      box(run, rubber, 0.46, 0.09, length, x, 0.075, z).rotation = [0, yaw, 0];
      box(run, yellow, 0.23, 0.035, length, x, 0.13, z).rotation = [0, yaw, 0];
    }
  }

  if (site?.tent) {
    const root = footprint('Optional tent', site.tent);
    const { width, depth } = site.tent;
    const eave = 2.35;
    for (const x of [-width / 2, width / 2]) {
      for (const z of [-depth / 2, depth / 2]) box(root, metal, 0.09, eave, 0.09, x, eave / 2, z);
    }
    root.children.push({
      scale: [width / Math.SQRT2, 1, depth / Math.SQRT2],
      children: [{
        position: [0, eave + 0.65, 0],
        rotation: [0, Math.PI / 4, 0],
        mesh: { color: white, shape: { kind: 'cone', radius: 1, height: 1.3, segments: 4 } }
      }]
    });
  }

  if (site?.barricade) barrier('Install-only barricade', site.barricade, yellow, 1.05);
  if (site?.holidayTree) {
    const { x, z } = site.holidayTree;
    group.children.push({
      name: 'Holiday tree', position: [x, 3.6, z],
      mesh: { color: 0x245634, shape: { kind: 'cone', radius: 2.2, height: 7, segments: 16 } }
    });
  }
  if (site?.photoZone) {
    const { x, z } = site.photoZone;
    group.children.push({
      name: 'Photo zone label position', position: [x, 0.055, z], rotation: [-Math.PI / 2, 0, 0],
      mesh: { color: 0x4fbdf5, unlit: true, shape: { kind: 'ring', innerRadius: 0.4, outerRadius: 0.54 } }
    });
  }
  return group.children;
}
