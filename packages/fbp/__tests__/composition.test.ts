import { webcrypto } from 'node:crypto';

import type { Graph, Node } from '@fbp/spec';
import schema from '@fbp/spec/graph.schema.json';
import {
  compileScene, evaluateFrame, type ExtensionContextDefinition, type Result, serializeStorageGraph as serializeVim3dStorageGraph,
  toStorageGraph as toVim3dStorageGraph
} from '@vim3d/core';
import type { SceneFileV1 } from '@wavegrid/scene';
import type { ProjectFile } from '@wavegrid/settings';
import Ajv from 'ajv';

import {
  composeStorageGraphs, fromCombinedStorageGraph, hashStorageGraph, selectStorageGraph, serializeStorageGraph,
  toCombinedStorageGraph
} from '../src';

const validate = new Ajv({ keywords: ['x-spec-rules'] }).compile(schema);

const project: ProjectFile = {
  wavegrid: 'project', version: 1, name: 'combined',
  config: {
    layout: { kind: 'ring', count: 2 },
    scene: 'rig.scene.json',
    osc: {
      routing: {
        targets: { left: { type: 'beyond', host: 'example.invalid', port: 9876 } },
        cannons: [{ logical: 0, target: 'left' }, { logical: 1, target: 'left' }]
      }
    }
  },
  looks: [{ id: 'saved', name: 'Saved', params: { stops: [2, 1] } }],
  plugins: [{ path: 'plugins/demo' }],
  literal: { preserved: true }
};

const scene: SceneFileV1 = {
  wavegrid: 'scene', version: 1, name: 'authored layout',
  layout: { kind: 'fixtures', fixtures: [{ x: 1, y: 0, label: 'Z' }, { x: 0, y: 0, label: 'A' }] },
  fixturePositions: [[1, 0, 0], [0, 0, 0]]
};

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

function compile(view = '') {
  return value(compileScene({ path: 'show.vim3d', text: [
    'add channel', 'name ramp', 'expr /ch/ramp "2"',
    'add geo', 'name hero', 'expr /obj/hero/ty "ch(\'/ch/ramp/value\')"',
    'node /geo/box geo:box', 'connect /geo/box/geometry /obj/hero/geometry',
    'node /audio/mic audio:mic', view
  ].join('\n') }));
}

function reverseNodes(nodes: Node[]): Node[] {
  return [...nodes].reverse().map(node => ({
    ...node,
    props: node.props && [...node.props].reverse(),
    nodes: node.nodes && reverseNodes(node.nodes),
    edges: node.edges && [...node.edges].reverse()
  }));
}

function useLegacyVim3dTypes(graph: Graph): Graph {
  function legacy(node: Node): Node {
    return {
      ...node,
      type: /^core:(subnet|graphInput|graphOutput)$/.test(node.type) ? node.type.slice(5) : node.type,
      ...(node.nodes && { nodes: node.nodes.map(legacy) })
    };
  }
  return { ...graph, nodes: graph.nodes.map(node => node.context === 'vim3d' ? legacy(node) : node) };
}

test('one graph restores both source documents and the compiled Vim3D scene', () => {
  const vim3d = compile();
  const graph = JSON.parse(serializeStorageGraph(toCombinedStorageGraph({ project, scene, vim3d }))) as Graph;
  if (!validate(graph)) throw new Error(JSON.stringify(validate.errors));
  expect(graph).not.toHaveProperty('version');
  expect(graph.nodes.map(({ name }) => name)).toEqual(['@scene', 'audio', 'ch', 'geo', 'obj', 'out', 'plugins', 'rig', 'show']);
  expect(graph.edges.map(({ src, dst }) => [src.node, dst.node])).toEqual([
    ['ch', 'obj'], ['geo', 'obj'], ['rig', 'out']
  ]);
  const decoded = value(fromCombinedStorageGraph(graph));
  expect(decoded.project).toStrictEqual(project);
  expect(decoded.scene).toStrictEqual(scene);
  expect(value(evaluateFrame(decoded.vim3d, 0))).toEqual(value(evaluateFrame(vim3d, 0)));
  expect(serializeVim3dStorageGraph(toVim3dStorageGraph(decoded.vim3d))).toBe(serializeVim3dStorageGraph(toVim3dStorageGraph(vim3d)));
  expect(serializeStorageGraph(toCombinedStorageGraph(decoded))).toBe(serializeStorageGraph(graph));
});

