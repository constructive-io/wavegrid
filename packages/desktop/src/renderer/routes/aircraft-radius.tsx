import { useId } from 'react';

import { Input } from '@/components/ui/input';

const ZONES = {
  protected: { label: 'Protected radius', text: 'text-red-400', accent: 'accent-red-400' },
  warning: { label: 'Warning radius', text: 'text-amber-400', accent: 'accent-amber-400' }
};

export function AircraftRadius({ zone, value, fallback, min = 0.012, max, disabled, onChange }: {
  zone: keyof typeof ZONES;
  value: string;
  fallback?: string;
  min?: number;
  max: number;
  disabled?: boolean;
  onChange(value: string): void;
}) {
  const id = useId();
  const { label, text, accent } = ZONES[zone];
  return (
    <div className='grid grid-cols-[7.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2'>
      <label htmlFor={id} className={`text-sm font-medium ${text}`}>{label}</label>
      <input id={id} type='range' min={min} max={max} step='any' value={Number(value || fallback) || min}
        disabled={disabled} className={`h-11 w-full min-w-0 cursor-pointer ${accent}`}
        onChange={event => onChange(String(Math.max(min, Number(Number(event.target.value).toFixed(3)))))} />
      <label className='flex items-center gap-1 text-sm'>
        <span className='sr-only'>{label} (mi)</span>
        <Input type='number' step='any' value={value} placeholder={fallback || '—'} disabled={disabled}
          className='h-11 w-24 px-2 text-right tabular-nums' onChange={event => onChange(event.target.value)}
          onBlur={() => { if (zone === 'warning' && value !== '' && Number(value) < min) onChange(String(min)); }} />
        <span aria-hidden='true'>mi</span>
      </label>
      {zone === 'warning' && <p className='text-muted-foreground col-span-3 text-xs'>
        Leave blank to use 1.5× the protected radius (up to the maximum).
      </p>}
    </div>
  );
}
