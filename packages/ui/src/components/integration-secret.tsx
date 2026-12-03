import { useState } from 'react';

export interface IntegrationSecretStatus {
  set: boolean;
  last4?: string;
  environment: boolean;
}

export function IntegrationSecret({ label, status, url, save, busy }: {
  label: string;
  status?: IntegrationSecretStatus;
  url: string;
  save(value: string | null): Promise<boolean>;
  busy: boolean;
}) {
  const [value, setValue] = useState('');
  return (
    <div className="flex flex-wrap items-end gap-x-2 gap-y-1 rounded-xl border border-white/10 p-2">
      <label className="grid min-w-0 gap-1 text-sm">
        {label}
        <input className="min-h-11 w-36 max-w-full rounded-xl border border-white/15 bg-surface px-3 text-base" type="password" autoComplete="new-password" value={value}
          disabled={busy || status?.environment} onChange={e => setValue(e.target.value)} />
      </label>
      <span className="self-center text-sm text-slate-300">{status?.set ? `Set${status.last4 ? ` (••••${status.last4})` : ''}${status.environment ? ' via environment' : ''}` : 'Not set'}</span>
      <button type="button" className="min-h-11 min-w-11 rounded-lg px-2 text-sm hover:bg-white/10 disabled:opacity-50" disabled={busy || status?.environment || !value.trim()} onClick={() => {
        void save(value).then(saved => { if (saved) setValue(''); });
      }}>Save</button>
      <button type="button" className="min-h-11 min-w-11 rounded-lg px-2 text-sm hover:bg-white/10 disabled:opacity-50" disabled={busy || !status?.set || status.environment} onClick={() => {
        void save(null).then(saved => { if (saved) setValue(''); });
      }}>Clear</button>
      <a className="inline-flex min-h-11 items-center px-2 text-sm underline" href={url} target="_blank" rel="noreferrer">Get credentials</a>
    </div>
  );
}
