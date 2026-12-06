import type { OutletPanelConfig } from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function resolveOutletPanels(value: unknown): { panels: OutletPanelConfig[]; problems: string[] } {
  const panels: OutletPanelConfig[] = [];
  const problems: string[] = [];
  const path = 'config.outletPanels';
  if (value === undefined) return { panels, problems };
  if (!Array.isArray(value)) return { panels, problems: [`${path} must be a list`] };
  const panelIds = new Set<string>();
  function report(message: string): void { problems.push(message); }
  value.forEach((panel, panelIndex) => {
    const panelPath = `${path}[${panelIndex}]`;
    if (!isRecord(panel)) return report(`${panelPath} must be an object`);
    const { id, label, outlets } = panel;
    if (!hasText(id)) return report(`${panelPath}.id must be a non-empty string`);
    if (panelIds.has(id)) return report(`${panelPath}.id repeats a panel ID`);
    if (!hasText(label)) return report(`${panelPath}.label must be a non-empty string`);
    if (!Array.isArray(outlets) || !outlets.length) return report(`${panelPath}.outlets must be a non-empty list`);
    const parsed: OutletPanelConfig['outlets'] = [];
    const targets = new Set<string>();
    outlets.forEach((outlet, outletIndex) => {
      const outletPath = `${panelPath}.outlets[${outletIndex}]`;
      if (!isRecord(outlet)) return report(`${outletPath} must be an object`);
      const { label, driver, plugId } = outlet;
      if (!hasText(label)) return report(`${outletPath}.label must be a non-empty string`);
      if (driver !== 'shelly' && driver !== 'jetstream') return report(`${outletPath}.driver must be "shelly" or "jetstream"`);
      if (!hasText(plugId)) return report(`${outletPath}.plugId must be a non-empty string`);
      const target = `${driver}:${plugId}`;
      if (targets.has(target)) return report(`${outletPath}.plugId repeats a target in this panel`);
      targets.add(target);
      parsed.push({ label, driver, plugId });
    });
    if (!parsed.length) return;
    panelIds.add(id);
    panels.push({ id, label, outlets: parsed });
  });
  return { panels, problems };
}
