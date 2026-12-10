import { type CameraFrame, validateFrame } from './camera';
import type { FixtureCalibration } from './profile';

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderFrame({ width, height, pixels }: CameraFrame, fixtures: readonly FixtureCalibration[]): string {
  const rects: string[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width;) {
      const i = (y * width + x) * 3;
      const [r, g, b] = pixels.subarray(i, i + 3);
      let end = x + 1;
      for (; end < width; end++) {
        const j = (y * width + end) * 3;
        if (pixels[j] !== r || pixels[j + 1] !== g || pixels[j + 2] !== b) break;
      }
      rects.push(`<rect x="${x}" y="${y}" width="${end - x}" height="1" fill="rgb(${r},${g},${b})"/>`);
      x = end;
    }
  }
  const overlays = fixtures.map(({ roi: { x, y, width, height }, id, converged }) =>
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="none" ` +
      `stroke="${converged ? 'white' : 'orange'}" stroke-width=".3"><title>${escapeXml(id)}</title></rect>`
  );
  return `<g shape-rendering="crispEdges">${rects.join('')}</g>${overlays.join('')}`;
}

const MAX_PREVIEW_EDGE = 320;

function downsample(frame: CameraFrame, width: number, height: number): CameraFrame {
  if (frame.width === width && frame.height === height) return frame;
  const pixels = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    const sourceY = Math.floor((y + 0.5) * frame.height / height);
    for (let x = 0; x < width; x++) {
      const sourceX = Math.floor((x + 0.5) * frame.width / width);
      const source = (sourceY * frame.width + sourceX) * 3;
      pixels.set(frame.pixels.subarray(source, source + 3), (y * width + x) * 3);
    }
  }
  return { width, height, pixels };
}

/** Standalone SVG with downsampled camera pixels and detected fixture outlines. */
export function renderCalibrationPreview(
  before: CameraFrame,
  after: CameraFrame,
  fixtures: readonly FixtureCalibration[]
): string {
  validateFrame(before);
  validateFrame(after);
  if (before.width !== after.width || before.height !== after.height) {
    throw new Error('Preview frames must share dimensions');
  }
  const scale = Math.min(1, MAX_PREVIEW_EDGE / Math.max(before.width, before.height));
  const frameWidth = Math.max(1, Math.round(before.width * scale));
  const frameHeight = Math.max(1, Math.round(before.height * scale));
  const scaleX = frameWidth / before.width;
  const scaleY = frameHeight / before.height;
  const overlays = fixtures.map(fixture => ({
    ...fixture,
    roi: {
      x: fixture.roi.x * scaleX, y: fixture.roi.y * scaleY,
      width: fixture.roi.width * scaleX, height: fixture.roi.height * scaleY
    }
  }));
  const gap = 3;
  const header = 7;
  const right = frameWidth + gap;
  const width = frameWidth + right;
  const height = frameHeight + header;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 4}" height="${height * 4}" viewBox="0 0 ${width} ${height}">` +
    '<title>Camera calibration: before and after</title>' +
    `<rect width="${width}" height="${height}" fill="#20242a"/>` +
    '<g font-family="sans-serif" font-size="3.5" fill="white">' +
    `<text x="2" y="5">Before</text><text x="${right + 2}" y="5">After</text></g>` +
    `<g transform="translate(0 ${header})">${renderFrame(downsample(before, frameWidth, frameHeight), overlays)}</g>` +
    `<g transform="translate(${right} ${header})">${renderFrame(downsample(after, frameWidth, frameHeight), overlays)}</g></svg>\n`;
}
