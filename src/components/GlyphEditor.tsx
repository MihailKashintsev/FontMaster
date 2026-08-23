import { useState } from "react";
import type { FontProject, GlyphOutline } from "../types/font";
import { codePointKey } from "../types/font";
import GlyphGrid from "./GlyphGrid";
import GlyphCanvas from "./GlyphCanvas";
import { exportProjectToOtf } from "../lib/exportFont";
import "./GlyphEditor.css";

function boundingBox(outline: GlyphOutline) {
  const points = outline.contours.flat();
  if (points.length === 0) return null;
  const xs = points.map((p) => p.x);
  return { minX: Math.min(...xs), maxX: Math.max(...xs) };
}

export default function GlyphEditor({
  project,
  onChange,
  onBack,
}: {
  project: FontProject;
  onChange: (updater: (p: FontProject) => FontProject) => void;
  onBack: () => void;
}) {
  const [activeChar, setActiveChar] = useState("A");
  const [exporting, setExporting] = useState(false);
  const key = codePointKey(activeChar);
  const outline: GlyphOutline = project.glyphs[key] ?? {
    advanceWidth: Math.round(project.meta.unitsPerEm * 0.55),
    contours: [],
  };

  function updateOutline(next: GlyphOutline) {
    onChange((p) => ({ ...p, glyphs: { ...p.glyphs, [key]: next } }));
  }

  async function handleExport() {
    setExporting(true);
    try {
      await exportProjectToOtf(project);
    } catch (err) {
      console.error(err);
      alert("Export failed — see console for details.");
    } finally {
      setExporting(false);
    }
  }

  const box = boundingBox(outline);
  const leftBearing = box ? Math.round(box.minX) : null;
  const rightBearing = box ? Math.round(outline.advanceWidth - box.maxX) : null;

  return (
    <div className="editor">
      <div className="editor-topbar">
        <button className="back-btn" onClick={onBack} aria-label="Back to projects">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <span className="editor-title">{project.meta.familyName}</span>
        <button className="export-btn" onClick={handleExport} disabled={exporting}>
          {exporting ? "Exporting…" : "Export OTF"}
        </button>
      </div>

      <div className="editor-body">
        <GlyphGrid project={project} activeChar={activeChar} onSelect={setActiveChar} />

        <GlyphCanvas
          key={key}
          outline={outline}
          onChange={updateOutline}
          unitsPerEm={project.meta.unitsPerEm}
          ascender={project.meta.ascender}
          descender={project.meta.descender}
        />

        <aside className="metrics-panel">
          <h3>Glyph</h3>
          <p className="metrics-char">{activeChar}</p>

          <label className="metrics-field">
            <span>Advance width</span>
            <input
              type="number"
              value={outline.advanceWidth}
              onChange={(e) => updateOutline({ ...outline, advanceWidth: Number(e.target.value) || 0 })}
            />
          </label>

          <div className="metrics-field readonly">
            <span>Left bearing</span>
            <span>{leftBearing ?? "—"}</span>
          </div>
          <div className="metrics-field readonly">
            <span>Right bearing</span>
            <span>{rightBearing ?? "—"}</span>
          </div>
          <div className="metrics-field readonly">
            <span>Contours</span>
            <span>{outline.contours.length}</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
