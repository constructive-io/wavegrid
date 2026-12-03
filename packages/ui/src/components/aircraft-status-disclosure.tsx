import { type Ref, useState } from 'react';

import type { AircraftStatus } from '@/lib/socket-state';

interface DisclosureInput {
  airspace: string;
  warning?: AircraftStatus['warning'];
  pinned: boolean;
}

interface DisclosureState {
  airspace: string;
  warningId?: string;
  manuallyOpen: boolean;
  dismissed: boolean;
}

export function showAircraftControl(status: AircraftStatus | undefined, connected: boolean) {
  return !!status && (status.airspace !== 'DISABLED' || (connected && !!status.warning));
}

export function aircraftDisclosure(input: DisclosureInput, previous?: DisclosureState, action?: 'expand' | 'collapse') {
  const { airspace, warning, pinned } = input;
  const warningId = warning?.id;
  const calm = airspace === 'CLEAR' || airspace === 'DISABLED';
  const canCollapse = !pinned && (warning ? !!warning.acknowledgedBy : airspace !== 'UNKNOWN');
  let state = previous?.airspace === airspace && previous.warningId === warningId
    ? previous : { airspace, warningId, manuallyOpen: previous?.manuallyOpen ?? false, dismissed: false };
  if (action === 'expand') state = { ...state, manuallyOpen: true, dismissed: false };
  if (action === 'collapse' && canCollapse) state = { ...state, manuallyOpen: false, dismissed: true };
  const expanded = !canCollapse || state.manuallyOpen || ((!calm || !!warning) && !state.dismissed);
  return { state, expanded, canCollapse };
}

export function useAircraftDisclosure(input: DisclosureInput) {
  const [state, setState] = useState(() => aircraftDisclosure(input).state);
  const next = aircraftDisclosure(input, state);
  if (next.state !== state) setState(next.state);
  return {
    ...next,
    expand: () => setState(current => aircraftDisclosure(input, current, 'expand').state),
    collapse: () => setState(current => aircraftDisclosure(input, current, 'collapse').state)
  };
}

export function AircraftStatusPill({ label, mode, tone, onExpand, buttonRef }: {
  label: string;
  mode: string;
  tone: 'clear' | 'neutral' | 'caution' | 'danger';
  onExpand(): void;
  buttonRef: Ref<HTMLButtonElement>;
}) {
  const dot = { clear: 'bg-emerald-300', neutral: 'bg-slate-400', caution: 'bg-amber-300', danger: 'bg-rose-300' }[tone];
  return (
    <button ref={buttonRef} type="button" aria-expanded={false} onClick={onExpand}
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-surface-2 px-2.5 text-xs font-semibold whitespace-nowrap text-text transition-[opacity,background-color] duration-150 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-sky-300 motion-reduce:transition-none motion-safe:starting:opacity-75 sm:gap-2 sm:px-3 sm:text-sm">
      <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${dot}`} />
      <span className="sr-only">Aircraft safety: </span><span>{label}</span><span className="sr-only"> · {mode}</span>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="hidden sm:block">
        <path d="m4 6 4 4 4-4" />
      </svg>
    </button>
  );
}
