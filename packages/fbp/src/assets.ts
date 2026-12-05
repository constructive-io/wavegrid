import {
  defineSubnet, findDefinition, type Graph, type Node, type NodeDefinition, paramsLayout, paramsSchema,
  paramValues, promoteParam,   type PropDef, SUBNET
} from '@fbp/spec';
import { LIGHT_MAP_NAME_PATTERN, type PluginTab, type ProjectFileLightMap } from '@wavegrid/settings';
import { schemaToDocument } from 'json-schema-to-blocks';

type Card = PluginTab['cards'][number];
type Control = Card['controls'][number];
type ParamControl = Exclude<Control, { type: 'button' }>;
type CardControl = { param: string; type: ParamControl['type'] } | Extract<Control, { type: 'button' }>;

export interface PluginCardStorage {
  pluginPath: string;
  tabId: string;
  card: Card;
}

const CONTEXT = 'wavegrid';
const LIGHT_MAP = 'wavegrid:light-map';
const CARD_PREFIX = 'wavegrid:plugin-card-';
const FIELDS = 'wavegrid:asset-fields';
const LIGHT_MAP_FIELDS: PropDef[] = [
  { name: 'name', type: 'string', label: 'Name', order: 0, schema: { pattern: LIGHT_MAP_NAME_PATTERN }, required: true },
  { name: 'numCannons', type: 'integer', label: 'Fixtures', order: 1, schema: { minimum: 1 }, required: true },
  { name: 'gridColumns', type: 'number', label: 'Grid columns', order: 2, required: true },
  { name: 'physicalLights', type: 'array', label: 'Physical order', order: 3, schema: { items: { type: 'integer' } }, required: true }
];

function instance(name: string, type: string, values: Record<string, unknown>): Node {
  return {
    name, type, context: CONTEXT,
    props: Object.keys(values).sort().map(key => ({ name: key, value: values[key] }))
  };
}

function defineAsset(node: Node, fields: readonly PropDef[]): { node: Node; definition: NodeDefinition } {
  const [category, name] = node.type.split(':');
  const path = `/${node.name}`;
  let graph: Graph = {
    context: CONTEXT, edges: [],
    nodes: [{ ...node, type: SUBNET, nodes: [{ name: 'fields', type: FIELDS }], edges: [] }]
  };
  for (const field of fields) graph = promoteParam(graph, `${path}/fields`, field.name, { definition: field });
  const defined = defineSubnet(graph, path, { context: CONTEXT, category, name });
  const definition = defined.definitions![0];
  definition.graph!.nodes.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  for (const child of definition.graph!.nodes) {
    child.props?.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  }
  return { node: { ...defined.nodes[0], context: CONTEXT }, definition };
}

function controlField(control: ParamControl, title: string, order: number): PropDef {
  const field = { name: control.param, label: control.label ?? control.param, group: title, order, default: control.default };
  switch (control.type) {
  case 'slider': return { ...field, type: 'number', schema: { minimum: control.min, maximum: control.max,
    ...(control.step !== undefined && { 'x-ui': { props: { step: control.step, group: title } } }) } };
  case 'toggle': return { ...field, type: 'boolean' };
  case 'color': return { ...field, type: 'string', schema: { pattern: '^#[0-9a-fA-F]{6}$',
    'x-ui': { props: { inputType: 'color', group: title } } } };
  case 'select': return { ...field, schema: {
    enum: control.options.map(option => option.value),
    'x-ui': { widget: 'Select', props: { options: control.options.map(({ label, value }) => ({ label, value })), group: title } }
  } };
  }
}

