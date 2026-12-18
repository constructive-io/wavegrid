import { check, expand } from '@constructive-3d/parser';

import { parseC3dScene } from '../src';

test('expands nested includes and maps fixture markers and props', () => {
  const entry = 'static.c3d';
  const files = new Map([
    [entry, 'include common.inc\n'],
    ['common.inc', 'include rig.inc\nadd cube\nname Pedestal\n'],
    ['rig.inc', 'add geo\nname Marker\nposition 1 2 3\n']
  ]);
  const options = { readFile: (path: string) => files.get(path) ?? null, expandDirectives: true };
  expect(check(entry, options)).toEqual([]);
  const expanded = expand(entry, options);
  expect(expanded.problems).toEqual([]);
  expect(expanded.lines.filter(({ words }) => words[0] === 'name').map(({ words }) => words[1]))
    .toEqual(['Marker', 'Pedestal']);
  const scene = parseC3dScene(entry, {
    ...options,
    metadata: { name: 'Preview', layout: { kind: 'fixtures', fixtures: [{ x: 0, y: 0, label: 'Marker' }] } }
  });
  expect(scene.fixturePositions).toEqual([[1, 2, 3]]);
  expect(scene.nodes.find(node => node.name === 'Pedestal')?.children?.[0].mesh?.shape.kind).toBe('box');
});
