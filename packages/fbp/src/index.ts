import {
  BUILTIN_CONTEXTS, type CompiledScene, type CompileOptions, fromStorageGraph as fromC3dStorageGraph, type Result, type StorageGraph,
  toStorageGraph as toC3dStorageGraph
} from '@constructive-3d/core';
import {
  definitionKey, type Edge, type Graph, GRAPH_INPUT, GRAPH_OUTPUT, GRAPH_PROP, isRef,
  type Node, type NodeDefinition, plainValue, type PropValue, relativeRef, resolveRef, storedValue, SUBNET
} from '@fbp/spec';
import { parseSceneFile, type SceneFileV1 } from '@wavegrid/scene';
import { parseProjectFile, type ProjectFile } from '@wavegrid/settings';

import { decodeLightMaps, decodePluginCards, encodeAssets, type PluginCardStorage } from './assets';
import { composeStorageGraphs, selectStorageGraph, serializeStorageGraph } from './composition';

export { type PluginCardStorage, storageAssetForm } from './assets';
export type { StorageFragment } from './composition';
export { composeStorageGraphs, hashStorageGraph, selectStorageGraph, serializeStorageGraph } from './composition';

export interface WavegridStorage {
  project: ProjectFile;
  scene?: SceneFileV1;
  cards?: PluginCardStorage[];
}

type Fields = Record<string, unknown>;

const LOCAL_FIELDS = new Set([
  'accessKeys', 'camera', 'credentials', 'deviceIdentity', 'playbackPosition', 'playhead',
  'restartSnapshot', 'secrets', 'selectedCamera', 'selection', 'sessions', 'users', 'viewState'
]);

const OUTPUT_FIELDS = ['aircraftLockout', 'jetstream', 'osc', 'shelly'];
const VALUE_PORT = { name: 'layout', type: 'object' };
const PROP_ENCODING = 'fbp-2.1';

function object(value: unknown): value is Fields {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (!object(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined)
    .map(key => [key, canonicalValue(value[key])]));
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function fieldsWithout(value: Fields, ...omit: string[]): Fields {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !omit.includes(key)));
}

function portableFields(value: Fields): Fields {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !LOCAL_FIELDS.has(key)));
}

function props(fields: Fields): PropValue[] {
  return Object.keys(fields).sort().filter(name => fields[name] !== undefined)
    .map(name => ({ name, value: storedValue(canonicalValue(fields[name])) }));
}

function node(name: string, type: string, fields: Fields): Node {
  return { name, type, context: 'wavegrid', props: props(fields) };
}

function edge(src: string, port: string, dst: string, input: string): Edge {
  return { src: { node: src, port }, dst: { node: dst, port: input } };
}

function canonicalEdgeKey({ src, dst, channel }: Edge): string {
  return JSON.stringify([src.node, src.port, dst.node, dst.port, channel ?? '']);
}

function subnet(name: string, nodes: Node[], edges: Edge[] = []): Node {
  return {
    name, type: SUBNET, context: 'wavegrid',
    nodes: nodes.sort((a, b) => compare(a.name, b.name)),
    edges: edges.sort((a, b) => compare(canonicalEdgeKey(a), canonicalEdgeKey(b)))
  };
}

function definition(type: string, fields: PropValue[], ports: Pick<NodeDefinition, 'inputs' | 'outputs'> = {}): NodeDefinition {
  const [category, name] = type.split(':');
  return { context: 'wavegrid', category, name, props: fields.map(({ name }) => ({ name })), ...ports };
}

function portableConfig(config: ProjectFile['config']): Fields {
  const result = portableFields(config);
  if (object(result.receiver)) result.receiver = fieldsWithout(result.receiver, 'lightMap');
  if (object(result.osc)) result.osc = fieldsWithout(result.osc, 'routingConfig');
  return result;
}

function portableDevices(devices: ProjectFile['devices']): ProjectFile['devices'] {
  return Array.isArray(devices) ? devices.map(({ id, name, hostname, layout, mode, shard }) =>
    ({ id, name, ...Object.fromEntries(Object.entries({ hostname, layout, mode, shard }).filter(([, value]) => value !== undefined)) })
  ) : devices;
}

function portableScene(scene: SceneFileV1): SceneFileV1 {
  parseSceneFile(scene);
  const { camera, ...content } = scene;
  return { ...portableFields(content), ...(camera !== undefined && { camera }) } as SceneFileV1;
}

