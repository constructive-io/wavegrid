import { parseC3dScene } from '@wavegrid/constructive-3d';
import { composeScene, parseSceneFile, type SceneNode } from '@wavegrid/scene';
import { previewParsedScene } from '@wavegrid/scene-viewer/preview';

export function createPreviews(installation: unknown, beaconSource: string) {
  const owner = { id: 'installation', scene: parseSceneFile(installation) };
  const beaconFile = 'beacon.c3d';
  const beaconBytes = new TextEncoder().encode(beaconSource);
  const beacon = parseC3dScene(beaconFile, {
    readFile: path => path === beaconFile ? beaconBytes : null
  });
  const nightBeacon = { ...beacon, nodes: beacon.nodes.map(unlit) };

  return new Map([
    ['with-beacon', previewParsedScene(composeScene(owner, [
      { id: 'beacon', scene: nightBeacon, transform: { position: [0, 0.4, 0] } }
    ]))],
    ['installation-only', previewParsedScene(composeScene(owner, []))]
  ]);
}

function unlit(node: SceneNode): SceneNode {
  return {
    ...node,
    mesh: node.mesh && { ...node.mesh, unlit: true },
    children: node.children?.map(unlit)
  };
}
