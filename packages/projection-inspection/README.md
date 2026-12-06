# Wave Grid projection inspection

Simulation / scene evidence only. Not laser safety certification. This package
does not change authored fixture directions or control hardware.

Use `evaluateFixtureBeams(compiledScene, frame, isFixture)` to read Vim3D's
world-space beam snapshots, excluding decorative beams and beams with no
positive finite length. If your host
loads a separate copy of Vim3D, pass its own `evaluateFrame` as the fourth
argument so the same instance compiles and evaluates the scene. Pass each beam
to `inspectProjection(beam, rules, inspectBeam)`; rules apply a margin to a
layer across the full finite beam or a specified distance window. The result
is JSON-serializable; `findingsGeoJson(reports, origin)` emits localized
findings in WGS84 and `issueMarkerCommands(reports)` supplies a Vim3D overlay.

`InspectBeam` is an injected scene query. It reports object IDs, scene-space
points and along-beam distances for intersections (including a hit at the
endpoint), sampled minimum clearance, and coverage with missing data ranges per layer. Rules for
absent layers yield incomplete coverage, not a clear result. Positive margins
also require a minimum-clearance sample. Building, aircraft and airspace
results require a query with those modeled layers; no live data is loaded.

`createVim3dQuery(inspectBeam, field, options)` adapts the upstream Vim3D
`inspectBeam` signature once available. It translates scoped results back to
full-beam distances, and accepts explicitly supplied building footprints
for sampled intersection evidence. Vim3D reports a combined minimum rather
than a building-only minimum, so a positive building margin still reports
incomplete coverage.

`createHeightfieldQuery(field, objectId)` is a terrain-only adapter. It samples
Vim3D heightfield triangles along center and four envelope traces, and
reports vertical clearance in scene metres and the entry point of each
distinct sampled terrain contact. Contact distances are merged across
overlapping rule windows when the query provides the interval end.
Coverage describes those traces
only, not a continuous cone or anything outside the heightfield. The envelope
uses a radius in metres and a divergence half-angle in degrees (`beam width`
is diameter; `beam spread` is half-angle). A partial result can still contain
an issue; an issue does not imply all of the remaining path was evaluated.
