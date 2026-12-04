# @wavegrid/tablet-controller

Shared, headless Paint controls for the Wavegrid UI and the in-scene tablet.
The package owns brush defaults, color updates, local tablet actions and the
`cannon` and `target` message builders. It does not read a DOM, open a socket
or authenticate. Consumers send messages over their existing authenticated
connection and render colors from the brain's state feed.
