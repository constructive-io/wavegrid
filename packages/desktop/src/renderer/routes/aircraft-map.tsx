import 'leaflet/dist/leaflet.css';
import './aircraft-map.css';

import L from 'leaflet';
import { ChevronDown, Maximize2, Minimize2, SlidersHorizontal } from 'lucide-react';
import * as React from 'react';

import {
  ALTITUDE_BANDS, altitudeColour, bearingDeg, closest, compass, distanceNm, project, UNKNOWN_ALTITUDE_COLOUR
} from '@/renderer/lib/aircraft-geo';
import type { AircraftMapTrack } from '@/types/ipc';

const METERS_PER_NM = 1852;
const MILES_PER_NM = 1852 / 1609.344;
const PROTECTED = '#f87171';
const WARNING = '#fbbf24';
const INK = '#0b1220';
const ICON = 26;
/** A site nobody has placed yet: show the whole world and wait for a click. */
const WORLD: L.LatLngExpression = [20, 0];
const GLIDE_MS = 1300;
const HUD_KEY = 'wavegrid-aircraft-map-controls';
/** A small protected zone reads better in feet than in hundredths of a mile. */
const protectedText = (nm: number) => nm * MILES_PER_NM < 0.25
  ? `${Math.round(nm * METERS_PER_NM / 0.3048 / 10) * 10} ft` : `${Number((nm * MILES_PER_NM).toFixed(2))} mi`;

/** A round grip on a ring, or the site itself: something to take hold of. */
function grip(colour: string, label: string, size = 16): L.DivIcon {
  return L.divIcon({
    className: 'wg-grip', iconSize: [size, size], iconAnchor: [size / 2, size / 2],
    html: `<span title="${label}" style="border-color:${colour}"></span>`
  });
}

interface SiteGear {
  warning: L.Circle; protected: L.Circle; warningLabel: L.Marker; protectedLabel: L.Marker;
  dot: L.Marker; protectedGrip: L.Marker; warningGrip: L.Marker;
}

const valid = (lat?: number, lon?: number): lat is number =>
  typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon) &&
  Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

type Zone = 'protected' | 'warning' | 'outside';

/** An arrowhead along the heading (a dot when unknown), coloured by altitude. */
function planeSvg(track: AircraftMapTrack, zone: Zone, selected: boolean): string {
  const colour = zone === 'protected' ? PROTECTED : altitudeColour(track.altitudeFt);
  const c = ICON / 2;
  const shape = track.headingDeg === undefined
    ? `<circle cx="${c}" cy="${c}" r="4.5" fill="${colour}" stroke="${INK}" stroke-width="1.5"/>`
    : `<path d="M${c} 3 L${c + 7} ${ICON - 4} L${c} ${ICON - 8} L${c - 7} ${ICON - 4} Z" fill="${colour}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" transform="rotate(${Math.round(track.headingDeg)} ${c} ${c})"/>`;
  const alert = zone === 'protected' ? `<circle class="wg-plane-alert" cx="${c}" cy="${c}" r="6" fill="none" stroke="${PROTECTED}" stroke-width="2"/>` : '';
  const ring = selected ? `<circle cx="${c}" cy="${c}" r="${c - 1.5}" fill="none" stroke="#ffffff" stroke-width="1.5"/>` : '';
  return `<svg width="${ICON}" height="${ICON}" viewBox="0 0 ${ICON} ${ICON}" aria-hidden="true">${alert}${ring}${shape}</svg>`;
}

