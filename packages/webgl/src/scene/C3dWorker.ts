import { parseC3dScene } from '@wavegrid/constructive-3d';

import type { C3dRequest, C3dResult } from './C3dScene';

self.onmessage = ({ data: { entry, files, metadata } }: MessageEvent<C3dRequest>) => {
  let result: C3dResult;
  try {
    result = { scene: parseC3dScene(entry, { readFile: path => files.get(path) ?? null, metadata }) };
  } catch (error) {
    result = { error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(result);
};
