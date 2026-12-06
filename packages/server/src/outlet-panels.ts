import type { OutletPanelConfig } from '@wavegrid/layout';

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function resolveOutletPanels(value: unknown): OutletPanelConfig[] {
  if (!Array.isArray(value)) return [];
  const panels: OutletPanelConfig[] = [];
  const panelIds = new Set<string>();
  for (const panel of value) {
    if (!isRecord(panel)) continue;
    const { id, label, outlets } = panel;
    if (!hasText(id) || panelIds.has(id) || !hasText(label) || !Array.isArray(outlets) || !outlets.length) continue;
    const parsed: OutletPanelConfig['outlets'] = [];
    const targets = new Set<string>();
    for (const outlet of outlets) {
      if (!isRecord(outlet)) break;
      const { label, driver, plugId } = outlet;
      if (!hasText(label) || (driver !== 'shelly' && driver !== 'jetstream') || !hasText(plugId)) break;
      const target = `${driver}:${plugId}`;
      if (targets.has(target)) break;
      targets.add(target);
      parsed.push({ label, driver, plugId });
    }
    if (parsed.length !== outlets.length) continue;
    panelIds.add(id);
    panels.push({ id, label, outlets: parsed });
  }
  return panels;
}
