export interface Point {
  x: number;
  y: number;
}

/** Spacing between sampled points, in letter units (the writing lines are 50 apart). */
export const STEP = 2;

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Turns a stroke description into evenly spaced points. Commands:
 *   M x y                 start here
 *   L x y                 straight line to here
 *   A cx cy rx ry from to arc around a centre, angles in degrees: 0 right, 90 down, 180 left, 270 up.
 *                         A falling angle curves back like the letter c; a rising one curves forward.
 * A lone M is a dot.
 */
export function parseStroke(path: string): Point[] {
  const corners: Point[] = [];
  for (const [, command, args] of path.matchAll(/([MLA])([^MLA]*)/g)) {
    const n = args.trim().split(/\s+/).map(Number);
    if (command !== 'A') {
      corners.push({ x: n[0], y: n[1] });
      continue;
    }
    const [cx, cy, rx, ry, from, to] = n;
    const pieces = Math.ceil(Math.abs(to - from) / 4);
    for (let i = 0; i <= pieces; i++) {
      const angle = ((from + ((to - from) * i) / pieces) * Math.PI) / 180;
      corners.push({ x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) });
    }
  }
  return corners.length === 1 ? corners : resample(corners, Math.round(pathLength(corners) / STEP) + 1);
}

export function pathLength(points: Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1], points[i]);
  return total;
}

/** The same path as `count` evenly spaced points. */
export function resample(points: Point[], count: number): Point[] {
  const gap = pathLength(points) / (count - 1);
  if (gap === 0) return Array.from({ length: count }, () => points[0]);
  const out = [points[0]];
  let sinceLast = 0;
  for (let i = 1; i < points.length; i++) {
    let from = points[i - 1];
    let left = dist(from, points[i]);
    while (sinceLast + left >= gap && out.length < count - 1) {
      const t = (gap - sinceLast) / left;
      from = { x: from.x + (points[i].x - from.x) * t, y: from.y + (points[i].y - from.y) * t };
      out.push(from);
      left = dist(from, points[i]);
      sinceLast = 0;
    }
    sinceLast += left;
  }
  out.push(points[points.length - 1]);
  return out;
}
