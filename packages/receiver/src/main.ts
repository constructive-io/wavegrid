/**
 * Receiver entry point.
 *
 * Configure input and output adapters via environment variables:
 *
 *   SIMULATOR_URL      WebSocket upstream (default ws://localhost:3000)
 *   WG_RECEIVER_KEY    Auth key for server connection (must match server's WG_RECEIVER_KEY)
 *   RECEIVER_ALPHA     LP filter alpha (default 0.06)
 *   FALLBACK_DELAY     Ms before sine fallback (default 3000)
 *   WS_OUTPUT_PORT     Optional WebSocket relay port
 *   SHARD_START/END    Optional cannon index range
 *   ROUTING_CONFIG     Path to a JSON routing config file (enables OSC output)
 *   BEYOND_HOST/PORT   Quick single-target BEYOND OSC (alternative to routing file)
 *   BEYOND_GRID_ORDER  Grid-to-projector mapping: "row" (default) or "column"
 *   FB4_HOST/PORT      Quick single-target FB4 OSC (alternative to routing file)
 */

import { liveAircraftPolicyId, validateAircraftLockout } from '@wavegrid/aircraft-lockout';
import { createJetstreamReceiverHandler, directJetstreamExecutor, parseJetstreamConfig } from '@wavegrid/jetstream';
import { DEFAULT_BEYOND_PORT, loadWavegridConfig, type ResolvedConfig } from '@wavegrid/layout';
import { AIRCRAFT_PUBLIC_KEY_FILE, loadPermitVerifier, permitKeyFiles } from '@wavegrid/lockout-permits';
import { BeyondOscOutput, createRoutedOutput, FB4OscOutput } from '@wavegrid/osc';
import { loadBrainAuthenticator } from '@wavegrid/receiver-auth';
import { openStore } from '@wavegrid/settings';
import { createShellyReceiverHandler, directShellyExecutor, parseShellyConfig } from '@wavegrid/shelly';
import * as fs from 'fs';
import * as os from 'os';
import { resolve } from 'path';

import { ConsoleOutput, MultiOutput, OutputAdapter, WebSocketInput, WebSocketOutput } from './adapters';
import { startDebugUI } from './debug-ui';
import { Receiver, ShardConfig } from './receiver';
import { upstreamUrl } from './upstream';

export interface ReceiverHandle {
  receiver: Receiver;
  stop: () => Promise<void>;
  /**
   * What this receiver is actually driving, e.g. `['Console', 'BEYOND OSC →
   * 127.0.0.1:8000 (row-major, rgb)']`. Surfaced so an embedding app can tell
   * an operator that the show is console-only instead of leaving them to guess
   * from dark lasers.
   */
  outputs: string[];
}

const RECEIVER_VERSION = '0.4.1';
const LOG_FILE = process.env.RECEIVER_LOG || resolve(process.cwd(), 'wavegrid-receiver.log');

/**
 * Resolve the light-map file the receiver reads. Prefer an explicit
 * `LIGHT_MAP_CONFIG` override, else the per-project state dir (`WG_STATE_DIR`,
 * set by the CLI/desktop), else a local `.state` dir. Never a repo-relative
 * path — the same rule the server + `/api/light-map` + desktop debugger use, so
 * a correction written by the debugger is exactly what the brain loads.
 */
export function resolveLightMapFile(env: NodeJS.ProcessEnv = process.env, cwd = process.cwd()): string {
  if (env.LIGHT_MAP_CONFIG) return env.LIGHT_MAP_CONFIG;
  const stateDir = env.WG_STATE_DIR || resolve(cwd, '.state');
  return resolve(stateDir, 'light-map.json');
}

/**
 * Resolve a routing-config path for a global install: absolute paths as-is,
 * relative paths against cwd — never a monorepo-relative `../../`.
 */
export function resolveRoutingConfigFile(routingConfig: string, cwd = process.cwd()): string {
  return resolve(cwd, routingConfig);
}

function logToFile(level: string, msg: string) {
  const ts = new Date().toISOString();
  const line = `[${ts}] ${level}: ${msg}\n`;
  try { fs.appendFileSync(LOG_FILE, line); } catch { /* best effort */ }
}

/**
 * Start the wavegrid receiver. Accepts an already-resolved config (so an
 * embedding process like the CLI can pass the layout it resolved) and
 * otherwise loads it from cwd/env. Returns a handle with a stop() for
 * clean in-process shutdown.
 */
