import type { Layout, LayoutSpec } from '@wavegrid/layout/client';

import type { SiteLayout } from './site-layout';

export type Vector3 = [number, number, number];

export type FixtureAimTarget = { longitude: number; latitude: number } | { x: number; z: number };

export interface FixtureAim {
  mode: 'terrain-clearance';
  target: FixtureAimTarget;
  targetClearanceM?: number;
}

export type ParsedFixtureAim = Required<FixtureAim>;

export interface SceneView {
  name: string;
  position: Vector3;
  target: Vector3;
}

export interface SceneEnvironment {
  groundColor?: number;
}

export interface SceneNode {
  name?: string;
  position?: Vector3;
  rotation?: Vector3;
  scale?: Vector3;
  children?: SceneNode[];
  mesh?: {
    shape:
      | { kind: 'box'; size: Vector3 }
      | { kind: 'cone'; radius: number; height: number; segments: number }
      | { kind: 'ring'; innerRadius: number; outerRadius: number };
    color: number;
    powerId?: string;
    unlit?: boolean;
    doubleSided?: boolean;
  };
}

export interface SitePointDocument {
  eastM: number;
  northM: number;
}

export interface SiteFootprintDocument {
  center: SitePointDocument;
  width: { m: number };
  depth: { m: number };
  depthBearingDegTrue: number;
}

export interface SiteLayoutDocument {
  reference?: { frameRowBearingDegTrue?: number };
  frames?: (SiteFootprintDocument & { id: string })[];
  bubbleMachines?: { id: string; frameId: string; rightM: number; depthM: number; plugId?: string }[];
  generator?: { center: SitePointDocument; fence: SiteFootprintDocument };
  cableRamp?: { trunkFromFence: { points: SitePointDocument[] }; drops?: { points: SitePointDocument[] }[] };
  tent?: SiteFootprintDocument;
  barricade?: SiteFootprintDocument;
  holidayTree?: { center: SitePointDocument };
  photoZone?: { labelPosition: SitePointDocument };
}

export type SceneLayoutSpec =
  | { preset: string; kind?: never }
  | (Pick<LayoutSpec, 'id' | 'name' | 'topology' | 'perimeter'> & {
    kind: 'fixtures';
    fixtures: (NonNullable<LayoutSpec['fixtures']>[number] & { aim?: FixtureAim })[];
    preset?: never;
  });

export type SceneFileV1 = {
  wavegrid: 'scene';
  version: 1;
  name: string;
  layout: SceneLayoutSpec;
  nodes?: SceneNode[];
  camera?: SceneView[];
  environment?: SceneEnvironment;
} & (
  | { siteLayout?: SiteLayoutDocument; fixturePositions?: never }
  | { siteLayout?: never; fixturePositions: Vector3[] }
);

export interface ParsedSceneContent {
  name: string;
  nodes: SceneNode[];
  camera?: SceneView[];
  environment: SceneEnvironment;
}

export interface ParsedSceneFile extends ParsedSceneContent {
  layout: Layout;
  siteLayout?: SiteLayout;
  fixturePositions?: Vector3[];
  fixtureAims?: Partial<Record<number, ParsedFixtureAim>>;
}
