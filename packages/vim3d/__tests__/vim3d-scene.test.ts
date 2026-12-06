import { parseSceneFile, type SceneFileV1 } from '@wavegrid/scene';

import example from '../../../examples/two-frames.scene.json';
import { parseVim3dScene } from '../src';

function convert(text: string) {
  return parseVim3dScene('demo.vim3d', { readFile: () => new TextEncoder().encode(text) });
}

test('converts a corner-origin box, hierarchy, colors and camera selection', () => {
  const scene = convert(`vim3d 2
add geo
name root
add cube
name box
object child root box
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
  const scene = convert('vim3d 2\nadd cam\nname Overview\nadd cam\nview cam Cam1\n');
  expect(scene.camera?.map(({ name }) => name)).toEqual(['Cam1', 'Overview']);
});

test.each(['"ch(1)"', 'ch(1)', '"gain($F)"'])('preserves the literal Spec 1 object name %s', name => {
  const scene = convert(`add cube\nname ${name}\ns ${name}\nposition 1 2 3\n`);
  expect(scene.nodes).toHaveLength(1);
  expect(scene.nodes[0]).toMatchObject({ name: name.replace(/"/g, ''), position: [1, 2, 3] });
});

test('selects an unquoted literal /obj/ name in Spec 1', () => {
  const scene = convert('add cube\nname /obj/Deck\ns /obj/Deck\nposition 1 2 3\n');
  expect(scene.nodes[0]).toMatchObject({ name: '/obj/Deck', position: [1, 2, 3] });
});

test('instances an object under both parents with its final local transform', () => {
  const scene = convert(`vim3d 2
add geo
name Left
position -5 0 0
add geo
name Right
position 5 0 0
add cube
name Shared
object child Left Shared
object child Right Shared
s Shared
position 0 2 0
`);
  expect(scene.nodes.map(({ name }) => name)).toEqual(['Left', 'Right']);
  const [left, right] = scene.nodes.map(node => node.children![0]);
  expect(left).toMatchObject({ name: 'Shared', position: [0, 2, 0] });
  expect(right).toEqual(left);
  expect(right).not.toBe(left);
});

test('rejects a cycle through a multiply attached object', () => {
  expect(() => convert(`vim3d 2
add geo
name Left
add geo
name Right
add cube
name Shared
object child Left Shared
object child Right Shared
object child Shared Left
`)).toThrow('demo.vim3d:10: Object parenting would form a cycle.');
});

test('bounds instantiated nodes, counting each path through shared children', () => {
  const text = `vim3d 2
add cube
name Shape
add geo
name Pair
object child Pair Shape
object child Pair Shape
add geo
name Root
object child Root Pair
object child Root Pair
`;
  const readFile = () => new TextEncoder().encode(text);
  expect(() => parseVim3dScene('shared.vim3d', { readFile, maxInstantiatedNodes: 10 }))
    .toThrow('shared.vim3d: Vim3D scene exceeds the limit of 10 instantiated nodes.');
  expect(parseVim3dScene('shared.vim3d', { readFile, maxInstantiatedNodes: 11 }).nodes).toHaveLength(1);
});

test.each(['load asset.obj', 'add light', 'at 2 add cube', 'view bgcolor 0 0 0'])(
  'rejects unsupported command: %s',
  command => expect(() => convert(`vim3d 2\n${command}\n`)).toThrow('demo.vim3d:2: Unsupported Vim3D construct')
);

test('matches static markers to the fixture order in companion metadata', () => {
  const root = 'two-frames.vim3d';
  const text = `vim3d 2
add geo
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
  const scene = parseVim3dScene(root, {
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
