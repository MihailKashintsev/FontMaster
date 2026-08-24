import type { Contour } from "../types/font";

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Converts an SVG file's <path> elements into font contours by sampling
 * points along each path's rendered outline (via the browser's own path
 * geometry — no SVG parsing library needed, and it handles arcs/cubics/
 * quadratics uniformly). Each contour comes out as a straight-edged
 * polygon; individual segments can be turned into curves afterwards with
 * the usual double-click.
 */
export function parseSvgToContours(
  svgText: string,
  target: { advanceWidth: number; ascender: number },
): Contour[] {
  const doc = new DOMParser().parseFromString(svgText, "image/svg+xml");
  if (doc.querySelector("parsererror")) throw new Error("That file isn't valid SVG.");
  const paths = Array.from(doc.querySelectorAll("path"));
  if (paths.length === 0) throw new Error("No <path> elements found in that SVG.");

  const scratch = document.createElementNS(SVG_NS, "svg");
  scratch.setAttribute("width", "0");
  scratch.setAttribute("height", "0");
  scratch.style.position = "absolute";
  scratch.style.left = "-9999px";
  document.body.appendChild(scratch);

  try {
    const rawContours: { x: number; y: number }[][] = [];
    for (const source of paths) {
      const d = source.getAttribute("d");
      if (!d) continue;
      const probe = document.createElementNS(SVG_NS, "path");
      probe.setAttribute("d", d);
      scratch.appendChild(probe);
      const total = probe.getTotalLength();
      if (total > 0) {
        const steps = Math.max(8, Math.min(64, Math.round(total / 6)));
        const points: { x: number; y: number }[] = [];
        for (let i = 0; i < steps; i++) {
          const pt = probe.getPointAtLength((i / steps) * total);
          points.push({ x: pt.x, y: pt.y });
        }
        rawContours.push(points);
      }
      scratch.removeChild(probe);
    }

    if (rawContours.length === 0) throw new Error("Those paths didn't have any visible length to trace.");

    const allPoints = rawContours.flat();
    const minX = Math.min(...allPoints.map((p) => p.x));
    const maxX = Math.max(...allPoints.map((p) => p.x));
    const minY = Math.min(...allPoints.map((p) => p.y));
    const maxY = Math.max(...allPoints.map((p) => p.y));
    const width = Math.max(maxX - minX, 1);
    const height = Math.max(maxY - minY, 1);

    const targetW = target.advanceWidth * 0.8;
    const targetH = target.ascender * 0.8;
    const scale = Math.min(targetW / width, targetH / height);
    const offsetX = (target.advanceWidth - width * scale) / 2;
    const offsetY = (target.ascender - height * scale) / 2;

    return rawContours.map((points) =>
      points.map(
        ({ x, y }): Contour[number] => ({
          x: offsetX + (x - minX) * scale,
          y: offsetY + (maxY - y) * scale, // SVG y grows downward; font y grows upward
          onCurve: true,
        }),
      ),
    );
  } finally {
    document.body.removeChild(scratch);
  }
}
