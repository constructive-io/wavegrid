import { checkTypes, findDefinition, type Graph, setParam } from '@fbp/spec';
import schema from '@fbp/spec/graph.schema.json';
import type { SceneFileV1 } from '@wavegrid/scene';
import type { ProjectFile } from '@wavegrid/settings';
import Ajv from 'ajv';

import { fromStorageGraph, type PluginCardStorage, serializeStorageGraph, storageAssetForm, toStorageGraph } from '../src';

const project: ProjectFile = {
  wavegrid: 'project', version: 1, name: 'test-rig', description: 'test installation',
  config: {
    scene: 'rig.scene.json',
    layout: { kind: 'ring', count: 2 },
    jetstream: { plugs: [{ id: 'foh', label: 'Front of house', host: 'plug.local', enabled: true }] },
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

test('renaming a light map through its promoted parameter preserves active selection', () => {
  const graph = toStorageGraph({ project });
  const rig = graph.nodes.find(node => node.name === 'rig')!.nodes!;
  const map = rig.find(node => node.type === 'wavegrid:light-map')!;
  const nameParam = findDefinition(graph, map)!.props!.find(prop => prop.name === 'name')!;
  const edited = setParam(graph, `/rig/${map.name}`, nameParam, 'Stage left');
  const decoded = fromStorageGraph(edited).project;
  expect(decoded.config.activeLightMap).toBe('Stage left');
  expect(decoded.lightMaps).toEqual([{ ...project.lightMaps![0], name: 'Stage left' }]);
});

test('decodes an escaped light-map parameter in the project and generated form', () => {
  const graph = toStorageGraph({ project });
  const map = graph.nodes.find(node => node.name === 'rig')!.nodes!.find(node => node.type === 'wavegrid:light-map')!;
  const nameParam = findDefinition(graph, map)!.props!.find(prop => prop.name === 'name')!;
  const edited = setParam(graph, `/rig/${map.name}`, nameParam, { literal: 'Stage left' });
  const editedMap = edited.nodes.find(node => node.name === 'rig')!.nodes!.find(node => node.name === map.name)!;
  expect(storageAssetForm(edited, editedMap)?.values.name).toBe('Stage left');
  expect(fromStorageGraph(edited).project.config.activeLightMap).toBe('Stage left');
});

test('the light-map form rejects names that cannot be stored in a Wavegrid project', () => {
  const graph = toStorageGraph({ project });
  const map = graph.nodes.find(node => node.name === 'rig')!.nodes!.find(node => node.type === 'wavegrid:light-map')!;
  const form = storageAssetForm(graph, map)!;
  const validateForm = new Ajv({ keywords: ['x-ui'] }).compile(form.schema);
  expect(validateForm({ ...form.values, name: 'Stage (left)' })).toBe(false);
  expect(validateForm({ ...form.values, name: 'Stage left_1.2-A' })).toBe(true);
});

test('stores shared asset definitions and derives editable form fields from promoted parameters', () => {
  const card: PluginCardStorage['card'] = { id: 'color', title: 'Color', controls: [
    { type: 'slider', param: 'title', label: 'Level', min: 0.1, max: 1, step: 0.2, default: 0.3 },
    { type: 'select', param: 'mode', options: [{ label: 'On', value: true }, { label: 'One', value: 1 }], default: true },
    { type: 'button', action: 'start', label: 'Start' }
  ] };
  const cards = [
    { pluginId: 'test', pluginPath: 'plugins/test', tabId: 'one', card },
    { pluginId: 'test', pluginPath: 'plugins/test', tabId: 'two', card }
  ];
  const firstMap = project.lightMaps![0];
  const input = { project: { ...project, lightMaps: [firstMap, { ...firstMap, name: 'another', physicalLights: [0, 1] }] }, cards };
  const graph = JSON.parse(JSON.stringify(toStorageGraph(input))) as Graph;
  if (!validate(graph)) throw new Error(JSON.stringify(validate.errors));
  expect(checkTypes(graph)).toEqual([]);
  expect(graph.definitions?.filter(def => def.graph).every(def => def.graph!.definitions === undefined)).toBe(true);
  const rig = graph.nodes.find(node => node.name === 'rig')!.nodes!;
  const pluginNodes = graph.nodes.find(node => node.name === 'plugins')!.nodes!;
  const maps = rig.filter(node => node.type === 'wavegrid:light-map');
  const instances = pluginNodes.filter(node => node.type === 'wavegrid-plugin-test:color');
  expect(maps).toHaveLength(2);
  expect(instances).toHaveLength(2);
  expect(instances[0].type).toBe(instances[1].type);
  expect(graph.definitions?.filter(def => def.graph)).toHaveLength(2);
  expect(instances.every(node => !node.nodes)).toBe(true);
  expect(storageAssetForm(graph, maps[1])?.values).toMatchObject({ physicalLights: [0, 1] });
  expect(storageAssetForm(graph, { ...instances[0], name: 'unrelated' })).toMatchObject({
    schema: { properties: { title: { minimum: 0.1, maximum: 1 }, mode: { enum: [true, 1] } } },
    layout: { sections: [{ title: 'Color', rows: [['title'], ['mode']] }] },
    values: { title: 0.3, mode: true },
    document: { page: { type: 'Page', children: [{ type: 'Form', children: [
      { type: 'NumberInput', key: 'title', props: { step: 0.2 } },
      { type: 'Select', key: 'mode', props: { options: [{ label: 'On', value: true }, { label: 'One', value: 1 }] } }
    ] }] } }
  });
  expect(fromStorageGraph(graph)).toStrictEqual(input);
  instances[0].props!.push({ name: 'title', value: 0.7 });
  expect(fromStorageGraph(graph).cards?.[0].card.controls[0]).toMatchObject({ default: 0.7 });
  expect(fromStorageGraph(graph).cards?.[1].card.controls[0]).toMatchObject({ default: 0.3 });
});

test('card definition identity comes from the plugin and card ids, not field content or order', () => {
  const card: PluginCardStorage = { pluginId: 'test', pluginPath: 'plugins/test', tabId: 'main', card: {
    id: 'pulse', title: 'Pulse', controls: [{ type: 'toggle', param: 'enabled', default: true }]
  } };
  const other = { ...card, card: { ...card.card, id: 'other' } };
  const otherPlugin = { ...card, pluginId: 'other', pluginPath: 'plugins/other' };
  const revised = { ...card, card: { ...card.card, controls: [
    { type: 'toggle' as const, param: 'enabled', default: false, label: 'Revised' }
  ] } };
  const anotherTab = { ...card, tabId: 'another' };
  const perInstanceDefault = { ...anotherTab, card: { ...card.card, controls: [
    { type: 'toggle' as const, param: 'enabled', default: false }
  ] } };
  const cardNode = (graph: Graph, name: string) =>
    graph.nodes.find(node => node.name === 'plugins')!.nodes!.find(node => node.name === name)!;
  const graph = toStorageGraph({ project, cards: [card] });
  const original = cardNode(graph, 'card-0');
  expect(original.type).toBe('wavegrid-plugin-test:pulse');
  const reordered = toStorageGraph({ project, cards: [other, card, otherPlugin, perInstanceDefault] });
  expect(cardNode(reordered, 'card-1').type).toBe(original.type);
  expect(cardNode(reordered, 'card-0').type).toBe('wavegrid-plugin-test:other');
  expect(cardNode(reordered, 'card-2').type).toBe('wavegrid-plugin-other:pulse');
  expect(cardNode(reordered, 'card-3').type).toBe(original.type);
  expect(cardNode(toStorageGraph({ project, cards: [revised] }), 'card-0').type).toBe(original.type);
  expect(reordered.definitions?.filter(def => def.category.startsWith('wavegrid-plugin-'))).toHaveLength(3);
  expect(fromStorageGraph(reordered).cards).toEqual([other, card, otherPlugin, perInstanceDefault]);
});

test('button placement does not change a shared card parameter schema', () => {
  const toggle = { type: 'toggle' as const, param: 'enabled', default: true };
  const start = { type: 'button' as const, label: 'Start', action: 'start' as const };
  const entry = { pluginId: 'test', pluginPath: 'plugins/test' };
  const cards = [
    { ...entry, tabId: 'main', card: { id: 'pulse', title: 'Pulse', controls: [toggle, start] } },
    { ...entry, tabId: 'other', card: { id: 'pulse', title: 'Pulse', controls: [start, toggle] } }
  ];
  const graph = toStorageGraph({ project, cards });
  expect(graph.definitions?.filter(def => def.category === 'wavegrid-plugin-test')).toHaveLength(1);
  expect(fromStorageGraph(graph).cards).toEqual(cards);
});

test.each(['plugin-card-0', 'plugin-card-' + 'a'.repeat(64)])('reads and renders legacy card type wavegrid:%s', name => {
  const card: PluginCardStorage = { pluginPath: 'plugins/test', tabId: 'main', card: {
    title: 'Pulse', controls: [{ type: 'toggle', param: 'enabled', default: true }]
  } };
  const graph = toStorageGraph({ project, cards: [card] });
  const original = graph.nodes.find(node => node.name === 'plugins')!.nodes!.find(node => node.name === 'card-0')!;
  expect(original.type).toMatch(/^wavegrid-legacy-card:/);
  const definition = findDefinition(graph, original)!;
  definition.category = 'wavegrid';
  definition.name = name;
  original.type = `wavegrid:${name}`;
  expect(fromStorageGraph(graph).cards).toEqual([card]);
  expect(storageAssetForm(graph, original)?.values).toEqual({ enabled: true });
});

test('a button-only card round-trips without generating a parameter form', () => {
  const cards: PluginCardStorage[] = [{ pluginPath: 'plugins/test', tabId: 'main', card: {
    title: 'Run', controls: [{ type: 'button', label: 'Start', action: 'start' }]
  } }];
  const graph = toStorageGraph({ project, cards });
  const card = graph.nodes.find(node => node.name === 'plugins')!.nodes!.find(node => node.name === 'card-0')!;
  expect(storageAssetForm(graph, card)).toBeUndefined();
  expect(fromStorageGraph(graph).cards).toStrictEqual(cards);
});

test('round-trips authored project and scene data through valid FBP JSON', () => {
  const graph = JSON.parse(JSON.stringify(toStorageGraph({ project, scene }))) as Graph;
  if (!validate(graph)) throw new Error(JSON.stringify(validate.errors));
  expect(fromStorageGraph(graph)).toStrictEqual({ project, scene });
  expect(graph.edges).toEqual([{ src: { node: 'rig', port: 'layout' }, dst: { node: 'out', port: 'layout' } }]);
  const rig = graph.nodes.find(node => node.name === 'rig')!;
  const out = graph.nodes.find(node => node.name === 'out')!;
  expect(rig.nodes).toContainEqual(expect.objectContaining({
    name: 'layout-output', type: 'core:graphOutput', props: [{ name: 'dataType', value: 'object' }, { name: 'portName', value: 'layout' }]
  }));
  expect(out.nodes).toContainEqual(expect.objectContaining({
    name: 'layout-input', type: 'core:graphInput', props: [{ name: 'dataType', value: 'object' }, { name: 'portName', value: 'layout' }]
  }));
  expect(rig.edges).toEqual([{ src: { node: 'rig-config', port: 'layout' }, dst: { node: 'layout-output', port: 'value' } }]);
  expect(out.edges).toEqual([{ src: { node: 'layout-input', port: 'value' }, dst: { node: 'output-config', port: 'layout' } }]);
});

test('escapes FBP-shaped author data but preserves unmarked legacy properties', () => {
  const input = {
    project: {
      ...project,
      config: {
        ...project.config,
        literalExtension: { literal: { literal: 1 } },
        refExtension: { ref: './light-map-0.name' },
        nestedExtension: { nested: { literal: 2 } }
      }
    }
  };
  const graph = JSON.parse(JSON.stringify(toStorageGraph(input))) as Graph;
  if (!validate(graph)) throw new Error(JSON.stringify(validate.errors));
  const rig = graph.nodes.find(node => node.name === 'rig')!.nodes!;
  const settings = rig.find(node => node.name === 'rig-config')!;
  expect(settings.props).toEqual(expect.arrayContaining([
    { name: 'literalExtension', value: { literal: input.project.config.literalExtension } },
    { name: 'refExtension', value: { literal: input.project.config.refExtension } },
    { name: 'nestedExtension', value: input.project.config.nestedExtension },
    { name: 'activeLightMap', value: { ref: './light-map-0.name' } }
  ]));
  expect(fromStorageGraph(graph)).toStrictEqual(input);

  const metadata = rig.find(node => node.name === 'project')!;
  metadata.props = metadata.props!.filter(prop => prop.name !== 'propEncoding');
  settings.props!.find(prop => prop.name === 'literalExtension')!.value = input.project.config.literalExtension;
  settings.props!.find(prop => prop.name === 'refExtension')!.value = input.project.config.refExtension;
  expect(fromStorageGraph(graph)).toStrictEqual(input);
});

test('escapes authored prop values after dropping undefined object keys', () => {
  const lightMap = {
    ...project.lightMaps![0],
    extension: { literal: [1, 2], omitted: undefined }
  };
  const input = {
    project: {
      ...project,
      config: {
        ...project.config,
        literalExtension: { literal: 'project data', omitted: undefined },
        refExtension: { ref: './light-map-0.name', omitted: undefined }
      },
      lightMaps: [lightMap]
    }
  };
  const graph = JSON.parse(serializeStorageGraph(toStorageGraph(input))) as Graph;
  expect(fromStorageGraph(graph).project).toStrictEqual(JSON.parse(JSON.stringify(input.project)));
  const props = graph.nodes.find(node => node.name === 'rig')!.nodes!.find(node => node.name === 'rig-config')!.props;
  expect(props).toContainEqual({ name: 'refExtension', value: { literal: { ref: './light-map-0.name' } } });
});

test('reads FBP 1.x sections and bare boundaries without mutating storage', () => {
  const input = { project, scene };
  const modern = toStorageGraph(input);
  const legacy = JSON.parse(JSON.stringify(modern)) as Graph;
  legacy.definitions!.push({ context: 'wavegrid', category: 'wavegrid', name: 'section', props: [] });
  for (const root of legacy.nodes) {
    root.type = 'wavegrid:section';
    for (const child of root.nodes ?? []) {
      if (child.type.startsWith('core:')) child.type = child.type.slice(5);
    }
  }
  for (const definition of legacy.definitions!) {
    for (const child of definition.graph?.nodes ?? []) {
      if (child.type.startsWith('core:')) child.type = child.type.slice(5);
    }
  }
  const before = JSON.stringify(legacy);
  expect(validate(legacy)).toBe(false);
  expect(fromStorageGraph(legacy)).toStrictEqual(input);
  expect(toStorageGraph(fromStorageGraph(legacy))).toEqual(modern);
  expect(JSON.stringify(legacy)).toBe(before);
});

test('loads Wavegrid data without hoisting definitions from foreign scopes', () => {
  const input = { project, scene };
  const stored = toStorageGraph(input);
  const lightMap = stored.definitions!.find(definition => definition.name === 'light-map')!;
  stored.definitions = stored.definitions!.filter(definition => definition !== lightMap);
  stored.definitions.push({
    context: 'wavegrid', category: 'test', name: 'wrapper',
    graph: { nodes: [], edges: [], definitions: [lightMap] }
  });
  stored.definitions!.push(...['media', 'vim3d'].map((context, index) => ({
    context, category: 'test', name: 'wrapper',
    graph: {
      nodes: [{ name: 'asset', type: 'test:asset' }], edges: [],
      definitions: [{ context: 'shared', category: 'test', name: 'asset', description: String(index) }]
    }
  })));
  expect(fromStorageGraph(stored)).toStrictEqual(input);
});

test('loads a Wavegrid light map whose definition is stored under a foreign definition', () => {
  const input = { project, scene };
  const stored = toStorageGraph(input);
  const lightMap = stored.definitions!.find(definition => definition.name === 'light-map')!;
  stored.definitions = stored.definitions!.filter(definition => definition !== lightMap);
  stored.definitions.push({
    context: 'media', category: 'test', name: 'wrapper',
    graph: { nodes: [], edges: [], definitions: [lightMap] }
  });
  expect(fromStorageGraph(stored)).toStrictEqual(input);
  stored.definitions.push({ ...lightMap, description: 'A conflicting light map' });
  expect(() => fromStorageGraph(stored)).toThrow('Duplicate definition "wavegrid:wavegrid:light-map"');
});

test.each([
  ['legacy', 'current'], ['current', 'legacy'], ['legacy', 'legacy'], ['current', 'current']
])('deduplicates a %s root definition and an equivalent %s nested copy', (rootVersion, nestedVersion) => {
  const input = { project, scene };
  const stored = toStorageGraph(input);
  const current = stored.definitions!.find(definition => definition.name === 'light-map')!;
  function copy(version: string, reorder = false) {
    const definition = JSON.parse(JSON.stringify(current)) as typeof current;
    if (version === 'legacy') {
      for (const node of definition.graph!.nodes) {
        if (node.type.startsWith('core:')) node.type = node.type.slice(5);
      }
    }
    if (reorder) {
      definition.graph!.nodes.reverse().forEach(node => node.props?.reverse());
      definition.graph!.edges.reverse();
      definition.props?.reverse();
    }
    return definition;
  }
  const root = copy(rootVersion);
  const nested = copy(nestedVersion, true);
  stored.definitions = stored.definitions!.map(definition => definition === current ? root : definition);
  stored.definitions.push({
    context: 'media', category: 'test', name: 'wrapper',
    graph: { nodes: [], edges: [], definitions: [nested] }
  });
  const before = JSON.stringify(stored);
  expect(fromStorageGraph(stored)).toStrictEqual(input);
  expect(JSON.stringify(stored)).toBe(before);
  nested.props!.find(prop => prop.name === 'name')!.default = 'Different map';
  expect(() => fromStorageGraph(stored)).toThrow('Duplicate definition "wavegrid:wavegrid:light-map"');
});

test.each([
  ['wavegrid', 'light-map', 'Missing definition for Wavegrid light map "light-map-0".'],
  ['wavegrid-plugin-test', 'pulse', 'Invalid Wavegrid card "card-0".']
])('does not substitute a foreign definition for missing %s:%s', (category, name, message) => {
  const cards: PluginCardStorage[] = [{ pluginId: 'test', pluginPath: 'plugins/test', tabId: 'main', card: {
    id: 'pulse', title: 'Pulse', controls: [{ type: 'toggle', param: 'enabled', default: true }]
  } }];
  const stored = toStorageGraph({ project, scene, cards });
  stored.definitions = stored.definitions!.map(definition =>
    definition.category === category && definition.name === name ? { ...definition, context: 'media' } : definition);
  expect(() => fromStorageGraph(stored)).toThrow(message);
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
