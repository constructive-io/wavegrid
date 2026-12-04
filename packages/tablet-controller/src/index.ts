import { type TargetColor, targetMessage } from '@wavegrid/fixture-bindings';

export const DEFAULT_PAINT: Readonly<TargetColor> = { h: 220, s: 90, b: 100 };

export function updatePaintColor(color: TargetColor, update: Partial<TargetColor>): TargetColor {
  return { ...color, ...update };
}

export function cannonMessage(index: number, { h, s, b }: TargetColor) {
  return { type: 'cannon' as const, index, h, s, b };
}

export { targetMessage };

export interface TabletState {
  color: TargetColor;
  enabled: boolean;
  page: number;
  target?: string;
}

export type TabletAction =
  | { type: 'hue'; hue: number }
  | { type: 'toggle' }
  | { type: 'page'; page: number }
  | { type: 'select-target'; ref: string }
  | { type: 'paint'; index: number }
  | { type: 'paint-target'; ref: string };

export type PaintMessage =
  (ReturnType<typeof cannonMessage> | ReturnType<typeof targetMessage>) & { hardOff?: true };

export function createTabletState(): TabletState {
  return { color: { ...DEFAULT_PAINT }, enabled: true, page: 0 };
}

export function applyTabletAction(
  state: TabletState, action: TabletAction
): { state: TabletState; message?: PaintMessage } {
  switch (action.type) {
  case 'hue':
    return { state: { ...state, color: updatePaintColor(state.color, { h: action.hue }) } };
  case 'toggle':
    return { state: { ...state, enabled: !state.enabled } };
  case 'page':
    return { state: { ...state, page: action.page } };
  case 'select-target':
    return { state: { ...state, target: action.ref } };
  case 'paint':
  case 'paint-target': {
    const color = state.enabled ? state.color : { ...state.color, b: 0 };
    const message = action.type === 'paint' ? cannonMessage(action.index, color) : targetMessage(action.ref, color);
    return { state, message: state.enabled ? message : { ...message, hardOff: true } };
  }
  }
}
