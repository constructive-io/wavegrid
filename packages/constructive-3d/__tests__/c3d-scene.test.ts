import { parseSceneFile, type SceneFileV1 } from '@wavegrid/scene';

import example from '../../../examples/two-frames.scene.json';
import { parseC3dScene } from '../src';

function convert(text: string) {
  return parseC3dScene('demo.c3d', { readFile: () => new TextEncoder().encode(text) });
}

test('converts a corner-origin box, hierarchy, colors and camera selection', () => {
  const scene = convert(`use @constructive-3d/core
add geo
name root
add cube
name box
parent /obj/box /obj/root
scale 2 1 0.5
rotate 90 0 1 0
position 2 3 4
translate 1 0 0
diffuse 1 0.5 0 1
s Cam0
position 1 2 3
add cam
name Overview
position 4 5 6
camera lookat 0 0 0
add cam
view cam Overview
`);
  const box = scene.nodes[0].children?.[0];
  expect(box).toMatchObject({ name: 'box', position: [3, 3, 4], scale: [2, 1, 0.5] });
  expect(box?.rotation?.[1]).toBeCloseTo(Math.PI / 2);
  expect(box?.children?.[0]).toMatchObject({
    position: [5, 5, 5], mesh: { color: 0xff8000, shape: { kind: 'box', size: [10, 10, 10] } }
  });
  expect(scene.camera).toEqual([
    { name: 'Overview', position: [4, 5, 6], target: [0, 0, 0] },
    { name: 'Cam0', position: [1, 2, 3], target: [0, 1, 0] },
    { name: 'Cam1', position: [-16, 10, -16], target: [0, 1, 0] }
  ]);
});

test('reuses the lowest free automatic camera name after a rename', () => {
  const scene = convert('add cam\nname Overview\nadd cam\nview cam Cam1\n');
  expect(scene.camera?.map(({ name }) => name)).toEqual(['Cam1', 'Overview']);
});

