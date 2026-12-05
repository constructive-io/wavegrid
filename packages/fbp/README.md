# @wavegrid/fbp

`toStorageGraph({ project, scene? })` converts Wavegrid v1 `.wavegrid` and optional
`.scene.json` documents to the minimal [FBP storage graph](https://github.com/constructive-io/fbp/tree/main/packages/spec).
`fromStorageGraph(graph)` reads the Wavegrid sections back without evaluating the
graph. Other roots (for example Vim3D's `/obj`) are not part of the returned documents.
This does not change existing project or scene readers, open asset paths, or start outputs.

| Root | Stored data |
| --- | --- |
| `/rig` | Project metadata and settings, logical layout, light maps, device plan, and optional authored scene |
| `/out` | OSC, Shelly and lockout settings |
| `/show` | Authored Looks |
| `/plugins` | Relative plugin references |

When an explicit layout and unified routing are present, a root `layout` edge
connects the `/rig` output and `/out` input via FBP boundary nodes. Properties hold
configuration, not port wires. Nodes, props, edges and JSON object keys have stable
order. Authored array order (fixtures, views, geometry, and map entries) is preserved.
Authored cameras are scene content; the selected preview camera, selection and
playhead are not. The codec accepts authored documents, not project-export bundles,
the private settings store, or server restart snapshots.

Tests use the unmodified MIT-licensed upstream [Draft 7 schema at 88e2ba3](https://github.com/constructive-io/fbp/blob/88e2ba3/packages/spec/graph.schema.json)
because the published `@fbp/spec@1.3.0` tarball does not ship it.
