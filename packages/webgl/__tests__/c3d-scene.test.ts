import { parseC3dScene } from '@wavegrid/constructive-3d';
import { Box3, Raycaster, Vector3 } from 'three';

import { LaserArray } from '../../scene-viewer/src/installation/LaserArray';
import { createSceneModels } from '../../scene-viewer/src/scene/SceneModels';
import { getSiteCameraPresets } from '../../scene-viewer/src/ui/CameraPresets';
import { StateController } from '../src/control/StateController';
import { previewOpenError, readSelectedScene } from '../src/scene/SceneSource';
import { createC3dSceneSource, createC3dWorkerConverter } from '../src/scene/C3dScene';

const c3dSceneSource = createC3dSceneSource(async ({ entry, files, metadata }) =>
  parseC3dScene(entry, { readFile: path => files.get(path) ?? null, metadata })
);

function file(name: string, content: string): File {
  return { name, arrayBuffer: async () => new TextEncoder().encode(content).buffer } as File;
}

function companion(entry: string): File {
  return file(entry + '.scene.json', JSON.stringify({
    wavegrid: 'scene', version: 1, name: 'Example', layout: { preset: 'ring-6' }
  }));
}

test('opens a selected Constructive 3D scene and its selected include through the viewer source', async () => {
  const scene = await readSelectedScene([c3dSceneSource], [
    file('root.c3d', 'include piece.c3d\n'),
    file('piece.c3d', 'add cube\nname "Café"\n'),
    file('root.c3d.scene.json', JSON.stringify({
      wavegrid: 'scene', version: 1, name: 'Example', layout: { preset: 'ring-6' }
    }))
  ]);
  expect(scene.name).toBe('Example');
  expect(scene.layout?.count).toBe(6);
  expect(scene.notice).toBeUndefined();
  expect(scene.nodes[scene.nodes.length - 1]?.name).toBe('Café');
});

test('surfaces parser check diagnostics in the viewer error text', async () => {
  const result = readSelectedScene([c3dSceneSource], [
    file('broken.c3d', 'include piece.json\n'),
    file('piece.json', 'position 1 no 3\n'),
    companion('broken.c3d')
  ]).catch(previewOpenError);
  await expect(result).resolves.toBe("Could not open preview: piece.json:1: position: 'no' is not a number");
});

test('does not read unselected includes', async () => {
  await expect(readSelectedScene([c3dSceneSource], [
    file('root.c3d', 'include missing.c3d\n'),
    companion('root.c3d')
  ])).rejects.toThrow("root.c3d:1: include: no file 'missing.c3d'");
});

test.each([
  ['empty repeat count', 'repeat ""\nadd cube\nend\n', 'repeat <times>, then lines, then end'],
  ['overflowing repeat count', 'repeat 99999999999999999999\nadd cube\nend\n', 'repeat <times>, then lines, then end'],
  ['unterminated define', 'define shape\nadd cube\n', 'define with no end']
])('reports an %s at the source file and line', async (_case, body, diagnostic) => {
  const result = readSelectedScene([c3dSceneSource], [
    file('root.c3d', 'include piece.c3d\n'),
    file('piece.c3d', body),
    companion('root.c3d')
  ]).catch(previewOpenError);
  await expect(result).resolves.toBe(`Could not open preview: piece.c3d:1: ${diagnostic}`);
});

test('opens standalone geometry without fixtures and names the missing companion in a notice', async () => {
  const scene = await readSelectedScene([c3dSceneSource], [
    file('venue.c3d', 'add cube\n'),
    companion('other.c3d')
  ]);
  expect(scene.layout).toBeUndefined();
  expect(scene.config.numCannons).toBe(0);
  expect(scene.config.fixtures).toEqual([]);
  expect(scene.notice).toBe('Companion venue.c3d.scene.json not selected. Showing geometry only (0 fixtures).');
  const models = createSceneModels(scene.nodes);
  expect(new Box3().setFromObject(models.group).isEmpty()).toBe(false);
  const controller = new StateController(scene.config, scene.layout);
  expect(controller.state.beams).toEqual([]);
  const lasers = new LaserArray(scene.config);
  lasers.update(controller.state.beams, 1);
  expect(lasers.group.children).toEqual([]);
});

test('requires the companion for an explicitly marked scene', async () => {
  const entry = 'ring.c3d';
  const selected = file(entry, '# wavegrid: requires-companion\nadd cube\n');
  const result = readSelectedScene([c3dSceneSource], [selected]).catch(previewOpenError);
  await expect(result).resolves.toBe(
    'Could not open preview: ring.c3d: missing companion ring.c3d.scene.json — select it together with the scene.'
  );
  const paired = await readSelectedScene([c3dSceneSource], [
    selected, companion(entry)
  ]);
  expect(paired.config.numCannons).toBe(6);
  expect(paired.notice).toBeUndefined();
});

test('keeps camera presets finite for a standalone scene with no rendered geometry', async () => {
  const scene = await readSelectedScene([c3dSceneSource], [file('empty.c3d', 'add geo\n')]);
  const bounds = new Box3().setFromObject(createSceneModels(scene.nodes).group);
  expect(bounds.isEmpty()).toBe(true);
  const presets = getSiteCameraPresets(bounds, 1, 60);
  expect(presets.every(({ position, target }) => [...position.toArray(), ...target.toArray()].every(Number.isFinite))).toBe(true);
});

test('names possible companions when multiple Constructive 3D files are selected without one', async () => {
  await expect(readSelectedScene([c3dSceneSource], [
    file('root.c3d', 'include piece.c3d\n'),
    file('piece.c3d', 'add cube\n')
  ])).rejects.toThrow('Cannot identify the Constructive 3D entry without its companion. Select the matching file: root.c3d.scene.json, piece.c3d.scene.json.');
});

test('a Constructive 3D ring is visible from both faces', async () => {
  const scene = await readSelectedScene([c3dSceneSource], [
    file('ring.c3d', 'add ring\nname Ring\n'), companion('ring.c3d')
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
    const convert = createC3dWorkerConverter(() => worker);
    const request = { entry: 'demo.c3d', files: new Map(), metadata: undefined };
    const result = expect(convert(request)).rejects.toThrow('Constructive 3D scene processing timed out.');
    expect(worker.postMessage).toHaveBeenCalledWith(request);
    expect(worker.terminate).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(5000);
    await result;
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});
