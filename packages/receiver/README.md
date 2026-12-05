# wavegrid

<p align="center" width="100%">
  <img height="250" src="https://raw.githubusercontent.com/constructive-io/constructive/refs/heads/main/assets/outline-logo.svg" />
</p>

<p align="center" width="100%">
  <a href="https://github.com/constructive-io/wavegrid/actions/workflows/ci.yml">
    <img height="20" src="https://github.com/constructive-io/wavegrid/actions/workflows/ci.yml/badge.svg" />
  </a>
</p>

The **brain** of the Wavegrid installation. Sits between the control layer (Canvas/Server) and the physical hardware (BEYOND/OSC via `@wavegrid/osc`).

## Design Principles

1. **Never jolt** — runs its own independent low-pass filter on all incoming state
2. **Always alive** — on signal loss, gracefully falls back to ambient 3D sine wave animations
3. **Pluggable** — input and output are adapters; swap them for any protocol or hardware
4. **Lean** — no hardware dependencies in the core; OSC lives in `@wavegrid/osc`

## Architecture

```
Canvas ──ws──▶ Server ──ws──▶ Receiver ──adapter──▶ Hardware
                                    │
                              own LP filter
                              sine fallback
                              shard support
```

## Usage

```sh
pnpm dev:receiver
# Connects to server at ws://localhost:3000
# Outputs state to console (or hardware when configured)
```

### With OSC hardware (requires `@wavegrid/osc`)

```sh
ROUTING_CONFIG=./routing.json pnpm dev:receiver
BEYOND_HOST=192.168.50.10 pnpm dev:receiver
```

### Programmatic

```typescript
import { Receiver, WebSocketInput, ConsoleOutput } from '@wavegrid/receiver';

const receiver = new Receiver({
  input: new WebSocketInput({ url: 'ws://localhost:3000' }),
  output: new ConsoleOutput(),
  numCannons: 49,
  gridColumns: 7
});
receiver.start();
```

## Configuration

| Env | Default | Description |
|-----|---------|-------------|
| `SIMULATOR_URL` | `ws://localhost:3000` | Upstream WebSocket |
| `WG_BRAIN_AUTH` | `off` | Set to `required` on the receiver and brain to authenticate the brain before accepting any upstream messages |
| `WG_BRAIN_AUTH_SECRET` / `WG_BRAIN_AUTH_SECRET_FILE` | — | Set exactly one in required mode. Both machines must use the same brain authentication secret |
| `WG_BRAIN_CA_FILE` | — | Optional PEM CA file on the receiver for a private TLS deployment; hostname verification still applies |
| `RECEIVER_ALPHA` | `0.06` | Low-pass filter smoothing (lower = smoother) |
| `FALLBACK_DELAY` | `3000` | ms before switching to sine fallback |
| `WS_OUTPUT_PORT` | — | Optional WebSocket relay output port |
| `SHARD_START` | — | First cannon index (inclusive) |
| `SHARD_END` | — | Last cannon index (inclusive) |
| `ROUTING_CONFIG` | — | Path to JSON routing config (enables OSC) |
| `BEYOND_HOST` | — | Quick single-target BEYOND OSC host |
| `BEYOND_PORT` | `8000` | BEYOND OSC port |
| `DEBUG_OSC` | — | Set to `1` to log all OSC messages |
| `FB4_HOST` | — | Quick single-target FB4 OSC host |
| `FB4_PORT` | `8000` | FB4 OSC port |

### Authenticate a remote brain

1. Put the brain behind a trusted HTTPS reverse proxy with WebSocket upgrades
   enabled. Configure the proxy's TLS certificate/key there, and bind the brain
   to loopback (or otherwise keep its plain HTTP backend off the LAN). The proxy
   must forward the WebSocket upgrade request and response headers unmodified.
2. Set `WG_BRAIN_AUTH=required` and provision the same dedicated, random secret
   on the brain and each receiver that trusts it. For example, generate the
   secret with `openssl rand -hex 32` and deliver it through a secret manager or
   protected local files referenced by `WG_BRAIN_AUTH_SECRET_FILE`. Do not
   reuse `WG_RECEIVER_KEY` or put the secret in source, FBP graphs, or
   `.wavegrid` projects.
3. Point the receiver at the certificate's hostname using
   `wavegrid receiver --server wss://brain.example.net` (or set `SIMULATOR_URL`
   when starting the receiver directly). Use an explicit URL for this setup;
   LAN discovery still advertises the brain's HTTP listener.

An opted-in receiver rejects plain `ws://` and refuses missing or invalid
proofs before dispatching any state, hardware or extension messages. A failed
handshake is treated like a disconnected upstream, so reconnection and local
fallback behavior are unchanged. The existing receiver key still authenticates
the receiver to the brain; the new proof authenticates the brain in the other
direction. Receivers not opted in continue to work as before.

## Built-in Adapters

| Adapter | Direction | Purpose |
|---------|-----------|---------|
| `WebSocketInput` | Input | Connects to upstream server |
| `ConsoleOutput` | Output | Logs frames to console (dev/debug) |
| `CallbackOutput` | Output | Calls your function each tick |
| `MultiOutput` | Output | Fans out to N adapters at once |
| `WebSocketOutput` | Output | Broadcasts to downstream WS clients |
