import type { Contour, GlyphPoint } from "../types/font";

const MAX_AMOUNT = 0.45; // keeps cuts from adjacent corners meeting past the middle of a short edge

/**
 * Rounds sharp corners into quadratic curves by "corner cutting": a
 * straight on-curve vertex is replaced with two new on-curve points pulled
 * toward its neighbors, with the original vertex kept as the curve's
 * off-curve control point. A vertex that's already a curve's control point
 * has no more corner to cut, so a second pass instead relaxes it toward the
 * midpoint of its on-curve neighbors, flattening the curve further — which
 * is what makes running this again keep visibly rounding things off instead
 * of doing nothing the moment every sharp corner is gone.
 */
export function smoothContour(contour: Contour, amount = 0.3): Contour {
  const t = Math.min(amount, MAX_AMOUNT);
  const n = contour.length;
  if (n < 3) return contour;
  const result: GlyphPoint[] = [];
  for (let i = 0; i < n; i++) {
    const point = contour[i];
    const prev = contour[(i - 1 + n) % n];
    const next = contour[(i + 1) % n];

    if (point.onCurve && prev.onCurve && next.onCurve) {
      result.push(
        { x: point.x + (prev.x - point.x) * t, y: point.y + (prev.y - point.y) * t, onCurve: true },
        { x: point.x, y: point.y, onCurve: false },
        { x: point.x + (next.x - point.x) * t, y: point.y + (next.y - point.y) * t, onCurve: true },
      );
    } else if (!point.onCurve) {
      // prev/next are guaranteed on-curve — the data model never has two off-curve points in a row
      const midX = (prev.x + next.x) / 2;
      const midY = (prev.y + next.y) / 2;
      result.push({ x: point.x + (midX - point.x) * t, y: point.y + (midY - point.y) * t, onCurve: false });
    } else {
      result.push(point);
    }
  }
  return result;
}
