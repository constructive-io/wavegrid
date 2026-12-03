import { type ReactNode, useEffect, useRef } from 'react';

export function AircraftSettingsDialog({ children, close }: { children: ReactNode; close(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby="aircraft-settings-title" onCancel={event => { event.preventDefault(); close(); }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[90dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-t-3xl border border-white/15 bg-surface-2 p-0 text-text shadow-2xl backdrop:bg-black/70 sm:inset-y-0 sm:my-auto sm:h-fit sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)] sm:rounded-3xl">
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
    </dialog>
  );
}
