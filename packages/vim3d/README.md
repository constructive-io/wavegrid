# @wavegrid/vim3d

`resolveFixtureAim({ aim, origin, height, projectTarget, solver })` is a
preview-only adapter. Pass the emitter position and terrain sampler in the
same metric scene frame and vertical datum (Y up; −Z north for bearing).
Geographic targets require a `projectTarget` callback. Inject a Vim3D
`AimForClearance` solver to obtain corridor diagnostics; `corridorChecked`
means the solver ran, not that the path was clear or coverage was complete.
Without a solver, the adapter only samples the target and aims at that height
plus the requested offset. It returns `corridorChecked: false`, or `null`
if the endpoint height is unavailable. Neither result is an operating
recommendation or a hardware authorization.

`parseVim3dScene(path, { readFile, metadata })` converts supported Vim3D static scene commands into renderer-independent `ParsedSceneContent` without fixtures. With metadata supplying the Wavegrid name, fixture layout, and optional ground tint, it returns a `ParsedSceneFile` instead. Provide a synchronous `readFile(path): Uint8Array | null` as required by `@vim3d/parser`; paths use the parser's UTF-8 byte-string representation. See the [scene format reference](../scene/README.md#vim3d-source) for supported constructs and fixture matching.

Conversion allows up to 2,048 instantiated scene nodes, including mesh nodes and each occurrence of a shared child. Pass `maxInstantiatedNodes` to change the limit.
