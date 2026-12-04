import type { ViewPane } from '@wavegrid/multiview';

export interface ViewLayouts {
  landscape: readonly ViewPane[];
  portrait?: readonly ViewPane[];
}

export const DEFAULT_VIEW_LAYOUTS: ViewLayouts = {
  landscape: [
    { id: 'main', cameraRef: 'overview', rect: { x: 0, y: 0, width: 0.7, height: 1 } },
    { id: 'tablet', cameraRef: 'tablet', rect: { x: 0.7, y: 0, width: 0.3, height: 1 } }
  ],
  portrait: [
    { id: 'main', cameraRef: 'overview', rect: { x: 0, y: 0, width: 1, height: 0.68 } },
    { id: 'tablet', cameraRef: 'tablet', rect: { x: 0, y: 0.68, width: 1, height: 0.32 } }
  ]
};
