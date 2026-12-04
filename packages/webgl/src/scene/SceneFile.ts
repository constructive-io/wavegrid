import { parseSceneFile } from '@wavegrid/scene';

import { resolveInstallationPreview } from '../installation/ProjectLayout';
import type { PreviewScene, SceneSource } from './SceneSource';

export const sceneFileSource: SceneSource = {
  extensions: ['.scene.json'],
  read: text => resolveSceneFile(JSON.parse(text))
};

export function resolveSceneFile(raw: unknown): PreviewScene {
  const { name, layout, siteLayout, fixturePositions, nodes, camera, environment } = parseSceneFile(raw);
  const preview = resolveInstallationPreview(name, layout, siteLayout, fixturePositions);
  return { ...preview, nodes: [...preview.nodes, ...nodes], camera, environment };
}
