import { renderToStaticMarkup } from 'react-dom/server';

import { AircraftBasicsFields } from '@/components/aircraft-basics';
import { AircraftLockoutControl, warningFlashFromFields } from '@/components/aircraft-lockout';
import { AircraftSettingsDialog } from '@/components/aircraft-settings-dialog';
import { aircraftDisclosure, keepAircraftSettingsOpen } from '@/components/aircraft-status-disclosure';
import { MasterControlsToggle } from '@/components/controls';
import { applySocketMessage, beginConnection, createSocketSnapshot } from '@/lib/socket-state';

const muted = { enabled: false, unavailable: false, toggle: jest.fn() };

it('keeps an omitted flash setting omitted on save unless an operator edits it', () => {
  const fields = new FormData();
  for (const [name, value] of Object.entries({ flashColor: '#fbbf24', flashPeriodMs: '1600', flashOpacity: '0.35', flashCount: '2' })) {
    fields.set(name, value);
  }
  expect(warningFlashFromFields(fields, undefined)).toBeUndefined();
  expect(warningFlashFromFields(fields, { enabled: true })).toMatchObject({ enabled: false });
  fields.set('flashPeriodMs', '2000');
  expect(warningFlashFromFields(fields, undefined)).toMatchObject({ enabled: false, periodMs: 2000 });
  fields.set('flashEnabled', 'on');
  expect(warningFlashFromFields(fields, undefined)).toMatchObject({ enabled: true, periodMs: 2000 });
});

it.each([
  ['AIRCRAFT_DETECTED', false, true, true],
  ['POTENTIAL_HAZARD', false, true, false],
  ['UNKNOWN', false, true, false],
  ['AIRCRAFT_DETECTED', true, true, false],
  ['AIRCRAFT_DETECTED', false, false, false]
] as const)('only flashes on an active connected aircraft warning (%s, acknowledged=%s, connected=%s)', (airspace, acknowledged, connected, flashes) => {
  const { aircraftLockout: status } = applySocketMessage(createSocketSnapshot(), {
    type: 'aircraft_lockout', reason: 'clear', inhibited: false, mode: 'WARNING_ONLY', airspace,
    warningFlash: { enabled: true, color: '#efbb44', periodMs: 1800, opacity: 0.3, count: 2 },
    warning: { id: 'w1', severity: 'advisory', notification: 1, acknowledgedBy: acknowledged ? 'operator' : undefined }
  });
  const html = renderToStaticMarkup(<AircraftLockoutControl status={status} connected={connected} adminToken={null} send={jest.fn()} sound={muted} />);
  expect(html.includes('aircraft-warning-flash')).toBe(flashes);
  if (flashes) expect(html).toContain('border-color:#efbb44;animation-duration:1800ms;animation-iteration-count:2');
});

it('keeps the warning-zone Nothing action quiet without saying the airspace is clear', () => {
  const { aircraftLockout: status } = applySocketMessage(createSocketSnapshot(), {
    type: 'aircraft_lockout', reason: 'clear', inhibited: false, mode: 'WARNING_ONLY',
    airspace: 'AIRCRAFT_DETECTED', proximityAlertsDisabled: true
  });
  const html = renderToStaticMarkup(<AircraftLockoutControl status={status} connected adminToken={null} send={jest.fn()} sound={muted} />);
  expect(html).toContain('Aircraft safety: Monitoring');
  expect(html).toContain('aria-expanded="false"');
  expect(html).not.toContain('Acknowledge warning');
});

it.each([
  ['WARNING_ONLY', 'WARNING_ONLY', 'Warnings only'],
  ['WARNING_ONLY', 'AUTO_OFF_AUTO_ON', 'Warnings only'],
  ['AUTO_OFF_MANUAL_ON', 'AUTO_OFF_MANUAL_ON', 'Auto-off, manual resume'],
  ['AUTO_OFF_AUTO_ON', 'AUTO_OFF_AUTO_ON', 'Auto-off, auto resume']
])('shows live mode %s when configured for %s', (mode, configuredMode, label) => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{ reason: 'holding', inhibited: false, mode, configuredMode }}
    connected adminToken={null} send={jest.fn()} sound={muted}
  />);
  expect(markup).toContain(`>${label}</span>`);
  if (mode !== configuredMode) expect(markup).toContain(`${configuredMode} is replay only`);
  else expect(markup).not.toContain('is replay only');
});

