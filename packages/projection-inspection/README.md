# Wave Grid projection inspection

Simulation / scene evidence only. Not laser safety certification. This package
does not change authored fixture directions or control hardware.

Use `evaluateFixtureBeams(compiledScene, frame, isFixture)` to read Constructive 3D's
world-space beam snapshots, excluding decorative beams and beams with no
positive finite length. If your host
loads a separate copy of Constructive 3D, pass its own `evaluateFrame` as the fourth
argument so the same instance compiles and evaluates the scene. Pass each beam
to `inspectProjection(beam, rules, inspectBeam)`; rules apply a margin to a
layer across the full finite beam or a specified distance window. The result
is JSON-serializable; `findingsGeoJson(reports, origin)` emits localized
findings in WGS84 and `issueMarkerCommands(reports)` supplies a Constructive 3D overlay.

`InspectBeam` is an injected scene query. It reports object IDs, scene-space
points and along-beam distances for intersections (including a hit at the
endpoint), sampled minimum clearance, and coverage with missing data ranges per layer. Rules for
absent layers yield incomplete coverage, not a clear result. Positive margins
also require a minimum-clearance sample. Building, aircraft and airspace
results require a query with those modeled layers; no live data is loaded.

`createC3dQuery(field, options)` calls Constructive 3D's published `inspectBeam`.
It translates scoped results back to
full-beam distances, and accepts explicitly supplied building footprints
for sampled intersection evidence. Constructive 3D reports a combined minimum rather
than a building-only minimum, so a positive building margin still reports
incomplete coverage. The optional `stepM` sets Constructive 3D's sampling step
(10 m by default). Terrain contact locations are sampled beam stations;
overlapping sampled contact intervals are combined across rule windows.
Coverage describes the sampled stations, not a continuous cone. The envelope
uses a radius in metres and a divergence half-angle in degrees (`beam width`
is diameter; `beam spread` is half-angle). A partial result can still contain
an issue; an issue does not imply all of the remaining path was evaluated.
