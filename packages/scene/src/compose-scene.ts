import type { ParsedSceneContent, ParsedSceneFile, SceneNode } from './types';

export interface SceneLayer {
  id: string;
  scene: ParsedSceneContent;
}

export interface SceneOverlay extends SceneLayer {
  transform?: Pick<SceneNode, 'position' | 'rotation' | 'scale'>;
}

export function composeScene(
  owner: SceneLayer & { scene: ParsedSceneFile }, overlays: readonly SceneOverlay[]
): ParsedSceneFile;
export function composeScene(owner: SceneLayer, overlays: readonly SceneOverlay[]): ParsedSceneContent;
export function composeScene(owner: SceneLayer, overlays: readonly SceneOverlay[]): ParsedSceneContent {
  const ids = new Set<string>();
  const nodes = [createGroup(owner), ...overlays.map(overlay => createGroup(overlay, overlay.transform, false))];
  return { ...owner.scene, nodes };

  function createGroup(layer: SceneLayer, transform?: SceneOverlay['transform'], keepPower = true): SceneNode {
    const { id, scene } = layer;
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
      throw new Error(`Invalid scene layer id "${id}": use letters, digits, underscores or hyphens.`);
    }
    if (ids.has(id)) throw new Error(`Duplicate scene layer id "${id}".`);
    ids.add(id);

    const { position, rotation, scale } = transform ?? {};
    for (const [field, vector] of Object.entries({ position, rotation, scale })) {
      if (vector !== undefined && (vector.length !== 3 || ![...vector].every(Number.isFinite))) {
        throw new Error(`Scene layer "${id}" ${field} must have three finite coordinates.`);
      }
    }
    return { name: id, position, rotation, scale, children: scene.nodes.map(qualifyNode) };

    function qualifyNode(node: SceneNode): SceneNode {
      const result = { ...node };
      if (node.name !== undefined) result.name = `${id}:${node.name}`;
      if (node.children) result.children = node.children.map(qualifyNode);
      if (!keepPower && node.mesh?.powerId !== undefined) {
        result.mesh = { ...node.mesh };
        delete result.mesh.powerId;
      }
      return result;
    }
  }
}
