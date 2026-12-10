import { type CameraFrame, detectRoi } from '../src';

test('detects the connected fixture without including isolated hot pixels', () => {
  const width = 18;
  const height = 12;
  const dark: CameraFrame = { width, height, pixels: new Uint8Array(width * height * 3).fill(80) };
  const frame: CameraFrame = { ...dark, pixels: dark.pixels.slice() };
  for (let y = 4; y < 8; y++) {
    for (let x = 6; x < 11; x++) frame.pixels[(y * width + x) * 3] = 150;
  }
  for (const pixel of [0, 8, width * 9 + 2, width * height - 1]) frame.pixels[pixel * 3] = 91;
  expect(detectRoi(frame, dark)).toEqual({ x: 6, y: 4, width: 5, height: 4 });
});

test('combines separate fixture spots that only meet minimum size together', () => {
  const width = 18;
  const height = 12;
  const dark: CameraFrame = { width, height, pixels: new Uint8Array(width * height * 3).fill(80) };
  const frame: CameraFrame = { ...dark, pixels: dark.pixels.slice() };
  for (const pixel of [0, 1, 3 * width + 4, 3 * width + 5, 4 * width + 4, 8 * width + 11, 8 * width + 12, 9 * width + 12]) {
    frame.pixels[pixel * 3] = 150;
  }
  expect(detectRoi(frame, dark)).toEqual({ x: 4, y: 3, width: 9, height: 7 });
  expect(() => detectRoi(frame, dark, 0.018, 7)).toThrow('Insufficient signal');
});
