import type { CannonState } from './grid';

export interface PaintBrush extends CannonState {
  brushSize: number;
  softEdge: boolean;
  trailFade: boolean;
  basicBlack: boolean;
}

export const DEFAULT_PAINT_BRUSH: Readonly<PaintBrush> = {
  h: 220, s: 90, b: 100, brushSize: 1, softEdge: false, trailFade: false, basicBlack: false
};

export function readPaintBrushPatch(input: unknown): Partial<PaintBrush> {
  if (!input || typeof input !== 'object') return {};
  const data = input as Record<string, unknown>;
  const patch: Partial<PaintBrush> = {};
  for (const [key, min, max] of [['h', 0, 360], ['s', 0, 100], ['b', 0, 100], ['brushSize', 1, 5]] as const) {
    const value = data[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      patch[key] = Math.max(min, Math.min(max, key === 'brushSize' ? Math.round(value) : value));
    }
  }
  for (const key of ['softEdge', 'trailFade', 'basicBlack'] as const) {
    const value = data[key];
    if (typeof value === 'boolean') patch[key] = value;
  }
  return patch;
}
