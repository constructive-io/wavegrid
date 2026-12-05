import { createDefaultState } from './installation/BeamState';
import { InstallationScene, type SceneOptions } from './scene/InstallationScene';
import type { PreviewScene } from './scene/ScenePreview';

export type { PreviewScene } from './scene/ScenePreview';
export type { ViewLayouts } from './ui/ViewLayouts';

export type SceneViewerOptions = Omit<SceneOptions, 'container'>;
export type SceneViewer = Pick<InstallationScene,
  'presets' | 'update' | 'updateState' | 'dispose' | 'goToPreset' | 'setSplitView' |
  'setTimeOfDay' | 'setBeamHeight' | 'setBeamWidth' | 'toggleDebug' | 'pickBeam' | 'setPlaybackView' | 'followPlaybackCamera'
>;

export function mountSceneViewer(container: HTMLElement, scene: PreviewScene, options: SceneViewerOptions = {}): SceneViewer {
  const viewer = new InstallationScene({ ...options, container }, scene);
  viewer.updateState(createDefaultState(scene.config));
  viewer.start();
  return viewer;
}
