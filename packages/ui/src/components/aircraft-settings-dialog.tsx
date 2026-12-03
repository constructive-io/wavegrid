import { type ReactNode, useEffect, useRef } from 'react';

export function AircraftSettingsDialog({ children, close }: { children: ReactNode; close(): void }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section ref={ref} id="aircraft-settings-panel" role="dialog" aria-modal="false" aria-labelledby="aircraft-settings-title" tabIndex={-1}
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } }}
      className="mx-auto mb-2 min-h-0 w-[calc(100%-1rem)] max-w-2xl overflow-y-auto overscroll-contain rounded-3xl border border-white/20 bg-surface-2 text-text shadow-2xl focus-visible:ring-2 focus-visible:ring-sky-300">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-surface-2 px-4 py-3 sm:px-6">
        <div>
          <p className="text-xs font-semibold tracking-wide text-sky-300">Aircraft safety</p>
          <h2 id="aircraft-settings-title" className="text-xl font-semibold tracking-tight sm:text-2xl">Monitoring settings</h2>
        </div>
        <button type="button" onClick={close} className="min-h-11 shrink-0 rounded-xl border border-white/10 bg-white/5 px-3 text-sm font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-sky-300">
          Done
        </button>
      </header>
      {children}
    </section>
  );
}
