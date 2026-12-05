import type { Edge, Graph, Node, NodeDefinition, PropValue } from '@fbp/spec';
import {
  type CompiledScene, type CompileOptions, fromStorageGraph as fromVim3dStorageGraph, type Result, type StorageGraph,
  toStorageGraph as toVim3dStorageGraph
} from '@vim3d/core';
import { parseSceneFile, type SceneFileV1 } from '@wavegrid/scene';
import { parseProjectFile, type ProjectFile } from '@wavegrid/settings';

import { composeStorageGraphs, selectStorageGraph } from './composition';

export type { StorageFragment } from './composition';
export { composeStorageGraphs, hashStorageGraph, selectStorageGraph, serializeStorageGraph } from './composition';

export interface WavegridStorage {
  project: ProjectFile;
  scene?: SceneFileV1;
}

type Fields = Record<string, unknown>;

const LOCAL_FIELDS = new Set([
  'accessKeys', 'camera', 'credentials', 'deviceIdentity', 'playbackPosition', 'playhead',
  'restartSnapshot', 'secrets', 'selectedCamera', 'selection', 'sessions', 'users', 'viewState'
]);

const OUTPUT_FIELDS = ['aircraftLockout', 'osc', 'shelly'];
const VALUE_PORT = { name: 'layout', type: 'object' };

function object(value: unknown): value is Fields {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (!object(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalValue(value[key])]));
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
    .map(name => ({ name, value: canonicalValue(fields[name]) }));
}

function node(name: string, fields: Fields): Node {
  return { name, type: `wavegrid:${name}`, context: 'wavegrid', props: props(fields) };
}

function edge(src: string, port: string, dst: string, input: string): Edge {
  return { src: { node: src, port }, dst: { node: dst, port: input } };
}

function canonicalEdgeKey({ src, dst, channel }: Edge): string {
  return JSON.stringify([src.node, src.port, dst.node, dst.port, channel ?? '']);
}

function subnet(name: string, nodes: Node[], edges: Edge[] = []): Node {
  return {
    name, type: 'wavegrid:section', context: 'wavegrid',
    nodes: nodes.sort((a, b) => compare(a.name, b.name)),
    edges: edges.sort((a, b) => compare(canonicalEdgeKey(a), canonicalEdgeKey(b)))
  };
}

