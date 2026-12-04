export interface GridOrientation {
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
}

export function mapGridIndex(
  index: number, columns: number, rows: number, orientation: GridOrientation,
  inverse = false, count = columns * rows
): number {
  if (columns <= 0 || rows <= 0 || orientation.rotation === 0 && !orientation.flipH && !orientation.flipV ||
      !Number.isInteger(index) || index < 0 || index >= Math.min(count, columns * rows)) return index;
  const { rotation, flipH, flipV } = orientation;
  const quarterTurn = rotation === 90 || rotation === 270;
  const stride = quarterTurn ? rows : columns;
  let next = index;
  do {
    if (inverse) {
      const gr = Math.floor(next / stride);
      const gc = next % stride;
      let r = gr;
      let c = gc;
      if (rotation === 90) { r = rows - 1 - gc; c = gr; }
      if (rotation === 180) { r = rows - 1 - gr; c = columns - 1 - gc; }
      if (rotation === 270) { r = gc; c = columns - 1 - gr; }
      next = (flipV ? rows - 1 - r : r) * columns + (flipH ? columns - 1 - c : c);
    } else {
      let r = Math.floor(next / columns);
      let c = next % columns;
      if (flipH) c = columns - 1 - c;
      if (flipV) r = rows - 1 - r;
      if (rotation === 90) next = c * stride + rows - 1 - r;
      else if (rotation === 180) next = (rows - 1 - r) * stride + columns - 1 - c;
      else if (rotation === 270) next = (columns - 1 - c) * stride + r;
      else next = r * stride + c;
    }
    // Skip empty slots without losing the inverse on partial grids.
  } while (next >= count);
  return next;
}
