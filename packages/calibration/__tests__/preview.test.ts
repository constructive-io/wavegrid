import { type CameraFrame, renderCalibrationPreview } from '../src';
import type { FixtureCalibration } from '../src/profile';

test('bounds detailed camera previews and scales overlays with the image', () => {
  const width = 640;
  const height = 400;
  const pixels = new Uint8Array(width * height * 3);
  for (let p = 0; p < pixels.length / 3; p++) pixels[p * 3] = (p % 127) * 2;
  const frame: CameraFrame = { width, height, pixels };
  const measurement = { xyY: [0, 0, 0] as const, deltaE76: 0, relativeYError: 0 };
  const fixture: FixtureCalibration = {
    id: 'projector', roi: { x: 160, y: 100, width: 12, height: 6 },
    gains: [1, 1, 1], before: measurement, after: measurement, iterations: 1, converged: true
  };
  const svg = renderCalibrationPreview(frame, frame, [fixture]);
  expect(svg.length).toBeLessThan(12_000_000);
  expect(svg.includes('<rect x="80" y="50" width="6" height="3" fill="none"')).toBe(true);
});
