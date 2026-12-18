import type { Layout } from '@wavegrid/layout/client';
import type { ParsedSceneContent, ParsedSceneFile, SceneEnvironment, SceneNode, SceneView } from '@wavegrid/scene';
import { resolveFixtureAim, type ResolveFixtureAimOptions } from '@wavegrid/constructive-3d';

import { type BeamFixture, DEFAULT_CONFIG, type InstallationConfig } from '../installation/BeamState';
import { resolveInstallationPreview } from '../installation/ProjectLayout';

export interface PreviewScene {
  name: string;
  config: InstallationConfig;
  layout?: Layout;
  nodes: SceneNode[];
  frameCount?: number;
  camera?: SceneView[];
  environment?: SceneEnvironment;
  notice?: string;
}

export type PreviewAimOptions = Pick<ResolveFixtureAimOptions, 'height' | 'obstacle' | 'projectTarget'>;

export function previewParsedScene(scene: ParsedSceneContent | ParsedSceneFile, { height, obstacle, projectTarget }: PreviewAimOptions = {}): PreviewScene {
  const { name, nodes, camera, environment } = scene;
  if (camera && new Set(camera.map(view => view.name)).size !== camera.length) {
    console.warn('Scene has duplicate camera names. Name refs select the first match; use a zero-based camera index to select another.');
  }
  if (!('layout' in scene)) {
    return { name, config: { ...DEFAULT_CONFIG, numCannons: 0, gridColumns: 0, fixtures: [] }, nodes, camera, environment };
  }
  const preview = resolveInstallationPreview(name, scene.layout, scene.siteLayout, scene.fixturePositions);
  let applied = false;
  let unavailable = false;
  let obstructed = false;
  let incomplete = false;
  const fixtures = preview.config.fixtures?.map<BeamFixture>((fixture, index) => {
    const aim = scene.fixtureAims?.[index];
    if (!aim || fixture.kind === 'projector') return fixture;
    try {
      const resolved = resolveFixtureAim({
        aim, origin: [fixture.x, fixture.y, fixture.z], projectTarget, height, obstacle
      });
      if (resolved) {
        applied = true;
        if (resolved.corridorChecked) {
          obstructed ||= resolved.obstruction !== undefined;
          incomplete ||= resolved.missingDataRanges.length > 0;
        }
        return { ...fixture, direction: [...resolved.direction] };
      }
    } catch {
      // Unprojectable or degenerate targets don't prevent the scene from opening.
    }
    unavailable = true;
    return fixture;
  });
  const notices = [
    ...(applied && !height ? ['Fixture aim uses the flat preview ground (Y=0); terrain has not been checked.'] : []),
    ...(obstructed ? ['Some fixture aim corridors have modeled obstructions.'] : []),
    ...(incomplete ? ['Some fixture aim corridors have missing elevation data.'] : []),
    ...(unavailable ? ['Some fixture targets could not be resolved; their beams still point straight up.'] : [])
  ];
  return {
    ...preview, config: { ...preview.config, fixtures }, nodes: [...preview.nodes, ...nodes], camera, environment,
    ...(notices.length ? { notice: notices.join(' ') } : {})
  };
}
