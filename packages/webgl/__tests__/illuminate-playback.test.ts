import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { compileScene, evaluateFrame } from '@vim3d/core';
import { Vim3DThreeScene } from '@vim3d/threejs';
import { parseVim3dScene } from '@wavegrid/vim3d';
import { Mesh, MeshPhongMaterial } from 'three';

import { createDemoFrameLoader } from '../src/scene/DemoFrameLoader';
import { evaluateDemoFrames } from '../src/scene/DemoFrames';
import { DemoPlayer } from '../src/scene/DemoPlayer';
import { illuminateDemos } from '../src/scene/IlluminateDemos';
import { readSelectedScene } from '../src/scene/SceneSource';
import { createVim3dSceneSource } from '../src/scene/Vim3dScene';

const assetRoot = join(__dirname, '../../../examples/illuminate');
const files = Object.fromEntries(readdirSync(assetRoot)
  .filter(path => /\.(vim3d|inc|chan|json)$/.test(path))
  .map(path => [path, readFileSync(join(assetRoot, path), 'utf8')]));
const wave = illuminateDemos[1];

const authoredCameras = ['/obj/Tour', '/obj/Overview', '/obj/BubbleCloseup'];

test('core evaluates a quoted expression-like object name as a literal path', () => {
  const compiled = compileScene({ path: 'literal.vim3d', text: 'add cube\nname "ch(1)"\n' });
  if ('diagnostics' in compiled) throw new Error(JSON.stringify(compiled.diagnostics));
  const frame = evaluateFrame(compiled.value, 0);
  if ('diagnostics' in frame) throw new Error(JSON.stringify(frame.diagnostics));
  expect(frame.value.objects).toContainEqual(expect.objectContaining({ path: '/obj/ch(1)', kind: 'geo' }));
});

test.each(illuminateDemos)('$entry evaluates all 120 frames with 30 fixtures, 30 heads and 10 outlets', demo => {
  const playback = evaluateDemoFrames({ demo, files });
  expect(playback.camera).toBe(authoredCameras[illuminateDemos.indexOf(demo)]);
  expect(playback.fps).toBe(30);
  expect(playback.frames).toHaveLength(120);
  for (const [frame, snapshot] of playback.frames.entries()) {
    const counts = [
      /^\/obj\/F[1-5]-[1-6]$/,
      /^\/obj\/head-F[1-5]-[1-6]$/,
      /^\/obj\/f[1-5]-[ab] outlet$/
    ].map(pattern => snapshot.objects.filter(object => pattern.test(object.path)).length);
    expect(counts).toEqual([30, 30, 10]);
    expect(snapshot.frame).toBe(frame);
  }
});

test('scrubbing and restarting produce the same rendered material and geometry as playback', () => {
  const playback = structuredClone(evaluateDemoFrames({ demo: wave, files }));
  const view = new Vim3DThreeScene();
  const player = new DemoPlayer(playback, frame => view.applyFrameSnapshot(frame));
  try {
    const head = view.getObject('/obj/head-F1-1') as Mesh<never, MeshPhongMaterial>;
    const geometry = head.geometry;
    expect(head).toBeInstanceOf(Mesh);
    expect(view.getCamera(playback.camera)).toBeDefined();
    expect(head.material.color.r).toBeCloseTo(0.08);
    const start = head.material.color.toArray();

    player.play(0);
    player.advance(1000);
    expect(head.material.color.r).toBeCloseTo(0.93);
    const afterPlayback = head.material.color.toArray();
    expect(head.geometry).toBe(geometry);

    player.pause();
    player.advance(2000);
    expect(head.material.color.toArray()).toEqual(afterPlayback);
    player.seek(0);
    expect(head.material.color.r).toBeCloseTo(0.08);
    player.seek(30);
    expect(head.material.color.toArray()).toEqual(afterPlayback);
    expect(player.playing).toBe(false);

    player.restart(3000);
    expect(head.material.color.r).toBeCloseTo(0.08);
    player.advance(4000);
    expect(head.material.color.toArray()).toEqual(afterPlayback);
    expect(head.geometry).toBe(geometry);
    player.advance(5000);
    expect(head.material.color.toArray()).toEqual(start);
    player.advance(7000);
    expect(player.playing).toBe(false);
  } finally {
    view.dispose();
  }
});

