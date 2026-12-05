# @wavegrid/server

<p align="center" width="100%">
  <img height="250" src="https://raw.githubusercontent.com/constructive-io/constructive/refs/heads/main/assets/outline-logo.svg" />
</p>

<p align="center" width="100%">
  <a href="https://github.com/constructive-io/wavegrid/actions/workflows/ci.yml">
    <img height="20" src="https://github.com/constructive-io/wavegrid/actions/workflows/ci.yml/badge.svg" />
  </a>
</p>

7×7 RGB grid state engine for the Wavegrid project. Renders 49 virtual laser cannons with smooth interpolated transitions (low-pass filtered) — no abrupt color or brightness changes.

## Usage

```sh
# Start the dev server
pnpm dev

# Run tests
pnpm test

# Build
pnpm build
```

## Architecture

- **`grid.ts`** — Core state engine with exponential interpolation (lerp). Each tick smoothly converges current values toward targets.
- **`scenes.ts`** — Predefined color/brightness patterns (civic blue, pride, gold, sunset, etc.)
- **`server.ts`** — HTTP + WebSocket server. Ticks at 60fps, broadcasts only when state changes.
- **`ui.ts`** — Embedded HTML/CSS/JS client with touch-friendly grid controls.

## Receiver authentication

Set `WG_BRAIN_AUTH=required` and provision the dedicated secret on the brain
and receiver to make the brain prove its identity during the WebSocket
upgrade. The server still authorizes the receiver with its existing receiver
key. See the [receiver deployment instructions](../receiver/README.md#authenticate-a-remote-brain)
for TLS and secret configuration.

## Smooth Transitions

All state changes go through a low-pass filter. When you change a scene or adjust a slider, the grid **flows** to the new state over ~1.5 seconds rather than jumping instantly. This ensures the physical laser array will never produce jarring transitions.