function definition(name: string, fields: PropValue[], ports: Pick<NodeDefinition, 'inputs' | 'outputs'> = {}): NodeDefinition {
  return { context: 'wavegrid', category: 'wavegrid', name, props: fields.map(({ name }) => ({ name })), ...ports };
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

export function toStorageGraph({ project, scene }: WavegridStorage): Graph {
  const { version, name, description, config: source, devices, lightMaps, looks, plugins, ...extra } = parseProjectFile(project);
  const config = portableConfig(source);
  const rigConfig = fieldsWithout(config, ...OUTPUT_FIELDS);
  const outputConfig = Object.fromEntries(OUTPUT_FIELDS.map(key => [key, config[key]]));
  const projectNode = node('project', {
    version, name, description, devices: portableDevices(devices), lightMaps, extra: portableFields(fieldsWithout(extra, 'wavegrid'))
  });
  const rig = node('rig-config', rigConfig);
  const output = node('output-config', outputConfig);
  const show = node('looks', { looks });
  const assets = node('plugin-refs', { plugins });
  const rigNodes = [projectNode, rig];
  if (scene !== undefined) rigNodes.push(node('scene', portableScene(scene)));

  const outNodes = [output];
  const rigEdges: Edge[] = [];
  const outEdges: Edge[] = [];
  const edges: Edge[] = [];
  const usesLayout = rigConfig.layout != null && object(outputConfig.osc) && outputConfig.osc.routing != null;
  if (usesLayout) {
    const boundaryProps = props({ dataType: VALUE_PORT.type, portName: VALUE_PORT.name });
    rigNodes.push({ name: 'layout-output', type: 'graphOutput', props: boundaryProps });
    outNodes.push({ name: 'layout-input', type: 'graphInput', props: boundaryProps });
    rigEdges.push(edge(rig.name, 'layout', 'layout-output', 'value'));
    edges.push(edge('rig', 'layout', 'out', 'layout'));
    outEdges.push(edge('layout-input', 'value', output.name, 'layout'));
  }

  const nodes = [subnet('out', outNodes, outEdges), subnet('plugins', [assets]), subnet('rig', rigNodes, rigEdges), subnet('show', [show])];
  const definitions = [
    definition('section', []),
    ...[...rigNodes, ...outNodes, show, assets].filter(n => n.type.startsWith('wavegrid:')).map(n => definition(
      n.name,
      n.props ?? [],
      usesLayout && n === rig ? { outputs: [VALUE_PORT] } : usesLayout && n === output ? { inputs: [VALUE_PORT] } : {}
    ))
  ].sort((a, b) => compare(a.name, b.name));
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
  if (root?.type !== 'wavegrid:section' || !Array.isArray(root.nodes)) {
    throw new Error(`Expected Wavegrid graph section /${name}.`);
  }
  return root.nodes;
}

function readProps(nodes: Node[], name: string, optional = false): Fields | undefined {
  const child = uniqueNode(nodes, name, optional);
  if (!child) return undefined;
  if (child.type !== `wavegrid:${name}` || !Array.isArray(child.props)) {
    throw new Error(`Invalid Wavegrid graph node "${name}".`);
  }
  const names = new Set<string>();
  return Object.fromEntries(child.props.map(prop => {
    if (typeof prop?.name !== 'string' || prop.ref || names.has(prop.name)) {
      throw new Error(`Invalid Wavegrid property on "${name}".`);
    }
    names.add(prop.name);
    return [prop.name, prop.value];
  }));
}

export function fromStorageGraph(graph: Graph): WavegridStorage {
  if (!Array.isArray(graph?.nodes)) throw new Error('Expected an FBP storage graph.');
  const rig = section(graph, 'rig');
  const projectFields = readProps(rig, 'project')!;
  const sceneFields = readProps(rig, 'scene', true);
  const config = portableConfig({
    ...readProps(rig, 'rig-config'),
    ...readProps(section(graph, 'out'), 'output-config')
  });
  const { looks } = readProps(section(graph, 'show'), 'looks')!;
  const { plugins } = readProps(section(graph, 'plugins'), 'plugin-refs')!;
  const project = parseProjectFile({
    ...(object(projectFields.extra) ? portableFields(projectFields.extra) : {}),
    wavegrid: 'project',
    version: projectFields.version,
    name: projectFields.name,
    ...(projectFields.description !== undefined && { description: projectFields.description }),
    ...(projectFields.lightMaps !== undefined && { lightMaps: projectFields.lightMaps }),
    ...(projectFields.devices !== undefined && { devices: projectFields.devices }),
    config,
    ...(looks !== undefined && { looks }),
    ...(plugins !== undefined && { plugins })
  });
  if (project.devices !== undefined) project.devices = portableDevices(project.devices);
  return { project, ...(sceneFields && { scene: portableScene(sceneFields as SceneFileV1) }) };
}

export interface CombinedStorage extends WavegridStorage {
  vim3d: CompiledScene;
}

const VIM3D_ROOTS = ['obj', 'ch', 'geo', 'audio'];
const WAVEGRID_ROOTS = new Set(['rig', 'out', 'show', 'plugins']);
const VIM3D_ROOT_PREFIX = 'vim3d:';

function renameVim3dRoots(graph: StorageGraph, rename: (name: string) => string): StorageGraph {
  return {
    ...graph,
    nodes: graph.nodes.map(node => ({ ...node, name: rename(node.name) })),
    edges: graph.edges.map(({ src, dst }) => ({
      src: { ...src, node: rename(src.node) },
      dst: { ...dst, node: rename(dst.node) }
    }))
  };
}

export function toCombinedStorageGraph({ vim3d, ...wavegrid }: CombinedStorage): Graph {
  const vim3dGraph = toVim3dStorageGraph(vim3d);
  const missingRoots = VIM3D_ROOTS.filter(name => !vim3dGraph.nodes.some(node => node.name === name));
  const vim3dFragment = renameVim3dRoots(
    { ...vim3dGraph, nodes: [...vim3dGraph.nodes, ...missingRoots.map(name => ({ name, type: 'subnet', nodes: [], edges: [] }))] },
    name => WAVEGRID_ROOTS.has(name) ? VIM3D_ROOT_PREFIX + name : name
  );
  return composeStorageGraphs(
    wavegrid.project.name,
    { ...toStorageGraph(wavegrid), context: 'wavegrid' },
    vim3dFragment
  );
}

function allowMissingEmptyVim3dContexts(graph: StorageGraph, options: Pick<CompileOptions, 'contexts'> | undefined): StorageGraph {
  const required = new Set([
    ...VIM3D_ROOTS, ...graph.edges.flatMap(({ src, dst }) => [src.node, dst.node]),
    ...options?.contexts?.map(({ name }) => name) ?? []
  ]);
  const empty = new Set(graph.nodes.filter(node => node.type === 'subnet' && !required.has(node.name)
    && node.nodes?.length === 0 && node.edges?.length === 0).map(({ name }) => name));
  if (!empty.size) return graph;
  return {
    ...graph,
    nodes: graph.nodes.map(node => node.name !== '@scene' ? node : {
      ...node,
      props: node.props?.map(prop => {
        // Vim3D 0.2.4 lists host registrations in the settings node's /data property.
        const data = prop.value;
        if (prop.name !== '/data' || !object(data) || !Array.isArray(data.contexts)) return prop;
        return { ...prop, value: { ...data, contexts: data.contexts.filter(name => !empty.has(name)) } };
      })
    })
  };
}

export function fromCombinedStorageGraph(graph: Graph, options?: Pick<CompileOptions, 'contexts'>): Result<CombinedStorage> {
  const wavegrid = fromStorageGraph(selectStorageGraph(graph, 'wavegrid'));
  const fragment = selectStorageGraph(graph, 'vim3d');
  const vim3dGraph = renameVim3dRoots({
    ...fragment,
    context: 'vim3d',
    definitions: (fragment.definitions ?? []) as StorageGraph['definitions']
  }, name => name.startsWith(VIM3D_ROOT_PREFIX) && WAVEGRID_ROOTS.has(name.slice(VIM3D_ROOT_PREFIX.length))
    ? name.slice(VIM3D_ROOT_PREFIX.length) : name);
  const vim3d = fromVim3dStorageGraph(allowMissingEmptyVim3dContexts(vim3dGraph, options), options);
  return 'diagnostics' in vim3d ? vim3d : { value: { ...wavegrid, vim3d: vim3d.value } };
}
