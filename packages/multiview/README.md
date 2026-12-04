# Multi-view

Describe a shared canvas as a list of panes. Each pane has a unique `id`, a
`cameraRef` resolved by the host, and a normalized top-left `rect` (`x`, `y`,
`width`, `height`). The first pane is primary; later panes draw on top if they
overlap.

`pixelPanes` resolves the layout at the canvas's CSS size. `renderPanes` converts
those coordinates to WebGL viewport/scissor rectangles and calls the host's
renderer once per pane. The host supplies cameras and may run post-processing
only for the primary pane. `pickPane` uses the same CSS coordinates to return
the topmost pane and normalized device coordinates for a camera raycast.
