import { pickPane, pixelPanes, renderPanes } from '../src';

const layout = [
  { id: 'main', cameraRef: 'overview', rect: { x: 0, y: 0, width: 1, height: 1 } },
  { id: 'inset', cameraRef: 'tablet', rect: { x: 0.5, y: 0.25, width: 0.5, height: 0.5 } }
];

test('resolves pane rectangles and picks the topmost camera using pane-relative NDC', () => {
  const panes = pixelPanes(layout, 200, 100);
  expect(panes.map(pane => pane.primary)).toEqual([true, false]);
  expect(pickPane(panes, 150, 50)).toEqual({ pane: panes[1], x: 0, y: 0 });
  expect(pickPane(panes, 100, 25)).toEqual({ pane: panes[1], x: -1, y: 1 });
  expect(pickPane(panes, 100, 75)?.pane).toBe(panes[0]);
  expect(pickPane(panes, 200, 50)).toBeUndefined();
  expect(() => pixelPanes([layout[0], layout[0]], 200, 100)).toThrow('Invalid view pane: main');
});

test('renders in layout order with bottom-left viewport and scissor and restores the full canvas', () => {
  const panes = pixelPanes([layout[0], { ...layout[1], rect: { x: 0.5, y: 0, width: 0.5, height: 0.5 } }], 200, 100);
  const events: unknown[][] = [];
  renderPanes({
    setViewport: (...rect) => { events.push(['viewport', ...rect]); },
    setScissor: (...rect) => { events.push(['scissor', ...rect]); },
    setScissorTest: enabled => { events.push(['scissor test', enabled]); },
    clear: () => { events.push(['clear']); }
  }, panes, 200, 100, pane => { events.push(['render', pane.cameraRef, pane.primary]); });
  expect(events).toEqual([
    ['scissor test', false], ['clear'], ['scissor test', true],
    ['viewport', 0, 0, 200, 100], ['scissor', 0, 0, 200, 100], ['clear'], ['render', 'overview', true],
    ['viewport', 100, 50, 100, 50], ['scissor', 100, 50, 100, 50], ['clear'], ['render', 'tablet', false],
    ['scissor test', false], ['viewport', 0, 0, 200, 100], ['scissor', 0, 0, 200, 100]
  ]);
});

test('accepts zero-based camera index refs', () => {
  expect(pixelPanes([{ ...layout[0], cameraRef: 0 }], 200, 100)[0].cameraRef).toBe(0);
  expect(() => pixelPanes([{ ...layout[0], cameraRef: -1 }], 200, 100)).toThrow('Invalid view pane: main');
});
