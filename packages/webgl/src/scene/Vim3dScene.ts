import { parseVim3dScene, type Vim3dSceneOptions } from '@wavegrid/vim3d';

import { previewParsedScene } from './SceneFile';
import type { SceneSource } from './SceneSource';

export const vim3dSceneSource: SceneSource = {
  extensions: ['.vim3d'],
  read(text, filename, files) {
    const encoder = new TextEncoder();
    function bytePath(name: string): string {
      return Array.from(encoder.encode(name), byte => String.fromCharCode(byte)).join('');
    }
    const entry = bytePath(filename);
    const selected = new Map(Array.from(files ?? [], ([name, bytes]) => [bytePath(name), bytes]));
    const sidecarName = filename + '.scene.json';
    const sidecar = files?.get(sidecarName);
    let metadata: Vim3dSceneOptions['metadata'];
    if (sidecar) {
      try {
        const raw = JSON.parse(new TextDecoder().decode(sidecar));
        if (raw?.wavegrid !== 'scene' || raw.version !== 1 || typeof raw.name !== 'string' || !raw.layout) {
          throw new Error('Expected a named Wavegrid scene file (version 1) with a layout.');
        }
        const unexpected = Object.keys(raw).find(key => !['wavegrid', 'version', 'name', 'layout', 'environment'].includes(key));
        if (unexpected) throw new Error(`Unsupported companion field "${unexpected}".`);
        metadata = raw;
      } catch (error) {
        throw new Error(`${sidecarName}: ${(error as Error).message}`);
      }
    }
    if (!selected.has(entry)) selected.set(entry, encoder.encode(text));
    return previewParsedScene(parseVim3dScene(entry, { readFile: path => selected.get(path) ?? null, metadata }));
  }
};
