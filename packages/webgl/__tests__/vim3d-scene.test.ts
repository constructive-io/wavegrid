import { parseVim3dScene } from '@wavegrid/vim3d';
import { Raycaster, Vector3 } from 'three';

import { createSceneModels } from '../src/scene/SceneModels';
import { previewOpenError, readSelectedScene } from '../src/scene/SceneSource';
import { createVim3dSceneSource, createVim3dWorkerConverter } from '../src/scene/Vim3dScene';

const vim3dSceneSource = createVim3dSceneSource(async ({ entry, files, metadata }) =>
  parseVim3dScene(entry, { readFile: path => files.get(path) ?? null, metadata })
);

function file(name: string, content: string): File {
  return { name, arrayBuffer: async () => new TextEncoder().encode(content).buffer } as File;
}

function companion(entry: string): File {
  return file(entry + '.scene.json', JSON.stringify({
    wavegrid: 'scene', version: 1, name: 'Example', layout: { preset: 'ring-6' }
  }));
}

test('opens a selected Vim3D scene and its selected include through the viewer source', async () => {
  const scene = await readSelectedScene([vim3dSceneSource], [
    file('root.vim3d', 'vim3d 2\ninclude piece.vim3d\n'),
    file('piece.vim3d', 'vim3d 2\nadd cube\nname "Café"\n'),
    file('root.vim3d.scene.json', JSON.stringify({
      wavegrid: 'scene', version: 1, name: 'Example', layout: { preset: 'ring-6' }
    }))
  ]);
  expect(scene.name).toBe('Example');
  expect(scene.layout?.count).toBe(6);
  expect(scene.nodes[scene.nodes.length - 1]?.name).toBe('Café');
});

test('surfaces parser check diagnostics in the viewer error text', async () => {
  const result = readSelectedScene([vim3dSceneSource], [
    file('broken.vim3d', 'vim3d 2\ninclude piece.json\n'),
    file('piece.json', 'vim3d 2\nposition 1 no 3\n'),
    companion('broken.vim3d')
  ]).catch(previewOpenError);
  await expect(result).resolves.toBe("Could not open preview: piece.json:2: position: 'no' is not a number");
});

test('does not read unselected includes', async () => {
  await expect(readSelectedScene([vim3dSceneSource], [
    file('root.vim3d', 'vim3d 2\ninclude missing.vim3d\n'),
    companion('root.vim3d')
  ])).rejects.toThrow("root.vim3d:2: include: no file 'missing.vim3d'");
});

test('requires a companion even when the Vim3D scene contains only geometry', async () => {
  const result = readSelectedScene([vim3dSceneSource], [
    file('venue.vim3d', 'add cube\n'),
    companion('other.vim3d')
  ]).catch(previewOpenError);
  await expect(result).resolves.toBe(
    'Could not open preview: venue.vim3d: missing companion venue.vim3d.scene.json — select it together with the scene.'
  );
});

test('names possible companions when multiple Vim3D files are selected without one', async () => {
  await expect(readSelectedScene([vim3dSceneSource], [
    file('root.vim3d', 'vim3d 2\ninclude piece.vim3d\n'),
    file('piece.vim3d', 'vim3d 2\nadd cube\n')
  ])).rejects.toThrow('Cannot identify the Vim3D entry without its companion. Select the matching file: root.vim3d.scene.json, piece.vim3d.scene.json.');
});

test('a Vim3D ring is visible from both faces', async () => {
  const scene = await readSelectedScene([vim3dSceneSource], [
    file('ring.vim3d', 'add ring\nname Ring\n'), companion('ring.vim3d')
  ]);
  const ring = createSceneModels(scene.nodes).group.getObjectByName('Ring')!;
  ring.updateMatrixWorld(true);
  for (const z of [-1, 1]) {
    const ray = new Raycaster(new Vector3(10, 0, z), new Vector3(0, 0, -z));
    expect(ray.intersectObject(ring)).not.toHaveLength(0);
  }
});

test('terminates a worker whose conversion does not finish within the time budget', async () => {
  jest.useFakeTimers();
  try {
    const worker = { onmessage: null, onerror: null, onmessageerror: null, postMessage: jest.fn(), terminate: jest.fn() };
    const convert = createVim3dWorkerConverter(() => worker);
    const request = { entry: 'demo.vim3d', files: new Map(), metadata: undefined };
    const result = expect(convert(request)).rejects.toThrow('Vim3D scene processing timed out.');
    expect(worker.postMessage).toHaveBeenCalledWith(request);
    expect(worker.terminate).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(5000);
    await result;
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});
