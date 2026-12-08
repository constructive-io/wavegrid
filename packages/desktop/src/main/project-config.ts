// Pure helpers that translate between the flattened EditableConfig the renderer
// binds to and the stored ProjectConfig (Partial<WavegridConfig>). Kept out of
// ipc.ts so the mapping is unit-checkable and has no Electron/store imports.
import { updateAircraftBasics, validateAircraftLockoutSettings } from '@wavegrid/aircraft-lockout';
import {
  DEFAULT_CONFIG,
  getPresetNames,
  type LayoutSpec,
  parseBrainUrl,
  parseLayoutSpec,
  resolveLayout,
  resolveUiFeatures,
  UI_FEATURE_IDS,
  type WavegridConfig
} from '@wavegrid/layout';
import type { ProjectConfig } from '@wavegrid/settings';
import { resolveStations } from '@wavegrid/stations';

import type { EditableConfig, LayoutChoice, NewProjectInput } from '@/types/ipc';

export function knownPresets(): string[] {
  return getPresetNames();
}

/** Turn a wizard/editor layout choice into a validated LayoutSpec. Throws (with
 *  a user-facing message) when the choice is incomplete or does not resolve. */
export function buildLayoutSpec(choice: LayoutChoice): LayoutSpec {
  let spec: LayoutSpec;
  if (choice.preset) {
    spec = { preset: choice.preset };
  } else if (choice.kind === 'grid') {
    if (choice.cols == null || choice.rows == null) {
      throw new Error('A grid layout needs both columns and rows.');
    }
    spec = { kind: 'grid', cols: choice.cols, rows: choice.rows };
  } else if (choice.kind === 'interleaved') {
    if (choice.cols == null || choice.rows == null) {
      throw new Error('An interleaved layout needs both columns and rows.');
    }
    spec = { kind: 'interleaved', cols: choice.cols, rows: choice.rows };
  } else if (choice.kind === 'ring' || choice.kind === 'filledRing') {
    if (choice.count == null) {
      throw new Error(`A ${choice.kind} layout needs a cannon count.`);
    }
    spec = { kind: choice.kind, count: choice.count };
  } else if (choice.kind === 'annulus') {
    if (choice.count == null) throw new Error('An annulus layout needs a cannon count.');
    spec = { kind: 'annulus', count: choice.count, innerRadius: choice.innerRadius ?? 0.5 };
  } else if (choice.kind === 'rings') {
    if (!choice.ringCounts?.trim()) {
      throw new Error('A rings layout needs cannons per ring, e.g. 12,8,4,1.');
    }
    spec = parseLayoutSpec(`rings:${choice.ringCounts.trim()}`);
  } else if (choice.kind === 'fixtures') {
    throw new Error('Explicit fixture positions are edited in the .wavegrid project file.');
  } else {
    throw new Error('Pick a preset or a custom shape for the layout.');
  }
  // Fail fast: the spec must resolve to a real layout before it is persisted.
  resolveLayout(spec);
  return spec;
}

function specToChoice(spec: LayoutSpec | undefined): LayoutChoice {
  if (!spec) return { preset: DEFAULT_CONFIG.layout.preset };
  if (spec.preset) return { preset: spec.preset };
  if (spec.kind === 'rings') {
    // Round-trip the ring list back into the shorthand the editor binds to.
    const counts = [...(spec.rings ?? [])]
      .sort((a, b) => b.radius - a.radius)
      .map(r => r.count)
      .join(',');
    return { kind: 'rings', ringCounts: counts };
  }
  if (spec.kind === 'fixtures') return { kind: 'fixtures', count: spec.fixtures?.length };
  return {
    kind: spec.kind,
    cols: spec.cols,
    rows: spec.rows,
    count: spec.count,
    innerRadius: spec.innerRadius
  };
}

/** Build the ProjectConfig persisted for a brand-new project. Mirrors the CLI's
 *  buildConfig — only non-default surface is written; confstash fills the rest. */
