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

## Combine with Vim3D

```ts
import {
  fromCombinedStorageGraph, hashStorageGraph, serializeStorageGraph, toCombinedStorageGraph
} from '@wavegrid/fbp';

const graph = toCombinedStorageGraph({ project, scene, vim3d: compiledScene });
const json = serializeStorageGraph(graph);
const hash = await hashStorageGraph(graph);
const restored = fromCombinedStorageGraph(JSON.parse(json));
```

Pass a scene created by Vim3D core's `compileScene` or `fromStorageGraph`.
The combined graph includes the Wavegrid roots, Vim3D's `/@scene` settings node,
and `/obj`, `/ch`, `/geo`, and `/audio` even when empty. Used Vim3D extension
contexts are included too. Supply the same host extension definitions
through `fromCombinedStorageGraph(graph, { contexts })` if the scene uses them.
An extension whose root name is already used by Wavegrid is stored with a
`vim3d:` prefix and restored under its original Vim3D path.
Vim3D's transient view state is not stored. The hash is a SHA-256 digest of
the canonical JSON (requires Web Crypto); changing declaration order does not
change it, but changing authored content does.

`composeStorageGraphs(name, ...fragments)` takes FBP fragments with a named
context and distinct roots, and `selectStorageGraph(graph, context)` extracts
the roots, definitions and internal links for a context. Root `context` tags
identify the owning fragment. This composes storage; it does not create or
execute dataflow between product contexts.

Tests validate both standalone and combined graphs against the Draft 7 schema
published at `@fbp/spec/graph.schema.json` in `@fbp/spec@1.3.1`.
