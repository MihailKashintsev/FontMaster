import { Font, Glyph, Path } from "opentype.js";
import type { FontProject, Contour, GlyphPoint } from "../types/font";
import { keyToChar } from "../types/font";

function signedArea(contour: Contour): number {
  let sum = 0;
  for (let i = 0; i < contour.length; i++) {
    const a = contour[i];
    const b = contour[(i + 1) % contour.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

function pointInPolygon(point: GlyphPoint, contour: Contour): boolean {
  let inside = false;
  for (let i = 0, j = contour.length - 1; i < contour.length; j = i++) {
    const a = contour[i];
    const b = contour[j];
    const crosses = a.y > point.y !== b.y > point.y;
    if (crosses && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/**
 * The CFF outlines opentype.js writes use nonzero winding: a contour only
 * cuts a hole in whatever contains it if it winds the opposite direction.
 * Our editor doesn't make the user think about winding direction at all, so
 * a glyph like "O" drawn as two same-direction contours would render solid
 * in the exported font. Normalize each contour's direction from its nesting
 * (odd containment count = a hole, and must wind opposite its container).
 */
function normalizeWindings(contours: Contour[]): Contour[] {
  return contours.map((contour, i) => {
    const probe = contour[0];
    const containedBy = contours.filter((other, j) => j !== i && pointInPolygon(probe, other)).length;
    const isHole = containedBy % 2 === 1;
    const isCounterClockwise = signedArea(contour) > 0;
    const needsFlip = isHole === isCounterClockwise;
    return needsFlip ? [...contour].reverse() : contour;
  });
}

function contourToPath(path: Path, contour: Contour) {
  if (contour.length === 0) return;
  const start = contour.find((p) => p.onCurve) ?? contour[0];
  path.moveTo(start.x, start.y);

  const startIndex = contour.indexOf(start);
  const ordered = [...contour.slice(startIndex), ...contour.slice(0, startIndex)];

  let i = 1;
  while (i <= ordered.length) {
    const point = ordered[i % ordered.length];
    if (point.onCurve) {
      path.lineTo(point.x, point.y);
      i += 1;
    } else {
      const next = ordered[(i + 1) % ordered.length];
      path.quadraticCurveTo(point.x, point.y, next.x, next.y);
      i += 2;
    }
  }
  path.close();
}

export function buildOpentypeFont(project: FontProject): Font {
  const { meta } = project;

  const notdefPath = new Path();
  notdefPath.moveTo(50, 0);
  notdefPath.lineTo(50, meta.ascender);
  notdefPath.lineTo(meta.unitsPerEm - 50, meta.ascender);
  notdefPath.lineTo(meta.unitsPerEm - 50, 0);
  notdefPath.close();
  const notdefGlyph = new Glyph({
    name: ".notdef",
    unicode: 0,
    advanceWidth: meta.unitsPerEm * 0.6,
    path: notdefPath,
  });

  const glyphs: Glyph[] = [notdefGlyph];

  for (const [key, outline] of Object.entries(project.glyphs)) {
    if (outline.contours.length === 0) continue;
    const path = new Path();
    for (const contour of normalizeWindings(outline.contours)) contourToPath(path, contour);
    const char = keyToChar(key);
    glyphs.push(
      new Glyph({
        name: char,
        unicode: char.codePointAt(0)!,
        advanceWidth: outline.advanceWidth,
        path,
      }),
    );
  }

  return new Font({
    familyName: meta.familyName || "Untitled",
    styleName: "Regular",
    unitsPerEm: meta.unitsPerEm,
    ascender: meta.ascender,
    descender: meta.descender,
    glyphs,
  });
}

/** opentype.js always authors new fonts in CFF-flavored OpenType (OTTO), never legacy TrueType glyf — so the file is a real .otf, not a .ttf. */
export async function exportProjectToOtf(project: FontProject): Promise<void> {
  const font = buildOpentypeFont(project);
  const buffer = font.toArrayBuffer();
  const fileName = `${(project.meta.familyName || "Untitled").replace(/\s+/g, "-")}.otf`;

  const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
  if (isTauri) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { invoke } = await import("@tauri-apps/api/core");
    const path = await save({ defaultPath: fileName, filters: [{ name: "OpenType Font", extensions: ["otf"] }] });
    if (!path) return;
    // Writes via a native Rust command rather than the fs plugin, since the
    // fs plugin's scope only covers app-managed directories, not arbitrary
    // paths the user picks from the save dialog.
    await invoke("write_binary_file", { path, data: Array.from(new Uint8Array(buffer)) });
    return;
  }

  const blob = new Blob([buffer], { type: "font/otf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
