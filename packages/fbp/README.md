# @wavegrid/fbp

`toStorageGraph({ project, scene?, cards? })` converts Wavegrid v1 `.wavegrid` and optional
`.scene.json` documents to the minimal [FBP storage graph](https://github.com/constructive-io/fbp/tree/main/packages/spec).
`fromStorageGraph(graph)` reads the Wavegrid sections back without evaluating the
graph. Other roots (for example Vim3D's `/obj`) are not part of the returned documents.
This does not change existing project or scene readers, open asset paths, or start outputs.

| Root | Stored data |
| --- | --- |
| `/rig` | Project metadata and settings, logical layout, light maps, device plan, and optional authored scene |
| `/out` | OSC, Shelly and lockout settings |
| `/show` | Authored Looks |
| `/plugins` | Relative plugin references and optional authored plugin cards |

When an explicit layout and unified routing are present, a root `layout` edge
connects the `/rig` output and `/out` input via FBP boundary nodes. Properties hold
configuration, not port wires. Nodes, props, edges and JSON object keys have stable
order. Authored array order (fixtures, views, geometry, and map entries) is preserved.
Authored cameras are scene content; the selected preview camera, selection and
playhead are not. The codec accepts authored documents, not project-export bundles,
the private settings store, or server restart snapshots.

## Stored assets and generated forms

Light maps are instances of one `wavegrid:light-map` definition. Pass cards as
`{ pluginId, pluginPath, tabId, card }` records from validated plugin manifests; the
`.wavegrid` document contains only plugin paths, and the codec does not read
manifest files. A card with an authored `id` uses type
`wavegrid-plugin-<pluginId>:<card.id>` in context `wavegrid`. Instances with
the same authored identity share one root definition and can have different
parameter values, but must have the same parameter schema. Field changes do not
rename the type. Instance order is preserved on decode.
Conflicting schemas throw by default. A read-only consumer can pass
`{ onCardConflict(type) { ... } }` as the second argument to keep the first
schema for that identity and skip later incompatible instances.

For older manifests without card IDs, omit `pluginId` from the record: the codec
uses a separate legacy type based on the plugin path, tab, title and control
keys. Older graphs with numbered or hashed card types or inline light maps
still load. Start/stop buttons round-trip as card metadata, not as form parameters.

`storageAssetForm(graph, instance)` returns the generated Blocks form document,
its JSON Schema and panel layout, and the instance values. The form is derived
from promoted parameters, not stored in place of the graph. Assets with no
promoted parameters, such as button-only cards, return no form. This package does
not render the form or change the existing plugin controls in the app.

Wavegrid writes FBP 2.1: structural nodes use `core:subnet`, `core:graphInput`,
`core:graphOutput` and `core:graphProp`, with one root definition table.
The reader migrates older Wavegrid sections and bare structural types in memory.
The project node's `propEncoding` property marks FBP 2.1 literal encoding.
Author data that would be interpreted as a `{ ref }` or `{ literal }` prop is
escaped on write and unwrapped once on read; unmarked graphs retain their
original raw values. The active light map remains a reference to its instance.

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

Vim3D 0.3.0 writes FBP 2.0 structural types and still reads older Vim3D
fragments with bare structural types.

`composeStorageGraphs(name, ...fragments)` takes FBP fragments with a named
context and distinct roots, and `selectStorageGraph(graph, context)` extracts
the roots, definitions and internal links for a context. Root `context` tags
identify the owning fragment. This composes storage; it does not create or
execute dataflow between product contexts.

Tests validate standalone and combined graphs
against the Draft 7 schema published at `@fbp/spec/graph.schema.json` in
`@fbp/spec@2.1.0`.
