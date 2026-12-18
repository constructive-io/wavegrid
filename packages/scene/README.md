# @wavegrid/scene

A `.scene.json` file describes a browser preview, not a running installation. It contains no routing, login, or device configuration. See the [Two Frames example](../../examples/two-frames.scene.json) for a fixture layout and frame placements. Illuminate's scenes are maintained in the private [`illuminate-sf/wavegrid-projects` archive](https://github.com/illuminate-sf/wavegrid-projects).

`SceneFileV1` describes the JSON shape for authors. Call `parseSceneFile(input)` on a decoded JSON value to validate it and return a `ParsedSceneFile` with a resolved logical layout, normalized site data, fixture positions when explicit or frame-mounted, and scene nodes and views. The package is renderer-independent: consumers choose how to draw props, frame the scene, or place fixtures when no world positions are supplied.

```json
{
  "wavegrid": "scene",
  "version": 1,
  "name": "Six-fixture demo",
  "layout": { "preset": "ring-6" },
  "camera": [{ "name": "Overview", "position": [10, 8, 15], "target": [0, 1, 0] }],
  "environment": { "groundColor": 8226187 }
}
```

## Composing a preview

`composeScene({ id, scene }, overlays)` combines already parsed scenes into
one preview. The first layer owns the name, fixture layout and placement,
camera views, environment, and device power bindings. Overlays contribute
geometry only, with an optional local `transform` (`position`, `rotation`,
`scale`). Each layer becomes a group named by its unique id (letters, digits,
underscores or hyphens); named descendants become `<id>:<name>`. Fixture
labels and the owner's external power IDs are not renamed. The result has
the same parsed scene type as the owner, and the inputs are not modified.

```ts
const preview = composeScene({ id: 'installation', scene: installation }, [
  { id: 'prop', scene: importedC3d, transform: { position: [3, 0, 2] } }
]);
```

## Version 1 fields and Constructive 3D mapping

Wavegrid world vectors are `[x, y, z]` in metres, Y up; node rotations are local XYZ Euler radians. Colors are packed 24-bit sRGB integers. Project `.wavegrid` files still use their existing source and schema.

| Wavegrid scene field | Meaning | [Constructive 3D spec](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md) equivalent or gap |
|---|---|---|
| `wavegrid`, `version`, `name` | Required header: `"scene"`, `1`, and a non-empty preview title. | Constructive 3D scene files have no version header or preview title. |
| `layout` | Required: a known `{ "preset": "…" }` or an explicit `{ "kind": "fixtures", "fixtures": [...] }`. Explicit fixtures have logical `x`/`y`, optional `label`, `kind` (`cannon` or `projector`), `ring`, and optional `row`/`col` on all entries. The layout can declare `id`, `name`, `topology`, and `perimeter` indices. Array order is the live fixture order. | Named objects can depict fixtures; Constructive 3D has no Wavegrid logical indices, topology, fixture kinds, or live layout handshake. Retain that metadata outside the Constructive 3D geometry. |
| `fixturePositions` | Optional world vectors in logical fixture order. Without explicit positions or frames, the viewer scales the 2D layout to a default footprint. | `position` or evaluated translations on named objects, joined to Wavegrid layout metadata. |
| `siteLayout` | Alternative to `fixturePositions`. Same measured schema as projects: optional reference bearing, frame footprints, bubble machines, generator and fence, cable ramp, tent, barricade, holiday tree and photo marker. Frames place fixtures by label; props become scene nodes. | No georeferencing or typed site props. Translate survey coordinates and frame-local offsets to transforms before emitting geometry. |
| `nodes` | Optional additional node tree: `name`, `position`, `rotation`, `scale`, `children`, and optional `mesh`. Shapes: `box` with `size`, `cone` with `radius`, `height`, `segments` (3–256), or `ring` with `innerRadius` and `outerRadius`. Mesh fields: `color`, optional `unlit` or `powerId` (lit meshes only). | `name`, `position`, axis-angle `rotate` in degrees or a `matrix`, and `scale`. Use `add cube`, `add ring`, or constructed/imported geometry for cones. Map evaluated child transforms; `diffuse` is a starting point for color, but materials do not map exactly. `emission` can approximate a glowing indicator, not the live Shelly `powerId` binding. |
| `camera` | Optional ordered list of `{ name, position, target }` views. Panes can select by exact name (first match) or zero-based index. The first view opens initially; omit the list for auto-framing. | `add camera`, `name`, `position`, `camera lookat`, and `view camera` to select the initial view. Wavegrid v1 does not expose Constructive 3D's camera up vector, FOV or clipping options. |
| `environment.groundColor` | Optional tint for the viewer's ground plane; day/dusk/night lighting and fog remain viewer controls. | A flat mesh with `diffuse` can depict the ground. Constructive 3D's background and explicit lights are separate concepts and aren't imported by Wavegrid v1. |

