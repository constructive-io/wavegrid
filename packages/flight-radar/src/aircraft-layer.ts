import L from 'leaflet';

import type { RadarTrack } from './model';

export interface AircraftLayerOptions {
  trailWindowMs: number;
  maxTrailPoints: number;
  maxObservationGapMs: number;
  maxAnimationMs: number;
}

export const DEFAULT_AIRCRAFT_LAYER_OPTIONS: Readonly<AircraftLayerOptions> = {
  trailWindowMs: 5 * 60_000,
  maxTrailPoints: 64,
  maxObservationGapMs: 90_000,
  maxAnimationMs: 30_000
};

interface Observation {
  position: L.LatLng;
  atMs: number;
}

interface AircraftEntry {
  marker: L.Marker;
  trail: L.Polyline;
  latest: Observation;
  history: Observation[];
  displayedAtMs: number;
  appearance?: string;
  popup?: string;
  movement?: {
    fromAtMs: number;
    toAtMs: number;
    startedAt: number;
    duration: number;
    path: Observation[];
  };
}

/** Display-only history and interpolation. Never predicts beyond a reported position. */
export class AircraftLayer {
  private readonly entries = new Map<string, AircraftEntry>();
  private readonly options: Readonly<AircraftLayerOptions>;
  private frame?: number;
  private selected?: string;
  private onSelect?: (id: string) => void;

  constructor(
    private readonly map: L.Map,
    options: Readonly<AircraftLayerOptions> = DEFAULT_AIRCRAFT_LAYER_OPTIONS
  ) {
    for (const [name, value] of Object.entries(options)) {
      if (!Number.isFinite(value) || value <= 0)
        throw new Error(`Invalid aircraft display option: ${name}`);
    }
    if (
      !Number.isInteger(options.maxTrailPoints) ||
      options.maxTrailPoints < 2
    ) {
      throw new Error('Aircraft trails need at least two points');
    }
    this.options = { ...options };
  }

  update(
    tracks: RadarTrack[],
    selected: string | undefined,
    onSelect: (id: string) => void,
    {
      trails = true,
      motion = true
    }: { trails?: boolean; motion?: boolean } = {}
  ): void {
    this.onSelect = onSelect;
    const ids = new Set(tracks.map((track) => track.id));
    for (const [id, entry] of this.entries) {
      if (!ids.has(id)) {
        entry.marker.remove();
        entry.trail.remove();
        this.entries.delete(id);
      }
    }
    for (const track of tracks) {
      let entry = this.entries.get(track.id);
      // Keep adjacent reports in the same world copy when crossing the date line.
      const referenceLng =
        entry?.latest.position.lng ?? this.map.getCenter().lng;
      const longitude =
        track.lon + 360 * Math.round((referenceLng - track.lon) / 360);
      const observation = {
        position: L.latLng(track.lat, longitude),
        atMs: track.positionAtMs
      };
      if (!entry) {
        entry = {
          marker: L.marker(observation.position, {
            title: track.id,
            alt: `Aircraft ${track.id}`
          })
            .bindPopup('', { autoPan: false })
            .on('click', () => this.onSelect?.(track.id))
            .addTo(this.map),
          trail: L.polyline([], { interactive: false }).addTo(this.map),
          latest: observation,
          history: [observation],
          displayedAtMs: observation.atMs
        };
        this.entries.set(track.id, entry);
      }
      const changed = !entry.latest.position.equals(observation.position);
      const elapsed = observation.atMs - entry.latest.atMs;
      const continuous =
        elapsed > 0 && elapsed <= this.options.maxObservationGapMs;
      if ((changed || elapsed !== 0) && !continuous) {
        // Break the path on reordered samples or long gaps, including stationary reports.
        entry.history = [observation];
        entry.movement = undefined;
        entry.displayedAtMs = observation.atMs;
        entry.marker.setLatLng(observation.position);
        entry.latest = observation;
      } else if (changed) {
        entry.history.push(observation);
        if (motion && !track.stale) {
          // Rendering retention must not discard a segment that is still being animated.
          const pending = [
            ...(entry.movement?.path ?? []),
            ...entry.history
          ].filter(point => point.atMs > entry.displayedAtMs);
          const path = [
            { position: entry.marker.getLatLng(), atMs: entry.displayedAtMs },
            ...[...new Map(pending.map(point => [point.atMs, point])).values()]
              .sort((a, b) => a.atMs - b.atMs)
          ];
          entry.movement = {
            fromAtMs: entry.displayedAtMs,
            toAtMs: observation.atMs,
            startedAt: performance.now(),
            duration: Math.min(elapsed, this.options.maxAnimationMs),
            path
          };
        } else {
          entry.movement = undefined;
          entry.displayedAtMs = observation.atMs;
          entry.marker.setLatLng(observation.position);
        }
        entry.latest = observation;
      } else if (elapsed > 0) {
        entry.latest = observation;
        // Keep the start/end of a stationary interval, not one duplicate per cached read.
        const previous = entry.history[entry.history.length - 2];
        if (previous?.position.equals(observation.position))
          entry.history[entry.history.length - 1] = observation;
        else entry.history.push(observation);
      }
      if (track.stale || !motion) {
        entry.movement = undefined;
        entry.displayedAtMs = entry.latest.atMs;
        entry.marker.setLatLng(entry.latest.position);
      }
      entry.history = entry.history
        .filter(
          (point) => point.atMs >= Date.now() - this.options.trailWindowMs
        )
        .slice(-this.options.maxTrailPoints);
      const appearance = `${track.inZone ? 'threat' : ''} ${track.stale ? 'stale' : ''} ${selected === track.id ? 'selected' : ''} ${track.trackDeg ?? 0}`;
      if (entry.appearance !== appearance) {
        entry.marker.setIcon(
          L.divIcon({
            className: `aircraft-marker ${track.inZone ? 'threat' : ''} ${track.stale ? 'stale' : ''} ${selected === track.id ? 'selected' : ''}`,
            iconSize: [30, 30],
            iconAnchor: [15, 15],
            html: `<svg viewBox="0 0 24 24" style="transform:rotate(${track.trackDeg ?? 0}deg)" aria-hidden="true"><path d="M12 2l2 7 7 5v2l-7-2v5l3 2v1l-5-1-5 1v-1l3-2v-5l-7 2v-2l7-5z"/></svg>`
          })
        );
        entry.appearance = appearance;
      }
      const popup = `Latest report · ${track.id} · ${Math.round(track.distanceYards).toLocaleString()} yd from site · ${track.barometricFt === undefined ? 'altitude unknown' : `${track.barometricFt.toLocaleString()} ft barometric`}${track.stale ? ' · STALE' : ''}`;
      if (entry.popup !== popup) {
        const text = document.createElement('div');
        text.textContent = popup;
        entry.marker.setPopupContent(text);
        entry.popup = popup;
      }
      entry.trail.setStyle({
        color: track.inZone ? '#ff937e' : '#a2e4d2',
        opacity: trails
          ? track.stale
            ? 0.18
            : selected === track.id
              ? 0.9
              : 0.5
          : 0,
        weight: selected === track.id ? 3 : 1.5
      });
      this.drawTrail(entry);
    }
    if (selected && selected !== this.selected)
      this.entries.get(selected)?.marker.openPopup();
    this.selected =
      selected && this.entries.has(selected) ? selected : undefined;
    this.startAnimation();
  }

