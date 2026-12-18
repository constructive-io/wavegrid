# Blocks scene composition demo

From the repository root, with Node 22 and pnpm 10:

```sh
pnpm install
pnpm --filter '@wavegrid/blocks-scene-demo^...' build
pnpm --filter @wavegrid/blocks-scene-demo dev
```

Open <http://127.0.0.1:3011/> in a browser with WebGL enabled. No Wavegrid
server, live fixtures, or credentials are needed.

The viewport initially shows an amber beacon in a four-fixture plaza. Use
**Constructive 3D beacon → Hide beacon** and **Show beacon** to remove and restore the
prop. Both modes use the plaza's overview camera; changing the selection
resets any manual orbit.

The [example assets](../../examples/blocks-scene-demo) supply the Wavegrid
installation as `.scene.json` and the beacon as `.c3d`. The app converts the
beacon with `@wavegrid/constructive-3d` and builds two previews with `composeScene`. One
Blocks document binds its `SceneViewport.sceneId` to the Select field's value.
The app registers a native Select widget through `blocks-renderer` because the
published default widgets require Node 24 or later.
