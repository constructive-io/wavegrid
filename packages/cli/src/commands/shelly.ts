import { parseShellyConfig, ShellyClient, startFakeShelly } from '@wavegrid/shelly';

import { type Flags, getStore, resolveProjectName } from '../project';

const usage = 'Usage: wavegrid shelly status|on|off|password <id> [--project <name>] or shelly simulate [--gen 1|2|3] [--port 0]';

export async function runShelly([action, id]: string[], flags: Flags): Promise<void> {
  if (flags.help || flags.h) {
    console.log(usage);
    return;
  }
  const password = process.env.WAVEGRID_SHELLY_PASSWORD;
  if (action === 'simulate') {
    const generation = Number(flags.gen ?? 2);
    const port = Number(flags.port ?? 0);
    if (flags.gen === true || (generation !== 1 && generation !== 2 && generation !== 3)) throw new Error('Expected --gen 1, 2, or 3');
    if (typeof flags.port === 'boolean' || !Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid --port');
    const device = await startFakeShelly({ generation, port, password });
    console.log(`Fake Shelly Gen${generation} listening at ${device.host}`);
    return;
  }
  if (!id || (action !== 'status' && action !== 'on' && action !== 'off' && action !== 'password')) {
    console.log(usage);
    if (action) process.exitCode = 1;
    return;
  }
  const store = getStore();
  const project = resolveProjectName(store, flags);
  const plug = parseShellyConfig(store.getProjectConfig(project)?.shelly).plugs.find(plug => plug.id === id);
  if (!plug) throw new Error('Unknown Shelly plug');
  if (action === 'password') {
    if (!password) throw new Error('Set WAVEGRID_SHELLY_PASSWORD before storing a Shelly password');
    store.setShellyPassword(project, id, password);
    console.log('Shelly password saved.');
    return;
  }
  if (!plug.enabled) throw new Error('Shelly plug is disabled');
  const client = new ShellyClient({ ...plug, readPassword: () => store.getShellyPassword(project, id) });
  const { on, generation } = action === 'status' ? await client.getStatus() : await client.set(action === 'on');
  console.log(`${plug.label}: ${on ? 'on' : 'off'} (Gen${generation})`);
}
