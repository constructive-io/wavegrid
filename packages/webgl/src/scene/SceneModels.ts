import * as THREE from 'three';

import type { SceneNode } from './SceneSource';

export function createSceneModels(nodes: SceneNode[]): THREE.Group {
  const materials = new Map<string, THREE.Material>();
  function createNode(node: SceneNode): THREE.Object3D {
    let object: THREE.Object3D;
    if (node.mesh) {
      const { shape, color, unlit } = node.mesh;
      const key = `${unlit ? 'unlit' : 'lit'}:${color}`;
      let material = materials.get(key);
      if (!material) {
        material = unlit ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
        materials.set(key, material);
      }
      const geometry = shape.kind === 'box' ? new THREE.BoxGeometry(...shape.size)
        : shape.kind === 'cone' ? new THREE.ConeGeometry(shape.radius, shape.height, shape.segments)
          : new THREE.RingGeometry(shape.innerRadius, shape.outerRadius, 24);
      object = new THREE.Mesh(geometry, material);
      object.castShadow = object.receiveShadow = !unlit;
    } else {
      object = new THREE.Group();
    }
    if (node.name) object.name = node.name;
    if (node.position) object.position.set(...node.position);
    if (node.rotation) object.rotation.set(...node.rotation);
    if (node.scale) object.scale.set(...node.scale);
    for (const child of node.children ?? []) object.add(createNode(child));
    return object;
  }
  const group = new THREE.Group();
  group.add(...nodes.map(createNode));
  return group;
}
