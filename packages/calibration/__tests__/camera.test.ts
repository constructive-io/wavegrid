import { type CameraFrame, detectRoi, measureRoi, srgbToLinear } from '../src';

test('detects the connected fixture without including isolated hot pixels', () => {
  const width = 18;
  const height = 12;
  const dark: CameraFrame = { width, height, pixels: new Uint8Array(width * height * 3).fill(80) };
  const frame: CameraFrame = { ...dark, pixels: dark.pixels.slice() };
  for (let y = 4; y < 8; y++) {
    for (let x = 6; x < 11; x++) frame.pixels[(y * width + x) * 3] = 150;
  }
  for (const pixel of [0, 8, width * 9 + 2, width * height - 1]) frame.pixels[pixel * 3] = 91;
  expect(detectRoi(frame, dark).bounds).toEqual({ x: 6, y: 4, width: 5, height: 4 });
});

test('combines separate fixture spots that only meet minimum size together', () => {
  const width = 18;
  const height = 12;
  const dark: CameraFrame = { width, height, pixels: new Uint8Array(width * height * 3).fill(80) };
  const frame: CameraFrame = { ...dark, pixels: dark.pixels.slice() };
  for (const pixel of [0, 1, 3 * width + 4, 3 * width + 5, 4 * width + 4, 8 * width + 11, 8 * width + 12, 9 * width + 12]) {
    frame.pixels[pixel * 3] = 150;
  }
  expect(detectRoi(frame, dark).bounds).toEqual({ x: 4, y: 3, width: 9, height: 7 });
  expect(() => detectRoi(frame, dark, 0.018, 7)).toThrow('Insufficient signal');
});

test('ignores a distant noise cluster smaller than a tenth of the main signal', () => {
  const width = 20;
  const height = 16;
  const dark: CameraFrame = { width, height, pixels: new Uint8Array(width * height * 3).fill(80) };
  const frame: CameraFrame = { ...dark, pixels: dark.pixels.slice() };
  for (let y = 5; y < 11; y++) {
    for (let x = 7; x < 13; x++) frame.pixels[(y * width + x) * 3] = 150;
  }
  for (const pixel of [0, 1, width]) frame.pixels[pixel * 3] = 150;
  const roi = detectRoi(frame, dark);
  expect(roi.bounds).toEqual({ x: 7, y: 5, width: 6, height: 6 });
  expect(roi.pixels).toHaveLength(36);
  expect(measureRoi(frame, dark, roi)[0]).toBeCloseTo(srgbToLinear(150 / 255) - srgbToLinear(80 / 255), 8);
});

test.each([1, 3])('rejects clipped signal even before a %i-pixel component can be filtered', count => {
  const width = 20;
  const height = 16;
  const dark: CameraFrame = { width, height, pixels: new Uint8Array(width * height * 3).fill(80) };
  const frame: CameraFrame = { ...dark, pixels: dark.pixels.slice() };
  for (let y = 5; y < 11; y++) {
    for (let x = 7; x < 13; x++) frame.pixels[(y * width + x) * 3] = 150;
  }
  for (const pixel of [0, 1, width].slice(0, count)) frame.pixels[pixel * 3] = 255;
  expect(() => detectRoi(frame, dark)).toThrow('Camera clipped in fixture ROI');
});

test('measures separated signal spots without checking or averaging background pixels between them', () => {
  const width = 16;
  const height = 8;
  const dark: CameraFrame = { width, height, pixels: new Uint8Array(width * height * 3).fill(80) };
  dark.pixels[(3 * width + 7) * 3] = 255;
  const frame: CameraFrame = { ...dark, pixels: dark.pixels.slice() };
  for (const x0 of [2, 10]) {
    for (let y = 2; y < 4; y++) {
      for (let x = x0; x < x0 + 3; x++) frame.pixels[(y * width + x) * 3] = 150;
    }
  }
  const roi = detectRoi(frame, dark);
  expect(roi.pixels).toHaveLength(12);
  expect(measureRoi(frame, dark, roi)[0]).toBeCloseTo(srgbToLinear(150 / 255) - srgbToLinear(80 / 255), 8);
});
