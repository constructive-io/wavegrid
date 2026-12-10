import { type Rgb, srgbToLinear } from './color';

export interface CameraFrame {
  width: number;
  height: number;
  /** Row-major, opaque RGB, 8-bit IEC sRGB (not linear). */
  pixels: Uint8Array;
}

export interface CameraSource {
  /** A fresh, settled frame with fixed exposure and white balance across the run. */
  capture(): Promise<CameraFrame>;
}

export interface CalibrationEmitter {
  readonly kind: 'simulated' | 'live';
  /** Set exactly one fixture to a normalized RGB drive, leaving all others dark. */
  show(fixtureId: string, drive: Rgb): Promise<void>;
  blank(): Promise<void>;
}

export interface Roi {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SignalRoi {
  bounds: Roi;
  /** Row-major pixel indices in the source frame, excluding background. */
  pixels: Uint32Array;
}

const LINEAR_BYTES = Array.from({ length: 256 }, (_, value) => srgbToLinear(value / 255));
const CHANNELS = [0, 1, 2] as const;

export function validateFrame(frame: CameraFrame): void {
  if (!Number.isSafeInteger(frame.width) || frame.width < 1 ||
      !Number.isSafeInteger(frame.height) || frame.height < 1 ||
      frame.pixels.length !== frame.width * frame.height * 3) {
    throw new Error('Invalid camera frame: expected width × height × 3 sRGB bytes');
  }
}

function checkPair(frame: CameraFrame, dark: CameraFrame): void {
  validateFrame(frame);
  validateFrame(dark);
  if (frame.width !== dark.width || frame.height !== dark.height) {
    throw new Error('Camera dimensions changed during calibration');
  }
}

function assertUnclipped(frame: CameraFrame, dark: CameraFrame, offset: number): void {
  if (CHANNELS.some(c => frame.pixels[offset + c] === 255 || dark.pixels[offset + c] === 255)) {
    throw new Error('Camera clipped in fixture ROI; reduce exposure and retry');
  }
}

export function detectRoi(frame: CameraFrame, dark: CameraFrame, threshold = 0.018, minPixels = 4): SignalRoi {
  checkPair(frame, dark);
  const { width, height } = frame;
  const active = new Uint8Array(width * height);
  for (let p = 0; p < active.length; p++) {
    const i = p * 3;
    if (CHANNELS.some(c => LINEAR_BYTES[frame.pixels[i + c]] - LINEAR_BYTES[dark.pixels[i + c]] >= threshold)) {
      assertUnclipped(frame, dark, i);
      active[p] = 1;
    }
  }
  const queue = new Uint32Array(active.length);
  const minComponentPixels = Math.min(3, minPixels);
  const components: SignalRoi[] = [];
  let largest = 0;
  for (let p = 0; p < active.length; p++) {
    if (!active[p]) continue;
    queue[0] = p;
    active[p] = 0;
    let count = 1;
    let left = width, right = -1, top = height, bottom = -1;
    for (let head = 0; head < count; head++) {
      const x = queue[head] % width;
      const y = Math.floor(queue[head] / width);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const neighbor = ny * width + nx;
          if (!active[neighbor]) continue;
          active[neighbor] = 0;
          queue[count++] = neighbor;
        }
      }
    }
    if (count >= minComponentPixels) {
      largest = Math.max(largest, count);
      components.push({
        bounds: { x: left, y: top, width: right - left + 1, height: bottom - top + 1 },
        pixels: queue.slice(0, count)
      });
    }
  }
  const signal = components.filter(component => component.pixels.length >= largest * 0.1);
  const total = signal.reduce((sum, component) => sum + component.pixels.length, 0);
  if (!total || total < minPixels) throw new Error('Insufficient signal to detect a fixture in the camera frame');
  return combineRois(frame, signal);
}

export function combineRois(frame: CameraFrame, rois: readonly SignalRoi[]): SignalRoi {
  if (!rois.length) throw new Error('No signal ROIs to combine');
  if (rois.length === 1) return rois[0];
  const seen = new Uint8Array(frame.width * frame.height);
  let left = frame.width, right = -1, top = frame.height, bottom = -1, count = 0;
  for (const { bounds, pixels } of rois) {
    left = Math.min(left, bounds.x);
    top = Math.min(top, bounds.y);
    right = Math.max(right, bounds.x + bounds.width);
    bottom = Math.max(bottom, bounds.y + bounds.height);
    for (const pixel of pixels) {
      if (seen[pixel]) continue;
      seen[pixel] = 1;
      count++;
    }
  }
  const pixels = new Uint32Array(count);
  let index = 0;
  for (const roi of rois) {
    for (const pixel of roi.pixels) {
      if (!seen[pixel]) continue;
      pixels[index++] = pixel;
      seen[pixel] = 0;
    }
  }
  return {
    bounds: { x: left, y: top, width: right - left, height: bottom - top },
    pixels
  };
}

export function measureRoi(frame: CameraFrame, dark: CameraFrame, roi: SignalRoi): Rgb {
  checkPair(frame, dark);
  const { bounds: { x, y, width, height }, pixels } = roi;
  if (![x, y, width, height].every(Number.isInteger) || x < 0 || y < 0 ||
      width < 1 || height < 1 || x + width > frame.width || y + height > frame.height) {
    throw new Error('ROI is outside the camera frame');
  }
  if (!pixels.length) throw new Error('ROI contains no signal pixels');
  const total: [number, number, number] = [0, 0, 0];
  for (const pixel of pixels) {
    if (pixel >= frame.width * frame.height) throw new Error('ROI pixel is outside the camera frame');
    assertUnclipped(frame, dark, pixel * 3);
    for (let c = 0; c < 3; c++) {
      const i = pixel * 3 + c;
      total[c] += LINEAR_BYTES[frame.pixels[i]] - LINEAR_BYTES[dark.pixels[i]];
    }
  }
  const area = pixels.length;
  return [Math.max(0, total[0] / area), Math.max(0, total[1] / area), Math.max(0, total[2] / area)];
}
