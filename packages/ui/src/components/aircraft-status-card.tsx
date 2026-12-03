import type { ReactNode } from 'react';

const TONES = {
  clear: { surface: 'border-emerald-400/25 from-emerald-400/12', icon: 'bg-emerald-400/15 text-emerald-300', mark: 'm6 12 4 4 8-8' },
  danger: { surface: 'border-rose-400/30 from-rose-400/15', icon: 'bg-rose-400/15 text-rose-300', mark: 'M12 7v6m0 4h.01' },
  caution: { surface: 'border-amber-400/25 from-amber-400/12', icon: 'bg-amber-400/15 text-amber-200', mark: 'M9 9a3 3 0 1 1 4 2.83c-.63.23-1 .7-1 1.37v.8m0 3h.01' },
  neutral: { surface: 'border-white/12 from-white/6', icon: 'bg-white/10 text-slate-300', mark: 'M7 12h10' }
};

export function AircraftStatusCard({ title, tone, mode, radius, actions, warningAction, children }: {
  title: string;
  tone: keyof typeof TONES;
  mode: string;
  radius?: string;
  actions: ReactNode;
  warningAction?: ReactNode;
  children?: ReactNode;
}) {
  const theme = TONES[tone];
  return (
    <section aria-label="Aircraft safety" className={`mx-2 my-1.5 shrink-0 rounded-2xl border bg-gradient-to-br to-surface-2 p-2.5 motion-safe:transition-opacity motion-safe:duration-150 motion-safe:starting:opacity-75 sm:mx-4 sm:px-4 sm:py-3 ${theme.surface}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-start gap-2.5 sm:items-center sm:gap-3">
          <div className={`grid size-10 shrink-0 place-items-center rounded-xl sm:size-11 ${theme.icon}`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
              strokeLinecap="round" strokeLinejoin="round" className="size-6">
              <circle cx="12" cy="12" r="9.5" />
              <path d={theme.mark} />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-xs font-semibold tracking-wide text-slate-300">Aircraft safety</span>
              <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] leading-none text-slate-200">{mode}</span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
              <span role="status" className="text-lg leading-tight font-semibold tracking-tight text-white sm:text-xl">{title}</span>
              {radius && <span className="text-xs text-slate-300 sm:text-sm">{radius} protected radius</span>}
            </div>
          </div>
        </div>
        {actions}
      </div>
      {warningAction}
      {children}
    </section>
  );
}
