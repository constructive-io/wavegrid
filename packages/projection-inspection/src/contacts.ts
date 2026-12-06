import type { AuthoredBeam, SceneLocation } from './index';

type Located = { location: SceneLocation };
const end = (location: SceneLocation) => location.endDistanceM ?? location.distanceM;

function overlaps(a: SceneLocation, b: SceneLocation, envelope: AuthoredBeam['envelope']): boolean {
  const { traces } = b;
  if (a.traces?.some(left => traces?.some(right =>
    left.id === right.id && left.fromM <= right.toM && right.fromM <= left.toM))) return true;
  if (a.traces?.some(left => traces?.some(right =>
    (left.id === 0 || right.id === 0) && left.fromM <= right.toM && right.fromM <= left.toM))) return true;
  if (a.traces?.some(trace => trace.clippedEntry) || traces?.some(trace => trace.clippedEntry)) return false;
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
      const traces = matches.flatMap(item => item.location.traces ?? []);
      next.push({
        ...first,
        location: {
          ...first.location,
          ...(endDistanceM > first.location.distanceM || first.location.endDistanceM !== undefined ? { endDistanceM } : {}),
          ...(traces.length ? { traces } : {})
        }
      });
    }
    active = next;
  }
  return [...completed, ...active].sort((a, b) => a.location.distanceM - b.location.distanceM);
}
