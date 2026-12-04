# Fixture bindings

Give a scene object a unique name and bind that name to a logical cannon or group
in the Wavegrid project's `config.bindings`. Use fixture indices from the resolved
`config.layout`, not UI cell positions, physical output numbers, or display labels.

```ts
import { bindingLayoutKey } from '@wavegrid/fixture-bindings';
import { resolveLayout } from '@wavegrid/layout';

config.bindings = {
  layout: bindingLayoutKey(resolveLayout(config.layout)),
  targets: [
    { ref: 'tower-east', fixtures: [12, 13, 14] },
    { ref: 'entrance', fixtures: 0 }
  ]
};
```

Regenerate the layout key and review the indices after changing the layout. Project
files with stale bindings are rejected on import. If the brain starts against
a different resolved layout, it disables the bindings instead of guessing.
Restart the brain after changing bindings.

Authenticated controllers receive a `target_catalog` containing their available
`refs`. Use `targetMessage(ref, { h, s, b })` to make a write (hue 0–360, saturation
and brightness 0–100). Operators use normal Paint takeover semantics. A scoped
Station can only address groups wholly inside its fixture set, and its writes go
through the existing Station paint layer. Unknown refs and invalid colors are
ignored. A named scene light with no binding does not control the installation.
