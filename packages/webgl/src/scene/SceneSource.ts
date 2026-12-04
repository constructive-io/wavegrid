import type { Layout } from '@wavegrid/layout/client';

import type { InstallationConfig } from '../installation/BeamState';

export type Vector3 = [number, number, number];

export interface SceneView {
  name: string;
  position: Vector3;
  target: Vector3;
}

export interface SceneEnvironment {
  groundColor?: number;
}

export interface SceneNode {
  name?: string;
  position?: Vector3;
  rotation?: Vector3;
  scale?: Vector3;
  children?: SceneNode[];
  mesh?: {
    shape:
      | { kind: 'box'; size: Vector3 }
      | { kind: 'cone'; radius: number; height: number; segments: number }
      | { kind: 'ring'; innerRadius: number; outerRadius: number };
    color: number;
    powerId?: string;
    unlit?: boolean;
  };
}

export interface PreviewScene {
  name: string;
  config: InstallationConfig;
  layout?: Layout;
  nodes: SceneNode[];
  frameCount?: number;
  camera?: SceneView[];
  environment?: SceneEnvironment;
}

export interface SceneSource {
  extensions: readonly string[];
  read(text: string): PreviewScene | Promise<PreviewScene>;
}

export function readScene(sources: readonly SceneSource[], filename: string, text: string): PreviewScene | Promise<PreviewScene> {
  let match: SceneSource | undefined;
  let length = 0;
  for (const source of sources) {
    for (const extension of source.extensions) {
      if (extension.length > length && filename.toLowerCase().endsWith(extension)) {
        match = source;
        length = extension.length;
      }
    }
  }
  if (!match) throw new Error('Unsupported scene file format.');
  return match.read(text);
}
