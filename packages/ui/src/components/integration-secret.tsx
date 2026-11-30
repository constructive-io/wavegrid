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
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2">
        {label}
        <input className="w-36 rounded border border-white/30 px-1" type="password" autoComplete="new-password" value={value}
          disabled={busy || status?.environment} onChange={e => setValue(e.target.value)} />
      </label>
      <span>{status?.set ? `Set${status.last4 ? ` (••••${status.last4})` : ''}${status.environment ? ' via environment' : ''}` : 'Not set'}</span>
      <button type="button" disabled={busy || status?.environment || !value.trim()} onClick={() => {
        void save(value).then(saved => { if (saved) setValue(''); });
      }}>Save</button>
      <button type="button" disabled={busy || !status?.set || status.environment} onClick={() => {
        void save(null).then(saved => { if (saved) setValue(''); });
      }}>Clear</button>
      <a className="underline" href={url} target="_blank" rel="noreferrer">Get credentials</a>
    </div>
  );
}
