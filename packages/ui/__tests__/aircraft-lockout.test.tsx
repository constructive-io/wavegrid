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
  expect(markup).toContain(`Aircraft · ${label} ·`);
  if (mode !== configuredMode) expect(markup).toContain(`${configuredMode} is simulation only`);
  else expect(markup).not.toContain('is simulation only');
});

it('does not present the last reported mode as active after disconnect', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    status={{ reason: 'holding', inhibited: false, mode: 'WARNING_ONLY' }}
    connected={false} adminToken={null} send={jest.fn()} sound={muted}
  />);
  expect(markup).toContain('Aircraft · Mode unknown · Airspace status unknown · Disconnected');
});

it('renders the shared sound preference on a newly mounted control', () => {
  const markup = renderToStaticMarkup(<AircraftLockoutControl
    connected adminToken={null} send={jest.fn()} sound={{ ...muted, enabled: true }}
  />);
  expect(markup).toContain('aria-pressed="true"');
  expect(markup).toContain('Mute aircraft alerts');
});
