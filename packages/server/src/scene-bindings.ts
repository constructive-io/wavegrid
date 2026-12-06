import { type BindingIndex, resolveBindings } from '@wavegrid/fixture-bindings';
import type { Layout } from '@wavegrid/layout';
import { fixturesByFrame, type ParsedSceneFile, parseSceneFile, type SceneNode } from '@wavegrid/scene';
import { readFileSync } from 'fs';
import { dirname, resolve } from 'path';

function sceneFromFile(scene: string, projectFile: string | undefined): ParsedSceneFile {
  if (!scene.trim()) throw new Error('Expected a non-empty scene path.');
  if (!projectFile) throw new Error('The active project has no linked .wavegrid file.');
  const text = readFileSync(resolve(dirname(projectFile), scene), 'utf8');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('Invalid scene JSON.');
  }
  return parseSceneFile(value, { ignoreFixtureAim: true });
}

function addNodeNames(nodes: readonly SceneNode[], names: Set<string>): void {
  for (const node of nodes) {
    if (node.name !== undefined) names.add(node.name);
    if (node.children) addNodeNames(node.children, names);
  }
}

export function loadFixtureBindings(
  layout: Layout, explicit: unknown, scenePath: string | undefined, projectFile: string | undefined
): BindingIndex {
  let scene: ParsedSceneFile | undefined;
  if (scenePath !== undefined) {
    try {
      scene = sceneFromFile(scenePath, projectFile);
    } catch (error) {
      console.warn(`Fixture scene "${scenePath}" could not be loaded: ${(error as Error).message} Using explicit project bindings only.`);
    }
  } else if (explicit !== undefined) {
    console.warn('No fixture scene is configured. Using explicit project bindings only.');
  }

  const bindings = new Map<string, number[]>();
  let names: Set<string> | undefined;
  if (scene) {
    const frames = scene.siteLayout?.frames ?? [];
    names = new Set(frames.map(frame => frame.id));
    addNodeNames(scene.nodes, names);
    const mounted = new Map<string, string>();
    if (frames.length) {
      for (const [frame, fixtures] of fixturesByFrame(scene.layout, frames)) {
        for (const fixture of fixtures) {
          if (fixture.kind === 'cannon') mounted.set(fixture.label, frame.id);
        }
      }
    }
    for (const fixture of layout.fixtures) {
      if (fixture.kind !== 'cannon') continue;
      const frame = mounted.get(fixture.label);
      if (frame === undefined) continue;
      const indices = bindings.get(frame);
      if (indices) indices.push(fixture.index);
      else bindings.set(frame, [fixture.index]);
    }
  }
  try {
    for (const [name, fixtures] of resolveBindings(explicit, layout)) {
      if (names && !names.has(name)) {
        console.warn(`Explicit fixture binding ignored: Unknown scene placement "${name}".`);
        continue;
      }
      bindings.set(name, [...fixtures]);
    }
  } catch (error) {
    console.warn(`Explicit fixture bindings ignored: ${(error as Error).message}`);
  }
  return bindings;
}
