import { type ReactNode, useLayoutEffect, useRef } from 'react';

export function AircraftSettingsDialog({ children, close }: { children: ReactNode; close(): void }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const sheet = ref.current;
    const anchor = sheet?.parentElement;
    if (!sheet || !anchor) return;
    const viewport = window.visualViewport;
    const fit = () => {
      const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      sheet.style.maxHeight = `${Math.max(0, bottom - anchor.getBoundingClientRect().bottom - 8)}px`;
    };
    fit();
    sheet.focus({ preventScroll: true });
    const observer = new ResizeObserver(fit);
    observer.observe(anchor);
    window.addEventListener('resize', fit);
    viewport?.addEventListener('resize', fit);
    viewport?.addEventListener('scroll', fit);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fit);
      viewport?.removeEventListener('resize', fit);
      viewport?.removeEventListener('scroll', fit);
    };
  }, []);

  return (
    <section ref={ref} id="aircraft-settings-panel" role="dialog" aria-modal="false" aria-labelledby="aircraft-settings-title" tabIndex={-1}
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } }}
      className="absolute inset-x-2 top-full mx-auto max-w-2xl overflow-y-auto overscroll-contain rounded-3xl border border-white/20 bg-surface-2 text-text shadow-2xl outline-none sm:inset-x-4">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/10 bg-surface-2 px-4 py-3 sm:px-6">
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
