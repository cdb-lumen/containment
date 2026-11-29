import type { Point } from '../roguelike/types';
import { canTraverseExpedition, type ExpeditionGeometry } from './expeditionGeometry';

type Circle = Point & { radius: number };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function clearsSolid(from: Point, to: Point, radius: number, solid: Circle): boolean {
  const x = from.x - solid.x, y = from.y - solid.y;
  const dx = to.x - from.x, dy = to.y - from.y;
  const length = dx * dx + dy * dy;
  const dot = x * dx + y * dy;
  const clearance = radius + solid.radius;
  // A solid can spawn over the marine. Allow movement that increases clearance.
  if (x * x + y * y < clearance * clearance) return length > 0 && dot >= 0;
  const t = length ? clamp(-dot / length, 0, 1) : 0;
  return (x + dx * t) ** 2 + (y + dy * t) ** 2 >= clearance * clearance;
}

function contactNormal(geometry: ExpeditionGeometry, point: Point, radius: number, dx: number, dy: number, solids: readonly Circle[]): Point | undefined {
  let result: Point | undefined;
  let strongest = -1e-9;
  const consider = (x: number, y: number, clearance: number) => {
    const nx = point.x - x, ny = point.y - y;
    const distance = Math.hypot(nx, ny);
    // Include the residual clearance from the contact search (at most 6 / 4096).
    if (distance === 0 || distance > clearance + .002) return;
    const inward = (nx * dx + ny * dy) / distance;
    if (inward < strongest) {
      strongest = inward;
      result = { x: nx / distance, y: ny / distance };
    }
  };
  // The expedition's outer rectangular walls are already in blockers.
  for (const rect of geometry.blockers) {
    consider(clamp(point.x, rect.x, rect.x + rect.width), clamp(point.y, rect.y, rect.y + rect.height), radius);
  }
  const polygonEdges = (polygon: readonly Point[]) => {
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length];
      const ex = b.x - a.x, ey = b.y - a.y, length = ex * ex + ey * ey;
      if (!length) continue;
      const t = clamp(((point.x - a.x) * ex + (point.y - a.y) * ey) / length, 0, 1);
      consider(a.x + ex * t, a.y + ey * t, radius);
    }
  };
  if (geometry.boundary) polygonEdges(geometry.boundary);
  for (const hole of geometry.voids ?? []) polygonEdges(hole);
  for (const solid of solids) consider(solid.x, solid.y, radius + solid.radius);
  return result;
}

/** Sweep the marine's disc and spend the remaining walk distance along the contact surface. */
export function moveMarine(geometry: ExpeditionGeometry, marine: Circle, dx: number, dy: number, solids: readonly Circle[], slide: boolean) {
  let point: Point = { x: marine.x, y: marine.y };
  let blocked = false;
  const distance = Math.hypot(dx, dy);
  if (!distance || !Number.isFinite(distance)) return { ...point, blocked };
  const steps = Math.ceil(distance / 6);

  for (let step = 0; step < steps; step++) {
    let x = dx / steps, y = dy / steps;
    // Recheck the projected motion for a second wall, such as at an inside corner.
    for (let contact = 0; contact < 3; contact++) {
      const start = point;
      const target = (t: number) => ({ x: start.x + x * t, y: start.y + y * t });
      const clears = (end: Point) => canTraverseExpedition(geometry, start, end, marine.radius)
        && solids.every(solid => clearsSolid(start, end, marine.radius, solid));
      const end = target(1);
      if (clears(end)) {
        point = end;
        break;
      }
      blocked = true;
      let clear = 0, hit = 1;
      for (let i = 0; i < 12; i++) {
        const mid = (clear + hit) / 2;
        if (clears(target(mid))) clear = mid;
        else hit = mid;
      }
      point = target(clear);
      if (!slide) return { ...point, blocked };

      const normal = contactNormal(geometry, point, marine.radius, x, y, solids);
      if (!normal) break;
      const inward = x * normal.x + y * normal.y;
      x = (x - inward * normal.x) * (1 - clear);
      y = (y - inward * normal.y) * (1 - clear);
      if (x * x + y * y < 1e-12) break;
    }
  }
  return { ...point, blocked };
}
