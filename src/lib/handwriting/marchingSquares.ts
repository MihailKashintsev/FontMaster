import type { Point } from "./homography";

type Segment = [Point, Point];

/**
 * Standard 16-case marching-squares table for a binary field. Corner bits
 * are packed as (TL<<3)|(TR<<2)|(BR<<1)|BL. Because the field is binary
 * (not interpolated), every crossing sits exactly at an edge midpoint, so
 * no lerp is needed. Segment direction doesn't matter here — only the
 * endpoints — since contours get fed through the same evenodd fill /
 * nesting-based winding fix already used for SVG import and export.
 */
function cellSegments(tl: number, tr: number, br: number, bl: number, x: number, y: number): Segment[] {
  const top: Point = { x: x + 0.5, y };
  const right: Point = { x: x + 1, y: y + 0.5 };
  const bottom: Point = { x: x + 0.5, y: y + 1 };
  const left: Point = { x, y: y + 0.5 };
  const c = (tl << 3) | (tr << 2) | (br << 1) | bl;
  switch (c) {
    case 1:
    case 14:
      return [[left, bottom]];
    case 2:
    case 13:
      return [[bottom, right]];
    case 3:
    case 12:
      return [[left, right]];
    case 4:
    case 11:
      return [[top, right]];
    case 5:
      return [
        [top, right],
        [left, bottom],
      ];
    case 6:
    case 9:
      return [[top, bottom]];
    case 7:
    case 8:
      return [[top, left]];
    case 10:
      return [
        [top, left],
        [bottom, right],
      ];
    default:
      return [];
  }
}

/** Traces every closed boundary (outer shapes and holes alike) in a padded binary grid. */
export function traceContours(ink: Uint8Array, width: number, height: number): Point[][] {
  // pad by 1px of background on every side so shapes touching the cell edge still close
  const w = width + 2;
  const h = height + 2;
  const padded = new Uint8Array(w * h);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      padded[(y + 1) * w + (x + 1)] = ink[y * width + x];
    }
  }

  const segments: Segment[] = [];
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const tl = padded[y * w + x];
      const tr = padded[y * w + x + 1];
      const bl = padded[(y + 1) * w + x];
      const br = padded[(y + 1) * w + x + 1];
      if (tl === tr && tr === br && br === bl) continue;
      segments.push(...cellSegments(tl, tr, br, bl, x, y));
    }
  }

  return stitchSegments(segments).map((loop) => loop.map((p) => ({ x: p.x - 1, y: p.y - 1 })));
}

function stitchSegments(segments: Segment[]): Point[][] {
  const key = (p: Point) => `${p.x}:${p.y}`;
  const adjacency = new Map<string, Point[]>();
  const at = new Map<string, Point>();
  for (const [a, b] of segments) {
    const ka = key(a);
    const kb = key(b);
    at.set(ka, a);
    at.set(kb, b);
    if (!adjacency.has(ka)) adjacency.set(ka, []);
    if (!adjacency.has(kb)) adjacency.set(kb, []);
    adjacency.get(ka)!.push(b);
    adjacency.get(kb)!.push(a);
  }

  const visited = new Set<string>();
  const loops: Point[][] = [];
  for (const startKey of adjacency.keys()) {
    if (visited.has(startKey)) continue;
    const loop: Point[] = [];
    let currentKey = startKey;
    let prevKey: string | null = null;
    let guard = 0;
    while (guard++ < segments.length * 2 + 8) {
      visited.add(currentKey);
      loop.push(at.get(currentKey)!);
      const neighbors = adjacency.get(currentKey) ?? [];
      const next = neighbors.find((p) => key(p) !== prevKey) ?? neighbors[0];
      if (!next) break;
      const nextKey = key(next);
      if (nextKey === startKey) break;
      prevKey = currentKey;
      currentKey = nextKey;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

/** Shoelace area (unsigned), used to drop pixel-noise specks after tracing. */
export function polygonArea(points: Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}
