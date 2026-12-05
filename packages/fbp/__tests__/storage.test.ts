import type { Graph } from '@fbp/spec';
import schema from '@fbp/spec/graph.schema.json';
import type { SceneFileV1 } from '@wavegrid/scene';
import type { ProjectFile } from '@wavegrid/settings';
import Ajv from 'ajv';

import { fromStorageGraph, toStorageGraph } from '../src';

const project: ProjectFile = {
  wavegrid: 'project', version: 1, name: 'test-rig', description: 'test installation',
  config: {
    scene: 'rig.scene.json',
    layout: { kind: 'ring', count: 2 },
    osc: {
      routing: {
        targets: { a: { type: 'beyond', host: 'example.invalid', port: 9876 } },
        cannons: [{ logical: 0, target: 'a' }, { logical: 1, target: 'a' }]
      }
    },
    activeLightMap: 'swapped'
  },
  lightMaps: [{ name: 'swapped', numCannons: 2, gridColumns: 2, physicalLights: [1, 0] }],
  looks: [{ id: 'one', name: 'One', params: { paint: [1, 0], alpha: 0.2 } }],
  devices: [{ id: 'host-a', name: 'First laptop', shard: { start: 0, end: 1 } }],
  plugins: [{ path: 'plugins/test' }],
  extraSection: { z: true, a: 42 }
};

const scene: SceneFileV1 = {
  wavegrid: 'scene', version: 1, name: 'test scene',
  layout: {
    kind: 'fixtures', fixtures: [{ x: 0, y: 0, label: 'Z' }, { x: 1, y: 0, label: 'A' }]
  },
  fixturePositions: [[0, 1, 0], [2, 1, 0]],
  camera: [{ name: 'House', position: [0, 1, 1], target: [0, 0, 0] }],
  nodes: [{ name: 'Z' }, { name: 'A', children: [{ name: 'a-child' }] }],
  environment: { groundColor: 16 }
};

// The upstream schema describes semantic FBP rules in a custom annotation.
const validate = new Ajv({ keywords: ['x-spec-rules'] }).compile(schema);

test('round-trips authored project and scene data through valid FBP JSON', () => {
  const graph = JSON.parse(JSON.stringify(toStorageGraph({ project, scene }))) as Graph;
  if (!validate(graph)) throw new Error(JSON.stringify(validate.errors));
  expect(fromStorageGraph(graph)).toStrictEqual({ project, scene });
  expect(graph.edges).toEqual([{ src: { node: 'rig', port: 'layout' }, dst: { node: 'out', port: 'layout' } }]);
  const rig = graph.nodes.find(node => node.name === 'rig')!;
  const out = graph.nodes.find(node => node.name === 'out')!;
  expect(rig.nodes).toContainEqual(expect.objectContaining({
    name: 'layout-output', type: 'graphOutput', props: [{ name: 'dataType', value: 'object' }, { name: 'portName', value: 'layout' }]
  }));
  expect(out.nodes).toContainEqual(expect.objectContaining({
    name: 'layout-input', type: 'graphInput', props: [{ name: 'dataType', value: 'object' }, { name: 'portName', value: 'layout' }]
  }));
  expect(rig.edges).toEqual([{ src: { node: 'rig-config', port: 'layout' }, dst: { node: 'layout-output', port: 'value' } }]);
  expect(out.edges).toEqual([{ src: { node: 'layout-input', port: 'value' }, dst: { node: 'output-config', port: 'layout' } }]);
});

test('canonicalizes unordered keys and graph order but does not reorder authored arrays', () => {
  const graph = toStorageGraph({ project, scene });
  const reordered = toStorageGraph({ project: { ...project, extraSection: { a: 42, z: true } }, scene });
  expect(JSON.stringify(reordered)).toBe(JSON.stringify(graph));
  reordered.nodes.reverse().forEach(section => {
    section.nodes?.reverse().forEach(node => node.props?.reverse());
  });
  expect(JSON.stringify(toStorageGraph(fromStorageGraph(reordered)))).toBe(JSON.stringify(graph));
  expect(fromStorageGraph(graph).scene?.nodes?.map(node => node.name)).toEqual(['Z', 'A']);
});

test('omits credentials, local deployment data, restart data and viewport state', () => {
  const candidate = {
    ...project, selection: ['anything'], users: [{ id: 'local' }], secrets: { example: 'ignored' },
    restartSnapshot: { playhead: 2 },
    config: { osc: { routingConfig: '/local/file' }, selectedCamera: 'preview' },
    devices: [{ id: 'device', name: 'Device', address: 'local', lastSeen: 100 }]
  };
  const graph = toStorageGraph({ project: candidate });
  const decoded = fromStorageGraph(graph);
  expect(graph.edges).toEqual([]);
  expect(decoded).toStrictEqual({
    project: { ...project, config: { osc: {} }, devices: [{ id: 'device', name: 'Device' }] }
  });
});

test('keeps edge-free sections, reads alongside foreign roots, and rejects malformed profile properties', () => {
  const minimal: ProjectFile = { wavegrid: 'project', version: 1, name: 'minimal', config: {} };
  const graph = toStorageGraph({ project: minimal });
  if (!validate(graph)) throw new Error(JSON.stringify(validate.errors));
  expect(graph.nodes.map(node => node.name)).toEqual(['out', 'plugins', 'rig', 'show']);
  expect(graph.nodes.every(node => node.edges?.length === 0)).toBe(true);
  graph.nodes.push({ name: 'obj', type: 'vim3d:context', nodes: [], edges: [] });
  expect(fromStorageGraph(graph)).toStrictEqual({ project: minimal });
  const metadata = graph.nodes.find(node => node.name === 'rig')!.nodes!.find(node => node.name === 'project')!;
  metadata.props!.push({ name: 'name', value: 'duplicate' });
  expect(() => fromStorageGraph(graph)).toThrow('Invalid Wavegrid property');
});
