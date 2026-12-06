import type { JetstreamStatusMessage } from '@wavegrid/jetstream-ui';
import type { OutletPanelConfig } from '@wavegrid/layout/client';
import type { ShellyStatusMessage } from '@wavegrid/shelly-ui';

interface OutletPanelsProps {
  panels: OutletPanelConfig[];
  connected: boolean;
  shelly?: ShellyStatusMessage;
  jetstream?: JetstreamStatusMessage;
  send: (message: Record<string, unknown>) => void;
}

type Outlet = OutletPanelConfig['outlets'][number];
type OutletState = Outlet & { on: boolean | null; status: string; ready: boolean };

function outletState(outlet: Outlet, { connected, shelly, jetstream }: Omit<OutletPanelsProps, 'panels' | 'send'>): OutletState {
  const source = outlet.driver === 'shelly' ? shelly : jetstream;
  const plug = source?.plugs.find(plug => plug.id === outlet.plugId);
  const on = connected && plug?.online ? plug.on : null;
  const blocked = outlet.driver === 'shelly' && !!shelly?.running;
  const status = !connected ? 'Disconnected' : !plug ? 'Unavailable' : !plug.online ? 'Offline' :
    plug.busy ? 'Updating' : blocked ? 'Sequence running' : on === null ? 'Unknown' : on ? 'On' : 'Off';
  return { ...outlet, on, status, ready: on !== null && !plug?.busy && !blocked };
}

export function outletCommands(outlets: Pick<OutletState, 'driver' | 'plugId' | 'ready' | 'on'>[], on: boolean) {
  if (outlets.some(outlet => !outlet.ready)) return [];
  return outlets.filter(outlet => outlet.on !== on).map(({ driver, plugId }) => ({
    type: driver === 'shelly' ? 'shelly_control' : 'jetstream_control', action: 'set', id: plugId, on
  }));
}

const button = 'min-h-11 rounded-lg border border-border px-3 font-medium transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-45';

export function OutletPanels({ panels, send, ...status }: OutletPanelsProps) {
  return (
    <div className="max-h-[45dvh] shrink-0 space-y-2 overflow-y-auto px-3 pb-2 pt-1 sm:px-5">
      {panels.map(panel => {
        const outlets = panel.outlets.map(outlet => outletState(outlet, status));
        const allOn = outletCommands(outlets, true);
        const allOff = outletCommands(outlets, false);
        const countOn = outlets.filter(outlet => outlet.on === true).length;
        const unknown = outlets.filter(outlet => outlet.on === null).length;
        return (
          <details key={panel.id} className="@container rounded-xl border border-border bg-surface short-phone:relative">
            <summary className="min-h-11 cursor-pointer rounded-xl px-3 py-2.5 font-semibold focus-visible:ring-2 focus-visible:ring-accent short-phone:w-40 short-phone:truncate short-phone:text-sm/6">
              {panel.label}
              <span className="ml-2 text-xs font-medium text-text-2 short-phone:hidden">
                {countOn} on · {unknown > 0 ? `${unknown} unavailable` : `${outlets.length} outlets`}
              </span>
            </summary>
            <section aria-label={panel.label} className="space-y-2 border-t border-border p-3 short-phone:absolute short-phone:inset-y-0 short-phone:right-0 short-phone:left-40 short-phone:flex short-phone:space-y-0 short-phone:gap-2 short-phone:overflow-x-auto short-phone:overflow-y-hidden short-phone:border-t-0 short-phone:p-0 short-phone:[scrollbar-width:none]">
              <div className="grid grid-cols-2 gap-2 @md:flex short-phone:flex short-phone:shrink-0 short-phone:whitespace-nowrap">
                <button type="button" className={button} disabled={!allOn.length} onClick={() => allOn.forEach(send)}>All on</button>
                <button type="button" className={button} disabled={!allOff.length} onClick={() => allOff.forEach(send)}>All off</button>
              </div>
              <ul className="grid grid-cols-1 gap-2 @sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] short-phone:flex short-phone:shrink-0">
                {outlets.map(outlet => (
                  <li key={`${outlet.driver}:${outlet.plugId}`} className="min-w-0 short-phone:min-w-28 short-phone:max-w-48">
                    <button type="button" role="switch" aria-label={outlet.label} aria-checked={outlet.on === true}
                      className={`${button} flex w-full items-center justify-between gap-2 text-left ${outlet.on === true ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200' : ''}`}
                      disabled={!outlet.ready} onClick={() => outletCommands([outlet], !outlet.on).forEach(send)}>
                      <span className="min-w-0 grow [overflow-wrap:anywhere] short-phone:truncate">{outlet.label}</span>
                      <span className="shrink-0 text-xs">{outlet.status}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </details>
        );
      })}
    </div>
  );
}
