import { compileScene, evaluateFrame } from '@constructive-3d/core';
import { Constructive3DThreeScene } from '@constructive-3d/threejs';
import { parseC3dScene } from '@wavegrid/constructive-3d';
import { Mesh, MeshPhongMaterial } from 'three';

import { createDemoFrameLoader } from '../src/scene/DemoFrameLoader';
import { evaluateDemoFrames } from '../src/scene/DemoFrames';
import { DemoPlayer } from '../src/scene/DemoPlayer';
import { readSelectedScene } from '../src/scene/SceneSource';
import { createC3dSceneSource } from '../src/scene/C3dScene';

const entry = 'preview.c3d';
const files = {
  [entry]: `# Animated preview
use @constructive-3d/core
include stage.inc
load channel levels.json
name Levels
add /ch/Envelope ch:lag
set lagUp 0.08
set lagDown 0.16
connect /ch/Levels/level /ch/Envelope/value
expr /obj/Signal/diffr "ch('/ch/Envelope')"
add /ch/Move ch:spring
set stiffness 64
set damping 16
expr /ch/Move/value "6 * clamp(floor($F / 40), 0, 2)"
expr /obj/Overview/tz "ch('/ch/Move')"
at 15 s Beacon
at 15 diffuse 0.75 0.25 0.5 1
at 60 s Beacon
at 60 diffuse 0.25 0.25 0.5 1
view camera Overview
`,
  'stage.inc': `add camera
name Overview
add cube
name Beacon
diffuse 0.25 0.25 0.5 1
add cube
name Signal
`,
  'levels.json': JSON.stringify({
    sampleRate: 4, boundary: 'clamp', interpolation: 'linear', channels: { level: [0, 0, 1, 0] }
  })
};
const request = { entry, files };

test('core evaluates a quoted expression-like object name as a literal path', () => {
  const compiled = compileScene({ path: 'literal.c3d', text: 'add cube\nname "ch(1)"\n' });
  if ('diagnostics' in compiled) throw new Error(JSON.stringify(compiled.diagnostics));
  const frame = evaluateFrame(compiled.value, 0);
  if ('diagnostics' in frame) throw new Error(JSON.stringify(frame.diagnostics));
  expect(frame.value.objects).toContainEqual(expect.objectContaining({ path: '/obj/ch(1)', kind: 'geo' }));
});

test('evaluates all 120 frames with the authored camera and included geometry', () => {
  const playback = evaluateDemoFrames(request);
  expect(playback.camera).toBe('/obj/Overview');
  expect(playback.fps).toBe(30);
  expect(playback.frames).toHaveLength(120);
  for (const [frame, snapshot] of playback.frames.entries()) {
    expect(snapshot.objects.map(object => object.path).sort())
      .toEqual(['/obj/Beacon', '/obj/Cam0', '/obj/Overview', '/obj/Signal']);
    expect(snapshot.frame).toBe(frame);
  }
});

