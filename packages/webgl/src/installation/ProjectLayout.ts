import { type Fixture, type Layout, type LayoutSpec, resolveLayout } from '@wavegrid/layout/client';

import type { PreviewScene, SceneSource } from '../scene/SceneSource';
import { type BeamFixture, DEFAULT_CONFIG, FT } from './BeamState';
import { asObject, FRAME_DECK_HEIGHT, offsetPoint, parseSiteLayout, type SiteLayout } from './SiteLayout';
import { createSiteNodes } from './SiteModels';

export const DEFAULT_PROJECT: PreviewScene = {
  name: '7×7 Viewer', config: DEFAULT_CONFIG, layout: resolveLayout({ preset: 'grid-7x7' }), nodes: []
};

export const wavegridSceneSource: SceneSource = {
  extensions: ['.wavegrid', '.json'],
  read: text => resolvePreviewProject(JSON.parse(text))
};

export function resolvePreviewProject(raw: unknown): PreviewScene {
  const project = asObject(raw, 'project');
  if (project.wavegrid !== 'project' || project.version !== 1 || typeof project.name !== 'string' || !project.name.trim()) {
    throw new Error('Expected a named Wavegrid project file (version 1).');
  }
  const config = asObject(project.config, 'config');
  const site = project.siteLayout === undefined ? undefined : parseSiteLayout(project.siteLayout);
  if (config.layout === undefined && !site) return { ...DEFAULT_PROJECT, name: project.name };

  const spec = asObject(config.layout ?? { preset: 'grid-7x7' }, 'config.layout') as LayoutSpec;
  return resolveInstallationPreview(project.name, resolveLayout(spec), site);
}

export function resolveInstallationPreview(
  name: string,
  layout: Layout,
  site?: SiteLayout,
  positions?: [number, number, number][]
): PreviewScene {
  const fixtures = positions ? layout.fixtures.map(f => {
    const [x, y, z] = positions[f.index];
    return { x, y, z, label: f.label, kind: f.kind, row: f.row, col: f.col };
  }) : site?.frames.length ? placeOnFrames(layout, site) : placeInPlaza(layout);
  if (!fixtures.length || fixtures.some(f => ![f.x, f.y, f.z].every(Number.isFinite))) {
    throw new Error('The preview needs a layout with finite fixture positions.');
  }
  const footprintM = fixtures.reduce((size, f) => Math.max(size, 2 * Math.abs(f.x), 2 * Math.abs(f.z)), 0);
  return {
    name,
    layout,
    config: {
      ...DEFAULT_CONFIG,
      numCannons: layout.count,
      gridColumns: layout.cols,
      footprintFt: Math.max(DEFAULT_CONFIG.footprintFt, footprintM / FT),
      fixtures
    },
    nodes: positions ? [] : createSiteNodes(site, fixtures),
    frameCount: site?.frames.length
  };
}

function placeInPlaza(layout: Layout): BeamFixture[] {
  const span = layout.fixtures.reduce((max, f) => Math.max(max, Math.abs(f.x), Math.abs(f.y)), 0);
  const scale = DEFAULT_CONFIG.footprintFt * FT / (2 * (span || 1));
  return layout.fixtures.map(f => ({
    x: f.x * scale, y: FRAME_DECK_HEIGHT, z: f.y * scale, label: f.label, kind: f.kind, row: f.row, col: f.col
  }));
}

function placeOnFrames(layout: Layout, site: SiteLayout): BeamFixture[] {
  const frames = [...site.frames].sort((a, b) => b.id.length - a.id.length);
  const mounts = new Map(frames.map(frame => [frame.id, [] as Fixture[]]));
  for (const fixture of layout.fixtures) {
    const frame = frames.find(({ id }) => fixture.label === id || fixture.label.startsWith(`${id}-`));
    if (!frame) throw new Error(`Fixture "${fixture.label}" has no matching site frame.`);
    mounts.get(frame.id)!.push(fixture);
  }

  const positions: BeamFixture[] = [];
  for (const frame of frames) {
    const mounted = mounts.get(frame.id)!;
    const xOffset = slotOffset(mounted.map(f => f.x), frame.width);
    const depthOffset = slotOffset(mounted.map(f => f.y), frame.depth);
    for (const f of mounted) {
      positions[f.index] = {
        ...offsetPoint(frame, xOffset(f.x), -depthOffset(f.y)),
        y: FRAME_DECK_HEIGHT, label: f.label, kind: f.kind, row: f.row, col: f.col
      };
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