test('Vim3D emits FBP 2.0 structural types and the combined reader still accepts bare types', () => {
  const vim3d = compile();
  const native = toVim3dStorageGraph(vim3d);
  if (!validate(native)) throw new Error(JSON.stringify(validate.errors));
  expect(native.nodes.find(node => node.name === 'ch')).toMatchObject({
    type: 'core:subnet', nodes: expect.arrayContaining([expect.objectContaining({ type: 'core:graphOutput' })])
  });
  expect(native.nodes.find(node => node.name === 'obj')).toMatchObject({
    type: 'core:subnet', nodes: expect.arrayContaining([expect.objectContaining({ type: 'core:graphInput' })])
  });
  const modern = toCombinedStorageGraph({ project, scene, vim3d });
  const legacy = useLegacyVim3dTypes(modern);
  expect(validate(legacy)).toBe(false);
  const restored = value(fromCombinedStorageGraph(legacy));
  expect(toCombinedStorageGraph(restored)).toEqual(modern);
});

test('canonical bytes and SHA-256 ignore graph reordering and Vim3D view state', async () => {
  if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', { value: webcrypto });
  const graph = toCombinedStorageGraph({ project, vim3d: compile() });
  const reorderedGraph: Graph = {
    ...graph,
    nodes: reverseNodes(graph.nodes),
    edges: [...graph.edges].reverse(),
    definitions: graph.definitions && [...graph.definitions].reverse().map(definition => ({
      ...definition,
      inputs: definition.inputs && [...definition.inputs].reverse(),
      outputs: definition.outputs && [...definition.outputs].reverse(),
      props: definition.props && [...definition.props].reverse()
    }))
  };
  const digest = await hashStorageGraph(graph);
  expect(digest).toMatch(/^[a-f0-9]{64}$/);
  expect(serializeStorageGraph(reorderedGraph)).toBe(serializeStorageGraph(graph));
  expect(await hashStorageGraph(reorderedGraph)).toBe(digest);
  expect(await hashStorageGraph(toCombinedStorageGraph({ project, vim3d: compile('view camera Cam0') }))).toBe(digest);
  expect(await hashStorageGraph(toCombinedStorageGraph({ project: { ...project, looks: [] }, vim3d: compile() }))).not.toBe(digest);
});

test('combined graphs keep asset definitions at the root and hash them independently of declaration order', async () => {
  if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', { value: webcrypto });
  const cards = [{ pluginPath: 'plugins/demo', tabId: 'main', card: {
    title: 'Pattern', controls: [{ type: 'toggle' as const, param: 'enabled', default: false }]
  } }];
  const withMaps = { ...project, lightMaps: [{ name: 'house', numCannons: 2, gridColumns: 2, physicalLights: [1, 0] }] };
  const graph = toCombinedStorageGraph({ project: withMaps, cards, vim3d: compile() });
  if (!validate(graph)) throw new Error(JSON.stringify(validate.errors));
  const digest = await hashStorageGraph(graph);
  const definitions = graph.definitions!;
  expect(definitions.filter(def => def.context === 'wavegrid' && def.graph)).toHaveLength(2);
  for (const def of definitions) {
    if (!def.graph || def.context !== 'wavegrid') continue;
    expect(def.graph).not.toHaveProperty('definitions');
    def.graph.nodes = reverseNodes(def.graph.nodes);
    def.props?.reverse();
  }
  graph.nodes = reverseNodes(graph.nodes);
  definitions.reverse();
  expect(await hashStorageGraph(graph)).toBe(digest);
  expect(value(fromCombinedStorageGraph(graph))).toMatchObject({ project: withMaps, cards });
});

