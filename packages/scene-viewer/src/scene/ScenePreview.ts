import type { Layout } from '@wavegrid/layout/client';
import type { ParsedSceneContent, ParsedSceneFile, SceneEnvironment, SceneNode, SceneView } from '@wavegrid/scene';

import { DEFAULT_CONFIG, type InstallationConfig } from '../installation/BeamState';
import { resolveInstallationPreview } from '../installation/ProjectLayout';

export interface PreviewScene {
  name: string;
  config: InstallationConfig;
  layout?: Layout;
  nodes: SceneNode[];
  frameCount?: number;
  camera?: SceneView[];
  environment?: SceneEnvironment;
  notice?: string;
}

export function previewParsedScene(scene: ParsedSceneContent | ParsedSceneFile): PreviewScene {
  const { name, nodes, camera, environment } = scene;
  if (camera && new Set(camera.map(view => view.name)).size !== camera.length) {
    console.warn('Scene has duplicate camera names. Name refs select the first match; use a zero-based camera index to select another.');
  }
  if (!('layout' in scene)) {
    return { name, config: { ...DEFAULT_CONFIG, numCannons: 0, gridColumns: 0, fixtures: [] }, nodes, camera, environment };
  }
  const preview = resolveInstallationPreview(name, scene.layout, scene.siteLayout, scene.fixturePositions);
  return { ...preview, nodes: [...preview.nodes, ...nodes], camera, environment };
}
