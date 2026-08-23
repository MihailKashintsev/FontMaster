import { DEFAULT_GLYPH_SET } from "../lib/glyphset";
import { codePointKey } from "../types/font";
import type { FontProject } from "../types/font";
import "./GlyphGrid.css";

const GROUPS = ["Latin", "Cyrillic", "Digits", "Punctuation"] as const;

export default function GlyphGrid({
  project,
  activeChar,
  onSelect,
}: {
  project: FontProject;
  activeChar: string;
  onSelect: (char: string) => void;
}) {
  return (
    <aside className="glyph-grid">
      {GROUPS.map((group) => {
        const entries = DEFAULT_GLYPH_SET.filter((e) => e.group === group);
        if (entries.length === 0) return null;
        return (
          <div className="glyph-group" key={group}>
            <h3>{group}</h3>
            <div className="glyph-cells">
              {entries.map(({ char }) => {
                const key = codePointKey(char);
                const drawn = (project.glyphs[key]?.contours.length ?? 0) > 0;
                return (
                  <button
                    key={char}
                    className={`glyph-cell ${char === activeChar ? "active" : ""} ${drawn ? "drawn" : ""}`}
                    onClick={() => onSelect(char)}
                  >
                    {char}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </aside>
  );
}
