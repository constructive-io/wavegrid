import {
  hashStorageGraph as hashC3dStorageGraph, serializeStorageGraph as serializeC3dStorageGraph, type StorageGraph
} from '@constructive-3d/core';
import type { Graph } from '@fbp/spec';

type DeepReadonly<T> = T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;

export type StorageFragment = DeepReadonly<Pick<Graph, 'nodes' | 'edges' | 'definitions'>> & { readonly context: string };

export function serializeStorageGraph(graph: DeepReadonly<Graph>): string {
  // Constructive 3D's serializer accepts canonical FBP data; its public signature narrows the context to 'constructive-3d'.
  return serializeC3dStorageGraph(graph as StorageGraph);
}

export function hashStorageGraph(graph: DeepReadonly<Graph>): Promise<string> {
  return hashC3dStorageGraph(graph as StorageGraph);
}

export function composeStorageGraphs(name: string, ...fragments: StorageFragment[]): Graph {
  const contexts = new Set<string>();
  const roots = new Set<string>();
  for (const fragment of fragments) {
    if (!fragment.context || contexts.has(fragment.context)) {
      throw new Error(`Duplicate or empty FBP context "${fragment.context}".`);
    }
    contexts.add(fragment.context);
    for (const node of fragment.nodes) {
      if (roots.has(node.name)) throw new Error(`Duplicate FBP root "/${node.name}".`);
      if (node.context !== undefined && node.context !== fragment.context) {
        throw new Error(`Root "/${node.name}" does not belong to context "${fragment.context}".`);
      }
      roots.add(node.name);
    }
    if (fragment.definitions?.some(definition => definition.context !== fragment.context)) {
      throw new Error(`FBP definitions must belong to context "${fragment.context}".`);
    }
  }

  return JSON.parse(serializeStorageGraph({
    name,
    nodes: fragments.flatMap(fragment => fragment.nodes.map(node => ({ ...node, context: fragment.context }))),
    edges: fragments.flatMap(fragment => fragment.edges),
    definitions: fragments.flatMap(fragment => fragment.definitions ?? [])
  }));
}

export function selectStorageGraph(graph: Graph, context: string): Graph {
  const nodes = graph.nodes.filter(node => node.context === context);
  const names = new Set(nodes.map(node => node.name));
  return {
    context,
    nodes,
    edges: graph.edges.filter(({ src, dst }) => names.has(src.node) && names.has(dst.node)),
    definitions: graph.definitions?.filter(definition => definition.context === context) ?? []
  };
}
