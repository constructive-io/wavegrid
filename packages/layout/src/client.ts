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
  ReceiverConfig,
  RingSpec,
  RunMode,
  ServerConfig,
  ShardConfig,
  Topology,
  UiConfig,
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
export { type ParsedSceneFile, parseSceneFile, type SceneEnvironment, type SceneNode, type SceneView } from './scene-file';
export { asObject, findFixtureFrame, fixtureFrames, FRAME_DECK_HEIGHT, offsetPoint, parseSiteLayout, type SiteFootprint, type SiteLayout } from './site-layout';
