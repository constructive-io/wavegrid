import { Button } from '@constructive-io/ui/button';
import L from 'leaflet';
import { LocateFixed, Play, Route, Scan } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { AircraftLayer } from './aircraft-layer';
import { DEFAULT_CONFIG, type RadarState } from './model';

export function FlightMap({
  state,
  selected,
  onSelect,
}: {
  state: RadarState;
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | undefined>(undefined);
  const layer = useRef<L.LayerGroup | undefined>(undefined);
  const aircraft = useRef<AircraftLayer | undefined>(undefined);
  const [trails, setTrails] = useState(true);
  const [motion, setMotion] = useState(true);
  const reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;
  const { lat, lon, radiusYards } = state.config;
  const feedSite = `${state.mode}:${lat}:${lon}:${state.config.searchRadiusNm}`;
  const siteName =
    lat === DEFAULT_CONFIG.lat && lon === DEFAULT_CONFIG.lon
      ? 'Civic Center Plaza'
      : 'Custom monitoring site';

  useEffect(() => {
    if (!element.current) return;
    const instance = L.map(element.current, {
      center: [lat, lon],
      zoom: 13,
      zoomControl: false,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(instance);
    L.control.zoom({ position: 'bottomright' }).addTo(instance);
    L.control.scale({ position: 'bottomleft', imperial: true }).addTo(instance);
    map.current = instance;
    layer.current = L.layerGroup().addTo(instance);
    aircraft.current = new AircraftLayer(instance);
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(element.current);
    return () => {
      observer.disconnect();
      aircraft.current?.clear();
      aircraft.current = undefined;
      instance.remove();
      map.current = undefined;
    };
    // The map persists while polling; site changes are handled below.
  }, []);

  useEffect(() => {
    map.current?.setView([lat, lon]);
  }, [lat, lon]);

  useEffect(() => {
    const overlays = layer.current;
    if (!overlays) return;
    overlays.clearLayers();
    L.circle([lat, lon], {
      radius: radiusYards * 0.9144,
      color: '#ffbb64',
      weight: 2,
      fillOpacity: 0.16,
      dashArray: '5 5',
    }).addTo(overlays);
    L.circleMarker([lat, lon], {
      radius: 5,
      color: '#fff',
      fillColor: '#ffbb64',
      fillOpacity: 1,
      weight: 2,
    })
      .bindTooltip(`Monitoring site · ${radiusYards} yd zone`, {
        direction: 'top',
      })
      .addTo(overlays);
  }, [lat, lon, radiusYards]);

  useEffect(() => {
    aircraft.current?.clear();
  }, [feedSite]);

  useEffect(() => {
    aircraft.current?.update(state.tracks, selected, onSelect, {
      trails,
      motion: motion && !reducedMotion && !state.error,
    });
  }, [
    state.tracks,
    selected,
    onSelect,
    trails,
    motion,
    reducedMotion,
    state.error,
    feedSite,
  ]);

  return (
    <div className="map-shell">
      <div
        ref={element}
        className="flight-map"
        role="region"
        aria-label={`Aircraft map: ${siteName}`}
      />
      <div className="map-heading">
        <span className="eyebrow">MONITORING SITE</span>
        <strong>{siteName}</strong>
        <span>
          {Math.abs(lat).toFixed(4)}° {lat >= 0 ? 'N' : 'S'} /{' '}
          {Math.abs(lon).toFixed(4)}° {lon >= 0 ? 'E' : 'W'}
        </span>
      </div>
      <div className="map-tools">
        <div className="map-actions">
          <Button
            size="sm"
            variant="outline"
            onClick={() => map.current?.setView([lat, lon], 17)}
          >
            <LocateFixed />
            Critical zone
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => map.current?.setView([lat, lon], 11)}
          >
            <Scan />
            Regional view
          </Button>
        </div>
        <div
          className="map-visualization"
          aria-label="Aircraft display controls"
        >
          <Button
            size="sm"
            variant="outline"
            aria-pressed={trails}
            onClick={() => setTrails(!trails)}
          >
            <Route /> Trails
          </Button>
          <Button
            size="sm"
            variant="outline"
            aria-pressed={motion && !reducedMotion}
            disabled={reducedMotion}
            title="Smooth movement between reported positions; respects reduced motion"
            onClick={() => setMotion(!motion)}
          >
            <Play /> Motion
          </Button>
        </div>
        <div className="map-legend">
          <span>
            <i className="dot amber" />
            Critical zone · {radiusYards} yd
          </span>
          <span>
            <i className="dot mint" />
            Interpolated aircraft
          </span>
          <span>
            <i className="trail-key" />
            Observed trail · 5 min
          </span>
        </div>
      </div>
    </div>
  );
}
