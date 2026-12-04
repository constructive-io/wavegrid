import type { Layout } from '@wavegrid/layout/client';

import type { InstallationConfig } from '../installation/BeamState';

type Vector3 = [number, number, number];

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
}

export interface SceneSource {
  extensions: readonly string[];
  read(text: string): PreviewScene | Promise<PreviewScene>;
}
