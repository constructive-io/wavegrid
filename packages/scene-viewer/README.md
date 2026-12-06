# @wavegrid/scene-viewer

An embeddable, imperative Three.js viewer. The host owns source loading,
application controls, and live subscriptions. The viewer owns the canvas,
camera controls, animation loop, and GPU resources.

```ts
import { parseSceneFile } from '@wavegrid/scene';
import { mountSceneViewer } from '@wavegrid/scene-viewer';
import { previewParsedScene } from '@wavegrid/scene-viewer/preview';

const viewer = mountSceneViewer(container, previewParsedScene(parseSceneFile(rawScene)));
viewer.update(previewParsedScene(parseSceneFile(nextScene)));
viewer.dispose();
```

Mount in a browser with WebGL support. Give the container a size and set
`position: relative` so the orbit control surface is positioned over the canvas.
`update` replaces the scene and resets fixture visuals to defaults;
`updateState` supplies live or simulated fixture values without rebuilding the
scene. Dispose the viewer when the host unmounts.

`previewParsedScene(scene, { height, obstacle, projectTarget })` can use a host-supplied
height sampler, optional obstacle sampler and geographic-to-scene projection.
With a height sampler the preview checks the corridor and notes missing
coverage or modeled obstructions. Without a sampler, it uses Y=0 and does
not check the corridor. If the host
cannot project a geographic target or supply its sampled height, that beam
stays vertical and the preview reports a notice. These are simulation results
only, not safety certification.

Use the optional `orbit` viewer settings to tune static and demo exploration:
`floorY` (default 0 in scene units), `minDistanceRatio` (0.02) and
`maxDistanceRatio` (1.25) relative to the static rig or playback scene's
bounding-box diagonal, and `dampingFactor` (0.18). The zoom range includes the
starting distance, so authored presets and playback cameras retain their framing.
Orbiting and zooming respect the floor without moving the focus point.
Panning stops both the camera and its focus from moving farther down at the floor.
