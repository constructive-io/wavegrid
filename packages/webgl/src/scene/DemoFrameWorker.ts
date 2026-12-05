import { type DemoFrameRequest, type DemoFrameResult,evaluateDemoFrames } from './DemoFrames';

self.onmessage = ({ data }: MessageEvent<DemoFrameRequest>) => {
  let result: DemoFrameResult;
  try {
    result = { playback: evaluateDemoFrames(data) };
  } catch (error) {
    result = { error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(result);
};
