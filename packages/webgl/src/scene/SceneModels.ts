import type { SceneNode } from '@wavegrid/scene';
import * as THREE from 'three';

export function createSceneModels(nodes: SceneNode[]) {
  const materials = new Map<string, THREE.Material>();
  const powerMaterials = new Map<string, THREE.MeshStandardMaterial[]>();
  function createNode(node: SceneNode): THREE.Object3D {
    let object: THREE.Object3D;
    if (node.mesh) {
      const { shape, color, unlit, powerId, doubleSided } = node.mesh;
      const side = doubleSided ? THREE.DoubleSide : THREE.FrontSide;
      const key = JSON.stringify([!!unlit, color, powerId, side]);
      let material = materials.get(key);
      if (!material) {
        material = unlit ? new THREE.MeshBasicMaterial({ color, side }) : new THREE.MeshStandardMaterial({ color, side, roughness: 0.7 });
        materials.set(key, material);
        if (powerId && material instanceof THREE.MeshStandardMaterial) {
          const powered = powerMaterials.get(powerId) ?? [];
          powered.push(material);
          powerMaterials.set(powerId, powered);
        }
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
  for (const node of nodes) group.add(createNode(node));
  let previous: ReadonlySet<string> | undefined;
  return {
    group,
    setDevicePower(active?: ReadonlySet<string>) {
      if (active === previous) return;
      previous = active;
      for (const [id, powered] of powerMaterials) {
        for (const material of powered) material.emissive.setHex(active?.has(id) ? 0x28e5af : 0);
      }
    }
  };
}