export function toStorageGraph(
  { project, scene, cards }: WavegridStorage, options?: { onCardConflict?: (type: string) => void }
): Graph {
  const { version, name, description, config: source, devices, lightMaps, looks, plugins, ...extra } = parseProjectFile(project);
  const config = portableConfig(source);
  const rigConfig = fieldsWithout(config, ...OUTPUT_FIELDS);
  const outputConfig = Object.fromEntries(OUTPUT_FIELDS.map(key => [key, config[key]]));
  const { definitions: assetDefinitions, maps, cardNodes } = encodeAssets(lightMaps ?? undefined, cards, options?.onCardConflict);
  const activeMap = lightMaps?.findIndex(map => map.name === source.activeLightMap) ?? -1;
  for (const asset of [...maps, ...cardNodes]) {
    for (const prop of asset.props ?? []) prop.value = storedValue(canonicalValue(prop.value));
  }
  const projectNode = node('project', 'wavegrid:project', {
    version, propEncoding: PROP_ENCODING, name, description, devices: portableDevices(devices),
    extra: portableFields(fieldsWithout(extra, 'wavegrid')),
    ...(Array.isArray(lightMaps) ? { lightMapOrder: maps.map(({ name }) => name) } : { lightMaps })
  });
  const rig = node('rig-config', 'wavegrid:rig-config', rigConfig);
  if (activeMap >= 0) {
    rig.props!.find(prop => prop.name === 'activeLightMap')!.value =
      relativeRef('/rig', { path: `/rig/${maps[activeMap].name}`, prop: 'name' });
  }
  const output = node('output-config', 'wavegrid:output-config', outputConfig);
  const show = node('looks', 'wavegrid:looks', { looks });
  const assets = node('plugin-refs', 'wavegrid:plugin-refs', { plugins, cardOrder: cards && cardNodes.map(({ name }) => name) });
  const rigNodes = [projectNode, rig];
  if (scene !== undefined) rigNodes.push(node('scene', 'wavegrid:scene', portableScene(scene)));

  const outNodes = [output];
  const rigEdges: Edge[] = [];
  const outEdges: Edge[] = [];
  const edges: Edge[] = [];
  const usesLayout = rigConfig.layout != null && object(outputConfig.osc) && outputConfig.osc.routing != null;
  if (usesLayout) {
    const boundaryProps = props({ dataType: VALUE_PORT.type, portName: VALUE_PORT.name });
    rigNodes.push({ name: 'layout-output', type: GRAPH_OUTPUT, props: boundaryProps });
    outNodes.push({ name: 'layout-input', type: GRAPH_INPUT, props: boundaryProps });
    rigEdges.push(edge(rig.name, 'layout', 'layout-output', 'value'));
    edges.push(edge('rig', 'layout', 'out', 'layout'));
    outEdges.push(edge('layout-input', 'value', output.name, 'layout'));
  }

  const nodes = [
    subnet('out', outNodes, outEdges), subnet('plugins', [assets, ...cardNodes]),
    subnet('rig', [...rigNodes, ...maps], rigEdges), subnet('show', [show])
  ];
  const definitions = [
    ...assetDefinitions,
    ...[...rigNodes, ...outNodes, show, assets].filter(n => n.type.startsWith('wavegrid:')).map(n => definition(
      n.type,
      n.props ?? [],
      usesLayout && n === rig ? { outputs: [VALUE_PORT] } : usesLayout && n === output ? { inputs: [VALUE_PORT] } : {}
    ))
  ].sort((a, b) => compare(a.name, b.name) || compare(a.category, b.category));
  return { name, context: 'wavegrid', nodes, edges, definitions };
}

function uniqueNode(nodes: Node[], name: string, optional = false): Node | undefined {
  const matches = nodes.filter(node => node?.name === name);
  if (matches.length === 0 && optional) return undefined;
  if (matches.length !== 1) throw new Error(`Expected one Wavegrid graph node named "${name}".`);
  return matches[0];
}

function section(graph: Graph, name: string): Node[] {
  const root = uniqueNode(graph.nodes, name);
  if (root?.type !== SUBNET || !Array.isArray(root.nodes)) {
    throw new Error(`Expected Wavegrid graph section /${name}.`);
  }
  return root.nodes;
}

