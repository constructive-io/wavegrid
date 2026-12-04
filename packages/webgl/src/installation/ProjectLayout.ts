import { type Layout, type LayoutSpec, resolveLayout } from '@wavegrid/layout/client';
import { FRAME_DECK_HEIGHT, parseSiteLayout, placeFixturesOnFrames, type SiteLayout, type Vector3 } from '@wavegrid/scene';

import type { PreviewScene, SceneSource } from '../scene/SceneSource';
import { type BeamFixture, DEFAULT_CONFIG, FT } from './BeamState';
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
  const layout = resolveLayout(spec);
  return resolveInstallationPreview(project.name, layout, site, placeFixturesOnFrames(layout, site?.frames ?? []));
}

export function resolveInstallationPreview(
  name: string,
  layout: Layout,
  site?: SiteLayout,
  positions?: Vector3[]
): PreviewScene {
  const fixtures = positions ? layout.fixtures.map(f => {
    const [x, y, z] = positions[f.index];
    return { x, y, z, label: f.label, kind: f.kind, row: f.row, col: f.col };
  }) : placeInPlaza(layout);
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
    nodes: site || !positions ? createSiteNodes(site, fixtures) : [],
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

function asObject(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${path} must be an object`);
  }
  return value as Record<string, unknown>;
}
