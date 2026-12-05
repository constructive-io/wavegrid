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