export function configForNewProject(input: NewProjectInput): ProjectConfig {
  const config: ProjectConfig = {
    layout: buildLayoutSpec(input.layout),
    mode: input.mode,
    simpleModeMax: input.simpleModeMax,
    server: { host: input.serverHost, port: input.serverPort },
    ui: { port: input.uiPort }
  };
  return config;
}

/** Present a stored ProjectConfig (partial) as the flattened editable view,
 *  filling gaps from DEFAULT_CONFIG and resolving the layout for display. */
export function toEditable(stored: ProjectConfig | null): EditableConfig {
  const layoutSpec = stored?.layout ?? DEFAULT_CONFIG.layout;
  const resolved = resolveLayout(layoutSpec);
  const stations = resolveStations(stored?.stations, resolved);
  return {
    layout: specToChoice(layoutSpec),
    mode: stored?.mode ?? DEFAULT_CONFIG.mode,
    simpleModeMax: stored?.simpleModeMax ?? DEFAULT_CONFIG.simpleModeMax,
    serverHost: stored?.server?.host ?? DEFAULT_CONFIG.server.host,
    serverPort: stored?.server?.port ?? DEFAULT_CONFIG.server.port,
    uiPort: stored?.ui?.port ?? DEFAULT_CONFIG.ui.port,
    alpha: stored?.receiver?.alpha ?? DEFAULT_CONFIG.receiver.alpha,
    fallbackDelay: stored?.receiver?.fallbackDelay ?? DEFAULT_CONFIG.receiver.fallbackDelay,
    receiverServer: stored?.receiver?.server ?? '',
    uiFeatures: resolveUiFeatures(stored?.ui?.features).features,
    layoutLabel: resolved.name,
    cannonCount: resolved.count,
    ...(stored?.aircraftLockout !== undefined ? { aircraftLockout: stored.aircraftLockout } : {}),
    ...(stations.length ? { stations } : {})
  };
}

/** Fold the editable fields back into the existing stored config, preserving
 *  everything the editor does not own (osc, sync, receiver.shard/lightMap,
 *  debug). Returns a new ProjectConfig ready for saveProjectConfig. */
export function applyEditable(existing: ProjectConfig | null, edit: EditableConfig): ProjectConfig {
  const prev: ProjectConfig = existing ?? {};
  const prevReceiver = prev.receiver ?? {};
  const receiver: WavegridConfig['receiver'] = {
    ...prevReceiver,
    alpha: edit.alpha,
    fallbackDelay: edit.fallbackDelay
  };
  if (edit.receiverServer.trim()) receiver.server = parseBrainUrl(edit.receiverServer);
  else delete receiver.server;
  const aircraft = edit.aircraftBasics !== undefined ? updateAircraftBasics(prev.aircraftLockout, edit.aircraftBasics)
    : edit.aircraftLockout !== undefined ? validateAircraftLockoutSettings(edit.aircraftLockout) : undefined;
  return {
    ...prev,
    ...(aircraft ? { aircraftLockout: aircraft } : {}),
    layout: edit.layout.kind === 'fixtures' && prev.layout?.kind === 'fixtures' ? prev.layout : buildLayoutSpec(edit.layout),
    mode: edit.mode,
    simpleModeMax: edit.simpleModeMax,
    server: { host: edit.serverHost, port: edit.serverPort },
    ui: uiConfig(prev.ui, edit),
    receiver
  };
}

/** Store only hidden features: a shown feature is the default and needs no entry. */
function uiConfig(prev: ProjectConfig['ui'], edit: EditableConfig): WavegridConfig['ui'] {
  const ui: WavegridConfig['ui'] = { ...prev, port: edit.uiPort };
  const hidden = Object.fromEntries(UI_FEATURE_IDS.filter(id => edit.uiFeatures?.[id] === false).map(id => [id, false]));
  if (Object.keys(hidden).length) ui.features = hidden;
  else delete ui.features;
  return ui;
}
