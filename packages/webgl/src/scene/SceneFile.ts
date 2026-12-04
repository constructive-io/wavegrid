import { parseSceneFile } from '@wavegrid/layout/client';

import { resolveInstallationPreview } from '../installation/ProjectLayout';
import type { PreviewScene, SceneSource } from './SceneSource';

export const sceneFileSource: SceneSource = {
  extensions: ['.scene.json'],
  read: text => resolveSceneFile(JSON.parse(text))
};

export function resolveSceneFile(raw: unknown): PreviewScene {
  const { name, layout, site, positions, nodes, camera, environment } = parseSceneFile(raw);
  const preview = resolveInstallationPreview(name, layout, site, positions);
  return { ...preview, nodes: [...preview.nodes, ...nodes], camera, environment };
}
