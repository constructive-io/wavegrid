# @wavegrid/scene

A `.scene.json` file describes a browser preview, not a running installation. It contains no routing, login, or device configuration. The [Civic Center example](../../examples/civic-center.scene.json) uses only the geometry and logical layout from the Five Frames project. Mount and bubble-machine placements are preview estimates, not survey data.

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

## Version 1 fields and Vim3D mapping

Wavegrid world vectors are `[x, y, z]` in metres, Y up; node rotations are local XYZ Euler radians. Colors are packed 24-bit sRGB integers. Project `.wavegrid` files still use their existing source and schema.

| Wavegrid scene field | Meaning | [Vim3D spec](https://github.com/pyramation/vim3d/blob/main/docs/SPEC.md) equivalent or gap |
|---|---|---|
| `wavegrid`, `version`, `name` | Required header: `"scene"`, `1`, and a non-empty preview title. | Vim3D has its own `vim3d 1` / `vim3d 2` header, not a Wavegrid version or preview title. |
| `layout` | Required: a known `{ "preset": "…" }` or an explicit `{ "kind": "fixtures", "fixtures": [...] }`. Explicit fixtures have logical `x`/`y`, optional `label`, `kind` (`cannon` or `projector`), `ring`, and optional `row`/`col` on all entries. The layout can declare `id`, `name`, `topology`, and `perimeter` indices. Array order is the live fixture order. | Named objects can depict fixtures; Vim3D has no Wavegrid logical indices, topology, fixture kinds, or live layout handshake. Retain that metadata outside the Vim3D geometry. |
| `fixturePositions` | Optional world vectors in logical fixture order. Without explicit positions or frames, the viewer scales the 2D layout to a default footprint. | `position` or evaluated translations on named objects, joined to Wavegrid layout metadata. |
| `siteLayout` | Alternative to `fixturePositions`. Same measured schema as projects: optional reference bearing, frame footprints, bubble machines, generator and fence, cable ramp, tent, barricade, holiday tree and photo marker. Frames place fixtures by label; props become scene nodes. | No georeferencing or typed site props. Translate survey coordinates and frame-local offsets to transforms before emitting geometry. |
| `nodes` | Optional additional node tree: `name`, `position`, `rotation`, `scale`, `children`, and optional `mesh`. Shapes: `box` with `size`, `cone` with `radius`, `height`, `segments` (3–256), or `ring` with `innerRadius` and `outerRadius`. Mesh fields: `color`, optional `unlit` or `powerId` (lit meshes only). | `name`, `position`, axis-angle `rotate` in degrees or a `matrix`, and `scale`. Use `add cube`, `add ring`, or constructed/imported geometry for cones. Map evaluated child transforms; `diffuse` is a starting point for color, but materials do not map exactly. `emission` can approximate a glowing indicator, not the live Shelly `powerId` binding. |
| `camera` | Optional ordered list of `{ name, position, target }` views. Panes can select by exact name (first match) or zero-based index. The first view opens initially; omit the list for auto-framing. | `add camera`, `name`, `position`, `camera lookat`, and `view camera` to select the initial view. Wavegrid v1 does not expose Vim3D's camera up vector, FOV or clipping options. |
| `environment.groundColor` | Optional tint for the viewer's ground plane; day/dusk/night lighting and fog remain viewer controls. | A flat mesh with `diffuse` can depict the ground. Vim3D's background and explicit lights are separate concepts and aren't imported by Wavegrid v1. |

## Project bindings

A project can reference a scene with `config.scene`, for example
`"scene": "scenes/civic-center.scene.json"` in its `.wavegrid` file. The brain
loads it relative to that project's folder. Named nodes and frame IDs can
appear in `config.bindings.targets`; frames default to their matching logical
cannons by fixture label. Explicit project bindings override those defaults.
If the scene cannot be loaded, the brain warns and uses explicit bindings only.

## Future Vim3D source

Register a `.vim3d` `SceneSource` in the [WebGL viewer](../webgl/README.md) beside its scene-file and project adapters. Use the upstream TypeScript parser to read and expand the file, then evaluate or translate the supported static geometry, materials, and cameras into the shared scene types for the viewer's `PreviewScene`. Parsing command tokens alone is not a scene evaluation. Both formats use right-handed Y-up coordinates, but Vim3D units are unspecified and its cube is corner-origin, not centered. Supply live fixture metadata explicitly rather than guessing it from object names. An initial adapter should report unsupported commands and asset references; timelines, channels, arbitrary meshes and lighting are outside the initial mapping.
