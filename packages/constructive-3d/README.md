# @wavegrid/constructive-3d

`resolveFixtureAim({ aim, origin, height, projectTarget, solver })` is a
preview-only adapter. Pass the emitter position and terrain sampler in the
same metric scene frame and vertical datum (Y up; −Z north for bearing).
Geographic targets require a `projectTarget` callback. With a height sampler,
Constructive 3D's `aimForClearance` reports modeled obstructions and missing coverage;
`corridorChecked` means the solver ran, not that the path was clear or coverage
was complete. The solver can be injected for testing. Without a sampler, the
adapter aims relative to flat ground (Y=0) and returns `corridorChecked: false`.
If a supplied sampler is missing the endpoint height, the result is `null`.
Neither result is an operating
recommendation or a hardware authorization.

`parseC3dScene(path, { readFile, metadata })` converts supported Constructive 3D static scene commands into renderer-independent `ParsedSceneContent` without fixtures. With metadata supplying the Wavegrid name, fixture layout, and optional ground tint, it returns a `ParsedSceneFile` instead. Provide a synchronous `readFile(path): Uint8Array | null` as required by `@constructive-3d/parser`; paths use the parser's UTF-8 byte-string representation. See the [scene format reference](../scene/README.md#constructive-3d-source) for supported constructs and fixture matching.

Conversion allows up to 2,048 instantiated scene nodes, including mesh nodes. Pass `maxInstantiatedNodes` to change the limit.