it('does not present the last reported mode as active after disconnect', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{ reason: 'holding', inhibited: false, mode: 'WARNING_ONLY' }}
    connected={false} adminToken={null} send={jest.fn()} sound={muted}
  />);
  expect(markup).toContain('No data — status unknown');
  expect(markup).toMatch(/aria-expanded="true" aria-disabled="true"[^>]*><svg[^>]*text-amber-300/);
  expect(markup).toContain('Mode unknown');
  expect(markup).toContain('Airspace status unknown · Disconnected');
});

it.each([
  ['CLEAR', false, 'Clear'],
  ['POTENTIAL_HAZARD', true, 'Aircraft within 2 mi'],
  ['POTENTIAL_HAZARD', false, 'Possible aircraft entry into 2 mi zone'],
  ['AIRCRAFT_DETECTED', false, 'Aircraft near 2 mi zone'],
  ['UNKNOWN', false, 'No data — status unknown']
])('summarizes %s with inside=%s without treating a projected entry as present', (airspace, insideProtectedRadius, summary) => {
  const html = renderToStaticMarkup(<AircraftLockoutControl
    status={{ reason: 'holding', inhibited: false, mode: 'WARNING_ONLY', airspace, insideProtectedRadius,
      radiusNm: 2 * 1609.344 / 1852, source: 'readsb' }}
    connected adminToken={null} send={jest.fn()} sound={muted} settingsOpen={airspace === 'CLEAR'}
  />);
  expect(html).toContain(summary);
  expect(html).toContain('2 mi protected radius');
  expect(html).toMatch(/<div hidden=""[^>]*>.*Active: readsb/);
});

it('renders a neutral icon-only aircraft button when clear', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{ reason: 'holding', inhibited: false, mode: 'WARNING_ONLY', airspace: 'CLEAR', radiusNm: 2 * 1609.344 / 1852 }}
    connected adminToken={null} send={jest.fn()} sound={muted}
  />);
  expect(markup).toContain('role="status">Aircraft safety: Clear · 2 mi</span>');
  expect(markup).toMatch(/<button[^>]*aria-label="Aircraft safety: Clear · 2 mi"[^>]*aria-expanded="false"[^>]*size-11[^>]*><svg[^>]*text-text-2/);
  expect(markup).not.toContain('aria-label="Aircraft safety"');
});

it.each([undefined, { reason: 'disabled', inhibited: false, airspace: 'DISABLED' }])('renders nothing without aircraft monitoring (%j)', status => {
  expect(renderToStaticMarkup(<AircraftLockoutControl status={status}
    connected adminToken="fixture" send={jest.fn()} sound={muted}
  />)).toBe('');
});

it('keeps the open settings form mounted across a fresh connection epoch', () => {
  const active = { ...createSocketSnapshot(), aircraftLockout: { reason: 'holding', inhibited: false, airspace: 'CLEAR' } };
  const fresh = beginConnection(active);
  expect(fresh.aircraftLockout).toBeUndefined();
  for (const { aircraftLockout: status } of [active, fresh]) {
    const settingsOpen = keepAircraftSettingsOpen(true, status, true);
    const markup = renderToStaticMarkup(<AircraftLockoutControl status={status} connected
      adminToken="fixture" send={jest.fn()} sound={muted} settingsOpen={settingsOpen} />);
    expect(markup).toContain('id="aircraft-settings-panel"');
  }
  expect(keepAircraftSettingsOpen(false, fresh.aircraftLockout, true)).toBe(false);
  expect(keepAircraftSettingsOpen(true, { ...active.aircraftLockout, airspace: 'DISABLED' }, true)).toBe(false);
});

