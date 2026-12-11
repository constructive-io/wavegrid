// Small-distance geometry and display helpers for the aircraft map. Pure, so
// the numbers shown beside an aircraft are unit-checkable.

const EARTH_RADIUS_NM = 3440.065;
const rad = (degrees: number) => (degrees * Math.PI) / 180;
const deg = (radians: number) => (radians * 180) / Math.PI;

/** Great-circle distance in nautical miles. */
export function distanceNm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_NM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing from `a` to `b`, in degrees clockwise from true north. */
export function bearingDeg(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export function compass(degrees: number): string {
  return POINTS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}

/** Where a heading and ground speed put an aircraft after `seconds`. */
export function project(from: { lat: number; lon: number }, headingDeg: number, speedKt: number, seconds: number): [number, number] {
  const angular = (speedKt * seconds) / 3600 / EARTH_RADIUS_NM;
  const lat1 = rad(from.lat);
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(rad(headingDeg)));
  const lon2 = rad(from.lon) + Math.atan2(Math.sin(rad(headingDeg)) * Math.sin(angular) * Math.cos(lat1), Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2));
  return [deg(lat2), ((deg(lon2) + 540) % 360) - 180];
}

/** Altitude bands, lowest first; the last has no ceiling. */
export const ALTITUDE_BANDS = [
  { below: 1000, colour: '#fb923c', label: 'Under 1,000 ft' },
  { below: 5000, colour: '#facc15', label: '1,000–5,000 ft' },
  { below: 15000, colour: '#4ade80', label: '5,000–15,000 ft' },
  { below: 30000, colour: '#38bdf8', label: '15,000–30,000 ft' },
  { below: Infinity, colour: '#a78bfa', label: 'Above 30,000 ft' }
];
export const UNKNOWN_ALTITUDE_COLOUR = '#94a3b8';

export function altitudeColour(altitudeFt?: number): string {
  if (altitudeFt === undefined) return UNKNOWN_ALTITUDE_COLOUR;
  return ALTITUDE_BANDS.find(band => altitudeFt < band.below)!.colour;
}

/** The entry nearest `site`, with its distance. */
export function closest<T extends { lat: number; lon: number }>(site: { lat: number; lon: number }, tracks: T[]): { track: T; distanceNm: number } | undefined {
  let best: { track: T; distanceNm: number } | undefined;
  for (const track of tracks) {
    const d = distanceNm(site, track);
    if (!best || d < best.distanceNm) best = { track, distanceNm: d };
  }
  return best;
}
