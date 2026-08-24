import { DEFAULT_GLYPH_SET } from "../glyphset";

export const PAGE_WIDTH_MM = 210; // A4
export const PAGE_HEIGHT_MM = 297;
export const MARGIN_MM = 14;
export const MARKER_SIZE_MM = 10;
export const MARKER_INSET_MM = 8; // distance from the page edge to the marker's center
export const CELL_SIZE_MM = 32;
export const CELL_GAP_MM = 6;

export interface TemplateCell {
  char: string;
  col: number;
  row: number;
  xMM: number;
  yMM: number;
  sizeMM: number;
}

export interface TemplatePage {
  index: number;
  cells: TemplateCell[];
}

/** The 4 marker centers in canonical template mm-space, clockwise from top-left — this is the coordinate system every downstream homography maps a photo onto. */
export function markerPoints() {
  const i = MARKER_INSET_MM;
  return [
    { x: i, y: i }, // top-left
    { x: PAGE_WIDTH_MM - i, y: i }, // top-right
    { x: PAGE_WIDTH_MM - i, y: PAGE_HEIGHT_MM - i }, // bottom-right
    { x: i, y: PAGE_HEIGHT_MM - i }, // bottom-left
  ];
}

export function buildTemplatePages(chars: string[] = DEFAULT_GLYPH_SET.map((g) => g.char)): TemplatePage[] {
  const usableWidth = PAGE_WIDTH_MM - MARGIN_MM * 2;
  const usableTop = MARGIN_MM + MARKER_SIZE_MM + 6;
  const usableHeight = PAGE_HEIGHT_MM - usableTop - MARGIN_MM - MARKER_SIZE_MM - 6;

  const pitch = CELL_SIZE_MM + CELL_GAP_MM;
  const cols = Math.max(1, Math.floor((usableWidth + CELL_GAP_MM) / pitch));
  const rows = Math.max(1, Math.floor((usableHeight + CELL_GAP_MM) / pitch));
  const perPage = cols * rows;

  const pages: TemplatePage[] = [];
  for (let start = 0; start < chars.length; start += perPage) {
    const pageChars = chars.slice(start, start + perPage);
    const cells: TemplateCell[] = pageChars.map((char, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      return {
        char,
        col,
        row,
        xMM: MARGIN_MM + col * pitch,
        yMM: usableTop + row * pitch,
        sizeMM: CELL_SIZE_MM,
      };
    });
    pages.push({ index: pages.length, cells });
  }
  return pages;
}