function ringLabel(text: string, colour: string): L.DivIcon {
  return L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="wg-ring-label" style="color:${colour}">${text}</div>` });
}

interface AircraftMapProps {
  lat?: number;
  lon?: number;
  /** Protected radius, in nautical miles. */
  radiusNm?: number;
  /** Warning radius, in nautical miles. */
  warningRadiusNm?: number;
  /** Seconds the brain projects each aircraft forward when judging a hazard. */
  lookaheadSec?: number;
  /** Positions and recent paths from the brain's feed snapshots. */
  tracks?: AircraftMapTrack[];
  /** Called with the new position when the site is placed or dragged. */
  onPick?(lat: number, lon: number): void;
  /** Called, in nautical miles, while the protected ring is dragged. */
  onRadius?(nm: number): void;
  /** Called, in nautical miles, while the warning ring is dragged. */
  onWarningRadius?(nm: number): void;
}

/**
 * The site, its two rings, and the aircraft the feed has reported with the
 * path each has flown. It draws what is in the form and edits it in place:
 * the site and both rings can be dragged, so a radius is judged against the
 * streets and the traffic around the site before it is saved.
 * Positions are the brain's snapshots, not a live radar: the map is for
 * setting up, and the brain alone decides the warnings.
 */
export function AircraftMap({ lat, lon, radiusNm, warningRadiusNm, lookaheadSec = 30, tracks, onPick, onRadius, onWarningRadius }: AircraftMapProps) {
  const shell = React.useRef<HTMLDivElement>(null);
  const element = React.useRef<HTMLDivElement>(null);
  const map = React.useRef<L.Map | undefined>(undefined);
  const site = React.useRef<L.LayerGroup | undefined>(undefined);
  const paths = React.useRef<L.LayerGroup | undefined>(undefined);
  const planes = React.useRef<L.LayerGroup | undefined>(undefined);
  const markers = React.useRef(new Map<string, L.Marker>());
  const pick = React.useRef(onPick);
  pick.current = onPick;
  const resize = React.useRef({ onRadius, onWarningRadius });
  resize.current = { onRadius, onWarningRadius };
  const gear = React.useRef<SiteGear | undefined>(undefined);
  /** Which grip is in the hand; the form must not move it from under the cursor. */
  const dragging = React.useRef<'site' | 'protected' | 'warning' | undefined>(undefined);
  /** Where on each ring its grip sits: wherever it was last let go. */
  const bearings = React.useRef({ protected: 90, warning: 45 });
  /** The site and rings as last framed, so the view only moves when they do. */
  const framed = React.useRef<string | undefined>(undefined);
  const dropped = React.useRef(false);
  const [settled, setSettled] = React.useState(0);
  const [hud, setHud] = React.useState(() => localStorage.getItem(HUD_KEY) !== 'hidden');
  const showHud = (shown: boolean) => {
    setHud(shown);
    localStorage.setItem(HUD_KEY, shown ? 'shown' : 'hidden');
  };
  const [placing, setPlacing] = React.useState(false);
  const placingRef = React.useRef(placing);
  placingRef.current = placing;
  const [selected, setSelected] = React.useState<string>();
  const [dark, setDark] = React.useState(true);
  const [showTrails, setShowTrails] = React.useState(true);
  const [full, setFull] = React.useState(false);

  // Full screen is the browser's own: Esc leaves it, and the state follows
  // whatever actually happened rather than what a button asked for.
  React.useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === shell.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void shell.current?.requestFullscreen().catch(() => undefined);
  };

  React.useEffect(() => {
    if (!element.current) return;
    const instance = L.map(element.current, { center: WORLD, zoom: 2 });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18
    }).addTo(instance);
    L.control.scale({ position: 'bottomleft', imperial: true }).addTo(instance);
    site.current = L.layerGroup().addTo(instance);
    paths.current = L.layerGroup().addTo(instance);
    planes.current = L.layerGroup().addTo(instance);
    instance.on('click', (event: L.LeafletMouseEvent) => {
      if (!placingRef.current) return setSelected(undefined);
      pick.current?.(Number(event.latlng.lat.toFixed(5)), Number(event.latlng.lng.toFixed(5)));
      setPlacing(false);
    });
    map.current = instance;
    const known = markers.current;
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(element.current);
    return () => {
      observer.disconnect();
      known.clear();
      gear.current = undefined;
      instance.remove();
      map.current = undefined;
    };
  }, []);

  const placed = valid(lat, lon);
  const centre = React.useMemo(() => placed ? { lat, lon: lon as number } : undefined, [placed, lat, lon]);
  const protectedNm = radiusNm && radiusNm > 0 ? radiusNm : undefined;
  const warningNm = warningRadiusNm && warningRadiusNm > 0 ? warningRadiusNm : undefined;
  const zoneOf = React.useCallback((track: AircraftMapTrack): Zone => {
    if (!centre) return 'outside';
    const d = distanceNm(centre, track);
    return protectedNm && d <= protectedNm ? 'protected' : warningNm && d <= warningNm ? 'warning' : 'outside';
  }, [centre, protectedNm, warningNm]);

  const fitSite = React.useCallback(() => {
    if (!map.current || !centre) return;
    const reach = Math.max(warningNm ?? 0, protectedNm ?? 0) * METERS_PER_NM;
    if (reach) map.current.fitBounds(L.latLng(centre.lat, centre.lon).toBounds(reach * 2.6), { animate: false });
    else map.current.setView([centre.lat, centre.lon], 13, { animate: false });
  }, [centre, protectedNm, warningNm]);

  const fitAircraft = () => {
    if (!map.current || !tracks?.length) return;
    const bounds = L.latLngBounds(tracks.map(t => [t.lat, t.lon] as [number, number]));
    if (centre) bounds.extend([centre.lat, centre.lon]);
    map.current.fitBounds(bounds.pad(0.08), { animate: false });
  };

  const live = React.useRef({ centre, protectedNm, warningNm });
  live.current = { centre, protectedNm, warningNm };

  // The site and its rings are built once and then moved, so a grip survives
  // the form updating underneath it while it is being dragged.
  React.useEffect(() => {
    const layer = site.current;
    if (!layer || !map.current) return;
    if (!centre) {
      layer.clearLayers();
      gear.current = undefined;
      framed.current = undefined;
      return;
    }
    const at: L.LatLngExpression = [centre.lat, centre.lon];
    if (!gear.current) {
      const still = { interactive: false, keyboard: false };
      const draggable = { draggable: true, keyboard: false, bubblingMouseEvents: false, zIndexOffset: 3000 };
      const hold = (marker: L.Marker, name: NonNullable<typeof dragging.current>, moved: (at: { lat: number; lon: number }) => void) => marker
        .on('dragstart', () => { dragging.current = name; })
        .on('drag', () => { const { lat: y, lng: x } = marker.getLatLng(); moved({ lat: y, lon: x }); })
        .on('dragend', () => { dragging.current = undefined; dropped.current = true; setSettled(count => count + 1); });
      const made: SiteGear = {
        warning: L.circle(at, { radius: 1, color: WARNING, weight: 1.5, dashArray: '6 6', fillOpacity: 0.04, interactive: false }),
        protected: L.circle(at, { radius: 1, color: PROTECTED, weight: 2, fillOpacity: 0.12, interactive: false }),
        warningLabel: L.marker(at, { icon: ringLabel('', WARNING), ...still }),
        protectedLabel: L.marker(at, { icon: ringLabel('', PROTECTED), ...still }),
        dot: L.marker(at, { icon: grip('#ffffff', 'Drag to move the site', 14), ...draggable }),
        protectedGrip: L.marker(at, { icon: grip(PROTECTED, 'Drag to resize the protected ring'), ...draggable }),
        warningGrip: L.marker(at, { icon: grip(WARNING, 'Drag to resize the warning ring'), ...draggable })
      };
      hold(made.dot, 'site', to => pick.current?.(Number(to.lat.toFixed(5)), Number(to.lon.toFixed(5))));
      hold(made.protectedGrip, 'protected', to => {
        const origin = live.current.centre;
        if (!origin) return;
        bearings.current.protected = bearingDeg(origin, to);
        resize.current.onRadius?.(Math.max(0.02, distanceNm(origin, to)));
      });
      hold(made.warningGrip, 'warning', to => {
        const origin = live.current.centre;
        if (!origin) return;
        bearings.current.warning = bearingDeg(origin, to);
        resize.current.onWarningRadius?.(Math.max(live.current.protectedNm ?? 0.05, distanceNm(origin, to)));
      });
      made.dot.addTo(layer);
      gear.current = made;
    }
    const g = gear.current;
    const show = (item: L.Layer, on: boolean) => { if (on) layer.addLayer(item); else layer.removeLayer(item); };
    const north = (nm: number): L.LatLngExpression => [centre.lat + nm / 60, centre.lon];
    const onRing = (nm: number, bearing: number) => project(centre, bearing, nm, 3600);
    const editable = hud;

    show(g.warning, !!warningNm);
    show(g.warningLabel, !!warningNm);
    show(g.warningGrip, !!warningNm && editable && !!onWarningRadius);
    if (warningNm) {
      g.warning.setLatLng(at).setRadius(warningNm * METERS_PER_NM);
      g.warningLabel.setLatLng(north(warningNm)).setIcon(ringLabel(`Warning · ${Number(warningNm.toFixed(2))} NM`, WARNING));
      if (dragging.current !== 'warning') g.warningGrip.setLatLng(onRing(warningNm, bearings.current.warning));
    }
    show(g.protected, !!protectedNm);
    show(g.protectedLabel, !!protectedNm);
    show(g.protectedGrip, !!protectedNm && editable && !!onRadius);
    if (protectedNm) {
      g.protected.setLatLng(at).setRadius(protectedNm * METERS_PER_NM);
      g.protectedLabel.setLatLng(north(protectedNm)).setIcon(ringLabel(`Protected · ${protectedText(protectedNm)}`, PROTECTED));
      if (dragging.current !== 'protected') g.protectedGrip.setLatLng(onRing(protectedNm, bearings.current.protected));
    }
    if (dragging.current !== 'site') g.dot.setLatLng(at);
    if (editable && onPick) g.dot.dragging?.enable(); else g.dot.dragging?.disable();
    g.dot.getElement()?.classList.toggle('wg-grip--fixed', !(editable && onPick));

    // Reframe only when the rings have left the view, and never mid-drag.
    // Only a change to the site or rings can do it: panning away to look at
    // traffic must not be undone by the next refresh.
    if (dragging.current) return;
    const shape = [centre.lat, centre.lon, protectedNm, warningNm].join();
    if (shape === framed.current) return;
    const reach = Math.max(warningNm ?? 0, protectedNm ?? 0) * METERS_PER_NM;
    const inView = !reach || map.current.getBounds().contains(L.latLng(centre.lat, centre.lon).toBounds(reach * 2));
    // What was just placed by hand is where the user is looking: leave the view alone.
    if (framed.current === undefined || (!inView && !dropped.current)) fitSite();
    dropped.current = false;
    framed.current = shape;
  }, [centre, protectedNm, warningNm, fitSite, hud, full, settled, onPick, onRadius, onWarningRadius]);

  // Aircraft markers are kept between snapshots so each one glides to its new
  // position; paths and projections are cheap and simply redrawn.
  React.useEffect(() => {
    const layer = planes.current;
    const lines = paths.current;
    const container = element.current;
    if (!layer || !lines || !container) return;
    const known = markers.current;
    const seen = new Set<string>();
    lines.clearLayers();
    container.classList.add('wg-air-map--glide');
    const settle = setTimeout(() => container.classList.remove('wg-air-map--glide'), GLIDE_MS);
    for (const track of tracks ?? []) {
      seen.add(track.id);
      const zone = zoneOf(track);
      const isSelected = track.id === selected;
      const colour = zone === 'protected' ? PROTECTED : altitudeColour(track.altitudeFt);
      if (showTrails && track.trail?.length) {
        L.polyline([...track.trail, [track.lat, track.lon]], {
          color: colour, weight: isSelected ? 3 : 1.75, opacity: isSelected ? 0.95 : 0.55, interactive: false
        }).addTo(lines);
      }
      if ((isSelected || zone !== 'outside') && track.headingDeg !== undefined && track.speedKt && lookaheadSec > 0) {
        L.polyline([[track.lat, track.lon], project(track, track.headingDeg, track.speedKt, lookaheadSec)], {
          color: '#ffffff', weight: 1.5, opacity: 0.8, dashArray: '2 5', interactive: false
        }).addTo(lines);
      }
      let marker = known.get(track.id);
      if (!marker) {
        marker = L.marker([track.lat, track.lon], {
          icon: L.divIcon({ className: 'wg-plane', iconSize: [ICON, ICON], iconAnchor: [ICON / 2, ICON / 2], html: '' }),
          keyboard: false
        }).addTo(layer);
        marker.on('click', (event: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(event);
          setSelected(track.id);
        });
        marker.bindTooltip('', { direction: 'top', offset: [0, -10], className: 'wg-plane-tip' });
        known.set(track.id, marker);
      } else {
        marker.setLatLng([track.lat, track.lon]);
      }
      const icon = marker.getElement();
      if (icon) icon.innerHTML = planeSvg(track, zone, isSelected);
      marker.setZIndexOffset(isSelected ? 2000 : zone === 'protected' ? 1500 : zone === 'warning' ? 1000 : 0);
      marker.setTooltipContent([track.id.toUpperCase(),
        track.altitudeFt === undefined ? undefined : `${Math.round(track.altitudeFt).toLocaleString()} ft`,
        track.speedKt === undefined ? undefined : `${Math.round(track.speedKt)} kt`].filter(Boolean).join(' · '));
    }
    for (const [id, marker] of known) {
      if (seen.has(id)) continue;
      marker.remove();
      known.delete(id);
    }
    return () => clearTimeout(settle);
  }, [tracks, zoneOf, selected, showTrails, lookaheadSec]);

  const nearest = centre && tracks?.length ? closest(centre, tracks) : undefined;
  const focus = tracks?.find(t => t.id === selected) ?? nearest?.track;
  const focusDistance = centre && focus ? distanceNm(centre, focus) : undefined;
  const focusZone = focus ? zoneOf(focus) : 'outside';
  const counts = { protected: 0, warning: 0 };
  for (const track of tracks ?? []) {
    const zone = zoneOf(track);
    if (zone !== 'outside') counts[zone]++;
  }
  const ranked = React.useMemo(() => {
    const rows = (tracks ?? []).map(track => ({ track, distance: centre ? distanceNm(centre, track) : undefined }));
    return centre ? rows.sort((a, b) => (a.distance as number) - (b.distance as number)) : rows;
  }, [tracks, centre]);
  const focusOn = (track: AircraftMapTrack) => {
    setSelected(track.id);
    map.current?.panTo([track.lat, track.lon], { animate: false });
  };
  const resetView = () => {
    setDark(true);
    setShowTrails(true);
    setSelected(undefined);
    setPlacing(false);
    showHud(true);
    fitSite();
  };
  const chip = 'min-h-8 rounded-md border border-white/15 px-2.5 text-xs font-medium text-slate-100 hover:bg-white/15 aria-pressed:border-sky-400 aria-pressed:bg-sky-400/15 aria-pressed:text-sky-200 disabled:opacity-50';

  return (
    <div ref={shell} className={full ? 'bg-background flex h-screen w-screen flex-col gap-2 p-3' : 'space-y-2'}>
      <div className={full ? 'flex min-h-0 flex-1 gap-2' : ''}>
        {/* Leaflet adds its own classes to the map element. Everything that
            changes (size, theme) therefore lives on this wrapper: a className
            React rewrites would strip Leaflet's and collapse the tiles. */}
        <div className={`wg-air-map relative ${dark ? 'wg-air-map--dark' : ''} ${full ? 'min-w-0 flex-1' : 'h-[32rem]'}`}>
          <div ref={element} role='application' aria-label='Map of the monitored site and nearby aircraft'
            className='h-full w-full overflow-hidden rounded-lg border'
            style={{ cursor: placing ? 'crosshair' : undefined }} />
          {focus && (
            <div className='pointer-events-none absolute right-2 top-2 z-[1000] w-56 rounded-lg border bg-[#0b1220]/90 p-3 text-xs text-slate-200 shadow-lg'>
              <div className='text-muted-foreground mb-1 flex items-center justify-between'>
                <span>{focus.id === selected ? 'Selected aircraft' : 'Closest aircraft'}</span>
                {focusZone !== 'outside' && (
                  <span className='rounded-full px-1.5 py-0.5 font-semibold' style={{ color: INK, background: focusZone === 'protected' ? PROTECTED : WARNING }}>
                    {focusZone === 'protected' ? 'In protected ring' : 'In warning ring'}
                  </span>
                )}
              </div>
              <div className='mb-1.5 flex items-center gap-2 text-base font-semibold text-white'>
                <span aria-hidden='true' className='inline-block size-2.5 rounded-full' style={{ background: altitudeColour(focus.altitudeFt) }} />
                <span className='font-mono'>{focus.id.toUpperCase()}</span>
              </div>
              <dl className='grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 tabular-nums'>
                {focusDistance !== undefined && centre && <>
                  <dt className='text-muted-foreground'>From site</dt>
                  <dd>{focusDistance.toFixed(1)} NM {compass(bearingDeg(centre, focus))}</dd>
                </>}
                <dt className='text-muted-foreground'>Altitude</dt>
                <dd>{focus.altitudeFt === undefined ? 'Not reported' : `${Math.round(focus.altitudeFt).toLocaleString()} ft`}</dd>
                <dt className='text-muted-foreground'>Speed</dt>
                <dd>{focus.speedKt === undefined ? 'Not reported' : `${Math.round(focus.speedKt)} kt`}</dd>
                <dt className='text-muted-foreground'>Heading</dt>
                <dd>{focus.headingDeg === undefined ? 'Not reported' : `${Math.round(focus.headingDeg)}° ${compass(focus.headingDeg)}`}</dd>
              </dl>
            </div>
          )}
          {tracks && (
            <div className='pointer-events-none absolute left-14 top-2 z-[1000] flex gap-1.5 text-xs font-semibold'>
              <span className='rounded-full border bg-[#0b1220]/90 px-2.5 py-1 text-slate-200'>{tracks.length} aircraft</span>
              {!!counts.warning && <span className='rounded-full px-2.5 py-1' style={{ background: WARNING, color: INK }}>{counts.warning} in warning ring</span>}
              {!!counts.protected && <span className='rounded-full px-2.5 py-1' style={{ background: PROTECTED, color: INK }}>{counts.protected} in protected ring</span>}
            </div>
          )}
          {hud && centre && (onRadius || onWarningRadius) && (
            <div className='absolute left-2 top-24 z-[1000] w-60 space-y-2.5 rounded-lg border border-white/10 bg-[#0b1220]/75 p-3 text-xs text-slate-200 shadow-lg backdrop-blur-sm'>
              {onRadius && (
                <label className='block'>
                  <span className='flex items-baseline justify-between'>
                    <span className='font-medium' style={{ color: PROTECTED }}>Protected radius</span>
                    <span className='tabular-nums'>{protectedNm ? protectedText(protectedNm) : 'not set'}</span>
                  </span>
                  <input type='range' className='mt-1 w-full accent-red-400' min={0.02} max={10} step={0.01}
                    value={protectedNm ? Math.min(10, protectedNm * MILES_PER_NM) : 0.02}
                    onChange={event => onRadius(Number(event.target.value) / MILES_PER_NM)} />
                </label>
              )}
              {onWarningRadius && (
                <label className='block'>
                  <span className='flex items-baseline justify-between'>
                    <span className='font-medium' style={{ color: WARNING }}>Warning radius</span>
                    <span className='tabular-nums'>{warningNm ? `${warningNm.toFixed(1)} NM` : 'not set'}</span>
                  </span>
                  <input type='range' className='mt-1 w-full accent-amber-400' min={0.1} max={20} step={0.1}
                    value={warningNm ? Math.min(20, warningNm) : 0.1}
                    onChange={event => onWarningRadius(Math.max(protectedNm ?? 0, Number(event.target.value)))} />
                </label>
              )}
              <p className='text-slate-400'>Or drag the grips on the rings, and the white dot to move the site.</p>
            </div>
          )}
          {hud ? <>
            <div className={`absolute bottom-24 left-2 ${full ? '' : 'hidden'} z-[1000] rounded-lg border border-white/10 bg-[#0b1220]/75 px-2.5 py-2 text-[11px] leading-5 text-slate-200 backdrop-blur-sm`}>
              <div className='text-slate-400'>Altitude</div>
              {ALTITUDE_BANDS.map(band => (
                <div key={band.label}><span aria-hidden='true' style={{ color: band.colour }}>▲</span> {band.label}</div>
              ))}
              <div><span aria-hidden='true' style={{ color: UNKNOWN_ALTITUDE_COLOUR }}>▲</span> Not reported</div>
              <div><span aria-hidden='true' style={{ color: PROTECTED }}>▲</span> In protected ring</div>
            </div>
            <div role='toolbar' aria-label='Map controls'
              className='absolute inset-x-2 bottom-8 z-[1000] mx-auto flex w-fit flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0b1220]/75 p-1.5 shadow-lg backdrop-blur-sm'>
              <button type='button' className={chip} disabled={!centre} onClick={fitSite}>Show site</button>
              <button type='button' className={chip} disabled={!tracks?.length} onClick={fitAircraft}>Show all aircraft</button>
              <button type='button' className={chip} aria-pressed={showTrails} onClick={() => setShowTrails(value => !value)}>Flight paths</button>
              <button type='button' className={chip} aria-pressed={dark} onClick={() => setDark(value => !value)}>Dark map</button>
              {onPick && (
                <button type='button' className={chip} aria-pressed={placing} onClick={() => setPlacing(value => !value)}>
                  {placing ? 'Click the map…' : placed ? 'Place site by click' : 'Set site on map'}
                </button>
              )}
              <button type='button' className={chip} onClick={resetView}>Reset map</button>
              <button type='button' className={`${chip} inline-flex items-center gap-1.5`} onClick={toggleFull}>
                {full ? <Minimize2 className='size-3.5' /> : <Maximize2 className='size-3.5' />}
                {full ? 'Exit full screen' : 'Full screen'}
              </button>
              <button type='button' className={`${chip} inline-flex items-center gap-1`} onClick={() => showHud(false)}>
                <ChevronDown className='size-3.5' />Hide
              </button>
            </div>
          </> : (
            <button type='button' onClick={() => showHud(true)}
              className='absolute bottom-8 left-1/2 z-[1000] inline-flex min-h-8 -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/10 bg-[#0b1220]/60 px-3 text-xs font-medium text-slate-200 opacity-60 backdrop-blur-sm hover:opacity-100 focus-visible:opacity-100'>
              <SlidersHorizontal className='size-3.5' />Controls
            </button>
          )}
        </div>
        {full && (
          <div className='flex w-72 shrink-0 flex-col overflow-hidden rounded-lg border'>
            <div className='text-muted-foreground border-b px-3 py-2 text-xs'>
              {ranked.length} aircraft{centre ? ', nearest first' : ''}
            </div>
            <ul className='min-h-0 flex-1 overflow-y-auto text-xs'>
              {ranked.map(({ track, distance }) => {
                const zone = zoneOf(track);
                return (
                  <li key={track.id}>
                    <button type='button' aria-pressed={track.id === selected} onClick={() => focusOn(track)}
                      className='flex w-full items-center gap-2 border-b px-3 py-2 text-left tabular-nums hover:bg-white/10 aria-pressed:bg-sky-400/15'>
                      <span aria-hidden='true' className='inline-block size-2.5 shrink-0 rounded-full'
                        style={{ background: zone === 'protected' ? PROTECTED : altitudeColour(track.altitudeFt) }} />
                      <span className='w-16 font-mono font-semibold'>{track.id.toUpperCase()}</span>
                      <span className='w-16 text-right'>{distance === undefined ? '' : `${distance.toFixed(1)} NM`}</span>
                      <span className='text-muted-foreground flex-1 text-right'>
                        {track.altitudeFt === undefined ? 'no altitude' : `${Math.round(track.altitudeFt).toLocaleString()} ft`}
                      </span>
                      {zone !== 'outside' && (
                        <span className='rounded-full px-1.5 font-semibold' style={{ color: INK, background: zone === 'protected' ? PROTECTED : WARNING }}>
                          {zone === 'protected' ? 'P' : 'W'}<span className='sr-only'>{zone === 'protected' ? ' inside protected ring' : ' inside warning ring'}</span>
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <p className='text-muted-foreground text-xs'>
        {hud && onPick ? 'Drag the white dot to move the site, and the round grips on the rings to resize them; the fields below follow. ' : ''}
        Lines show where each aircraft was over the last 10 minutes. A dotted line ahead of an aircraft is the {lookaheadSec} s projection the brain uses. Click an aircraft for its details.
      </p>
    </div>
  );
}
