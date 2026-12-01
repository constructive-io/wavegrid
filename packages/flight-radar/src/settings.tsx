import { Button } from '@constructive-io/ui/button';
import { Input } from '@constructive-io/ui/input';
import { Label } from '@constructive-io/ui/label';
import { useState } from 'react';

import { DEFAULT_CONFIG, type RadarConfig } from './model';

const configDraft = (config: RadarConfig) => ({
  lat: String(config.lat),
  lon: String(config.lon),
  radiusYards: String(config.radiusYards),
  searchRadiusNm: String(config.searchRadiusNm),
  pollSeconds: String(config.pollSeconds),
  holdMinutes: String(config.holdMinutes),
  release: config.release
});

export function Settings({
  config,
  disabled,
  onSave
}: {
  config: RadarConfig;
  disabled: boolean;
  onSave: (cfg: RadarConfig) => Promise<void>;
}) {
  const [draft, setDraft] = useState(() => configDraft(config));
  const field = (
    key: keyof Omit<RadarConfig, 'release'>,
    name: string,
    min: number,
    max: number,
    step = 'any'
  ) => (
    <div className="field" key={key}>
      <Label htmlFor={key}>{name}</Label>
      <Input
        id={key}
        name={key}
        type="number"
        required
        min={min}
        max={max}
        step={step}
        value={draft[key]}
        onChange={(e) =>
          setDraft({
            ...draft,
            [key]: e.target.value
          })
        }
      />
    </div>
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void onSave({
          ...draft,
          lat: Number(draft.lat),
          lon: Number(draft.lon),
          radiusYards: Number(draft.radiusYards),
          searchRadiusNm: Number(draft.searchRadiusNm),
          pollSeconds: Number(draft.pollSeconds),
          holdMinutes: Number(draft.holdMinutes)
        });
      }}
    >
      <div className="settings-grid">
        {field('lat', 'Latitude', -90, 90)}
        {field('lon', 'Longitude', -180, 180)}
        {field('radiusYards', 'Critical radius (yards)', 21, 20000)}
        {field('searchRadiusNm', 'Feed radius (nautical miles)', 1, 200)}
        {field('pollSeconds', 'Live poll interval (seconds)', 5, 120)}
        {field('holdMinutes', 'Clear hold (minutes)', 0.1, 10)}
      </div>
      <div className="field release-field">
        <Label htmlFor="release">Release blackout</Label>
        <select
          id="release"
          value={draft.release}
          onChange={(e) =>
            setDraft({
              ...draft,
              release: e.target.value as RadarConfig['release']
            })
          }
        >
          <option value="after-hold">
            After continuous clear hold (default: 10 minutes)
          </option>
          <option value="on-exit">
            When aircraft leaves and a new clear feed arrives
          </option>
        </select>
      </div>
      <p className="hint">
        All altitudes count. The radius is horizontal distance, not height.
        Changes restart the simulation and clear hold, but preserve manual blackout.
      </p>
      <div className="form-actions">
        <Button type="submit" disabled={disabled}>
          Apply settings
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => setDraft(configDraft(DEFAULT_CONFIG))}
          disabled={disabled}
        >
          Reset fields
        </Button>
      </div>
    </form>
  );
}
