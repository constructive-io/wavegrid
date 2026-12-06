import type { AuthoredBeam, LayerEvidence, SceneLocation } from './index';

export const contactStations = new WeakMap<SceneLocation, readonly number[]>();
export const clearStations = new WeakMap<LayerEvidence, readonly number[]>();

export function clipContactAtClearStation(location: SceneLocation, clear: readonly number[]): SceneLocation {
  const stations = contactStations.get(location);
  if (!stations) return location;
  const clearAt = clear.find(distance => distance > location.distanceM && distance < end(location));
  if (clearAt === undefined) return location;
  const firstAfterClear = stations.findIndex(distance => distance >= clearAt);
  return { ...location, endDistanceM: stations[firstAfterClear - 1] };
}

type Located = { location: SceneLocation };
const end = (location: SceneLocation) => location.endDistanceM ?? location.distanceM;

function overlaps(a: SceneLocation, b: SceneLocation, envelope: AuthoredBeam['envelope']): boolean {
  if (end(a) > a.distanceM && end(b) > b.distanceM) return true;
  const distanceM = Math.max(a.distanceM, b.distanceM);
  const diameter = 2 * (envelope.radiusM + distanceM * Math.tan(envelope.spreadDeg * Math.PI / 180));
  const [x, y, z] = a.point;
  return Math.hypot(x - b.point[0], y - b.point[1], z - b.point[2]) <= diameter + 1e-6;
}

export function mergeContacts<T extends Located>(contacts: T[], envelope: AuthoredBeam['envelope']): T[] {
  let active: T[] = [];
  const completed: T[] = [];
  for (const contact of contacts.sort((a, b) => a.location.distanceM - b.location.distanceM)) {
    const { location } = contact;
    const next: T[] = [];
    const matches = [contact];
    for (const candidate of active) {
      if (end(candidate.location) < location.distanceM) completed.push(candidate);
      else if (overlaps(candidate.location, location, envelope)) matches.push(candidate);
      else next.push(candidate);
    }
    if (matches.length === 1) next.push(contact);
    else {
      const first = matches.reduce((a, b) => a.location.distanceM < b.location.distanceM ? a : b);
      const endDistanceM = Math.max(...matches.map(item => end(item.location)));
      next.push({
        ...first,
        location: {
          ...first.location,
          ...(endDistanceM > first.location.distanceM || first.location.endDistanceM !== undefined ? { endDistanceM } : {})
        }
      });
    }
    active = next;
  }
  return [...completed, ...active].sort((a, b) => a.location.distanceM - b.location.distanceM);
}
