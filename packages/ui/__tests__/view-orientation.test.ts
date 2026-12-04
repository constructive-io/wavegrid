import { canvasPoint, orientationToCss } from '../src/lib/view-orientation';

describe('My View orientation', () => {
  it.each([
    [90, false, false, 'rotate(-90deg)', [30, -50]],
    [270, false, false, 'rotate(-270deg)', [-30, 50]],
    [90, true, false, 'scaleX(-1) rotate(-90deg)', [30, 50]],
    [270, false, true, 'scaleY(-1) rotate(-270deg)', [30, 50]]
  ] as const)('counter-transforms the fixture preview and maps the brush back (%i, %s, %s)', (rotation, flipH, flipV, css, cell) => {
    const orientation = { rotation, flipH, flipV };
    expect(orientationToCss(orientation)).toBe(css);
    expect(canvasPoint(-50, -30, orientation)).toEqual(cell);
  });
});
