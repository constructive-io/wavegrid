import { type LayoutSpec, resolveLayout } from '@wavegrid/layout/client';
import { parseSiteLayout, placeFixturesOnFrames } from '@wavegrid/scene';
import { DEFAULT_PROJECT, type PreviewScene, resolveInstallationPreview } from '@wavegrid/scene-viewer/preview';

import type { SceneSource } from '../scene/SceneSource';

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

function asObject(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${path} must be an object`);
  }
  return value as Record<string, unknown>;
}
