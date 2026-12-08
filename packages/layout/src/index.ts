// Types
export type {
  BeyondConfig,
  DebugConfig,
  Fb4Config,
  Fixture,
  FixtureKind,
  FixtureSpec,
  JetstreamConfig,
  JetstreamPlugConfig,
  Layout,
  LayoutKind,
  LayoutSpec,
  OscConfig,
  OutletPanelConfig,
  ReceiverConfig,
  RingSpec,
  RunMode,
  ServerConfig,
  ShardConfig,
  ShellyConfig,
  ShellyGeneration,
  ShellyPlugConfig,
  SyncConfig,
  Topology,
  UiConfig,
  UiFeatureId,
  UiFeatures,
  WavegridConfig
} from './types';

// Generators
export {
  annulusLayout,
  type AnnulusParams,
  filledRingLayout,
  type FilledRingParams,
  fixturesLayout,
  type FixturesParams,
  gridLayout,
  type GridParams,
  interleavedLayout,
  type InterleavedParams,
  ringLayout,
  type RingParams,
  ringsLayout,
  type RingsParams
} from './generators';

// Presets + spec resolution
export { type GridOrientation, mapGridIndex } from './orientation';
export { getPresetNames, presets, resolveLayout } from './presets';

// Human-writable layout shorthand ("annulus:25@0.4", "rings:12,8,4,1", …)
export { LAYOUT_SPEC_FORMS, parseLayoutSpec } from './layout-spec';
export { resolveOutletPanels } from './outlet-panels';
export { isUiFeatureId, resolveUiFeatures, UI_FEATURE_IDS, UI_FEATURES, type UiFeatureDef } from './ui-features';

// Light-map helpers (physical correction layer) + auto-map heuristics
export {
  autoMap,
  autoMapStrategies,
  type AutoMapStrategy,
  availableStrategies,
  identityMap,
  isIdentityMap,
  normalizeLightMap
} from './light-map';

// OSC target hosts (loopback normalization — UDP fails silently otherwise)
export { isLoopbackHost, LOOPBACK_HOST, normalizeOscHost } from './osc-host';

// Unified → per-device routing generation (shard + zone re-basing, validation)
export {
  type DeviceCannon,
  type DeviceRouting,
  generateDeviceRouting,
  type GenerateRoutingResult,
  looksDeviceLocal,
  type RoutingDevice,
  type RoutingTarget,
  RoutingValidationError,
  type ShardCheckOptions,
  summarizeRanges,
  uncoveredFixtures,
  type UnifiedCannon,
  type UnifiedRouting,
  unifiedRoutingForSingleTarget,
  validateShards,
  validateUnifiedRouting
} from './routing';

// Config → env projection (the receiver reads its OSC target from env only)
export {
  applyConfigToEnv,
  brainHttpOrigin,
  CONFIG_ENV_KEYS,
  configEnvMap,
  parseBrainUrl,
  resetConfigEnv
} from './config-env';

// Config loading (confstash) + run-mode derivation
export {
  createWavegridLoader,
  DEFAULT_BEYOND_PORT,
  DEFAULT_CONFIG,
  DEFAULT_FB4_PORT,
  type LoadOptions,
  loadWavegridConfig,
  type ResolvedConfig,
  resolveMode
} from './config';
