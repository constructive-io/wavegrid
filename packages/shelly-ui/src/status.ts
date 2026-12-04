import type { ShellyPlugStatus, ShellyStatusMessage } from '@wavegrid/shelly';

export function parseShellyStatus(message: Record<string, unknown>): ShellyStatusMessage | undefined {
  if (message.type !== 'shelly_status' || !Array.isArray(message.plugs)) return;
  const plugs = message.plugs.filter((plug): plug is ShellyPlugStatus =>
    !!plug && typeof plug.id === 'string' && typeof plug.label === 'string' &&
    typeof plug.online === 'boolean' && typeof plug.busy === 'boolean' &&
    (plug.on === null || typeof plug.on === 'boolean') &&
    (plug.group === undefined || typeof plug.group === 'string'));
  const running = message.running === 'burst' || message.running === 'wave' || message.running === 'stopping' ? message.running : null;
  return { type: 'shelly_status', plugs, running };
}
