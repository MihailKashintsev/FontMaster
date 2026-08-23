export interface GlyphPoint {
  x: number;
  y: number;
  onCurve: boolean;
}

/** A closed contour: points alternate on/off curve, starting and ending on-curve. */
export type Contour = GlyphPoint[];

export interface GlyphOutline {
  advanceWidth: number;
  contours: Contour[];
}

export interface FontMeta {
  familyName: string;
  unitsPerEm: number;
  ascender: number;
  descender: number;
}

export interface FontProject {
  id: string;
  meta: FontMeta;
  /** keyed by 4-digit hex unicode code point, e.g. "0041" for 'A' */
  glyphs: Record<string, GlyphOutline>;
  createdAt: number;
  updatedAt: number;
}

export function codePointKey(char: string): string {
  return char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
}

export function keyToChar(key: string): string {
  return String.fromCodePoint(parseInt(key, 16));
}

export function createEmptyProject(familyName: string): FontProject {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    meta: {
      familyName,
      unitsPerEm: 1000,
      ascender: 800,
      descender: -200,
    },
    glyphs: {},
    createdAt: now,
    updatedAt: now,
  };
}

export function glyphsDrawnCount(project: FontProject): number {
  return Object.values(project.glyphs).filter((g) => g.contours.length > 0).length;
}
