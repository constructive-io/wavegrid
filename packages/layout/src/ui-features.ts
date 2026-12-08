import type { UiFeatureId, UiFeatures } from './types';

export interface UiFeatureDef {
  id: UiFeatureId;
  label: string;
  description: string;
}

/**
 * Operator-UI surfaces a project can switch off. A disabled feature is hidden
 * from the UI only: its server-side service keeps running in the background.
 */
export const UI_FEATURES: readonly UiFeatureDef[] = [
  { id: 'aircraft', label: 'Aircraft safety', description: 'Aircraft status, warnings, sound and settings in the operator UI' },
  { id: 'outlets', label: 'Outlets', description: 'Outlet panels (e.g. bubble machines) and smart-plug power tabs' }
];

export const UI_FEATURE_IDS: readonly UiFeatureId[] = UI_FEATURES.map(feature => feature.id);

export function isUiFeatureId(value: string): value is UiFeatureId {
  return (UI_FEATURE_IDS as readonly string[]).includes(value);
}

/** Every feature resolved to on/off; anything not set to `false` is on. */
export function resolveUiFeatures(value: unknown): { features: Record<UiFeatureId, boolean>; problems: string[] } {
  const features = Object.fromEntries(UI_FEATURE_IDS.map(id => [id, true])) as Record<UiFeatureId, boolean>;
  const problems: string[] = [];
  const path = 'config.ui.features';
  if (value === undefined) return { features, problems };
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { features, problems: [`${path} must be an object`] };
  for (const [key, enabled] of Object.entries(value as UiFeatures)) {
    if (!isUiFeatureId(key)) problems.push(`${path}.${key} is not a UI feature (use ${UI_FEATURE_IDS.join(', ')})`);
    else if (typeof enabled !== 'boolean') problems.push(`${path}.${key} must be true or false`);
    else features[key] = enabled;
  }
  return { features, problems };
}