export function startReceiver(resolved: ResolvedConfig = loadWavegridConfig(), opts: { project?: string } = {}): ReceiverHandle {
  const RAW_SIMULATOR_URL = process.env.SIMULATOR_URL || 'ws://localhost:3000';
  const RECEIVER_KEY = process.env.WG_RECEIVER_KEY || '';
  const SIMULATOR_URL = upstreamUrl(RAW_SIMULATOR_URL, RECEIVER_KEY);
  const upstream = new URL(SIMULATOR_URL);
  const upstreamLabel = upstream.origin + upstream.pathname;
  const ALPHA = parseFloat(process.env.RECEIVER_ALPHA || '0.06');
  const FALLBACK_DELAY = parseInt(process.env.FALLBACK_DELAY || '3000', 10);
  const WS_OUTPUT_PORT = process.env.WS_OUTPUT_PORT ? parseInt(process.env.WS_OUTPUT_PORT, 10) : undefined;

  // Resolve the layout from config/env — the single source of geometry.
  const layout = resolved.layout;
  const RUN_MODE = resolved.runMode;
  const NUM_CANNONS = layout.count;
  const GRID_COLUMNS = layout.cols;
  const LIGHT_MAP_FILE = resolveLightMapFile();

  // Sharding is a distributed-mode concern only. In simple mode (one laptop)
  // the receiver always drives every fixture — no shard ranges required.
  let shard: ShardConfig | undefined;
  if (RUN_MODE === 'distributed' && process.env.SHARD_START !== undefined && process.env.SHARD_END !== undefined) {
    shard = {
      start: parseInt(process.env.SHARD_START, 10),
      end: parseInt(process.env.SHARD_END, 10)
    };
  }

  // ─── Input adapter ───
  const caFile = process.env.WG_BRAIN_CA_FILE;
  const input = new WebSocketInput({
    url: SIMULATOR_URL,
    brainAuthenticator: loadBrainAuthenticator(),
    ca: caFile ? fs.readFileSync(caFile) : undefined
  });

  // ─── Output adapter(s) ───
  const outputs: OutputAdapter[] = [new ConsoleOutput()];
  const outputLabels: string[] = ['Console'];
  const savedPhysicalMap = loadPhysicalLightMap(NUM_CANNONS);

  // ─── OSC output adapters (from @wavegrid/osc) ───
  if (process.env.ROUTING_CONFIG) {
    const configPath = resolveRoutingConfigFile(process.env.ROUTING_CONFIG);
    const raw = fs.readFileSync(configPath, 'utf8');
    const routingConfig = savedPhysicalMap
      ? applyPhysicalMapToRoutingConfig(JSON.parse(raw), savedPhysicalMap)
      : JSON.parse(raw);
    const routed = createRoutedOutput(routingConfig);
    routed.connect();
    outputs.push(routed);
    outputLabels.push(`Routed OSC → [${routed.targetNames.join(', ')}]${savedPhysicalMap ? ' (light-map)' : ''}`);
  }

  if (process.env.BEYOND_HOST) {
    const host = process.env.BEYOND_HOST;
    const port = parseInt(process.env.BEYOND_PORT || String(DEFAULT_BEYOND_PORT), 10);
    const gridOrder = (process.env.BEYOND_GRID_ORDER || 'row').toLowerCase();
    const projectorMap: Record<number, number> = {};
    // Column-major reordering is only meaningful for grid layouts.
    const canColumnOrder = gridOrder === 'column' && GRID_COLUMNS > 0;
    const rows = GRID_COLUMNS > 0 ? Math.ceil(NUM_CANNONS / GRID_COLUMNS) : 0;
    for (let i = 0; i < NUM_CANNONS; i++) {
      if (savedPhysicalMap) {
        projectorMap[i] = savedPhysicalMap[i];
      } else if (canColumnOrder) {
        const r = Math.floor(i / GRID_COLUMNS);
        const c = i % GRID_COLUMNS;
        projectorMap[i] = c * rows + r;
      } else {
        projectorMap[i] = i;
      }
    }
    const outputCount = shard ? layout.fixtures.slice(shard.start, shard.end + 1).length : NUM_CANNONS;
    const beyond = new BeyondOscOutput({
      host,
      port,
      projectorMap,
      directCalibrationZoneCount: canColumnOrder && !savedPhysicalMap ? outputCount : undefined
    });
    beyond.connect();
    outputs.push(beyond);
    outputLabels.push(`BEYOND OSC → ${host}:${port} (${savedPhysicalMap ? 'light-map' : `${gridOrder}-major`}, rgb)`);
  }

  if (process.env.FB4_HOST) {
    const host = process.env.FB4_HOST;
    const port = parseInt(process.env.FB4_PORT || '8000', 10);
    console.warn('  ⚠ FB4_HOST set but no serial map — use ROUTING_CONFIG for per-cannon FB4 mapping');
    const fb4 = new FB4OscOutput({ host, port, serialMap: {} });
    fb4.connect();
    outputs.push(fb4);
    outputLabels.push(`FB4 OSC → ${host}:${port}`);
  }

  if (!process.env.BEYOND_HOST && !process.env.FB4_HOST && !process.env.ROUTING_CONFIG) {
    console.warn('  ⚠ No OSC target configured (set BEYOND_HOST, FB4_HOST, or ROUTING_CONFIG to enable)');
  }

  let wsOutput: WebSocketOutput | null = null;
  if (WS_OUTPUT_PORT) {
    wsOutput = new WebSocketOutput({ port: WS_OUTPUT_PORT });
    wsOutput.listen();
    outputs.push(wsOutput);
    outputLabels.push(`WebSocket :${WS_OUTPUT_PORT}`);
  }

  const output = outputs.length === 1 ? outputs[0] : new MultiOutput(outputs);

  // ─── Receiver ───
  const aircraftPolicy = liveAircraftPolicyId(resolved.config.aircraftLockout);
  let verifyAircraftPermit;
  if (aircraftPolicy) {
    try {
      // A brain on this machine leaves its public key beside the shared state.
      verifyAircraftPermit = loadPermitVerifier(process.env[AIRCRAFT_PUBLIC_KEY_FILE] ??
        (process.env.WG_STATE_DIR ? permitKeyFiles(process.env.WG_STATE_DIR).publicKey : ''));
    } catch {
      console.warn(`  ⚠ Aircraft permits unavailable: configure the brain's Ed25519 public key via ${AIRCRAFT_PUBLIC_KEY_FILE}`);
    }
  }
  const receiver = new Receiver({
    input,
    output,
    alpha: ALPHA,
    fallbackDelay: FALLBACK_DELAY,
    shard,
    aircraftPolicy,
    resumeRampMs: aircraftPolicy ? validateAircraftLockout(resolved.config.aircraftLockout).resumeRampMs : undefined,
    verifyAircraftPermit,
    layout
  });

  console.log('');
  console.log('  ╭──────────────────────────────────────╮');
  console.log('  │   Wavegrid · Receiver                 │');
  console.log('  │   the brain                           │');
  console.log('  ╰──────────────────────────────────────╯');
  console.log('');
  console.log(`  → Input:  WebSocket @ ${upstreamLabel}`);
  console.log(`  → Output: ${outputLabels.join(' + ')}`);
  console.log(`  → Alpha: ${ALPHA}  Fallback delay: ${FALLBACK_DELAY}ms`);
  console.log(`  → Layout: ${layout.name} (${layout.topology}, ${NUM_CANNONS} cannons) · ${RUN_MODE} mode`);
  console.log(`  → Shard: ${shard ? `cannons ${shard.start}–${shard.end} (${shard.end - shard.start + 1} of ${NUM_CANNONS})` : `all cannons (no shard)`}`);
  if (process.env.DEBUG_OSC) console.log('  → DEBUG_OSC: enabled (logging all OSC messages)');
  console.log('');

  // Announce ourselves to the server on every (re)connect so `wavegrid doctor`
  // can enumerate laptops and check shard coverage across the installation.
  // Machine-local device identity (provided by the CLI from the store, which
  // owns ~/.wavegrid/config/device.json). Lets the server enumerate laptops by
  // a stable id + friendly name rather than just hostname/pid.
  const DEVICE_ID = process.env.WG_DEVICE_ID || undefined;
  const DEVICE_NAME = process.env.WG_DEVICE_NAME || os.hostname();
  let handleShelly: ReturnType<typeof createShellyReceiverHandler> | undefined;
  try {
    const shelly = parseShellyConfig(resolved.config.shelly);
    if (shelly.via === 'receiver' && DEVICE_ID === shelly.receiverId && shelly.plugs.some(plug => plug.enabled)) {
      const store = openStore();
      const project = opts.project ?? process.env.WAVEGRID_PROJECT ?? store.getActiveProject();
      handleShelly = createShellyReceiverHandler(directShellyExecutor(shelly.plugs, {
        readPassword: id => project ? store.getShellyPassword(project, id) : undefined
      }), message => input.send(message));
      input.on('shelly_execute', handleShelly);
    }
  } catch {
    console.warn('  ⚠ Shelly control disabled on this receiver: invalid configuration or unavailable settings store');
  }
  let handleJetstream: ReturnType<typeof createJetstreamReceiverHandler> | undefined;
  try {
    const jetstream = parseJetstreamConfig(resolved.config.jetstream);
    if (jetstream.via === 'receiver' && DEVICE_ID === jetstream.receiverId && jetstream.plugs.some(plug => plug.enabled)) {
      const store = openStore();
      const project = opts.project ?? process.env.WAVEGRID_PROJECT ?? store.getActiveProject();
      handleJetstream = createJetstreamReceiverHandler(directJetstreamExecutor(jetstream.plugs,
        id => project ? store.getJetstreamLocalKey(project, id) : undefined), message => input.send(message));
      input.on('jetstream_execute', handleJetstream);
    }
  } catch {
    console.warn('  ⚠ Jetstream control disabled on this receiver: invalid configuration or unavailable settings store');
  }

  const sendHello = () => {
    input.send({
      type: 'hello',
      role: 'receiver',
      host: os.hostname(),
      pid: process.pid,
      version: RECEIVER_VERSION,
      layout: { id: layout.id, count: NUM_CANNONS },
      mode: RUN_MODE === 'distributed' ? 'distributed' : 'simple',
      shard: shard ? { start: shard.start, end: shard.end } : null,
      deviceId: DEVICE_ID,
      deviceName: DEVICE_NAME
    });
  };
  input.on('connected', sendHello);

  receiver.start();

  // ─── Debug UI (optional) ───
  const DEBUG_UI_PORT = process.env.DEBUG_UI_PORT ? parseInt(process.env.DEBUG_UI_PORT, 10) : undefined;
  if (DEBUG_UI_PORT) {
    startDebugUI({
      port: DEBUG_UI_PORT,
      // Rings have no columns — render them as a single row in the debug view.
      gridColumns: GRID_COLUMNS > 0 ? GRID_COLUMNS : NUM_CANNONS,
      getGrid: () => receiver.rawGrid
    });
  }

  logToFile('INFO', `Receiver started — ${upstreamLabel}, ${NUM_CANNONS} cannons (${GRID_COLUMNS} cols)`);
  console.log(`  → Log file: ${LOG_FILE}`);

  const stop = () => {
    if (handleShelly) input.off('shelly_execute', handleShelly);
    if (handleJetstream) input.off('jetstream_execute', handleJetstream);
    return receiver.stop();
  };
  return { receiver, stop, outputs: outputLabels };

  function loadPhysicalLightMap(numCannons: number): number[] | null {
    if (!fs.existsSync(LIGHT_MAP_FILE)) return null;

    try {
      const raw = fs.readFileSync(LIGHT_MAP_FILE, 'utf8');
      const config = JSON.parse(raw);
      if (!Array.isArray(config.physicalLights)) return null;

      const fallback = Array.from({ length: numCannons }, (_, index) => index);
      const used = new Set<number>();
      const physicalLights = config.physicalLights.slice(0, numCannons).map((value: unknown) => {
        const n = Number(value);
        if (!Number.isInteger(n) || n < 0 || n >= numCannons || used.has(n)) return -1;
        used.add(n);
        return n;
      });

      for (let index = 0; index < numCannons; index++) {
        if (physicalLights[index] !== undefined && physicalLights[index] >= 0) continue;
        const next = fallback.find(value => !used.has(value));
        physicalLights[index] = next ?? index;
        used.add(physicalLights[index]);
      }

      return physicalLights;
    } catch (error) {
      console.warn(`  ⚠ Could not read light map ${LIGHT_MAP_FILE}: ${(error as Error).message}`);
      return null;
    }
  }

  function applyPhysicalMapToRoutingConfig(config: any, physicalMap: number[]) {
    if (!Array.isArray(config?.cannons)) return config;

    const routeByPhysical = new Map<number, any>();
    for (const cannon of config.cannons) {
      if (typeof cannon.logical === 'number') {
        routeByPhysical.set(cannon.logical, cannon);
      }
    }

    const cannons = physicalMap
      .map((physicalIndex, logicalIndex) => {
        const route = routeByPhysical.get(physicalIndex);
        if (!route) return null;
        return {
          ...route,
          logical: logicalIndex,
          label: route.label ? `${route.label} ← software ${logicalIndex}` : `software ${logicalIndex} → physical ${physicalIndex}`
        };
      })
      .filter(Boolean);

    return {
      ...config,
      cannons
    };
  }
}

// Run directly (dev script / node bin). The CLI imports startReceiver instead.
if (typeof require !== 'undefined' && require.main === module) {
  const { receiver } = startReceiver();

  process.on('uncaughtException', async (err) => {
    const msg = `Uncaught exception: ${err.stack || err.message || String(err)}`;
    console.error(`\n  ✖ ${msg}`);
    logToFile('FATAL', msg);
    try { await receiver.stop(); } finally { process.exit(1); }
  });

  process.on('unhandledRejection', (reason) => {
    const msg = `Unhandled rejection: ${reason instanceof Error ? (reason.stack || reason.message) : String(reason)}`;
    console.error(`\n  ✖ ${msg}`);
    logToFile('ERROR', msg);
  });

  const shutdown = async (signal: NodeJS.Signals) => {
    console.log('\n\n  Shutting down...');
    logToFile('INFO', 'Receiver stopped (' + signal + ')');
    try { await receiver.stop(); } catch (error) {
      console.error('Receiver shutdown failed:', error);
      process.exit(1);
    }
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