it('keeps settings accessible when monitoring pauses with live output inhibited', () => {
  const status = {
    reason: 'monitoring-paused', inhibited: true, airspace: 'UNKNOWN', mode: 'AUTO_OFF_AUTO_ON', feedPaused: true
  };
  expect(keepAircraftSettingsOpen(true, status, true)).toBe(true);
  const markup = renderToStaticMarkup(<AircraftLockoutControl status={status}
    connected adminToken="fixture" send={jest.fn()} sound={muted} />);
  expect(markup).toContain('Aircraft feed paused — laser off');
  expect(markup).toContain('Resume feed');
  expect(markup).toContain('aria-label="Aircraft settings"');
  expect(markup).not.toContain('Confirm resume');
  expect(markup).not.toContain('No data — status unknown');
});

it('shows backup feed notice instead of unknown while failover is healthy', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{
      reason: 'clear', inhibited: false, mode: 'WARNING_ONLY', airspace: 'CLEAR',
      source: 'adsb-fi', activeProvider: 'adsb-fi', primaryProvider: 'adsb-lol',
      feedNotice: 'Backup feed (adsb.fi) — primary rate-limited until 4:00 PM'
    }}
    connected adminToken={null} send={jest.fn()} sound={muted}
  />);
  expect(markup).toContain('Backup feed (adsb.fi) — primary rate-limited until 4:00 PM');
});

it('does not hide an active warning even when monitoring is disabled', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{
      reason: 'disabled', inhibited: false, airspace: 'DISABLED',
      warning: { id: 'w1', severity: 'critical', notification: 1, acknowledgementRequired: true }
    }}
    connected adminToken="fixture" send={jest.fn()} sound={muted}
  />);
  expect(markup).toContain('Acknowledge warning');
  expect(markup).not.toContain('Enable aircraft sound');
});

it('renders a single announcement in both the collapsed and expanded states', () => {
  const clear = { reason: 'holding', inhibited: false, mode: 'WARNING_ONLY', airspace: 'CLEAR' };
  const hazard = {
    ...clear, airspace: 'POTENTIAL_HAZARD', radiusNm: 2 * 1609.344 / 1852, insideProtectedRadius: true,
    warning: { id: 'w1', severity: 'critical' as const, notification: 1, acknowledgementRequired: true }
  };
  const render = (status: typeof clear) => renderToStaticMarkup(
    <AircraftLockoutControl status={status} connected adminToken={null} send={jest.fn()} sound={muted} />
  );
  const collapsed = render(clear);
  const expanded = render(hazard);
  expect(collapsed).toMatch(/role="status">Aircraft safety: Clear<\/span><button/);
  expect(expanded).toMatch(/role="status">Aircraft safety: critical warning\. Aircraft within 2 mi<\/span>/);
  expect(expanded).toMatch(/aria-expanded="true" aria-disabled="true"[^>]*><svg[^>]*text-rose-300 motion-safe:animate-pulse/);
  expect(expanded).toContain('aria-label="Aircraft safety"');
  for (const markup of [collapsed, expanded]) expect(markup.match(/role="status"/g)).toHaveLength(1);
});

it.each([
  ['AIRCRAFT_DETECTED', 'advisory', undefined, 'advisory. Aircraft detected nearby'],
  ['UNKNOWN', 'warning', undefined, 'warning. No data — status unknown'],
  ['POTENTIAL_HAZARD', 'critical', 'operator', 'Potential aircraft hazard'],
  ['UNKNOWN', undefined, undefined, 'No data — status unknown']
] as const)('announces %s with severity %s and acknowledgment %s', (airspace, severity, acknowledgedBy, expected) => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{ reason: 'holding', inhibited: false, airspace,
      warning: severity ? { id: 'w1', severity, notification: 1, acknowledgementRequired: true, acknowledgedBy } : undefined }}
    connected adminToken={null} send={jest.fn()} sound={muted}
  />);
  expect(markup).toContain(`role="status">Aircraft safety: ${expected}</span>`);
});

it('allows manual expansion and collapse and keeps settings and details open', () => {
  const clear = { airspace: 'CLEAR', pinned: false };
  expect(aircraftDisclosure(clear).expanded).toBe(false);
  const opened = aircraftDisclosure(clear, undefined, 'expand');
  expect(opened.expanded).toBe(true);
  expect(aircraftDisclosure({ ...clear, pinned: true }, opened.state, 'collapse')).toMatchObject({
    expanded: true, canCollapse: false
  });
  expect(aircraftDisclosure(clear, opened.state, 'collapse').expanded).toBe(false);
});