test('a separate provider owns its roots, and colliding root names are rejected', () => {
  const waveAndVim = toCombinedStorageGraph({ project, vim3d: compile() });
  const additional = { context: 'media', nodes: [{ name: 'assets', type: 'core:subnet', nodes: [] }], edges: [] };
  const fragments = ['wavegrid', 'vim3d'].map(context => ({ ...selectStorageGraph(waveAndVim, context), context }));
  const combined = composeStorageGraphs(project.name, ...fragments, additional);
  expect(selectStorageGraph(combined, 'media').nodes.map(({ name }) => name)).toEqual(['assets']);
  expect(value(fromCombinedStorageGraph(combined)).project).toStrictEqual(project);
  expect(() => composeStorageGraphs(project.name, ...fragments, {
    ...additional, nodes: [{ name: 'obj', type: 'core:subnet' }]
  })).toThrow('Duplicate FBP root "/obj"');
});

test('decodes combined storage with a Wavegrid definition nested under another provider', () => {
  const withMaps = { ...project, lightMaps: [{ name: 'house', numCannons: 2, gridColumns: 2, physicalLights: [1, 0] }] };
  const graph = toCombinedStorageGraph({ project: withMaps, vim3d: compile() });
  const lightMap = graph.definitions!.find(definition => definition.context === 'wavegrid' && definition.name === 'light-map')!;
  graph.definitions = graph.definitions!.filter(definition => definition !== lightMap);
  graph.definitions.push({
    context: 'media', category: 'test', name: 'wrapper',
    graph: { nodes: [], edges: [], definitions: [lightMap] }
  });
  expect(value(fromCombinedStorageGraph(graph)).project).toStrictEqual(withMaps);
});

test('a blank Vim3D scene keeps all four roots, including unused contexts', () => {
  const vim3d = value(compileScene({ path: 'blank.vim3d', text: '' }));
  const graph = toCombinedStorageGraph({ project, vim3d });
  const fragment = selectStorageGraph(graph, 'vim3d');
  expect(fragment.nodes.map(({ name }) => name)).toEqual(['@scene', 'audio', 'ch', 'geo', 'obj']);
  for (const name of ['audio', 'ch', 'geo']) {
    expect(fragment.nodes.find(node => node.name === name)).toEqual({
      name, type: 'core:subnet', context: 'vim3d', nodes: [], edges: []
    });
  }
  expect(fragment.nodes.find(node => node.name === 'obj')?.nodes).toEqual([
    expect.objectContaining({ name: 'Cam0' })
  ]);
  expect(serializeStorageGraph(toCombinedStorageGraph(value(fromCombinedStorageGraph(graph))))).toBe(serializeStorageGraph(graph));
});

test('namespaces a colliding Vim3D extension root and its root edges without changing the scene', () => {
  const show: ExtensionContextDefinition = {
    name: 'show', stage: 'evaluate',
    nodeTypes: [{
      type: 'cue:test', props: [], inputs: [{ name: 'level', type: 'number' }], outputs: [],
      evaluate: () => ({})
    }]
  };
  const options = { contexts: [show] };
  const vim3d = value(compileScene({ path: 'cues.vim3d', text: [
    'add channel', 'name ramp', 'expr /ch/ramp "2"',
    'node /show/cue cue:test', 'connect /ch/ramp/value /show/cue/level'
  ].join('\n') }, options));
  const graph = toCombinedStorageGraph({ project, vim3d });
  expect(graph.nodes).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: 'show', context: 'wavegrid' }),
    expect.objectContaining({ name: 'vim3d:show', context: 'vim3d' })
  ]));
  expect(graph.edges).toContainEqual({
    src: { node: 'ch', port: 'ramp/value' }, dst: { node: 'vim3d:show', port: 'ch/ramp/value' }
  });
  const restored = value(fromCombinedStorageGraph(graph, options));
  expect(serializeVim3dStorageGraph(toVim3dStorageGraph(restored.vim3d))).toBe(serializeVim3dStorageGraph(toVim3dStorageGraph(vim3d)));
  expect(fromCombinedStorageGraph(graph)).toMatchObject({
    diagnostics: [{ code: 'invalid-storage-graph', message: 'Missing host context /show' }]
  });
});