test('reads the view camera from the scene rather than from the demo button', () => {
  const text = 'add camera\nname Alternate\nview camera Alternate\n';
  expect(evaluateDemoFrames({ demo: wave, files: { [wave.entry]: text } }).camera).toBe('/obj/Alternate');
});

test('the walkthrough springs ease travel and aim between rail shots', () => {
  const { frames } = evaluateDemoFrames({ demo: illuminateDemos[0], files });
  const cameraAt = (frame: number) =>
    frames[frame].objects.find(object => object.path === '/obj/Tour')!.worldMatrix[14];
  expect(cameraAt(39)).toBe(-27);
  expect(cameraAt(40)).toBeGreaterThan(-27);
  expect(cameraAt(40)).toBeLessThan(-23);
  expect(cameraAt(79)).toBeCloseTo(-1, 1);
  expect(cameraAt(119)).toBeCloseTo(27, 1);
  const targetAt = (frame: number) =>
    frames[frame].objects.find(object => object.path === '/obj/TourTarget')!.worldMatrix[14];
  expect(targetAt(39)).toBe(-6);
  expect(targetAt(40)).toBeGreaterThan(-6);
  expect(targetAt(40)).toBeLessThan(targetAt(48));
  expect(targetAt(78)).toBeCloseTo(0, 2);
});

test('the music lag smooths the recorded bass and the bubble cue holds until reset', () => {
  const { frames } = evaluateDemoFrames({ demo: illuminateDemos[2], files });
  const colorAt = (frame: number, path: string) =>
    frames[frame].objects.find(object => object.path === path)!.material!.diffuse;
  const head = '/obj/head-F3-3';
  expect(colorAt(0, head)[0]).toBeCloseTo(0.12);
  expect(colorAt(15, head)[0]).toBeGreaterThan(0.12);
  expect(colorAt(15, head)[0]).toBeLessThan(0.8);
  for (const outlet of ['/obj/f3-a outlet', '/obj/f3-b outlet']) {
    expect(colorAt(14, outlet)).toEqual([0.67, 0.71, 0.76, 1]);
    expect(colorAt(15, outlet)).toEqual([0.35, 0.85, 1, 1]);
    expect(colorAt(74, outlet)).toEqual([0.35, 0.85, 1, 1]);
    expect(colorAt(75, outlet)).toEqual([0.67, 0.71, 0.76, 1]);
  }
});

test('the picker uses the static importer even for a file named like a bundled demo', async () => {
  const staticSource = createVim3dSceneSource(async ({ entry, files, metadata }) =>
    parseVim3dScene(entry, { readFile: path => files.get(path) ?? null, metadata })
  );
  const selected = {
    name: wave.entry, arrayBuffer: async () => new TextEncoder().encode(files[wave.entry]).buffer
  } as File;
  await expect(readSelectedScene([staticSource], [selected])).rejects.toThrow(
    `${wave.entry}:2: include is version 2`
  );
});

test('keeps the original filename and line in core diagnostics', () => {
  expect(() => evaluateDemoFrames({ demo: wave, files: { [wave.entry]: files[wave.entry] } })).toThrow(
    `${wave.entry}:2: include: no file 'civic-common.inc'`
  );
});

test('rejects demo snapshots above the playback budget', () => {
  const text = `add camera\nname Overview\nview camera Overview\n${'add cube\n'.repeat(300)}`;
  expect(() => evaluateDemoFrames({ demo: wave, files: { [wave.entry]: text } })).toThrow(
    `${wave.entry}: demo exceeds the playback object budget.`
  );
});

test('terminates a demo worker at the five-second deadline', async () => {
  jest.useFakeTimers();
  try {
    const worker = { onmessage: null, onerror: null, onmessageerror: null, postMessage: jest.fn(), terminate: jest.fn() };
    const load = createDemoFrameLoader(() => worker);
    const request = { demo: wave, files };
    const result = expect(load(request, new AbortController().signal)).rejects.toThrow('demo evaluation timed out');
    expect(worker.postMessage).toHaveBeenCalledWith(request);
    jest.advanceTimersByTime(5000);
    await result;
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

test('terminates demo evaluation when another preview supersedes it', async () => {
  const worker = { onmessage: null, onerror: null, onmessageerror: null, postMessage: jest.fn(), terminate: jest.fn() };
  const load = createDemoFrameLoader(() => worker);
  const controller = new AbortController();
  const result = expect(load({ demo: wave, files }, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  controller.abort();
  await result;
  expect(worker.terminate).toHaveBeenCalledTimes(1);
});
