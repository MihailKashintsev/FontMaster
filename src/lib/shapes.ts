import type { Contour } from "../types/font";

/** A rectangle centered at (cx, cy). */
export function makeSquareContour(cx: number, cy: number, size: number): Contour {
  const h = size / 2;
  return [
    { x: cx - h, y: cy - h, onCurve: true },
    { x: cx + h, y: cy - h, onCurve: true },
    { x: cx + h, y: cy + h, onCurve: true },
    { x: cx - h, y: cy + h, onCurve: true },
  ];
}

/** A circle approximated by straight-line samples — smooth enough at drawing scale, and any segment can still be turned into a true curve with a double-click. */
export function makeCircleContour(cx: number, cy: number, r: number, steps = 32): Contour {
  const points: Contour = [];
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    points.push({ x: cx + r * Math.cos(theta), y: cy + r * Math.sin(theta), onCurve: true });
  }
  return points;
}

/** A five-point star centered at (cx, cy). */
export function makeStarContour(cx: number, cy: number, rOuter: number, points = 5): Contour {
  const rInner = rOuter * 0.42;
  const result: Contour = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const theta = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    result.push({ x: cx + r * Math.cos(theta), y: cy + r * Math.sin(theta), onCurve: true });
  }
  return result;
}
