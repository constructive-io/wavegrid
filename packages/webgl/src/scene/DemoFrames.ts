import { compileScene, type Diagnostic, evaluateFrame, type FrameSnapshot, type GeometrySnapshot } from '@vim3d/core';

import type { IlluminateDemo } from './IlluminateDemos';

export interface DemoFrameRequest {
  demo: IlluminateDemo;
  files: Record<string, string>;
}

export interface DemoFrames {
  camera: string;
  fps: number;
  frames: FrameSnapshot[];
}

export type DemoFrameResult = { playback: DemoFrames } | { error: string };

const DEMO_FRAME_COUNT = 120;
const MAX_GRAPH_ENTRIES = 16384;
const MAX_OBJECTS = 2048;
const MAX_OBJECT_FRAMES = 32768;

function formatDiagnostics(diagnostics: readonly Diagnostic[], entry: string): Error {
  return new Error(diagnostics.map(({ source, message }) =>
    source ? `${source.file}:${source.line}: ${message}` : `${entry}: ${message}`
  ).join('\n'));
}

export function evaluateDemoFrames({ demo: { entry }, files }: DemoFrameRequest): DemoFrames {
  const readFile = (path: string) => Object.prototype.hasOwnProperty.call(files, path) ? files[path] : null;
  const text = readFile(entry);
  if (text === null) throw new Error(`${entry}: missing bundled entry.`);
  const compiled = compileScene({ path: entry, text }, { readFile, frameCount: DEMO_FRAME_COUNT });
  if ('diagnostics' in compiled) throw formatDiagnostics(compiled.diagnostics, entry);
  const camera = compiled.value.view?.camera;
  if (!camera) throw new Error(`${entry}: demo must select a view camera.`);
  const { nodes, edges } = compiled.value.graph;
  if (nodes.length + edges.length > MAX_GRAPH_ENTRIES) {
    throw new Error(`${entry}: demo exceeds the evaluation graph budget.`);
  }

  const frames: FrameSnapshot[] = [];
  const geometries = new Map<string, GeometrySnapshot>();
  let objectFrames = 0;
  for (let frame = 0; frame < DEMO_FRAME_COUNT; frame++) {
    const result = evaluateFrame(compiled.value, frame);
    if ('diagnostics' in result) throw formatDiagnostics(result.diagnostics, entry);
    const snapshot = result.value;
    objectFrames += snapshot.objects.length;
    if (snapshot.objects.length > MAX_OBJECTS || objectFrames > MAX_OBJECT_FRAMES) {
      throw new Error(`${entry}: demo exceeds the playback object budget.`);
    }
    if (!snapshot.objects.some(object => object.path === camera && object.camera && object.visible)) {
      throw new Error(`${entry}: camera ${camera} is not visible at frame ${frame}.`);
    }
    frames.push({ ...snapshot, objects: snapshot.objects.map(object => {
      if (!object.geometry) return object;
      const key = JSON.stringify(object.geometry);
      const geometry = geometries.get(key);
      if (geometry) return { ...object, geometry };
      geometries.set(key, object.geometry);
      return object;
    }) });
  }
  return { camera, fps: compiled.value.fps, frames };
}
