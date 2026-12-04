import { type ParsedSceneContent, type ParsedSceneFile, parseSceneFile } from '@wavegrid/scene';

import { DEFAULT_CONFIG } from '../installation/BeamState';
import { resolveInstallationPreview } from '../installation/ProjectLayout';
import type { PreviewScene, SceneSource } from './SceneSource';

export const sceneFileSource: SceneSource = {
  extensions: ['.scene.json'],
  read: text => resolveSceneFile(JSON.parse(text))
};

export function resolveSceneFile(raw: unknown): PreviewScene {
  return previewParsedScene(parseSceneFile(raw));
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
