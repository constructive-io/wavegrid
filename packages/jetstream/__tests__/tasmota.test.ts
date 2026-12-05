import { JetstreamPlug } from '../src/plug';
import { TasmotaHttpTransport } from '../src/tasmota';

test('reads relay and lifetime energy and sends explicit and toggle commands', async () => {
  const request = jest.fn(async (input: Parameters<typeof fetch>[0]) => {
    const url = new URL(String(input));
    const command = url.searchParams.get('cmnd');
    expect(url.origin + url.pathname).toBe('http://192.0.2.10/cm');
    return Response.json(command === 'Status 0' ? {
      StatusSTS: { POWER: 'ON' }, StatusSNS: { ENERGY: { Power: 64, Voltage: 120, Current: 0.6, Total: 1.25 } }
    } : { POWER: 'ON' });
  });
  const plug = new JetstreamPlug(new TasmotaHttpTransport('192.0.2.10', 1000, request));
  await expect(plug.getStatus()).resolves.toEqual({ on: true, watts: 64, volts: 120, amps: 0.6, kWh: 1.25 });
  await plug.set(false);
  await plug.toggle();
  expect(request.mock.calls.map(([input]) => new URL(String(input)).searchParams.get('cmnd'))).toEqual([
    'Status 0', 'Power Off', 'Status 0', 'Power Toggle', 'Status 0'
  ]);
});

test('omits unavailable metering and rejects an invalid relay response', async () => {
  const request = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>().mockResolvedValueOnce(Response.json({ StatusSTS: { POWER1: 'OFF' } }))
    .mockResolvedValueOnce(Response.json({}));
  const transport = new TasmotaHttpTransport('192.0.2.10', 1000, request);
  await expect(transport.read()).resolves.toEqual({ on: false });
  await expect(transport.read()).rejects.toThrow('missing relay state');
});

test.each([[0, 'IDLE', false], [1, 'RUNNING', true], ['0', 'ON', false], ['1', 'OFF', true]])(
  'reads the Status.Power bitmap %p instead of the configured relay label %p',
  async (power, label, on) => {
    const request = jest.fn(async () => Response.json({
      Status: { Power: power }, StatusSTS: { POWER: label }, StatusSNS: { ENERGY: { Power: 21 } }
    }));
    const transport = new TasmotaHttpTransport('192.0.2.10', 1000, request);
    await expect(transport.read()).resolves.toEqual({ on, watts: 21 });
  }
);
