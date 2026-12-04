import type { ShellyStatusMessage } from '@wavegrid/shelly';
import { SHELLY_TIMING } from '@wavegrid/shelly/timing';
import { useState } from 'react';

const button = 'min-h-12 rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-semibold disabled:opacity-45';
const input = 'min-h-11 w-full min-w-0 rounded-lg border border-white/15 bg-black/30 px-2 text-white';

export interface PowerTabProps {
  status?: ShellyStatusMessage;
  connected: boolean;
  send: (msg: Record<string, unknown>) => void;
}

export function PowerTab({ status, connected, send }: PowerTabProps) {
  const [pulse, setPulse] = useState(String(SHELLY_TIMING.pulseSeconds));
  const [step, setStep] = useState(String(SHELLY_TIMING.stepSeconds));
  const [direction, setDirection] = useState('forward');
  const [group, setGroup] = useState('');
  const plugs = status?.plugs ?? [];
  const groups = [...new Set(plugs.flatMap(plug => plug.group ? [plug.group] : []))];
  const missingGroup = group !== '' && !groups.includes(group);
  const running = connected ? status?.running : null;
  const ready = connected && plugs.length > 0;
  const onlineTarget = plugs.some(plug => plug.online && (!group || plug.group === group));
  const validSeconds = (value: string, max: number) => Number(value) >= SHELLY_TIMING.minSeconds && Number(value) <= max;
  const action = (action: string, fields: Record<string, unknown> = {}) => send({ type: 'shelly_control', action, ...fields });
  const start = (kind: 'burst' | 'wave') => action(kind, {
    ...(group && { group }), pulseSeconds: Number(pulse),
    ...(kind === 'wave' && { stepSeconds: Number(step), direction })
  });
  const blocked = !ready || !onlineTarget || !!running || !validSeconds(pulse, SHELLY_TIMING.maxPulseSeconds);
  return (
    <section aria-label="Plug power" className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={button} disabled={blocked} onClick={() => start('burst')}>Burst</button>
        <button type="button" className={button} disabled={blocked || !validSeconds(step, SHELLY_TIMING.maxStepSeconds)} onClick={() => start('wave')}>Wave</button>
        <button type="button" className={`${button} col-span-2 text-red-200`} disabled={!ready || running === 'stopping'}
          onClick={() => action('stopAll')}>Stop all plugs</button>
      </div>
      <p role="status" className="text-sm text-text-2">
        {!connected ? 'Disconnected' : !status ? 'Waiting for plugs…' :
          running === 'stopping' ? 'Stopping plugs…' : running ? `${running === 'burst' ? 'Burst' : 'Wave'} running` :
            missingGroup ? 'Selected group is unavailable' : group ? `Target: ${group}` : 'Target: All plugs'}
      </p>
      <ul className="space-y-2">
        {plugs.map(plug => (
          <li key={plug.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 p-3">
            <div className="min-w-0">
              <div className="break-words font-medium">{plug.label}</div>
              <div className="text-sm text-text-2">{[plug.group, !connected || !plug.online ? 'Offline' : plug.busy ? 'Updating…' : 'Online'].filter(Boolean).join(' · ')}</div>
            </div>
            <button type="button" role="switch" aria-label={plug.label} aria-checked={connected && plug.on === true}
              className={`${button} min-w-16 ${connected && plug.on ? 'bg-emerald-500/20' : ''}`}
              disabled={!ready || !plug.online || plug.busy || !!running || plug.on === null}
              onClick={() => action('set', { id: plug.id, on: !plug.on })}>
              {!connected || plug.on === null ? '—' : plug.on ? 'On' : 'Off'}
            </button>
          </li>
        ))}
      </ul>
      <details className="@container rounded-xl border border-white/10 px-3">
        <summary className="cursor-pointer py-3 font-medium">Advanced</summary>
        <div className="grid min-w-0 grid-cols-1 gap-3 pb-3 @sm:grid-cols-2">
          <label className="grid min-w-0 gap-1 text-sm">Pulse (seconds)
            <input className={input} type="number" min={SHELLY_TIMING.minSeconds} max={SHELLY_TIMING.maxPulseSeconds}
              step="any" value={pulse} onChange={event => setPulse(event.target.value)} />
          </label>
          <label className="grid min-w-0 gap-1 text-sm">Step delay (seconds)
            <input className={input} type="number" min={SHELLY_TIMING.minSeconds} max={SHELLY_TIMING.maxStepSeconds}
              step="any" value={step} onChange={event => setStep(event.target.value)} />
          </label>
          <label className="grid min-w-0 gap-1 text-sm">Wave direction
            <select className={input} value={direction} onChange={event => setDirection(event.target.value)}>
              <option value="forward">Forward</option><option value="reverse">Reverse</option>
            </select>
          </label>
          {(groups.length > 0 || missingGroup) && <label className="grid min-w-0 gap-1 text-sm">Target
            <select className={input} value={group} onChange={event => setGroup(event.target.value)}>
              <option value="">All plugs</option>
              {missingGroup && <option value={group} disabled>{group} (unavailable)</option>}
              {groups.map(group => <option key={group} value={group}>{group}</option>)}
            </select>
          </label>}
        </div>
      </details>
    </section>
  );
}

export const powerTab = {
  id: 'power',
  label: 'Power',
  showWhen: 'always' as const,
  render: ({ connected, shelly, send }: { connected?: boolean; shelly?: ShellyStatusMessage; send: PowerTabProps['send'] }) => (
    <PowerTab connected={!!connected} status={shelly} send={send} />
  )
};
