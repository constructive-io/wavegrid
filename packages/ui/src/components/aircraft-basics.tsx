import { useId } from 'react';

const PRESETS = [1, 2, 5, 10];
const SLIDER_MIN = 0.25;
const SLIDER_MAX = 25;
const inputStyle = 'min-h-11 min-w-0 rounded-xl border border-white/15 bg-black/20 px-3 text-base tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-sky-300';
const controlStyle = 'min-h-11 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-sky-300 disabled:opacity-50';

export interface AircraftBasicsDraft {
  enabled: boolean;
  lat: string;
  lon: string;
  radiusMi: string;
}

export function AircraftMonitoringSwitch({ checked, disabled, onChange }: {
  checked: boolean;
  disabled?: boolean;
  onChange(checked: boolean): void;
}) {
  const id = useId();
  return (
    <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 rounded-2xl bg-white/[0.05] px-4 py-2 has-disabled:opacity-55">
      <span className="min-w-0">
        <span id={id} className="block text-base font-semibold">Aircraft feed</span>
        <span className="block text-sm opacity-75">Off pauses every provider request. Lasers stay off while paused; WaveGrid itself keeps running.</span>
      </span>
      <span className="relative flex h-11 min-w-13 items-center">
        <input type="checkbox" role="switch" aria-labelledby={id} checked={checked} disabled={disabled}
          onChange={event => onChange(event.target.checked)} className="peer sr-only" />
        <span aria-hidden="true" className="h-8 w-13 rounded-full bg-white/20 transition-colors peer-checked:bg-sky-500 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-300" />
        <span aria-hidden="true" className="pointer-events-none absolute left-1 h-6 w-6 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

export function AircraftBasicsFields({ value, onChange, disabled, required, errorId, siteOnly }: {
  value: AircraftBasicsDraft;
  onChange(change: Partial<AircraftBasicsDraft>): void;
  disabled?: boolean;
  required?: boolean;
  errorId?: string;
  siteOnly?: boolean;
}) {
  const id = useId();
  const radius = Number(value.radiusMi);
  const sliderValue = Math.min(SLIDER_MAX, Math.max(SLIDER_MIN, radius || SLIDER_MIN));
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-4 disabled:opacity-55" aria-describedby={errorId}>
      <legend className="sr-only">Basic aircraft settings</legend>
      {!siteOnly && <AircraftMonitoringSwitch checked={value.enabled} onChange={enabled => onChange({ enabled })} />}
      <div className="grid grid-cols-2 gap-3">
        {([['lat', 'Latitude'], ['lon', 'Longitude']] as const).map(([field, label]) => (
          <label key={field} className="grid min-w-0 gap-1.5 text-sm font-medium">
            {label}
            <input id={`aircraft-${field}`} name={field} type="number" step="any" required={required} value={value[field]}
              placeholder={field === 'lat' ? '37.77' : '−122.42'} className={inputStyle}
              onChange={event => onChange({ [field]: event.target.value })} />
          </label>
        ))}
      </div>
      {!siteOnly && <div className="space-y-2 rounded-2xl bg-white/[0.05] p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={`${id}-radius-slider`} className="text-base font-semibold">Protected radius</label>
          <label className="flex items-center gap-1.5 text-sm font-medium">
            <span className="sr-only">Protected radius (mi)</span>
            <input id="aircraft-radiusMi" type="number" step="any" name="radiusMi" required={required} value={value.radiusMi}
              placeholder="—" className={`${inputStyle} w-22 text-right font-semibold`}
              onChange={event => onChange({ radiusMi: event.target.value })} />
            <span aria-hidden="true">mi</span>
          </label>
        </div>
        <input id={`${id}-radius-slider`} type="range" min={SLIDER_MIN} max={SLIDER_MAX} step={0.25}
          aria-valuetext={`${sliderValue} mi`} value={sliderValue}
          onChange={event => onChange({ radiusMi: event.target.value })}
          className="w-full cursor-pointer rounded-xl accent-sky-400 focus-visible:ring-2 focus-visible:ring-sky-300" style={{ height: 44 }} />
        <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
          {PRESETS.map(miles => (
            <button key={miles} type="button" aria-pressed={radius === miles} onClick={() => onChange({ radiusMi: String(miles) })}
              className={`${controlStyle} border px-1 text-sm font-semibold ${radius === miles
                ? 'border-sky-400/70 bg-sky-400/20 text-sky-200' : 'border-white/10 bg-white/[0.05] hover:bg-white/10'}`}>
              {miles} mi
            </button>
          ))}
        </div>
      </div>}
    </fieldset>
  );
}