test.each(['"ch(1)"', 'ch(1)', '"gain($F)"'])('preserves the literal object name %s', name => {
  const scene = convert(`add cube\nname ${name}\ns ${name}\nposition 1 2 3\n`);
  expect(scene.nodes).toHaveLength(1);
  expect(scene.nodes[0]).toMatchObject({ name: name.replace(/"/g, ''), position: [1, 2, 3] });
});

test('selects a named object by its absolute path', () => {
  const scene = convert('add cube\nname Deck\nselect /obj/Deck\nposition 1 2 3\n');
  expect(scene.nodes[0]).toMatchObject({ name: 'Deck', position: [1, 2, 3] });
});

test('selects and parents unnamed geometry by its generated path', () => {
  const scene = convert(`add geo
add cube
add ring
parent /obj/geo2 /obj/geo1
parent /obj/geo3 /obj/geo1
select /obj/geo2
position 1 2 3
`);
  expect(scene.nodes).toHaveLength(1);
  expect(scene.nodes[0]).toMatchObject({
    name: 'geo1', children: [{ name: 'geo2', position: [1, 2, 3] }, { name: 'geo3' }]
  });
});

test('advances generated geometry names past collisions and does not reuse renamed slots', () => {
  const scene = convert(`add cube
name geo2
add geo
name Moved
add ring
`);
  expect(scene.nodes.map(({ name }) => name)).toEqual(['geo2', 'Moved', 'geo4']);
  expect(() => convert('add cube\nname Moved\nselect /obj/geo1\n')).toThrow('Unknown object "/obj/geo1"');
});

test('reparents an object and keeps its local transform', () => {
  const scene = convert(`add geo
name Left
position -5 0 0
add geo
name Right
position 5 0 0
add cube
name Shared
parent Shared Left
parent Shared Right
s Shared
position 0 2 0
`);
  expect(scene.nodes.map(({ name }) => name)).toEqual(['Left', 'Right']);
  const [left, right] = scene.nodes.map(node => node.children![0]);
  expect(left).toBeUndefined();
  expect(right).toMatchObject({ name: 'Shared', position: [0, 2, 0] });
});

test('rejects a cycle through nested parents', () => {
  expect(() => convert(`add geo
name Left
add geo
name Right
add cube
name Shared
parent Shared Right
parent Right Left
parent Left Shared
`)).toThrow('demo.c3d:9: Object parenting would form a cycle.');
});

test('resolves parent operands after the geometry is declared and named', () => {
  const scene = convert(`parent /obj/Child /obj/Group
add cube
name Child
add geo
name Group
`);
  expect(scene.nodes).toHaveLength(1);
  expect(scene.nodes[0]).toMatchObject({ name: 'Group', children: [{ name: 'Child' }] });
});

test('accepts a temporary parenting cycle that a later command clears', () => {
  const scene = convert(`add geo
name Group
add cube
name Child
parent Child Group
parent Group Child
parent Group /obj
`);
  expect(scene.nodes).toHaveLength(1);
  expect(scene.nodes[0]).toMatchObject({ name: 'Group', children: [{ name: 'Child' }] });
});

test('bounds instantiated nodes, counting nested objects and their meshes', () => {
  const text = `add cube
name Shape
add geo
name Pair
parent Shape Pair
add geo
name Root
parent Pair Root
`;
  const readFile = () => new TextEncoder().encode(text);
  expect(() => parseC3dScene('nested.c3d', { readFile, maxInstantiatedNodes: 3 }))
    .toThrow('nested.c3d: Constructive 3D scene exceeds the limit of 3 instantiated nodes.');
  expect(parseC3dScene('nested.c3d', { readFile, maxInstantiatedNodes: 4 }).nodes).toHaveLength(1);
});

test.each(['load asset.obj', 'add light', 'at 2 add cube', 'view bgcolor 0 0 0', 'use @constructive-3d/buildings'])(
  'rejects unsupported command: %s',
  command => expect(() => convert(`${command}\n`)).toThrow('demo.c3d:1: Unsupported Constructive 3D construct')
);

test('matches generated-looking fixture labels only to explicitly named geometry', () => {
  const metadata = {
    name: 'Preview',
    layout: { kind: 'fixtures' as const, fixtures: [{ x: 0, y: 0, label: 'geo1' }] }
  };
  const text = 'add geo\nselect /obj/geo1\nposition 1 2 3\n';
  const unnamed = parseC3dScene('demo.c3d', { readFile: () => text, metadata });
  expect(unnamed.fixturePositions).toBeUndefined();
  expect(unnamed.nodes).toMatchObject([{ name: 'geo1', position: [1, 2, 3] }]);

  const named = parseC3dScene('demo.c3d', { readFile: () => text + 'name geo1\n', metadata });
  expect(named.fixturePositions).toEqual([[1, 2, 3]]);
  expect(named.nodes).toEqual([]);
});

test('matches static markers to the fixture order in companion metadata', () => {
  const root = 'two-frames.c3d';
  const text = `add geo
name F2-1
position 3 0.75 -0.75
add geo
name F1-1
position -3 0.75 -0.75
add geo
name F2-2
position 3 0.75 0.75
add geo
name F1-2
position -3 0.75 0.75
add cube
name Prop
`;
  const scene = parseC3dScene(root, {
    readFile: path => path === root ? text : null,
    metadata: example as Pick<SceneFileV1, 'name' | 'layout' | 'environment'>
  });
  const expected = parseSceneFile(example);
  expect(scene.layout).toEqual(expected.layout);
  expect(scene.fixturePositions).toHaveLength(4);
  scene.fixturePositions?.forEach((position, i) => position.forEach((coordinate, axis) => {
    expect(coordinate).toBeCloseTo(expected.fixturePositions![i][axis], 6);
  }));
  expect(scene.nodes.find(node => node.name === 'Prop')?.children?.[0].mesh?.shape.kind).toBe('box');
});
