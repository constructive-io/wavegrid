# @wavegrid/shelly-ui

React controls for [WaveGrid Shelly plugs](../shelly). The package exports
`PowerTab` for embedding and `powerTab` for WaveGrid's tab registry. Register
the descriptor only when the server reports `shellyEnabled`. Feed the tab
status from `parseShellyStatus` and pass the operator socket's send function.

Tailwind hosts should include this package’s `esm` output as a Tailwind
source so the controls’ utility classes are generated.
