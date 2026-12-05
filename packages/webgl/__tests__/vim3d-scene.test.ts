import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parseVim3dScene } from '@wavegrid/vim3d';
import { Box3, Raycaster, Vector3 } from 'three';

import { LaserArray } from '../../scene-viewer/src/installation/LaserArray';
import { createSceneModels } from '../../scene-viewer/src/scene/SceneModels';
import { getSiteCameraPresets } from '../../scene-viewer/src/ui/CameraPresets';
import { StateController } from '../src/control/StateController';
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
  expect(scene.notice).toBeUndefined();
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

test.each([
  ['empty repeat count', 'repeat ""\nadd cube\nend\n', 'repeat <times>, then lines, then end'],
  ['overflowing repeat count', 'repeat 99999999999999999999\nadd cube\nend\n', 'repeat <times>, then lines, then end'],
  ['unterminated define', 'define shape\nadd cube\n', 'define with no end']
])('reports an %s at the source file and line', async (_case, body, diagnostic) => {
  const result = readSelectedScene([vim3dSceneSource], [
    file('root.vim3d', 'vim3d 2\ninclude piece.vim3d\n'),
    file('piece.vim3d', `vim3d 2\n${body}`),
    companion('root.vim3d')
  ]).catch(previewOpenError);
  await expect(result).resolves.toBe(`Could not open preview: piece.vim3d:2: ${diagnostic}`);
});

test('opens standalone geometry without fixtures and names the missing companion in a notice', async () => {
  const scene = await readSelectedScene([vim3dSceneSource], [
    file('venue.vim3d', 'add cube\n'),
    companion('other.vim3d')
  ]);
  expect(scene.layout).toBeUndefined();
  expect(scene.config.numCannons).toBe(0);
  expect(scene.config.fixtures).toEqual([]);
  expect(scene.notice).toBe('Companion venue.vim3d.scene.json not selected. Showing geometry only (0 fixtures).');
  const models = createSceneModels(scene.nodes);
  expect(new Box3().setFromObject(models.group).isEmpty()).toBe(false);
  const controller = new StateController(scene.config, scene.layout);
  expect(controller.state.beams).toEqual([]);
  const lasers = new LaserArray(scene.config);
  lasers.update(controller.state.beams, 1);
  expect(lasers.group.children).toEqual([]);
});

test('requires the companion for the explicitly marked Civic Center example', async () => {
  const entry = 'civic-center.vim3d';
  const dir = join(__dirname, '../../../examples');
  const selected = file(entry, readFileSync(join(dir, entry), 'utf8'));
  const result = readSelectedScene([vim3dSceneSource], [selected]).catch(previewOpenError);
  await expect(result).resolves.toBe(
    'Could not open preview: civic-center.vim3d: missing companion civic-center.vim3d.scene.json — select it together with the scene.'
  );
  const paired = await readSelectedScene([vim3dSceneSource], [
    selected, file(entry + '.scene.json', readFileSync(join(dir, entry + '.scene.json'), 'utf8'))
  ]);
  expect(paired.config.numCannons).toBe(30);
  expect(paired.notice).toBeUndefined();
});

test('keeps camera presets finite for a standalone scene with no rendered geometry', async () => {
  const scene = await readSelectedScene([vim3dSceneSource], [file('empty.vim3d', 'add geo\n')]);
  const bounds = new Box3().setFromObject(createSceneModels(scene.nodes).group);
  expect(bounds.isEmpty()).toBe(true);
  const presets = getSiteCameraPresets(bounds, 1, 60);
  expect(presets.every(({ position, target }) => [...position.toArray(), ...target.toArray()].every(Number.isFinite))).toBe(true);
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
