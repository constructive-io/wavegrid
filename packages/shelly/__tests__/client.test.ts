import { setTimeout as delay } from 'node:timers/promises';

import { type FakeShellyDevice, ShellyClient, startFakeShelly } from '../src';

let device: FakeShellyDevice | undefined;
afterEach(async () => {
  await device?.close();
  device = undefined;
});

test.each([1, 2, 3] as const)('detects and switches a Gen%s device', async generation => {
  device = await startFakeShelly({ generation });
  const client = new ShellyClient({ host: device.host, channel: 0, generation: 'auto' });
  await expect(client.getDeviceInfo()).resolves.toMatchObject({ generation });
  await expect(client.getStatus()).resolves.toEqual({ generation, on: false });
  await expect(client.set(true)).resolves.toEqual({ generation, on: true });
  await expect(client.set(false)).resolves.toEqual({ generation, on: false });
});

test.each([1, 2] as const)('authenticates to Gen%s without exposing the password in errors', async generation => {
  device = await startFakeShelly({ generation, password: 'test-password' });
  const connection = { host: device.host, channel: 0 };
  let password = 'wrong-password';
  const client = new ShellyClient({ ...connection, readPassword: () => password });
  await expect(new ShellyClient(connection).getStatus()).rejects.toThrow('Shelly HTTP 401');
  await expect(client.set(true)).rejects.toThrow(/^Shelly HTTP 401$/);
  password = 'test-password';
  await expect(client.getStatus()).resolves.toEqual({ generation, on: false });
  await expect(client.set(true)).resolves.toEqual({ generation, on: true });
});

test.each([1, 2] as const)('uses the device timer on Gen%s', async generation => {
  device = await startFakeShelly({ generation });
  const client = new ShellyClient({ host: device.host, channel: 0 });
  await expect(client.set(true, 0.25)).resolves.toMatchObject({ on: true });
  await delay(300);
  await expect(client.getStatus()).resolves.toMatchObject({ on: false });
});

test('times out an unresponsive device', async () => {
  device = await startFakeShelly({ delayMs: 500 });
  const client = new ShellyClient({ host: device.host, channel: 0, timeoutMs: 50 });
  await expect(client.getStatus()).rejects.toMatchObject({ name: 'TimeoutError' });
});

test('reports the accepted Gen2 set state without making a follow-up status request', async () => {
  device = await startFakeShelly({ generation: 2 });
  const client = new ShellyClient({ host: device.host, channel: 0 });
  await client.getDeviceInfo();
  const fetchDevice = jest.spyOn(globalThis, 'fetch');
  try {
    await expect(client.set(true)).resolves.toEqual({ on: true, generation: 2 });
    expect(fetchDevice).toHaveBeenCalledTimes(1);
    expect(fetchDevice).toHaveBeenCalledWith(expect.stringContaining('/rpc/Switch.Set?'), expect.anything());
  } finally {
    fetchDevice.mockRestore();
  }
});
