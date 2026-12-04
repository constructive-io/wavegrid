import type { Orientation } from './socket-state';

export function orientationToCss(o: Orientation): string {
  const parts: string[] = [];
  if (o.flipH) parts.push('scaleX(-1)');
  if (o.flipV) parts.push('scaleY(-1)');
  if (o.rotation !== 0) parts.push(`rotate(${-o.rotation}deg)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function canvasPoint(x: number, y: number, o?: Orientation | null): [number, number] {
  if (o?.flipH) x = -x;
  if (o?.flipV) y = -y;
  switch (o?.rotation) {
  case 90: return [-y, x];
  case 180: return [-x, -y];
  case 270: return [y, -x];
  default: return [x, y];
  }
}