test('scrubbing and restarting produce the same rendered material and geometry as playback', () => {
  const playback = structuredClone(evaluateDemoFrames(request));
  const view = new Constructive3DThreeScene();
  const player = new DemoPlayer(playback, frame => view.applyFrameSnapshot(frame));
  try {
    const head = view.getObject('/obj/Beacon') as Mesh<never, MeshPhongMaterial>;
    const geometry = head.geometry;
    expect(head).toBeInstanceOf(Mesh);
    expect(view.getCamera(playback.camera)).toBeDefined();
    expect(head.material.color.r).toBeCloseTo(0.25);
    const start = head.material.color.toArray();

    player.play(0);
    player.advance(1000);
    expect(head.material.color.r).toBeCloseTo(0.75);
    const afterPlayback = head.material.color.toArray();
    expect(head.geometry).toBe(geometry);

    player.pause();
    player.advance(2000);
    expect(head.material.color.toArray()).toEqual(afterPlayback);
    player.seek(0);
    expect(head.material.color.r).toBeCloseTo(0.25);
    player.seek(30);
    expect(head.material.color.toArray()).toEqual(afterPlayback);
    expect(player.playing).toBe(false);

    player.restart(3000);
    expect(head.material.color.r).toBeCloseTo(0.25);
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

test('reads the view camera from the scene', () => {
  const text = 'add camera\nname Alternate\nview camera Alternate\n';
  expect(evaluateDemoFrames({ entry, files: { [entry]: text } }).camera).toBe('/obj/Alternate');
});

test('evaluates and renders Constructive 3D world settings and extruded geometry', () => {
  const text = [
    'use @constructive-3d/core',
    'world origin 37.7793 -122.4193 15',
    'world datetime 2026-06-21T19:00:00Z',
    'world sky on',
    'world sun on',
    'add camera',
    'name Overview',
    'view camera Overview',
    'add geo',
    'name Pavilion',
    'add /geo/foot geo:c3d::extrude',
    'set footprint [[0,0],[4,0],[4,3],[0,3]]',
    'set height 5',
    'connect /geo/foot/geometry /obj/Pavilion/geometry'
  ].join('\n');
  const playback = evaluateDemoFrames({ entry, files: { [entry]: text } });
  const first = playback.frames[0];
  expect(first.world).toMatchObject({ sky: true, sunLight: true, origin: { lat: 37.7793, lon: -122.4193, elevation: 15 } });
  expect(first.world?.sun?.elevation).toBeGreaterThan(0);

  const view = new Constructive3DThreeScene();
  try {
    view.applyFrameSnapshot(first);
    const pavilion = view.getObject('/obj/Pavilion');
    expect(pavilion?.children.some(child => child instanceof Mesh)).toBe(true);
    expect(view.getCamera('/obj/Overview')).toBeDefined();
  } finally {
    view.dispose();
  }
});

test('spring channels ease camera movement', () => {
  const { frames } = evaluateDemoFrames(request);
  const cameraAt = (frame: number) =>
    frames[frame].objects.find(object => object.path === '/obj/Overview')!.worldMatrix[14];
  expect(cameraAt(39)).toBe(0);
  expect(cameraAt(40)).toBeGreaterThan(0);
  expect(cameraAt(40)).toBeLessThan(cameraAt(48));
  expect(cameraAt(79)).toBeCloseTo(6, 1);
  expect(cameraAt(119)).toBeCloseTo(12, 1);
});

test('loaded channels are smoothed and a timed material edit holds until reset', () => {
  const { frames } = evaluateDemoFrames(request);
  const colorAt = (frame: number, path: string) =>
    frames[frame].objects.find(object => object.path === path)!.material!.diffuse;
  const signal = '/obj/Signal';
  expect(colorAt(0, signal)[0]).toBe(0);
  expect(colorAt(15, signal)[0]).toBeGreaterThan(0);
  expect(colorAt(15, signal)[0]).toBeLessThan(1);
  const beacon = '/obj/Beacon';
  expect(colorAt(14, beacon)).toEqual([0.25, 0.25, 0.5, 1]);
  expect(colorAt(15, beacon)).toEqual([0.75, 0.25, 0.5, 1]);
  expect(colorAt(59, beacon)).toEqual([0.75, 0.25, 0.5, 1]);
  expect(colorAt(60, beacon)).toEqual([0.25, 0.25, 0.5, 1]);
});

test('the picker uses the static importer for an animated entry', async () => {
  const staticSource = createC3dSceneSource(async ({ entry, files, metadata }) =>
    parseC3dScene(entry, { readFile: path => files.get(path) ?? null, metadata })
  );
  const selected = Object.entries(files).map(([name, contents]) => ({
    name, arrayBuffer: async () => new TextEncoder().encode(contents).buffer
  } as File));
  await expect(readSelectedScene([staticSource], selected)).rejects.toThrow(
    `${entry}:10: 'expr' is not a command`
  );
});

test('keeps the original filename and line in core diagnostics', () => {
  expect(() => evaluateDemoFrames({ entry, files: { [entry]: files[entry] } })).toThrow(
    `${entry}:3: include: no file 'stage.inc'`
  );
});

test('rejects demo snapshots above the playback budget', () => {
  const text = `add camera\nname Overview\nview camera Overview\n${'add cube\n'.repeat(300)}`;
  expect(() => evaluateDemoFrames({ entry, files: { [entry]: text } })).toThrow(
    `${entry}: demo exceeds the playback object budget.`
  );
});

test('terminates a demo worker at the five-second deadline', async () => {
  jest.useFakeTimers();
  try {
    const worker = { onmessage: null, onerror: null, onmessageerror: null, postMessage: jest.fn(), terminate: jest.fn() };
    const load = createDemoFrameLoader(() => worker);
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
  const result = expect(load(request, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  controller.abort();
  await result;
  expect(worker.terminate).toHaveBeenCalledTimes(1);
});
