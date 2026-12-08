// Browser-safe entry point — everything except the Node-only config loader
// (which pulls in confstash/`fs`). Import this from client/UI code.

// Types
export type {
  BeyondConfig,
  DebugConfig,
  Fb4Config,
  Fixture,
  FixtureKind,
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
export { getPresetNames, presets, resolveLayout } from './presets';

// Human-writable layout shorthand ("annulus:25@0.4", "rings:12,8,4,1", …)
export { LAYOUT_SPEC_FORMS, parseLayoutSpec } from './layout-spec';

// Operator-UI feature switches
export { isUiFeatureId, resolveUiFeatures, UI_FEATURE_IDS, UI_FEATURES, type UiFeatureDef } from './ui-features';