function readProps(nodes: Node[], name: string, type: string, optional = false): Fields | undefined {
  const child = uniqueNode(nodes, name, optional);
  if (!child) return undefined;
  if (child.type !== type || !Array.isArray(child.props)) {
    throw new Error(`Invalid Wavegrid graph node "${name}".`);
  }
  const names = new Set<string>();
  return Object.fromEntries(child.props.map(prop => {
    if (typeof prop?.name !== 'string' || ('ref' in prop && prop.ref) || names.has(prop.name)) {
      throw new Error(`Invalid Wavegrid property on "${name}".`);
    }
    names.add(prop.name);
    return [prop.name, prop.value];
  }));
}

function migrateNodes(nodes: Node[], root = false): Node[] {
  return nodes.map(node => {
    let type = node.type;
    switch (type) {
    case 'wavegrid:section': if (root) type = SUBNET; break;
    case 'subnet': type = SUBNET; break;
    case 'graphInput': type = GRAPH_INPUT; break;
    case 'graphOutput': type = GRAPH_OUTPUT; break;
    case 'graphProp': type = GRAPH_PROP; break;
    }
    return { ...node, type, ...(node.nodes && { nodes: migrateNodes(node.nodes) }) };
  });
}

function canonicalDefinition(definition: NodeDefinition): string {
  return serializeStorageGraph({ nodes: [], edges: [], definitions: [definition] });
}

function wavegridDefinitions(definitions: NodeDefinition[]): NodeDefinition[] {
  const index = new Map<string, NodeDefinition>();
  function visit(table: NodeDefinition[]) {
    const seen = new Set<string>();
    for (const definition of table) {
      const graph = definition.graph;
      if (definition.context === 'wavegrid') {
        const key = definitionKey(definition);
        const flat = { ...definition };
        if (graph) {
          flat.graph = { ...graph, nodes: migrateNodes(graph.nodes) };
          delete flat.graph.definitions;
        }
        const existing = index.get(key);
        if (seen.has(key) || (existing && canonicalDefinition(existing) !== canonicalDefinition(flat))) {
          throw new Error(`Duplicate definition "${key}"`);
        }
        seen.add(key);
        if (!existing) index.set(key, flat);
      }
      if (graph?.definitions) visit(graph.definitions);
    }
  }
  visit(definitions);
  return [...index.values()];
}

function migrateStorageGraph(graph: Graph): Graph {
  return {
    ...graph,
    nodes: migrateNodes(graph.nodes, true),
    ...(graph.definitions && { definitions: wavegridDefinitions(graph.definitions) })
  };
}

export function fromStorageGraph(stored: Graph): WavegridStorage {
  if (!Array.isArray(stored?.nodes)) throw new Error('Expected an FBP storage graph.');
  const graph = migrateStorageGraph(stored);
  const rig = section(graph, 'rig');
  const metadata = readProps(rig, 'project', 'wavegrid:project')!;
  const usesLiteralEncoding = metadata.propEncoding === PROP_ENCODING;
  const decode = (fields: Fields): Fields => usesLiteralEncoding
    ? Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, plainValue(value)])) : fields;
  const projectFields = decode(metadata);
  const storedScene = readProps(rig, 'scene', 'wavegrid:scene', true);
  const rigFields = readProps(rig, 'rig-config', 'wavegrid:rig-config')!;
  const config = portableConfig({
    ...decode(rigFields),
    ...decode(readProps(section(graph, 'out'), 'output-config', 'wavegrid:output-config')!)
  });
  const { looks } = decode(readProps(section(graph, 'show'), 'looks', 'wavegrid:looks')!);
  const pluginNodes = section(graph, 'plugins');
  const { plugins, cardOrder } = decode(readProps(pluginNodes, 'plugin-refs', 'wavegrid:plugin-refs')!);
  const lightMaps = projectFields.lightMapOrder === undefined
    ? projectFields.lightMaps : decodeLightMaps(projectFields.lightMapOrder, graph, rig, decode);
  if (isRef(rigFields.activeLightMap)) {
    const { path, prop } = resolveRef('/rig', rigFields.activeLightMap.ref);
    const order = projectFields.lightMapOrder;
    const index = Array.isArray(order) && prop === 'name' ? order.findIndex(name => path === `/rig/${name}`) : -1;
    if (index < 0 || !Array.isArray(lightMaps) || !lightMaps[index]) {
      throw new Error('Invalid Wavegrid active light map reference.');
    }
    config.activeLightMap = lightMaps[index].name;
  }
  const project = parseProjectFile({
    ...(object(projectFields.extra) ? portableFields(projectFields.extra) : {}),
    wavegrid: 'project',
    version: projectFields.version,
    name: projectFields.name,
    ...(projectFields.description !== undefined && { description: projectFields.description }),
    ...(lightMaps !== undefined && { lightMaps }),
    ...(projectFields.devices !== undefined && { devices: projectFields.devices }),
    config,
    ...(looks !== undefined && { looks }),
    ...(plugins !== undefined && { plugins })
  });
  if (project.devices !== undefined) project.devices = portableDevices(project.devices);
  return {
    project, ...(storedScene && { scene: portableScene(decode(storedScene) as SceneFileV1) }),
    ...(cardOrder !== undefined && { cards: decodePluginCards(cardOrder, graph, pluginNodes, decode) })
  };
}

