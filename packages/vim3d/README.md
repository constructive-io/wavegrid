# @wavegrid/vim3d

`parseVim3dScene(path, { readFile, metadata })` converts the supported Vim3D static scene commands into a renderer-independent `ParsedSceneFile`. Provide a synchronous `readFile(path): Uint8Array | null` as required by `@vim3d/parser`; paths use the parser's UTF-8 byte-string representation. Optional metadata supplies the Wavegrid name, layout, and ground tint. See the [scene format reference](../scene/README.md#vim3d-source) for supported constructs and fixture matching.

Conversion allows up to 2,048 instantiated scene nodes, including mesh nodes and each occurrence of a shared child. Pass `maxInstantiatedNodes` to change the limit.
