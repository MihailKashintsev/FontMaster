import { useEffect, useRef, useState } from "react";
import type { Contour, GlyphOutline, GlyphPoint } from "../types/font";
import "./GlyphCanvas.css";

const VIEW = 700;
const MARGIN = 90;

interface Selection {
  contour: number; // -1 means the in-progress draft contour
  point: number;
}

export default function GlyphCanvas({
  outline,
  onChange,
  onBeginEdit,
  tool,
  onToolChange,
  unitsPerEm,
  ascender,
  descender,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: {
  outline: GlyphOutline;
  onChange: (outline: GlyphOutline) => void;
  /** Called once right before a committed-outline mutation starts, so the caller can snapshot undo history. Never called for in-progress draft edits. */
  onBeginEdit: () => void;
  tool: "select" | "pen";
  onToolChange: (tool: "select" | "pen") => void;
  unitsPerEm: number;
  ascender: number;
  descender: number;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(400);
  const [draft, setDraft] = useState<Contour | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const dragging = useRef<Selection | null>(null);

  // Keep the SVG's own box perfectly square, so bounding-rect math for
  // pointer-to-font-unit conversion never has to account for letterboxing.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize(Math.max(120, Math.floor(Math.min(width, height))));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scale = (VIEW - MARGIN * 2) / unitsPerEm;
  const originX = MARGIN;
  const originY = VIEW - MARGIN + descender * scale;

  function toFont(clientX: number, clientY: number) {
    const svg = svgRef.current!;
    const rect = svg.getBoundingClientRect();
    const localX = ((clientX - rect.left) / rect.width) * VIEW;
    const localY = ((clientY - rect.top) / rect.height) * VIEW;
    return { x: (localX - originX) / scale, y: -(localY - originY) / scale };
  }
  function toScreen(x: number, y: number) {
    return { sx: originX + x * scale, sy: originY - y * scale };
  }

  function updateContour(contourIndex: number, next: Contour) {
    if (contourIndex === -1) {
      setDraft(next);
      return;
    }
    const contours = outline.contours.map((c, i) => (i === contourIndex ? next : c));
    onChange({ ...outline, contours });
  }

  function handleBackgroundClick(e: React.MouseEvent) {
    if (tool !== "pen") {
      setSelected(null);
      return;
    }
    const { x, y } = toFont(e.clientX, e.clientY);
    if (!draft) {
      setDraft([{ x, y, onCurve: true }]);
      return;
    }
    const first = draft[0];
    const { sx: fsx, sy: fsy } = toScreen(first.x, first.y);
    const { sx, sy } = toScreen(x, y);
    const dist = Math.hypot(fsx - sx, fsy - sy);
    if (dist < 10 && draft.length >= 3) {
      onBeginEdit();
      onChange({ ...outline, contours: [...outline.contours, draft] });
      setDraft(null);
      return;
    }
    setDraft([...draft, { x, y, onCurve: true }]);
  }

  function handleSegmentDoubleClick(contourIndex: number, segStart: number, e: React.MouseEvent) {
    e.stopPropagation();
    const contour = contourIndex === -1 ? draft! : outline.contours[contourIndex];
    const a = contour[segStart];
    const b = contour[(segStart + 1) % contour.length];
    if (!a.onCurve || !b.onCurve) return; // already a curve there
    const { x, y } = toFont(e.clientX, e.clientY);
    const next = [...contour];
    next.splice(segStart + 1, 0, { x, y, onCurve: false });
    if (contourIndex !== -1) onBeginEdit();
    updateContour(contourIndex, next);
  }

  function handlePointPointerDown(contourIndex: number, pointIndex: number, e: React.PointerEvent) {
    if (tool !== "select") return;
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    svgRef.current?.focus(); // clicking a point doesn't bubble focus to the svg on its own; grab it so Delete/Backspace work right after selecting
    setSelected({ contour: contourIndex, point: pointIndex });
    if (contourIndex !== -1) onBeginEdit();
    dragging.current = { contour: contourIndex, point: pointIndex };
  }

  function handlePointerMove(e: React.PointerEvent) {
    const drag = dragging.current;
    if (!drag) return;
    const { x, y } = toFont(e.clientX, e.clientY);
    const contour = drag.contour === -1 ? draft : outline.contours[drag.contour];
    if (!contour) return;
    const next = contour.map((p, i) => (i === drag.point ? { ...p, x, y } : p));
    updateContour(drag.contour, next);
  }

  function handlePointerUp() {
    dragging.current = null;
  }

  function deleteSelected() {
    if (!selected) return;
    const contour = selected.contour === -1 ? draft : outline.contours[selected.contour];
    if (!contour) return;
    const point = contour[selected.point];
    const prev = contour[(selected.point - 1 + contour.length) % contour.length];
    const next = contour[(selected.point + 1) % contour.length];
    const safeToDelete = !point.onCurve || (prev.onCurve && next.onCurve);
    if (!safeToDelete || contour.length <= 3) return;
    const updated = contour.filter((_, i) => i !== selected.point);
    if (selected.contour !== -1) onBeginEdit();
    updateContour(selected.contour, updated);
    setSelected(null);
  }

  function cancelDraft() {
    setDraft(null);
  }

  function clearGlyph() {
    if (outline.contours.length === 0) return;
    if (!confirm("Clear this glyph's outline? This can be undone.")) return;
    onBeginEdit();
    onChange({ ...outline, contours: [] });
    setSelected(null);
  }

  function renderContourPath(contour: Contour) {
    if (contour.length === 0) return "";
    const start = contour[0];
    let d = `M ${toScreen(start.x, start.y).sx} ${toScreen(start.x, start.y).sy} `;
    for (let i = 1; i <= contour.length; i++) {
      const p = contour[i % contour.length];
      if (p.onCurve) {
        const { sx, sy } = toScreen(p.x, p.y);
        d += `L ${sx} ${sy} `;
      } else {
        const next = contour[(i + 1) % contour.length];
        const c = toScreen(p.x, p.y);
        const n = toScreen(next.x, next.y);
        d += `Q ${c.sx} ${c.sy} ${n.sx} ${n.sy} `;
        i++;
      }
    }
    return d;
  }

  function renderOpenPath(contour: Contour) {
    if (contour.length === 0) return "";
    const first = toScreen(contour[0].x, contour[0].y);
    return contour
      .slice(1)
      .reduce((d, p) => d + `L ${toScreen(p.x, p.y).sx} ${toScreen(p.x, p.y).sy} `, `M ${first.sx} ${first.sy} `);
  }

  function renderPoints(contour: Contour, contourIndex: number) {
    return contour.map((p: GlyphPoint, i) => {
      const { sx, sy } = toScreen(p.x, p.y);
      const isSelected = selected?.contour === contourIndex && selected.point === i;
      return (
        <g key={i}>
          {/* generous invisible hit area — the visible marker below is deliberately small */}
          <circle
            cx={sx}
            cy={sy}
            r={11}
            className="point-hit"
            onPointerDown={(e) => handlePointPointerDown(contourIndex, i, e)}
            // Only swallow the click in select mode — in pen mode this same
            // circle sits over the contour's start point, and clicking it is
            // exactly the gesture that closes the contour via the svg's
            // onClick handler, so that click must keep bubbling.
            onClick={(e) => {
              if (tool === "select") e.stopPropagation();
            }}
          />
          <rect
            x={sx - (p.onCurve ? 4.5 : 4)}
            y={sy - (p.onCurve ? 4.5 : 4)}
            width={p.onCurve ? 9 : 8}
            height={p.onCurve ? 9 : 8}
            rx={p.onCurve ? 1.5 : 4}
            className={`point ${p.onCurve ? "on" : "off"} ${isSelected ? "selected" : ""}`}
            pointerEvents="none"
          />
        </g>
      );
    });
  }

  function renderSegmentHitAreas(contour: Contour, contourIndex: number) {
    const areas = [];
    for (let i = 0; i < contour.length; i++) {
      const a = contour[i];
      const b = contour[(i + 1) % contour.length];
      if (!a.onCurve || !b.onCurve) continue;
      const pa = toScreen(a.x, a.y);
      const pb = toScreen(b.x, b.y);
      areas.push(
        <line
          key={i}
          x1={pa.sx}
          y1={pa.sy}
          x2={pb.sx}
          y2={pb.sy}
          className="segment-hit"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => handleSegmentDoubleClick(contourIndex, i, e)}
        />,
      );
    }
    return areas;
  }

  const baseline = toScreen(0, 0).sy;
  const ascLine = toScreen(0, ascender).sy;
  const advanceLine = toScreen(outline.advanceWidth, 0).sx;

  return (
    <div className="glyph-canvas">
      <div className="canvas-toolbar">
        <button className={tool === "select" ? "is-active" : ""} onClick={() => onToolChange("select")}>
          Select
        </button>
        <button className={tool === "pen" ? "is-active" : ""} onClick={() => onToolChange("pen")}>
          Pen
        </button>
        <button className="ghost" onClick={onUndo} disabled={!canUndo} title="Undo (Cmd/Ctrl+Z)">
          Undo
        </button>
        <button className="ghost" onClick={onRedo} disabled={!canRedo} title="Redo (Cmd/Ctrl+Shift+Z)">
          Redo
        </button>
        {draft && (
          <button className="ghost" onClick={cancelDraft}>
            Cancel contour
          </button>
        )}
        {selected && (
          <button className="ghost" onClick={deleteSelected}>
            Delete point
          </button>
        )}
        {outline.contours.length > 0 && (
          <button className="ghost" onClick={clearGlyph}>
            Clear glyph
          </button>
        )}
      </div>
      <div className="canvas-body" ref={bodyRef}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEW} ${VIEW}`}
          width={size}
          height={size}
          className="canvas-surface"
          onClick={handleBackgroundClick}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onKeyDown={(e) => {
            if (e.key === "Delete" || e.key === "Backspace") deleteSelected();
            if (e.key === "Escape") cancelDraft();
          }}
          tabIndex={0}
        >
          <line x1={0} y1={baseline} x2={VIEW} y2={baseline} className="guide-line" />
          <line x1={0} y1={ascLine} x2={VIEW} y2={ascLine} className="guide-line dashed" />
          <line x1={advanceLine} y1={0} x2={advanceLine} y2={VIEW} className="guide-line dashed" />

          {outline.contours.map((contour, ci) => (
            <g key={ci}>
              <path d={renderContourPath(contour)} className="glyph-fill" />
              {renderSegmentHitAreas(contour, ci)}
              {renderPoints(contour, ci)}
            </g>
          ))}

          {draft && (
            <g>
              <path d={renderOpenPath(draft)} className="draft-line" />
              {renderSegmentHitAreas(draft, -1)}
              {renderPoints(draft, -1)}
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