export interface CombinedStorage extends WavegridStorage {
  c3d: CompiledScene;
}

const C3D_ROOTS = ['obj', 'ch', 'geo', 'audio'];
const C3D_CONTEXT = 'constructive-3d';
const WAVEGRID_ROOTS = new Set(['rig', 'out', 'show', 'plugins']);
const C3D_ROOT_PREFIX = 'c3d:';
type C3dStorageOptions = Pick<CompileOptions, 'contexts' | 'libraries'>;

function renameC3dRoots(graph: StorageGraph, rename: (name: string) => string): StorageGraph {
  return {
    ...graph,
    nodes: graph.nodes.map(node => ({ ...node, name: rename(node.name) })),
    edges: graph.edges.map(({ src, dst }) => ({
      src: { ...src, node: rename(src.node) },
      dst: { ...dst, node: rename(dst.node) }
    }))
  };
}

export function toCombinedStorageGraph({ c3d, ...wavegrid }: CombinedStorage): Graph {
  const c3dGraph = toC3dStorageGraph(c3d);
  const missingRoots = C3D_ROOTS.filter(name => !c3dGraph.nodes.some(node => node.name === name));
  const c3dFragment = renameC3dRoots(
    { ...c3dGraph, nodes: [...c3dGraph.nodes, ...missingRoots.map(name => ({ name, type: SUBNET, nodes: [], edges: [] }))] },
    name => WAVEGRID_ROOTS.has(name) ? C3D_ROOT_PREFIX + name : name
  );
  return composeStorageGraphs(
    wavegrid.project.name,
    { ...toStorageGraph(wavegrid), context: 'wavegrid' },
    c3dFragment
  );
}

function withEmptyC3dContexts(graph: StorageGraph, options?: C3dStorageOptions): C3dStorageOptions {
  const contexts = [...options?.contexts ?? []];
  const occupied = new Set([
    ...[...BUILTIN_CONTEXTS, ...contexts].map(({ name }) => name),
    ...graph.edges.flatMap(({ src, dst }) => [src.node, dst.node])
  ]);
  for (const node of graph.nodes) {
    if (node.type === SUBNET && !occupied.has(node.name) && /^[a-z][a-z0-9_-]*$/.test(node.name)
      && node.nodes?.length === 0 && node.edges?.length === 0) {
      // An inert registration keeps the empty list visible to output plugins.
      contexts.push({ name: node.name, stage: 'evaluate', nodeTypes: [] });
      occupied.add(node.name);
    }
  }
  return { ...options, contexts };
}

export function fromCombinedStorageGraph(graph: Graph, options?: C3dStorageOptions): Result<CombinedStorage> {
  const wavegrid = fromStorageGraph({ ...selectStorageGraph(graph, 'wavegrid'), definitions: graph.definitions });
  const fragment = selectStorageGraph(graph, C3D_CONTEXT);
  const c3dGraph = renameC3dRoots({
    ...fragment,
    context: C3D_CONTEXT,
    definitions: (fragment.definitions ?? []) as StorageGraph['definitions']
  }, name => name.startsWith(C3D_ROOT_PREFIX) && WAVEGRID_ROOTS.has(name.slice(C3D_ROOT_PREFIX.length))
    ? name.slice(C3D_ROOT_PREFIX.length) : name);
  const c3d = fromC3dStorageGraph(c3dGraph, withEmptyC3dContexts(c3dGraph, options));
  return 'diagnostics' in c3d ? c3d : { value: { ...wavegrid, c3d: c3d.value } };
}
