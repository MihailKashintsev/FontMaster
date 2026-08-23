export interface GlyphSetEntry {
  char: string;
  group: "Latin" | "Cyrillic" | "Digits" | "Punctuation";
}

const LATIN_UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LATIN_LOWER = "abcdefghijklmnopqrstuvwxyz";
const CYRILLIC_UPPER = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ";
const CYRILLIC_LOWER = "абвгдеёжзийклмнопрстуфхцчшщъыьэюя";
const DIGITS = "0123456789";
const PUNCTUATION = ".,:;!?-–—'\"()";

export const DEFAULT_GLYPH_SET: GlyphSetEntry[] = [
  ...[...LATIN_UPPER].map((char) => ({ char, group: "Latin" as const })),
  ...[...LATIN_LOWER].map((char) => ({ char, group: "Latin" as const })),
  ...[...CYRILLIC_UPPER].map((char) => ({ char, group: "Cyrillic" as const })),
  ...[...CYRILLIC_LOWER].map((char) => ({ char, group: "Cyrillic" as const })),
  ...[...DIGITS].map((char) => ({ char, group: "Digits" as const })),
  ...[...PUNCTUATION].map((char) => ({ char, group: "Punctuation" as const })),
];
