import { type ParsedSceneFile, parseSceneFile } from '@wavegrid/scene';

import { resolveInstallationPreview } from '../installation/ProjectLayout';
import type { PreviewScene, SceneSource } from './SceneSource';

export const sceneFileSource: SceneSource = {
  extensions: ['.scene.json'],
  read: text => resolveSceneFile(JSON.parse(text))
};

export function resolveSceneFile(raw: unknown): PreviewScene {
  return previewParsedScene(parseSceneFile(raw));
}

export function previewParsedScene({ name, layout, siteLayout, fixturePositions, nodes, camera, environment }: ParsedSceneFile): PreviewScene {
  if (camera && new Set(camera.map(view => view.name)).size !== camera.length) {
    console.warn('Scene has duplicate camera names. Name refs select the first match; use a zero-based camera index to select another.');
  }
  const preview = resolveInstallationPreview(name, layout, siteLayout, fixturePositions);
  return { ...preview, nodes: [...preview.nodes, ...nodes], camera, environment };
}
