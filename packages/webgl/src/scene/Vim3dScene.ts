import type { ParsedSceneContent, ParsedSceneFile } from '@wavegrid/scene';
import { previewParsedScene } from '@wavegrid/scene-viewer/preview';
import type { Vim3dSceneOptions } from '@wavegrid/vim3d';

import type { SceneSource } from './SceneSource';

export interface Vim3dRequest {
  entry: string;
  files: Map<string, Uint8Array>;
  metadata: Vim3dSceneOptions['metadata'];
}

type ConvertedScene = ParsedSceneContent | ParsedSceneFile;
export type Vim3dResult = { scene: ConvertedScene } | { error: string };
type Vim3dWorker = Pick<Worker, 'onmessage' | 'onerror' | 'onmessageerror' | 'postMessage' | 'terminate'>;
type ConvertVim3d = (request: Vim3dRequest) => Promise<ConvertedScene>;

export function createVim3dWorkerConverter(startWorker: () => Vim3dWorker): ConvertVim3d {
  return async request => {
    const worker = startWorker();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      return await new Promise<ConvertedScene>((resolve, reject) => {
        timeout = setTimeout(() => reject(new Error('Vim3D scene processing timed out.')), 5000);
        worker.onmessage = (event: MessageEvent<Vim3dResult>) => {
          if ('error' in event.data) reject(new Error(event.data.error));
          else resolve(event.data.scene);
        };
        worker.onerror = event => reject(new Error(event.message || 'Vim3D scene processing failed.'));
        worker.onmessageerror = () => reject(new Error('Could not read the processed Vim3D scene.'));
        worker.postMessage(request);
      });
    } finally {
      clearTimeout(timeout);
      worker.terminate();
    }
  };
}

export function createVim3dSceneSource(convert: ConvertVim3d): SceneSource {
  return { extensions: ['.vim3d'], read };

  async function read(text: string, filename: string, files?: ReadonlyMap<string, Uint8Array>) {
    const sidecarName = filename + '.scene.json';
    const sidecar = files?.get(sidecarName);
    if (!sidecar && /^[ \t]*#[ \t]*wavegrid: requires-companion[ \t]*\r?$/m.test(text)) {
      throw new Error(`${filename}: missing companion ${sidecarName} — select it together with the scene.`);
    }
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
    const encoder = new TextEncoder();
    function bytePath(name: string): string {
      return Array.from(encoder.encode(name), byte => String.fromCharCode(byte)).join('');
    }
    const entry = bytePath(filename);
    const selected = new Map(Array.from(files ?? [], ([name, bytes]) => [bytePath(name), bytes]));
    if (!selected.has(entry)) selected.set(entry, encoder.encode(text));
    const preview = previewParsedScene(await convert({ entry, files: selected, metadata }));
    if (!sidecar) preview.notice = `Companion ${sidecarName} not selected. Showing geometry only (0 fixtures).`;
    return preview;
  }
}
