# @wavegrid/webgl

<p align="center" width="100%">
  <img height="250" src="https://raw.githubusercontent.com/constructive-io/constructive/refs/heads/main/assets/outline-logo.svg" />
</p>


WebGL 3D preview of Wavegrid installations. Built with Three.js + postprocessing bloom.

The viewer previews project geometry on its own. For live beam animation, the controller UI (`@wavegrid/ui`) drives the show and the 3D viewer renders the server's WebSocket state.

## Quick Start

```sh
# From repo root
pnpm --filter '@wavegrid/webgl^...' build # once, if workspace packages aren't built
pnpm dev:webgl
```

Open `http://localhost:3004`. The viewer starts with the 7×7 truss. Select **Example: Civic Center — Five Frames** to load the bundled [scene file](../../examples/civic-center.scene.json), or use **Open scene or Wavegrid project** to select a local `.scene.json`, `.wavegrid`, or `.vim3d` file. A standalone Vim3D scene shows geometry with zero fixtures and a notice naming the expected `<entry>.vim3d.scene.json` companion. Select that companion to supply a fixture layout or to identify the entry when selecting multiple `.vim3d` files. Select any includes together with the entry; only exact selected filenames are resolved, not subfolders. An entry marked `# wavegrid: requires-companion` (such as Civic Center) needs its companion to open. Files stay in the browser. See [the scene file reference](../scene/README.md) for details.

