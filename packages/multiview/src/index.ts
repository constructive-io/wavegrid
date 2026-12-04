export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type CameraRef = string | number;

export interface ViewPane {
  id: string;
  cameraRef: CameraRef;
  rect: Rect;
}

export interface PixelPane extends ViewPane {
  primary: boolean;
}

export function pixelPanes(layout: readonly ViewPane[], width: number, height: number): PixelPane[] {
  const ids = new Set<string>();
  const panes: PixelPane[] = [];
  for (const [i, pane] of layout.entries()) {
    const { x, y, width: w, height: h } = pane.rect;
    const validRef = typeof pane.cameraRef === 'string' ? !!pane.cameraRef
      : Number.isSafeInteger(pane.cameraRef) && pane.cameraRef >= 0;
    if (!pane.id || ids.has(pane.id) || !validRef ||
        ![x, y, w, h].every(Number.isFinite) || x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > 1 || y + h > 1) {
      throw new Error(`Invalid view pane: ${pane.id}`);
    }
    ids.add(pane.id);
    const left = Math.round(x * width);
    const top = Math.round(y * height);
    const right = Math.round((x + w) * width);
    const bottom = Math.round((y + h) * height);
    if (right === left || bottom === top) continue;
    panes.push({ ...pane, primary: i === 0, rect: { x: left, y: top, width: right - left, height: bottom - top } });
  }
  return panes;
}

export function pickPane(panes: readonly PixelPane[], x: number, y: number): { pane: PixelPane; x: number; y: number } | undefined {
  for (let i = panes.length - 1; i >= 0; i--) {
    const pane = panes[i];
    const dx = x - pane.rect.x;
    const dy = y - pane.rect.y;
    if (dx >= 0 && dy >= 0 && dx < pane.rect.width && dy < pane.rect.height) {
      return { pane, x: 2 * dx / pane.rect.width - 1, y: 1 - 2 * dy / pane.rect.height };
    }
  }
}

interface ViewportRenderer {
  setViewport(x: number, y: number, width: number, height: number): void;
  setScissor(x: number, y: number, width: number, height: number): void;
  setScissorTest(enabled: boolean): void;
  clear(): void;
}

export function renderPanes(
  renderer: ViewportRenderer,
  panes: readonly PixelPane[],
  width: number,
  height: number,
  render: (pane: PixelPane) => void
): void {
  renderer.setScissorTest(false);
  renderer.clear();
  renderer.setScissorTest(true);
  try {
    for (const pane of panes) {
      const { x, y, width: w, height: h } = pane.rect;
      const bottom = height - y - h;
      renderer.setViewport(x, bottom, w, h);
      renderer.setScissor(x, bottom, w, h);
      renderer.clear();
      render(pane);
    }
  } finally {
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    renderer.setScissor(0, 0, width, height);
  }
}