it('puts the focused collapse button before the newly revealed controls', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{ reason: 'aircraft-nearby', inhibited: false, mode: 'WARNING_ONLY', airspace: 'AIRCRAFT_DETECTED' }}
    connected adminToken="fixture" send={jest.fn()} sound={muted}
  />);
  expect(markup).toMatch(/aria-label="Collapse aircraft status".*aria-label="Enable aircraft sound".*aria-label="Aircraft settings".*aria-label="Aircraft details"/);
});

it.each(['UNKNOWN', 'AIRCRAFT_DETECTED', 'POTENTIAL_HAZARD'])('opens the panel on %s', airspace => {
  const clear = { airspace: 'CLEAR', pinned: false };
  const dismissed = aircraftDisclosure(clear, undefined, 'collapse');
  expect(aircraftDisclosure({ ...clear, airspace }, dismissed.state).expanded).toBe(true);
});

it('cannot dismiss an unacknowledged warning and reopens for each new warning', () => {
  const clear = { airspace: 'CLEAR', pinned: false };
  const warning = { id: 'w1', severity: 'critical' as const, notification: 1, acknowledgementRequired: true };
  const active = { ...clear, airspace: 'POTENTIAL_HAZARD', warning };
  const locked = aircraftDisclosure(active, undefined, 'collapse');
  expect(locked).toMatchObject({ expanded: true, canCollapse: false });
  const acknowledged = { ...active, warning: { ...warning, acknowledgedBy: 'operator' } };
  const collapsed = aircraftDisclosure(acknowledged, locked.state, 'collapse');
  expect(aircraftDisclosure(acknowledged, collapsed.state).expanded).toBe(false);
  expect(aircraftDisclosure(clear, locked.state).expanded).toBe(false);
  expect(aircraftDisclosure({ ...acknowledged, warning: { ...acknowledged.warning, id: 'w2' } }, collapsed.state).expanded).toBe(true);
});

it('hides Acknowledge and allows collapse when acknowledgement is not required', () => {
  const warning = { id: 'w1', severity: 'critical' as const, notification: 1, acknowledgementRequired: false };
  const hazard = {
    reason: 'aircraft-nearby', inhibited: true, mode: 'AUTO_OFF_AUTO_ON' as const,
    airspace: 'POTENTIAL_HAZARD', radiusNm: 2 * 1609.344 / 1852, insideProtectedRadius: true, warning
  };
  const markup = renderToStaticMarkup(
    <AircraftLockoutControl status={hazard} connected adminToken={null} send={jest.fn()} sound={muted} />
  );
  expect(markup).not.toContain('Acknowledge');
  expect(markup).toContain('Aircraft within 2 mi, laser off');
  const disclosure = aircraftDisclosure({ airspace: 'POTENTIAL_HAZARD', warning, pinned: false });
  expect(disclosure.canCollapse).toBe(true);
  const collapsed = aircraftDisclosure({ airspace: 'POTENTIAL_HAZARD', warning, pinned: false }, disclosure.state, 'collapse');
  expect(collapsed.expanded).toBe(false);
});

it('still shows Acknowledge warning when acknowledgement is required', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{
      reason: 'aircraft-nearby', inhibited: false, mode: 'WARNING_ONLY', airspace: 'POTENTIAL_HAZARD',
      warning: { id: 'w1', severity: 'critical', notification: 1, acknowledgementRequired: true }
    }}
    connected adminToken={null} send={jest.fn()} sound={muted}
  />);
  expect(markup).toMatch(/<button[^>]*w-full[^>]*>Acknowledge warning<\/button>/);
  const locked = aircraftDisclosure({
    airspace: 'POTENTIAL_HAZARD',
    warning: { id: 'w1', severity: 'critical', notification: 1, acknowledgementRequired: true },
    pinned: false
  }, undefined, 'collapse');
  expect(locked).toMatchObject({ expanded: true, canCollapse: false });
});

