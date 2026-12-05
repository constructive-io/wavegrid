# @wavegrid/blocks-scene

Adds a client-side `SceneViewport` leaf to a Constructive Blocks document.
The host parses or composes scenes and decides which previews to expose;
the document selects a preview by ID, not by URL or filesystem path.

```tsx
import { composeSceneRegistry } from '@wavegrid/blocks-scene';
import { DocumentRenderer } from 'blocks-renderer';

const registry = composeSceneRegistry({
  resolveScene: id => previews.get(id)
}, appRegistry);

<DocumentRenderer document={document} registry={registry} scope={{ selectedScene: 'installation' }} />;
```

Example document node:

```json
{
  "type": "SceneViewport",
  "key": "preview",
  "props": { "height": 480, "ariaLabel": "Installation preview" },
  "bindings": { "sceneId": "{{ selectedScene }}" },
  "children": []
}
```

`sceneId` is a required non-empty string. `height` defaults to 480 CSS pixels
and must be positive and finite. `ariaLabel` defaults to `3D scene`. The
viewport uses one camera pane. Return the same `PreviewScene` object from
`resolveScene` until its content changes; a new object updates the mounted
viewer. Removing the block or making its scene unavailable disposes the viewer.