For live simulation, open and run a project with the **same logical fixture layout** in Wavegrid. The scene file is preview-only; the Civic Center example matches the [Five Frames project](https://github.com/illuminate-sf/wavegrid-projects/blob/main/2026-12-civic-center/civic-center.wavegrid). For a preview without a hardware receiver, use the built CLI:

```sh
node packages/cli/dist/bin.js projects open /path/to/civic-center.wavegrid
node packages/cli/dist/bin.js server --project 2026-12-civic-center
```

Start an animation in the controller UI, then open **Connect live animation** in the viewer and sign in with your Wavegrid credentials. Vite proxies sign-in and the viewer connection to `http://127.0.0.1:3000` by default; set `WAVEGRID_VIEWER_SERVER` when starting Vite to target another Wavegrid server. If you serve the build outside Vite, proxy `/wavegrid-api/login` and `/wavegrid-api/logout` to the corresponding `/api/` routes and forward WebSocket upgrades from `/wavegrid-state` to the server root, including the query string. Use HTTPS for remote servers. The panel reports when live fixture state is available or the server fixture count does not match the preview.

### Illuminate demos

Use the **Illuminate demos** buttons for an offline preview of the three [bundled pieces](../../examples/illuminate). Vim3D Spec 2 runs in a worker; the viewer provides play, pause, restart, and frame scrubbing. Drag to orbit, scroll to zoom, or right-drag to pan without interrupting playback. Choose **Follow scene camera** to return to the authored shot at the current frame. Restart preserves your viewpoint; opening another demo starts on its authored camera. The demos do not drive hardware. The file picker continues to use the static importer for all local `.vim3d` files, even files with the same names. There is no version detection or filename-based routing.

## Scene

- **Default 7×7 aluminum truss** with 49 beams
- **Volumetric laser beams** with additive blending, bloom postprocessing, per-beam color/intensity
- **Projector placeholders** show live color at the fixture, not a vertical cannon beam. The live grid does not provide scanned cue geometry.
- **Project fixtures** resolved from `config.layout`; projects with a measured `siteLayout` use its frame footprints, generator and fence, cable ramp, tent, barricade, tree and photo marker
- **Scene files** with optional explicit fixture placements, primitive props, camera views and a ground color
- **Day / Dusk / Night** modes with appropriate lighting and fog

## Controls

| Control | Description |
|---------|-------------|
| **Camera presets** | Authored scene views, grid viewpoints, or an overview, aerial and plaza-level views fitted to the visible preview |
| **Controls panel** | Tap **Controls** to collapse or expand the panel; on narrow screens it sits below the preview |
| **Time of day** | Day, Dusk, Night |
| **Brightness** | Global beam brightness (0–2) |
| **Haze** | Fog/atmospheric density (0–1) |
| **Beam Height** | Visible beam length (100–3000 ft) |
| **Beam Width** | Beam diameter scale (0.2–3) |
| **Debug overlay** | Footprint outline + beam position markers |
| **Split view** | Show an overview and Ben’s iPad together; toggle off for a single camera |
| **Hover** | Shows beam ID, row/col, RGB, intensity using the camera under the pointer |

The primary view has orbit controls, camera presets, and bloom. The tablet
close-up mirrors fixture colors by default. The default panes sit side by
side in landscape and stack in portrait. To customize them when embedding the
viewer, pass `views` in the options to `mountSceneViewer`: each pane has an ID, a camera preset
reference, and a normalized rectangle measured from the top left. See
`../scene-viewer/src/ui/ViewLayouts.ts` for an example.
| **Orbit** | Click and drag to orbit the scene |

### Interactive in-scene tablet

Open the viewer with `?interactiveTablet=1`, sign in, and load the layout that matches the brain.
The tablet shows live cannon colors in fixture order. Touch the hue strip to choose a color,
then touch a numbered cell to paint that cannon. **Paint: Off** makes subsequent strokes dark;
it does not switch off the rig. If the grid spans multiple pages, tap its page indicator to advance.
When the brain advertises named targets, tap the target name to cycle and **Apply** to paint the selected target.
These are ordinary Paint commands: they can take over the running show and reach live hardware.
Without opt-in, authentication, matching live fixture state, or when the brain is identifying or
calibrating fixtures, the tablet only mirrors colors. Interactive mode requires a brain that
reports calibration status.

## WebSocket Protocol

Connects to the Server at `ws://localhost:3000` (same as Canvas and UI). Receives:

```json
{ "type": "state", "grid": [{ "h": 220, "s": 90, "b": 80 }, ...] }
```

The `grid` array contains one HSB value per fixture, converted to RGB for the 3D beams. Before applying live colors, the viewer checks the server's layout handshake against the preview's resolved fixture order, positions, labels, and kinds. Measured frames are matched by fixture label (`<frame-id>-<fixture>`) without changing that order.

Site positions use the plan's local east/north metres and true bearings. The viewer aligns the plan's frame-row bearing, if supplied, to the scene's +Z axis. Individual mount heights and offsets and prop heights are illustrative, not surveyed.

`siteLayout.bubbleMachines` can list props such as `{ "id": "f1-a", "frameId": "F1", "rightM": -1.45, "depthM": 0 }`. Offsets are in metres from the frame center in its local axes. An optional `plugId` overrides the machine ID for Shelly or Jetstream status matching. Use distinct plug IDs across brands. When the server sends a `shelly_status` or `jetstream_status` snapshot, a machine's indicator glows only if its plug reports both `online: true` and `on: true`; otherwise the prop stays neutral. The viewer does not control the plugs.

## Architecture

```
src/
  installation/   ProjectLayout (.wavegrid source)
  scene/          SceneSource, SceneFile, Vim3dScene, Vim3dWorker
  control/        StateController, MessageReceiver (WebSocket)
  main.ts         Entry point — wires everything together
```

[`@wavegrid/scene-viewer`](../scene-viewer/README.md) owns Three.js rendering,
installation geometry, camera presets, and the canvas lifecycle.

## Configurable Dimensions

| Parameter | Default | Description |
|-----------|---------|-------------|
| `footprintFt` | 60 | Truss footprint width/depth in feet |
| `trussHeightFt` | 14 | Height of truss above ground |
| `beamHeightFt` | 1500 | Visible beam length |
| `numCannons` | 49 | Total beams |
| `gridColumns` | 7 | Grid columns |
