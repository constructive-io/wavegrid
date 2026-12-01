import { Button } from '@constructive-io/ui/button';
import L from 'leaflet';
import { LocateFixed, Scan } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { DEFAULT_CONFIG, type RadarState } from './model';

export function FlightMap({
  state,
  selected,
  onSelect
}: {
  state: RadarState;
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | undefined>(undefined);
  const layer = useRef<L.LayerGroup | undefined>(undefined);
  const markers = useRef(new Map<string, L.Marker>());
  const { lat, lon, radiusYards } = state.config;
  const siteName = lat === DEFAULT_CONFIG.lat && lon === DEFAULT_CONFIG.lon
    ? 'Civic Center Plaza'
    : 'Custom monitoring site';

  useEffect(() => {
    if (!element.current) return;
    const instance = L.map(element.current, {
      center: [lat, lon],
      zoom: 13,
      zoomControl: false
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19
    }).addTo(instance);
    L.control.zoom({ position: 'bottomright' }).addTo(instance);
    L.control.scale({ position: 'bottomleft', imperial: true }).addTo(instance);
    map.current = instance;
    layer.current = L.layerGroup().addTo(instance);
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(element.current);
    return () => {
      observer.disconnect();
      instance.remove();
      markers.current.clear();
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
      dashArray: '5 5'
    }).addTo(overlays);
    L.circleMarker([lat, lon], {
      radius: 5,
      color: '#fff',
      fillColor: '#ffbb64',
      fillOpacity: 1,
      weight: 2
    })
      .bindTooltip(`Monitoring site · ${radiusYards} yd zone`, {
        direction: 'top'
      })
      .addTo(overlays);
  }, [lat, lon, radiusYards]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const ids = new Set(state.tracks.map(track => track.id));
    for (const [id, marker] of markers.current) {
      if (!ids.has(id)) {
        marker.remove();
        markers.current.delete(id);
      }
    }
    for (const track of state.tracks) {
      const icon = L.divIcon({
        className: `aircraft-marker ${track.inZone ? 'threat' : ''} ${track.stale ? 'stale' : ''} ${selected === track.id ? 'selected' : ''}`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        html: `<svg viewBox="0 0 24 24" style="transform:rotate(${track.trackDeg ?? 0}deg)" aria-hidden="true"><path d="M12 2l2 7 7 5v2l-7-2v5l3 2v1l-5-1-5 1v-1l3-2v-5l-7 2v-2l7-5z"/></svg>`
      });
      const text = document.createElement('div');
      text.textContent = `${track.id} · ${Math.round(track.distanceYards).toLocaleString()} yd from site · ${track.barometricFt === undefined ? 'altitude unknown' : `${track.barometricFt.toLocaleString()} ft barometric`}${track.stale ? ' · STALE' : ''}`;
      const existing = markers.current.get(track.id);
      if (existing) {
        existing.setLatLng([track.lat, track.lon]).setIcon(icon).setPopupContent(text);
      } else {
        const marker = L.marker([track.lat, track.lon], {
          icon,
          title: track.id,
          alt: `Aircraft ${track.id}`
        })
          .bindPopup(text, { autoPan: false })
          .on('click', () => onSelect(track.id))
          .addTo(instance);
        markers.current.set(track.id, marker);
      }
    }
  }, [state.tracks, selected, onSelect]);

  useEffect(() => {
    if (selected) markers.current.get(selected)?.openPopup();
  }, [selected]);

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
      <div className="map-legend">
        <span>
          <i className="dot amber" />
          Critical zone · {radiusYards} yd
        </span>
        <span>
          <i className="dot mint" />
          Aircraft position
        </span>
      </div>
    </div>
  );
}
