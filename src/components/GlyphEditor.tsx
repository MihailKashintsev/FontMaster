import { useEffect, useRef, useState } from "react";
import type { FontProject, GlyphOutline } from "../types/font";
import { codePointKey } from "../types/font";
import GlyphGrid from "./GlyphGrid";
import GlyphCanvas from "./GlyphCanvas";
import HandwritingImport from "./HandwritingImport";
import { exportProjectToOtf } from "../lib/exportFont";
import "./GlyphEditor.css";

function boundingBox(outline: GlyphOutline) {
  const points = outline.contours.flat();
  if (points.length === 0) return null;
  const xs = points.map((p) => p.x);
  return { minX: Math.min(...xs), maxX: Math.max(...xs) };
}

const MAX_HISTORY = 60;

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
  const [tool, setTool] = useState<"select" | "pen">("pen");
  const [exporting, setExporting] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [showHandwritingImport, setShowHandwritingImport] = useState(false);
  const [, forceRender] = useState(0);
  const key = codePointKey(activeChar);
  const outline: GlyphOutline = project.glyphs[key] ?? {
    advanceWidth: Math.round(project.meta.unitsPerEm * 0.55),
    contours: [],
  };

  // One undo/redo stack per glyph, kept across glyph switches within this editor session.
  const undoStacks = useRef<Map<string, GlyphOutline[]>>(new Map());
  const redoStacks = useRef<Map<string, GlyphOutline[]>>(new Map());

  function updateOutline(next: GlyphOutline) {
    onChange((p) => ({ ...p, glyphs: { ...p.glyphs, [key]: next } }));
  }

  function beginEdit() {
    const stack = undoStacks.current.get(key) ?? [];
    stack.push(outline);
    if (stack.length > MAX_HISTORY) stack.shift();
    undoStacks.current.set(key, stack);
    redoStacks.current.set(key, []);
    forceRender((v) => v + 1);
  }

  function undo() {
    const stack = undoStacks.current.get(key);
    if (!stack || stack.length === 0) return;
    const previous = stack.pop()!;
    const redoStack = redoStacks.current.get(key) ?? [];
    redoStack.push(outline);
    redoStacks.current.set(key, redoStack);
    updateOutline(previous);
    forceRender((v) => v + 1);
  }

  function redo() {
    const stack = redoStacks.current.get(key);
    if (!stack || stack.length === 0) return;
    const next = stack.pop()!;
    const undoStack = undoStacks.current.get(key) ?? [];
    undoStack.push(outline);
    undoStacks.current.set(key, undoStack);
    updateOutline(next);
    forceRender((v) => v + 1);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
      const mod = e.metaKey || e.ctrlKey;
      if (!mod || e.key.toLowerCase() !== "z") return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, outline]);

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

  function handleImportGlyphs(glyphs: Record<string, GlyphOutline>) {
    onChange((p) => ({
      ...p,
      glyphs: Object.entries(glyphs).reduce(
        (acc, [char, outline]) => ({ ...acc, [codePointKey(char)]: outline }),
        { ...p.glyphs },
      ),
    }));
  }

  const box = boundingBox(outline);
  const leftBearing = box ? Math.round(box.minX) : null;
  const rightBearing = box ? Math.round(outline.advanceWidth - box.maxX) : null;
  const canUndo = (undoStacks.current.get(key)?.length ?? 0) > 0;
  const canRedo = (redoStacks.current.get(key)?.length ?? 0) > 0;

  if (showHandwritingImport) {
    return (
      <HandwritingImport
        project={project}
        onImportGlyphs={handleImportGlyphs}
        onClose={() => setShowHandwritingImport(false)}
      />
    );
  }

  return (
    <div className="editor">
      <div className="editor-topbar">
        <button className="back-btn" onClick={onBack} aria-label="Back to projects">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        {editingName ? (
          <input
            className="editor-title-input"
            autoFocus
            defaultValue={project.meta.familyName}
            onBlur={(e) => {
              const name = e.target.value.trim();
              if (name) onChange((p) => ({ ...p, meta: { ...p.meta, familyName: name } }));
              setEditingName(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") setEditingName(false);
            }}
          />
        ) : (
          <button className="editor-title" onClick={() => setEditingName(true)} title="Rename font">
            {project.meta.familyName}
          </button>
        )}
        <button className="handwriting-btn" onClick={() => setShowHandwritingImport(true)}>
          Import handwriting
        </button>
        <button className="export-btn" onClick={handleExport} disabled={exporting}>
          {exporting ? "Exporting…" : "Export OTF"}
        </button>
      </div>

      <div className="editor-body">
        <GlyphGrid project={project} activeChar={activeChar} onSelect={setActiveChar} />

        <GlyphCanvas
          key={key}
          char={activeChar}
          outline={outline}
          onChange={updateOutline}
          onBeginEdit={beginEdit}
          tool={tool}
          onToolChange={setTool}
          unitsPerEm={project.meta.unitsPerEm}
          ascender={project.meta.ascender}
          descender={project.meta.descender}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={undo}
          onRedo={redo}
        />

        <aside className="metrics-panel">
          <h3>Glyph</h3>
          <p className="metrics-char">{activeChar}</p>

          <label className="metrics-field">
            <span>Advance width</span>
            <input
              type="number"
              value={outline.advanceWidth}
              onFocus={beginEdit}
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
