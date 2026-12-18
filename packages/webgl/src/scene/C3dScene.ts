import type { ParsedSceneContent, ParsedSceneFile } from '@wavegrid/scene';
import { previewParsedScene } from '@wavegrid/scene-viewer/preview';
import type { C3dSceneOptions } from '@wavegrid/constructive-3d';

import type { SceneSource } from './SceneSource';

export interface C3dRequest {
  entry: string;
  files: Map<string, Uint8Array>;
  metadata: C3dSceneOptions['metadata'];
}

type ConvertedScene = ParsedSceneContent | ParsedSceneFile;
export type C3dResult = { scene: ConvertedScene } | { error: string };
type C3dWorker = Pick<Worker, 'onmessage' | 'onerror' | 'onmessageerror' | 'postMessage' | 'terminate'>;
type ConvertC3d = (request: C3dRequest) => Promise<ConvertedScene>;

export function createC3dWorkerConverter(startWorker: () => C3dWorker): ConvertC3d {
  return async request => {
    const worker = startWorker();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      return await new Promise<ConvertedScene>((resolve, reject) => {
        timeout = setTimeout(() => reject(new Error('Constructive 3D scene processing timed out.')), 5000);
        worker.onmessage = (event: MessageEvent<C3dResult>) => {
          if ('error' in event.data) reject(new Error(event.data.error));
          else resolve(event.data.scene);
        };
        worker.onerror = event => reject(new Error(event.message || 'Constructive 3D scene processing failed.'));
        worker.onmessageerror = () => reject(new Error('Could not read the processed Constructive 3D scene.'));
        worker.postMessage(request);
      });
    } finally {
      clearTimeout(timeout);
      worker.terminate();
    }
  };
}

export function createC3dSceneSource(convert: ConvertC3d): SceneSource {
  return { extensions: ['.c3d'], read };

  async function read(text: string, filename: string, files?: ReadonlyMap<string, Uint8Array>) {
    const sidecarName = filename + '.scene.json';
    const sidecar = files?.get(sidecarName);
    if (!sidecar && /^[ \t]*#[ \t]*wavegrid: requires-companion[ \t]*\r?$/m.test(text)) {
      throw new Error(`${filename}: missing companion ${sidecarName} — select it together with the scene.`);
    }
    let metadata: C3dSceneOptions['metadata'];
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