  private drawTrail(entry: AircraftEntry): void {
    // The moving icon follows the final observed segment; the path never extends ahead of it.
    const points = entry.history
      .filter((point) => point.atMs < entry.displayedAtMs)
      .map((point) => point.position);
    points.push(entry.marker.getLatLng());
    entry.trail.setLatLngs(points);
  }

  private startAnimation(): void {
    if (
      this.frame !== undefined ||
      ![...this.entries.values()].some((entry) => entry.movement)
    )
      return;
    const animate = (now: number) => {
      this.frame = undefined;
      let moving = false;
      for (const entry of this.entries.values()) {
        const movement = entry.movement;
        if (!movement) continue;
        const progress = Math.min(
          1,
          Math.max(0, (now - movement.startedAt) / movement.duration)
        );
        entry.displayedAtMs =
          movement.fromAtMs + (movement.toAtMs - movement.fromAtMs) * progress;
        const nextIndex = movement.path.findIndex(
          (point) => point.atMs >= entry.displayedAtMs
        );
        const to = movement.path[nextIndex] ?? entry.latest;
        const from = movement.path[Math.max(0, nextIndex - 1)] ?? to;
        const fraction =
          to.atMs === from.atMs
            ? 1
            : Math.max(
              0,
              Math.min(
                1,
                (entry.displayedAtMs - from.atMs) / (to.atMs - from.atMs)
              )
            );
        entry.marker.setLatLng([
          from.position.lat + (to.position.lat - from.position.lat) * fraction,
          from.position.lng + (to.position.lng - from.position.lng) * fraction
        ]);
        if (progress === 1) entry.movement = undefined;
        else moving = true;
        this.drawTrail(entry);
      }
      if (moving) this.frame = requestAnimationFrame(animate);
    };
    this.frame = requestAnimationFrame(animate);
  }

  clear(): void {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.selected = undefined;
    for (const entry of this.entries.values()) {
      entry.marker.remove();
      entry.trail.remove();
    }
    this.entries.clear();
  }
}
