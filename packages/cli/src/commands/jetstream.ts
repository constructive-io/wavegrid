import { directJetstreamExecutor, parseJetstreamConfig } from '@wavegrid/jetstream';

import { type Flags, getStore, resolveProjectName } from '../project';

const usage = 'Usage: wavegrid jetstream status|on|off|toggle|key <id> [--project <name>]';

export async function runJetstream([action, id]: string[], flags: Flags): Promise<void> {
  if (flags.help || flags.h || !id || !['status', 'on', 'off', 'toggle', 'key'].includes(action)) {
    console.log(usage);
    if (action && !flags.help && !flags.h) process.exitCode = 1;
    return;
  }
  const store = getStore();
  const project = resolveProjectName(store, flags);
  const { plugs } = parseJetstreamConfig(store.getProjectConfig(project)?.jetstream);
  const plug = plugs.find(plug => plug.id === id);
  if (!plug) throw new Error('Unknown Jetstream plug');
  if (action === 'key') {
    if (plug.transport !== 'tuya') throw new Error('Only Tuya plugs require a local key');
    const key = process.env.WAVEGRID_JETSTREAM_LOCAL_KEY;
    if (!key) throw new Error('Set WAVEGRID_JETSTREAM_LOCAL_KEY before storing a Tuya local key');
    store.setJetstreamLocalKey(project, id, key);
    console.log('Jetstream local key saved.');
    return;
  }
  const execute = directJetstreamExecutor(plugs, id => store.getJetstreamLocalKey(project, id));
  const status = await execute(id, action === 'status' ? { action: 'refresh' } :
    action === 'toggle' ? { action } : { action: 'set', on: action === 'on' });
  console.log(`${plug.label}: ${status.on ? 'on' : 'off'}`);
  console.log(JSON.stringify(status));
}