test('restores without unused host extensions and retains their empty lists for output plugins', () => {
  const media: ExtensionContextDefinition = { name: 'media', stage: 'evaluate', nodeTypes: [] };
  const reporter: ExtensionContextDefinition = {
    name: 'reporter', stage: 'output',
    nodeTypes: [{
      type: 'reporter:watch', props: [], inputs: [], outputs: [{ name: 'hasMedia', type: 'boolean' }],
      evaluate: ({ snapshot }) => ({ hasMedia: Array.isArray(snapshot?.contexts?.media) })
    }]
  };
  const options = { contexts: [media, reporter] };
  const vim3d = value(compileScene({ path: 'output.vim3d', text: 'node /reporter/watch reporter:watch' }, options));
  const graph = toCombinedStorageGraph({ project, vim3d });
  expect(graph.nodes).toContainEqual({ name: 'media', type: 'core:subnet', context: 'vim3d', nodes: [], edges: [] });
  const restored = value(fromCombinedStorageGraph(graph, { contexts: [reporter] }));
  const frame = value(evaluateFrame(restored.vim3d, 0));
  expect(frame.contexts?.media).toEqual([]);
  expect(frame.contexts?.reporter[0].outputs).toEqual({ hasMedia: true });
  expect(toCombinedStorageGraph(restored)).toEqual(graph);
  expect(toCombinedStorageGraph(value(fromCombinedStorageGraph(useLegacyVim3dTypes(graph), { contexts: [reporter] })))).toEqual(graph);
  expect(toCombinedStorageGraph(value(fromCombinedStorageGraph(graph, options)))).toEqual(graph);
});

test('round-trips Vim3D 0.5 world settings and geo:extrude through combined storage', () => {
  const vim3d = value(compileScene({ path: 'world.vim3d', text: [
    'world origin 37.7793 -122.4193 15',
    'world datetime 2026-06-21T19:00:00Z',
    'world sky on',
    'world sun on',
    'add geo',
    'name Pavilion',
    'node /geo/foot geo:extrude',
    'set footprint [[0,0],[4,0],[4,3],[0,3]]',
    'set height 5',
    'connect /geo/foot/geometry /obj/Pavilion/geometry'
  ].join('\n') }));
  const graph = JSON.parse(serializeStorageGraph(toCombinedStorageGraph({ project, scene, vim3d }))) as Graph;
  if (!validate(graph)) throw new Error(JSON.stringify(validate.errors));
  const decoded = value(fromCombinedStorageGraph(graph));
  expect(decoded.vim3d.world).toEqual(vim3d.world);
  expect(value(evaluateFrame(decoded.vim3d, 0))).toEqual(value(evaluateFrame(vim3d, 0)));
});

test('canonicalizes definition graphs recursively before serializing or hashing', async () => {
  if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', { value: webcrypto });
  const nodes = [
    { name: 'a', type: 'core:graphProp', props: [{ name: 'default', value: [2, 1] }, { name: 'propName', value: 'list' }] },
    { name: 'b', type: 'core:graphOutput' }
  ];
  const definition = (graph: Graph) => ({ context: 'media', category: 'test', name: 'composite', graph });
  const wrap = (inner: Node[]): Graph => ({
    nodes: [], edges: [], definitions: [definition({
      nodes: [], edges: [], definitions: [definition({ nodes: inner, edges: [] })]
    })]
  });
  const original = wrap(nodes);
  const reordered = wrap(reverseNodes(nodes));
  expect(serializeStorageGraph(reordered)).toBe(serializeStorageGraph(original));
  expect(await hashStorageGraph(reordered)).toBe(await hashStorageGraph(original));
  expect(await hashStorageGraph(wrap([{ ...nodes[0], props: [{ name: 'default', value: [1, 2] }] }, nodes[1]])))
    .not.toBe(await hashStorageGraph(original));
});
