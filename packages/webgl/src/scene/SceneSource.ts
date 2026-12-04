import type { Layout } from '@wavegrid/layout/client';
import type { SceneEnvironment, SceneNode, SceneView } from '@wavegrid/scene';

import type { InstallationConfig } from '../installation/BeamState';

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

export interface SceneSource {
  extensions: readonly string[];
  read(text: string, filename: string, files?: ReadonlyMap<string, Uint8Array>): PreviewScene | Promise<PreviewScene>;
}

export function readScene(sources: readonly SceneSource[], filename: string, text: string, files?: ReadonlyMap<string, Uint8Array>): PreviewScene | Promise<PreviewScene> {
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
  return match.read(text, filename, files);
}

export async function readSelectedScene(sources: readonly SceneSource[], selected: readonly File[]): Promise<PreviewScene> {
  const files = new Map<string, Uint8Array>();
  for (const file of selected) {
    if (files.has(file.name)) throw new Error(`More than one selected file is named "${file.name}".`);
    files.set(file.name, new Uint8Array(await file.arrayBuffer()));
  }
  const names = [...files.keys()];
  const entries = names.filter(name => name.toLowerCase().endsWith('.vim3d'));
  const roots = entries.filter(name => files.has(name + '.scene.json'));
  const name = names.length === 1 ? names[0] : entries.length === 1 ? entries[0] : roots.length === 1 ? roots[0] : undefined;
  if (!name && entries.length && !roots.length) {
    const companions = entries.map(entry => entry + '.scene.json').join(', ');
    throw new Error(`Cannot identify the Vim3D entry without its companion. Select the matching file: ${companions}.`);
  }
  if (!name) throw new Error('Select one scene, or select a Vim3D entry with its .scene.json companion to identify it.');
  return readScene(sources, name, new TextDecoder().decode(files.get(name)), files);
}

export function previewOpenError(error: unknown): string {
  return `Could not open preview: ${error instanceof Error ? error.message : String(error)}`;
}
