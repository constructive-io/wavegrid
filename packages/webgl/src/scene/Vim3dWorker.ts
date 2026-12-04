import { parseVim3dScene } from '@wavegrid/vim3d';

import type { Vim3dRequest, Vim3dResult } from './Vim3dScene';

self.onmessage = ({ data: { entry, files, metadata } }: MessageEvent<Vim3dRequest>) => {
  let result: Vim3dResult;
  try {
    result = { scene: parseVim3dScene(entry, { readFile: path => files.get(path) ?? null, metadata }) };
  } catch (error) {
    result = { error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(result);
};
