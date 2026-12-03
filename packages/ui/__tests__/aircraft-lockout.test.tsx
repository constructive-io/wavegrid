import { renderToStaticMarkup } from 'react-dom/server';

import { AircraftLockoutControl } from '@/components/aircraft-lockout';

const muted = { enabled: false, unavailable: false, toggle: jest.fn() };

it.each([
  ['WARNING_ONLY', 'WARNING_ONLY', 'Warnings only'],
  ['WARNING_ONLY', 'AUTO_OFF_AUTO_ON', 'Warnings only'],
  ['AUTO_OFF_MANUAL_ON', 'AUTO_OFF_MANUAL_ON', 'Auto-off, manual resume']
])('shows live mode %s when configured for %s', (mode, configuredMode, label) => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{ reason: 'holding', inhibited: false, mode, configuredMode }}
    connected adminToken={null} send={jest.fn()} sound={muted}
  />);
  expect(markup).toContain(`>${label}</span>`);
  if (mode !== configuredMode) expect(markup).toContain(`${configuredMode} is simulation only`);
  else expect(markup).not.toContain('is simulation only');
});

it('does not present the last reported mode as active after disconnect', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{ reason: 'holding', inhibited: false, mode: 'WARNING_ONLY' }}
    connected={false} adminToken={null} send={jest.fn()} sound={muted}
  />);
  expect(markup).toContain('No aircraft data — status unknown');
  expect(markup).toContain('Mode unknown');
  expect(markup).toContain('Airspace status unknown · Disconnected');
});

it.each([
  ['CLEAR', false, 'Clear (no aircraft reported within 2 mi)'],
  ['POTENTIAL_HAZARD', true, 'Aircraft within 2 mi'],
  ['POTENTIAL_HAZARD', false, 'Possible aircraft entry into 2 mi zone'],
  ['AIRCRAFT_DETECTED', false, 'Aircraft near 2 mi zone'],
  ['UNKNOWN', false, 'No aircraft data — status unknown']
])('summarizes %s with inside=%s without treating a projected entry as present', (airspace, insideProtectedRadius, summary) => {
  const html = renderToStaticMarkup(<AircraftLockoutControl
    status={{ reason: 'holding', inhibited: false, mode: 'WARNING_ONLY', airspace, insideProtectedRadius,
      radiusNm: 2 * 1609.344 / 1852, source: 'readsb' }}
    connected adminToken={null} send={jest.fn()} sound={muted}
  />);
  expect(html).toContain(summary);
  expect(html).toMatch(/<div hidden=""[^>]*>.*Source: readsb/);
});

it('renders the shared sound preference on a newly mounted control', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    connected adminToken={null} send={jest.fn()} sound={{ ...muted, enabled: true }}
  />);
  expect(markup).toContain('aria-pressed="true"');
  expect(markup).toContain('Mute aircraft alerts');
});