### Preview fixture aim

A named entry in an explicit `layout.fixtures` array can include
`"aim": { "mode": "terrain-clearance", "target": { "longitude": -122.4477, "latitude": 37.7544 } }`.
Use longitude/latitude in degrees or `{ "x": 0, "z": -6600 }` in scene metres.
`targetClearanceM` defaults to 152.4 m (500 ft) **above terrain at the target**,
not along the whole beam path. Parsed aim metadata is indexed by logical
fixture index in `fixtureAims`, separate from the logical layout.

This is simulation evidence only, never laser safety certification. Aim
metadata is not sent to the receiver and does not affect hardware output.

## Project bindings

A project can reference a scene with `config.scene`, for example
`"scene": "scenes/two-frames.scene.json"` in its `.wavegrid` file. The brain
loads it relative to that project's folder. Named nodes and frame IDs can
appear in `config.bindings.targets`; frames default to their matching logical
cannons by fixture label. Explicit project bindings override those defaults.
If the scene cannot be loaded, the brain warns and uses explicit bindings only.

## Constructive 3D source

Wavegrid meshes can set `doubleSided: true` to render both faces of a surface. Imported Constructive 3D rings set this automatically.

The [WebGL viewer](../webgl/README.md) loads `.c3d` files using [`@wavegrid/constructive-3d`](../constructive-3d/README.md). The adapter checks and expands Constructive 3D with the upstream `@constructive-3d/parser`, then converts the static scene into `ParsedSceneContent`, or `ParsedSceneFile` when companion metadata provides a fixture layout. The viewer runs conversion in a worker and stops it if it takes more than five seconds. Both formats are right-handed with Y up. The adapter treats one Constructive 3D unit as one metre and preserves the corner origin of cubes.

A companion named `<entry>.c3d.scene.json` supplies the scene name, logical fixture layout, and optional ground tint; it does not supply geometry. Select the companion and its entry together. Top-level empty objects named exactly like fixture labels can provide world positions. If any matches, all fixtures need markers.

Without a companion, the viewer opens the geometry with zero fixtures and displays a notice naming the expected file. If a scene needs Wavegrid metadata, add `# wavegrid: requires-companion` on its own line in the entry file. This is a Wavegrid convention; other Constructive 3D readers ignore the comment. A marked entry without its companion shows an error and leaves the current preview unchanged. When selecting multiple `.c3d` files, the companion identifies which one is the entry.

Supported geometry is empty objects and hierarchy (`parent CHILD PARENT`), cubes, and circular rings. The adapter accepts `use @constructive-3d/core` and maps position, translation, rotation, scale, opaque diffuse color, and named camera views with explicit look-at targets. Rings use Wavegrid's fixed 24-segment geometry. Materials, ground, and lighting follow the Wavegrid renderer; Constructive 3D background, clipping, field of view, and camera up commands are not imported. Unsupported commands (including typed geometry operators, matrices, asset loads, animation, channels, arbitrary meshes and lights) produce file-and-line errors instead of disappearing silently. Typed site props, survey coordinates, and live `powerId` bindings have no Constructive 3D equivalents.
