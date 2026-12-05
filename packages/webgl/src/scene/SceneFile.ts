import { parseSceneFile } from '@wavegrid/scene';
import { previewParsedScene, type PreviewScene } from '@wavegrid/scene-viewer/preview';

import type { SceneSource } from './SceneSource';

export const sceneFileSource: SceneSource = {
  extensions: ['.scene.json'],
  read: text => resolveSceneFile(JSON.parse(text))
};

export function resolveSceneFile(raw: unknown): PreviewScene {
  return previewParsedScene(parseSceneFile(raw));
}
