import { type BindingIndex, resolveBindings } from '@wavegrid/fixture-bindings';
import { findFixtureFrame, fixtureFrames, type Layout, type ParsedSceneFile, parseSceneFile, type SceneNode } from '@wavegrid/layout';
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
  return parseSceneFile(value);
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
    const frames = fixtureFrames(scene.site?.frames ?? []);
    names = new Set(frames.map(frame => frame.id));
    addNodeNames(scene.nodes, names);
    const mounted = new Map(scene.layout.fixtures.filter(fixture => fixture.kind === 'cannon')
      .map(({ label }) => [label, findFixtureFrame(label, frames)]));
    for (const fixture of layout.fixtures) {
      if (fixture.kind !== 'cannon') continue;
      const frame = mounted.get(fixture.label);
      if (!frame) continue;
      const indices = bindings.get(frame.id);
      if (indices) indices.push(fixture.index);
      else bindings.set(frame.id, [fixture.index]);
    }
  }
  try {
    for (const [name, fixtures] of resolveBindings(explicit, layout, names)) bindings.set(name, [...fixtures]);
  } catch (error) {
    console.warn(`Explicit fixture bindings ignored: ${(error as Error).message}`);
  }
  return bindings;
}
