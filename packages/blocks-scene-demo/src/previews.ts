import { composeScene, parseSceneFile, type SceneNode } from '@wavegrid/scene';
import { previewParsedScene } from '@wavegrid/scene-viewer/preview';
import { parseVim3dScene } from '@wavegrid/vim3d';

export function createPreviews(installation: unknown, beaconSource: string) {
  const owner = { id: 'installation', scene: parseSceneFile(installation) };
  const beaconFile = 'beacon.vim3d';
  const beaconBytes = new TextEncoder().encode(beaconSource);
  const beacon = parseVim3dScene(beaconFile, {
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
