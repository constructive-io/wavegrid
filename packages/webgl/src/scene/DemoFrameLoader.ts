import type { DemoFrameRequest, DemoFrameResult, DemoFrames } from './DemoFrames';

type DemoWorker = Pick<Worker, 'onmessage' | 'onerror' | 'onmessageerror' | 'postMessage' | 'terminate'>;

export function createDemoFrameLoader(startWorker: () => DemoWorker) {
  return async (request: DemoFrameRequest, signal: AbortSignal): Promise<DemoFrames> => {
    signal.throwIfAborted();
    const worker = startWorker();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let abort: (() => void) | undefined;
    try {
      return await new Promise<DemoFrames>((resolve, reject) => {
        abort = () => reject(signal.reason);
        signal.addEventListener('abort', abort, { once: true });
        timeout = setTimeout(() => reject(new Error(`${request.demo.entry}: demo evaluation timed out.`)), 5000);
        worker.onmessage = (event: MessageEvent<DemoFrameResult>) => {
          if ('error' in event.data) reject(new Error(event.data.error));
          else resolve(event.data.playback);
        };
        worker.onerror = event => reject(new Error(event.message || 'Demo evaluation failed.'));
        worker.onmessageerror = () => reject(new Error('Could not read the evaluated demo frames.'));
        worker.postMessage(request);
      });
    } finally {
      clearTimeout(timeout);
      if (abort) signal.removeEventListener('abort', abort);
      worker.terminate();
    }
  };
}