it('renders the shared sound preference on a newly mounted control', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{ reason: 'feed-unavailable', inhibited: false, airspace: 'UNKNOWN' }}
    connected adminToken={null} send={jest.fn()} sound={{ ...muted, enabled: true }}
  />);
  expect(markup).toContain('aria-pressed="true"');
  expect(markup).toContain('Mute aircraft alerts');
});

it('offers the same mile presets and exact radius input with a monitoring switch', () => {
  const markup = renderToStaticMarkup(<AircraftBasicsFields required
    value={{ enabled: true, lat: '37.77', lon: '-122.42', radiusMi: '2' }} onChange={jest.fn()}
  />);
  expect(markup).toContain('role="switch"');
  expect(markup).toContain('type="range"');
  expect(markup).toMatch(/name="radiusMi"[^>]*value="2"/);
  for (const preset of [1, 2, 5, 10]) {
    expect(markup).toMatch(new RegExp(`aria-pressed="${preset === 2}"[^>]*>${preset} mi</button>`));
  }
});

it('makes acknowledgment available without opening diagnostics', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{
      reason: 'aircraft-nearby', inhibited: false, mode: 'WARNING_ONLY', airspace: 'POTENTIAL_HAZARD', falsePositiveReporting: true,
      warning: { id: 'w1', severity: 'critical', notification: 1, acknowledgementRequired: true }
    }}
    connected adminToken={null} send={jest.fn()} sound={muted}
  />);
  expect(markup).toMatch(/<button[^>]*w-full[^>]*>Acknowledge warning<\/button>/);
  expect(markup).toContain('aria-label="Report false positive"');
  expect(markup).toMatch(/<div hidden=""[^>]*>.*Priority: critical/);
});

it('renders settings as a non-modal sheet outside the warning card', () => {
  const markup = renderToStaticMarkup(<div>
    <button type="button">Stop</button>
    <button type="button">Acknowledge warning</button>
    <AircraftSettingsDialog close={jest.fn()}>Settings fields</AircraftSettingsDialog>
  </div>);
  expect(markup).toMatch(/Stop<\/button><button[^>]*>Acknowledge warning<\/button><section[^>]*role="dialog" aria-modal="false"/);
  expect(markup).not.toContain('<dialog');
  expect(markup).not.toContain('inert');
});

it('lets the settings workspace shrink and scroll without scrolling the active warning', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{
      reason: 'aircraft-nearby', inhibited: false, mode: 'WARNING_ONLY', airspace: 'POTENTIAL_HAZARD',
      warning: { id: 'w1', severity: 'critical', notification: 1, acknowledgementRequired: true }
    }}
    connected adminToken="fixture" send={jest.fn()} sound={muted} settingsOpen onSettingsOpenChange={jest.fn()}
  />);
  expect(markup).toMatch(/^<div class="flex min-h-0 flex-1 flex-col">.*<section aria-label="Aircraft safety"[^>]*shrink-0/);
  expect(markup).toMatch(/Acknowledge warning<\/button>.*<\/section><section id="aircraft-settings-panel"[^>]*min-h-0[^>]*overflow-y-auto/);
  expect(markup).not.toMatch(/class="[^"]*sticky/);
  expect(markup).not.toContain('aria-label="Aircraft details"');
});

it('keeps false-positive reporting available with monitoring settings open', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{
      reason: 'aircraft-nearby', inhibited: false, mode: 'WARNING_ONLY', airspace: 'POTENTIAL_HAZARD', falsePositiveReporting: true,
      warning: { id: 'w1', severity: 'critical', notification: 1, acknowledgementRequired: true }
    }}
    connected adminToken="fixture" send={jest.fn()} sound={muted} settingsOpen onSettingsOpenChange={jest.fn()}
  />);
  expect(markup).toMatch(/aria-label="Report false positive".*id="aircraft-settings-panel"/);
});

it('disables the master-controls toggle while settings hide the sliders', () => {
  const hidden = renderToStaticMarkup(<MasterControlsToggle expanded disabled onToggle={jest.fn()} />);
  expect(hidden).toContain('aria-expanded="false" disabled=""');
  const visible = renderToStaticMarkup(<MasterControlsToggle expanded disabled={false} onToggle={jest.fn()} />);
  expect(visible).toContain('aria-expanded="true"');
  expect(visible).not.toContain('disabled=""');
});