export function encodeAssets(lightMaps?: ProjectFileLightMap[], cards?: PluginCardStorage[]) {
  const definitions: NodeDefinition[] = [];
  const maps = lightMaps?.map((map, index) => instance(`light-map-${index}`, LIGHT_MAP, { ...map })) ?? [];
  if (maps.length) {
    const converted = defineAsset(maps[0], LIGHT_MAP_FIELDS);
    maps[0] = converted.node;
    definitions.push(converted.definition);
  }
  const cardTypes = new Map<string, string>();
  const cardNodes = cards?.map(({ pluginPath, tabId, card }, index) => {
    const fields = card.controls.flatMap((control, order) => control.type === 'button' ? [] : [controlField(control, card.title, order)]);
    const controls = card.controls.map(control => {
      if (control.type === 'button') return control;
      const { default: _default, ...authored } = control;
      return authored;
    });
    const signature = JSON.stringify(fields);
    const existing = cardTypes.get(signature);
    const type = existing ?? `${CARD_PREFIX}${cardTypes.size}`;
    const node = instance(`card-${index}`, type, {
      'plugin-path': pluginPath, 'tab-id': tabId, 'card-title': card.title, 'card-controls': controls
    });
    if (existing !== undefined) return node;
    const converted = defineAsset(node, fields);
    cardTypes.set(signature, type);
    definitions.push(converted.definition);
    return converted.node;
  }) ?? [];
  if (definitions.length) definitions.push({ context: CONTEXT, category: 'wavegrid', name: 'asset-fields' });
  return { definitions, maps, cardNodes };
}

function values(node: Node): Record<string, unknown> {
  return Object.fromEntries((node.props ?? []).map(({ name, value }) => [name, value]));
}

function orderedInstances(order: unknown, nodes: readonly Node[], accepts: (node: Node) => boolean): Node[] {
  if (!Array.isArray(order) || order.some(name => typeof name !== 'string') || new Set(order).size !== order.length) {
    throw new Error('Invalid Wavegrid asset order.');
  }
  return order.map(name => {
    const matches = nodes.filter(node => node.name === name && accepts(node));
    if (matches.length !== 1) throw new Error(`Expected one Wavegrid asset "${name}".`);
    return matches[0];
  });
}

export function decodeLightMaps(order: unknown, graph: Graph, nodes: readonly Node[]): ProjectFileLightMap[] {
  return orderedInstances(order, nodes, node => node.type === LIGHT_MAP).map(node => {
    const definition = findDefinition(graph, node);
    if (!definition?.graph) throw new Error(`Missing definition for Wavegrid light map "${node.name}".`);
    return { ...values(node), ...paramValues(node, definition.props ?? []) } as unknown as ProjectFileLightMap;
  });
}

export function decodePluginCards(order: unknown, graph: Graph, nodes: readonly Node[]): PluginCardStorage[] {
  return orderedInstances(order, nodes, node => node.type.startsWith(CARD_PREFIX)).map(node => {
    const fields = findDefinition(graph, node)?.props;
    const stored = values(node);
    if (!fields || typeof stored['plugin-path'] !== 'string' || typeof stored['tab-id'] !== 'string' ||
      typeof stored['card-title'] !== 'string' || !Array.isArray(stored['card-controls'])) throw new Error(`Invalid Wavegrid card "${node.name}".`);
    const params = paramValues(node, fields);
    const controls = (stored['card-controls'] as CardControl[]).map(control =>
      control.type === 'button' ? control : { ...control, default: params[control.param] } as ParamControl);
    return { pluginPath: stored['plugin-path'], tabId: stored['tab-id'], card: { title: stored['card-title'], controls } };
  });
}

export function storageAssetForm(graph: Graph, node: Node): {
  schema: ReturnType<typeof paramsSchema>;
  layout: ReturnType<typeof paramsLayout>;
  values: Record<string, unknown>;
  document: ReturnType<typeof schemaToDocument>;
} | undefined {
  const definition = findDefinition(graph, node);
  if (!definition?.graph || !definition.props?.length || (node.type !== LIGHT_MAP && !node.type.startsWith(CARD_PREFIX))) return undefined;
  const fields = definition.props;
  const schema = paramsSchema(fields);
  return { schema, layout: paramsLayout(fields), values: paramValues(node, fields), document: schemaToDocument({ ...schema }) };
}
