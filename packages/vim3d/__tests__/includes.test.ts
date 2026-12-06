import { check, expand } from '@vim3d/parser';

import { parseVim3dScene } from '../src';

test('expands nested includes and maps fixture markers and props', () => {
  const entry = 'static.vim3d';
  const files = new Map([
    [entry, 'vim3d 2\ninclude common.inc\n'],
    ['common.inc', 'vim3d 2\ninclude rig.inc\nadd cube\nname Pedestal\n'],
    ['rig.inc', 'vim3d 2\nadd geo\nname Marker\nposition 1 2 3\n']
  ]);
  const options = { readFile: (path: string) => files.get(path) ?? null };
  expect(check(entry, options)).toEqual([]);
  const expanded = expand(entry, options);
  expect(expanded.problems).toEqual([]);
  expect(expanded.lines.filter(({ words }) => words[0] === 'name').map(({ words }) => words[1]))
    .toEqual(['Marker', 'Pedestal']);
  const scene = parseVim3dScene(entry, {
    ...options,
    metadata: { name: 'Preview', layout: { kind: 'fixtures', fixtures: [{ x: 0, y: 0, label: 'Marker' }] } }
  });
  expect(scene.fixturePositions).toEqual([[1, 2, 3]]);
  expect(scene.nodes.find(node => node.name === 'Pedestal')?.children?.[0].mesh?.shape.kind).toBe('box');
});
