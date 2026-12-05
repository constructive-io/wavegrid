import type { JetstreamPlugStatus } from '@wavegrid/jetstream';

import type { JetstreamStatusMessage } from './status.js';

interface JetstreamTabProps {
  jetstream?: JetstreamStatusMessage;
  connected?: boolean;
  send: (message: Record<string, unknown>) => void;
}

const meter = [['watts', 'W'], ['volts', 'V'], ['amps', 'A'], ['kWh', 'kWh']] as const;
const button = 'min-h-12 rounded-xl border border-white/15 px-3 py-2 font-semibold disabled:opacity-45';

function Measurements({ plug }: { plug: JetstreamPlugStatus }) {
  const values = meter.flatMap(([key, unit]) => plug[key] === undefined ? [] : [`${plug[key]} ${unit}`]);
  return values.length ? <p>{values.join(' · ')}</p> : null;
}

export function JetstreamTab({ jetstream, connected, send }: JetstreamTabProps) {
  return (
    <section aria-label="Jetstream smart plugs" className="space-y-3">
      {!connected && <p role="status">Disconnected</p>}
      {connected && !jetstream && <p role="status">Waiting for plug status…</p>}
      {jetstream?.plugs.map(plug => (
        <article className="space-y-2 rounded-xl border border-white/10 p-3" key={plug.id}>
          <h3 className="break-words font-semibold">{plug.label}</h3>
          <p role="status" className="text-sm text-text-2">
            {!connected || !plug.online || plug.on === null ? 'Offline' : plug.busy ? 'Updating…' : plug.on ? 'On' : 'Off'}
          </p>
          {connected && plug.online && <Measurements plug={plug} />}
          <div className="grid grid-cols-2 gap-2">
            {([true, false] as const).map(on => (
              <button key={String(on)} type="button" disabled={!connected || plug.busy || !plug.online}
                className={`${button} ${connected && plug.on === on ? 'bg-emerald-500/20' : 'bg-white/5'}`}
                aria-label={`${plug.label} ${on ? 'on' : 'off'}`} aria-pressed={connected && plug.on === on}
                onClick={() => send({ type: 'jetstream_control', id: plug.id, action: 'set', on })}>
                {on ? 'On' : 'Off'}
              </button>
            ))}
          </div>
          <details className="rounded-xl border border-white/10 px-3">
            <summary className="min-h-12 cursor-pointer py-3 font-medium">Advanced</summary>
            <p className="pb-2 text-sm text-text-2">{plug.transport === 'tuya' ? `Tuya LAN ${plug.version ?? '3.3'} · Local key managed in WaveGrid secrets` :
              'Tasmota HTTP · No key required'}</p>
            <button type="button" className={`${button} mb-3 bg-white/5`} disabled={!connected || plug.busy} onClick={() =>
              send({ type: 'jetstream_control', id: plug.id, action: 'refresh' })}>Refresh</button>
          </details>
        </article>
      ))}
    </section>
  );
}

export const jetstreamTab = {
  id: 'jetstream',
  label: 'Jetstream',
  showWhen: 'always' as const,
  render: (props: JetstreamTabProps) => <JetstreamTab {...props} />
};
