import { type PluginCardStorage, storageAssetForm, toStorageGraph } from '@wavegrid/fbp';
import { parseSceneFile, type SceneFileV1 } from '@wavegrid/scene';
import { type SettingsStore, storedPluginSnapshots } from '@wavegrid/settings';
import { readFileSync } from 'fs';
import { dirname, resolve } from 'path';

interface DefinitionsSnapshot {
  project: string;
  scene?: string;
  sceneUnavailable: boolean;
  pluginsUnavailable: boolean;
  definitions: {
    context: string;
    type: string;
    instances: {
      path: string;
      title: string;
      source?: string;
      active: boolean;
      form?: Pick<NonNullable<ReturnType<typeof storageAssetForm>>, 'document' | 'values'>;
    }[];
  }[];
}

export function projectDefinitions(store: SettingsStore, projectId: string): DefinitionsSnapshot {
  const { document: project } = store.buildProjectFile(projectId);
  const link = store.getProjectFileLink(projectId);
  let scene: SceneFileV1 | undefined;
  let sceneUnavailable = false;
  if (project.config.scene) {
    try {
      if (!link) throw new Error('No linked project file');
      const raw: unknown = JSON.parse(readFileSync(resolve(dirname(link.path), project.config.scene), 'utf8'));
      parseSceneFile(raw);
      scene = raw as SceneFileV1;
    } catch {
      sceneUnavailable = true;
    }
  }
  const { snapshots, errors } = storedPluginSnapshots(store.paths, projectId);
  const cards: PluginCardStorage[] = snapshots.flatMap(({ path, plugin }) => plugin.tabs.flatMap(tab =>
    tab.cards.map(card => ({ ...(card.id === undefined ? {} : { pluginId: plugin.id }), pluginPath: path, tabId: tab.id, card }))));
  const config = { ...project.config };
  delete config.bindings;
  let pluginsUnavailable = errors.length > 0;
  const graph = toStorageGraph({ project: { ...project, config }, scene, cards }, {
    onCardConflict: () => { pluginsUnavailable = true; }
  });
  type StorageNode = typeof graph.nodes[number];
  function* walk(nodes: StorageNode[], scope = ''): Generator<{ node: StorageNode; path: string }> {
    for (const node of nodes) {
      const path = `${scope}/${node.name}`;
      yield { node, path };
      if (node.nodes) yield* walk(node.nodes, path);
    }
  }
  const nodes = [...walk(graph.nodes)];
  const definitions = (graph.definitions ?? []).filter(def => def.graph).map(def => {
    const type = `${def.category}:${def.name}`;
    const instances = nodes.filter(({ node }) => node.type === type && (node.context ?? graph.context) === def.context)
      .map(({ node, path }) => {
        const form = storageAssetForm(graph, node);
        const prop = (name: string) => node.props?.find(p => p.name === name)?.value;
        return {
          path,
          title: String(prop('card-title') ?? prop('name') ?? node.name),
          source: prop('plugin-path') ? `${prop('plugin-path')} · ${prop('tab-id')}` : undefined,
          active: type === 'wavegrid:light-map' && prop('name') === project.config.activeLightMap,
          form: form && { document: form.document, values: form.values }
        };
      });
    return { context: def.context, type, instances };
  });
  return { project: project.name, scene: scene?.name, sceneUnavailable, pluginsUnavailable, definitions };
}
