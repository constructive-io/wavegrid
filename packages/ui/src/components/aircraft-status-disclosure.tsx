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

export function keepAircraftSettingsOpen(open: boolean, status: AircraftStatus | undefined, connected: boolean) {
  return open && (!status || showAircraftControl(status, connected));
}

/** When acknowledgment is not required, treat the warning as already acknowledged for UI gating. */
export function warningNeedsAcknowledgement(warning: NonNullable<AircraftStatus['warning']>): boolean {
  return warning.acknowledgementRequired === true && !warning.acknowledgedBy;
}

export function aircraftDisclosure(input: DisclosureInput, previous?: DisclosureState, action?: 'expand' | 'collapse') {
  const { airspace, warning, pinned } = input;
  const warningId = warning?.id;
  const calm = airspace === 'CLEAR' || airspace === 'DISABLED';
  const awaitingAck = !!warning && warningNeedsAcknowledgement(warning);
  const canCollapse = !pinned && (warning ? !awaitingAck : airspace !== 'UNKNOWN');
  let state = previous?.airspace === airspace && previous.warningId === warningId
    ? previous : { airspace, warningId, manuallyOpen: previous?.manuallyOpen ?? false, dismissed: false };
  if (action === 'expand') state = { ...state, manuallyOpen: true, dismissed: false };
  if (action === 'collapse' && canCollapse) state = { ...state, manuallyOpen: false, dismissed: true };
  // Unacknowledged required warnings keep the card open; optional-ack warnings do not.
  const expanded = !canCollapse || state.manuallyOpen || ((!calm || awaitingAck) && !state.dismissed);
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

export function AircraftToolbarButton({ label, tone, expanded, canCollapse, onToggle, buttonRef }: {
  label: string;
  tone: 'neutral' | 'caution' | 'danger';
  expanded: boolean;
  canCollapse: boolean;
  onToggle(): void;
  buttonRef: Ref<HTMLButtonElement>;
}) {
  const color = { neutral: 'text-text-2', caution: 'text-amber-300', danger: 'text-rose-300 motion-safe:animate-pulse' }[tone];
  return (
    <button ref={buttonRef} type="button" aria-label={`Aircraft safety: ${label}`} title={`Aircraft safety: ${label}`}
      aria-expanded={expanded} aria-disabled={expanded && !canCollapse}
      onClick={() => { if (!expanded || canCollapse) onToggle(); }}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] border border-transparent bg-surface-2 motion-safe:transition-colors hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-accent aria-expanded:border-accent/40">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
        strokeLinecap="round" strokeLinejoin="round" className={color}>
        <path d="M12 3c-1 0-2 1-2 2v4l-7 4v2l7-2v4l-2 2v2l4-1 4 1v-2l-2-2v-4l7 2v-2l-7-4V5c0-1-1-2-2-2Z" />
      </svg>
    </button>
  );
}
