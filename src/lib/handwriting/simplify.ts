import type { Point } from "./homography";

function dist2(a: Point, b: Point): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

function perpendicularDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.sqrt(dist2(p, a));
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(p.x - projX, p.y - projY);
}

function simplifyOpen(points: Point[], epsilon: number): Point[] {
  if (points.length < 3) return points;
  const first = points[0];
  const last = points[points.length - 1];
  let maxDist = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpendicularDistance(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyOpen(points.slice(0, index + 1), epsilon);
    const right = simplifyOpen(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

/** Douglas-Peucker for a closed loop: split at the two farthest-apart points, simplify each half, rejoin. */
export function simplifyClosedPolygon(points: Point[], epsilon: number): Point[] {
  if (points.length < 6) return points;

  let maxD = -1;
  let ia = 0;
  let ib = 1;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const d = dist2(points[i], points[j]);
      if (d > maxD) {
        maxD = d;
        ia = i;
        ib = j;
      }
    }
  }
  const [lo, hi] = ia < ib ? [ia, ib] : [ib, ia];
  const chainA = points.slice(lo, hi + 1);
  const chainB = [...points.slice(hi), ...points.slice(0, lo + 1)];
  const simplifiedA = simplifyOpen(chainA, epsilon);
  const simplifiedB = simplifyOpen(chainB, epsilon);
  return [...simplifiedA.slice(0, -1), ...simplifiedB.slice(0, -1)];
}
