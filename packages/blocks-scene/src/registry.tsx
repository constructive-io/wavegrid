'use client';

import { type PreviewScene } from '@wavegrid/scene-viewer';
import { type BlockRegistry, composeRegistry } from 'blocks-renderer';

import { SceneViewport } from './scene-viewport';

export interface SceneRegistryOptions {
  resolveScene(sceneId: string): PreviewScene | undefined;
}

export function composeSceneRegistry(
  { resolveScene }: SceneRegistryOptions,
  ...layers: (BlockRegistry | undefined)[]
): BlockRegistry {
  const scenes: BlockRegistry = {
    SceneViewport: ({ props }) => <SceneViewport props={props} resolveScene={resolveScene} />
  };
  return composeRegistry(...layers, scenes);
}
