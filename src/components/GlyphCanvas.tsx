import { useEffect, useRef, useState } from "react";
import type { Contour, GlyphOutline, GlyphPoint } from "../types/font";
import { makeCircleContour, makeSquareContour, makeStarContour } from "../lib/shapes";
import { parseSvgToContours } from "../lib/importSvg";
import { smoothContour } from "../lib/smooth";
import "./GlyphCanvas.css";

const VIEW = 700;
const MARGIN = 90;

interface Selection {
  contour: number; // -1 means the in-progress draft contour
  point: number;
}

type HandleKey = "x0y0" | "x1y0" | "x1y1" | "x0y1" | "xMy0" | "xMy1" | "x0yM" | "x1yM";

const OPPOSITE_HANDLE: Record<HandleKey, HandleKey> = {
  x0y0: "x1y1",
  x1y1: "x0y0",
  x1y0: "x0y1",
  x0y1: "x1y0",
  xMy0: "xMy1",
  xMy1: "xMy0",
  x0yM: "x1yM",
  x1yM: "x0yM",
};
const HANDLE_AXES: Record<HandleKey, { sx: boolean; sy: boolean }> = {
  x0y0: { sx: true, sy: true },
  x1y0: { sx: true, sy: true },
  x1y1: { sx: true, sy: true },
  x0y1: { sx: true, sy: true },
  xMy0: { sx: false, sy: true },
  xMy1: { sx: false, sy: true },
  x0yM: { sx: true, sy: false },
  x1yM: { sx: true, sy: false },
};
const HANDLE_CURSOR: Record<HandleKey, string> = {
  x0y0: "nwse-resize",
  x1y1: "nwse-resize",
  x1y0: "nesw-resize",
  x0y1: "nesw-resize",
  xMy0: "ns-resize",
  xMy1: "ns-resize",
  x0yM: "ew-resize",
  x1yM: "ew-resize",
};

type DragState =
  | { kind: "point"; contour: number; point: number }
  | { kind: "move"; contour: number; startX: number; startY: number; original: Contour }
  | { kind: "scale"; contour: number; handle: HandleKey; anchorX: number; anchorY: number; original: Contour };

function contourBBox(contour: Contour) {
  const xs = contour.map((p) => p.x);
  const ys = contour.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

function handlePositions(bbox: { minX: number; maxX: number; minY: number; maxY: number }) {
  const midX = (bbox.minX + bbox.maxX) / 2;
  const midY = (bbox.minY + bbox.maxY) / 2;
  return {
    x0y0: { x: bbox.minX, y: bbox.minY },
    x1y0: { x: bbox.maxX, y: bbox.minY },
    x1y1: { x: bbox.maxX, y: bbox.maxY },
    x0y1: { x: bbox.minX, y: bbox.maxY },
    xMy0: { x: midX, y: bbox.minY },
    xMy1: { x: midX, y: bbox.maxY },
    x0yM: { x: bbox.minX, y: midY },
    x1yM: { x: bbox.maxX, y: midY },
  } satisfies Record<HandleKey, { x: number; y: number }>;
}

function safeRatio(num: number, den: number) {
  if (Math.abs(den) < 0.001) return 1;
  const r = num / den;
  return Math.sign(r || 1) * Math.max(Math.abs(r), 0.05);
}

export default function GlyphCanvas({
  char,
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
  char: string;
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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [size, setSize] = useState(400);
  const [draft, setDraft] = useState<Contour | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [selectedContour, setSelectedContour] = useState<number | null>(null);
  const [showReference, setShowReference] = useState(true);
  const dragging = useRef<DragState | null>(null);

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

  function addContour(contour: Contour) {
    onBeginEdit();
    onChange({ ...outline, contours: [...outline.contours, contour] });
  }

  function handleBackgroundClick(e: React.MouseEvent) {
    if (tool !== "pen") {
      setSelected(null);
      setSelectedContour(null);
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
    setSelectedContour(null);
    if (contourIndex !== -1) onBeginEdit();
    dragging.current = { kind: "point", contour: contourIndex, point: pointIndex };
  }

  function handleContourPointerDown(contourIndex: number, e: React.PointerEvent) {
    if (tool !== "select") return;
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    svgRef.current?.focus();
    setSelected(null);
    setSelectedContour(contourIndex);
    onBeginEdit();
    const { x, y } = toFont(e.clientX, e.clientY);
    dragging.current = { kind: "move", contour: contourIndex, startX: x, startY: y, original: outline.contours[contourIndex] };
  }

  function handleHandlePointerDown(contourIndex: number, handle: HandleKey, e: React.PointerEvent) {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    const contour = outline.contours[contourIndex];
    const anchor = handlePositions(contourBBox(contour))[OPPOSITE_HANDLE[handle]];
    onBeginEdit();
    dragging.current = { kind: "scale", contour: contourIndex, handle, anchorX: anchor.x, anchorY: anchor.y, original: contour };
  }

  function handlePointerMove(e: React.PointerEvent) {
    const drag = dragging.current;
    if (!drag) return;
    const { x, y } = toFont(e.clientX, e.clientY);

    if (drag.kind === "point") {
      const contour = drag.contour === -1 ? draft : outline.contours[drag.contour];
      if (!contour) return;
      const next = contour.map((p, i) => (i === drag.point ? { ...p, x, y } : p));
      updateContour(drag.contour, next);
      return;
    }

    if (drag.kind === "move") {
      const dx = x - drag.startX;
      const dy = y - drag.startY;
      const next = drag.original.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
      updateContour(drag.contour, next);
      return;
    }

    // scale
    const axes = HANDLE_AXES[drag.handle];
    const originalHandlePos = handlePositions(contourBBox(drag.original))[drag.handle];
    const sx = axes.sx ? safeRatio(x - drag.anchorX, originalHandlePos.x - drag.anchorX) : 1;
    const sy = axes.sy ? safeRatio(y - drag.anchorY, originalHandlePos.y - drag.anchorY) : 1;
    const next = drag.original.map((p) => ({
      ...p,
      x: drag.anchorX + (p.x - drag.anchorX) * sx,
      y: drag.anchorY + (p.y - drag.anchorY) * sy,
    }));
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

  function deleteSelectedContour() {
    if (selectedContour === null) return;
    if (!confirm("Delete this shape?")) return;
    onBeginEdit();
    onChange({ ...outline, contours: outline.contours.filter((_, i) => i !== selectedContour) });
    setSelectedContour(null);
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
    setSelectedContour(null);
  }

  function smoothOutline() {
    onBeginEdit();
    if (selectedContour !== null) {
      const next = smoothContour(outline.contours[selectedContour]);
      onChange({ ...outline, contours: outline.contours.map((c, i) => (i === selectedContour ? next : c)) });
    } else {
      onChange({ ...outline, contours: outline.contours.map((c) => smoothContour(c)) });
    }
    setSelected(null);
  }

  function insertShape(kind: "square" | "circle" | "star") {
    const cx = outline.advanceWidth / 2;
    const cy = ascender * 0.38;
    const r = Math.min(outline.advanceWidth, ascender) * 0.32;
    const contour =
      kind === "square" ? makeSquareContour(cx, cy, r * 1.7) : kind === "circle" ? makeCircleContour(cx, cy, r) : makeStarContour(cx, cy, r);
    addContour(contour);
  }

  function handleImportSvgFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-importing the same file later
    if (!file) return;
    file
      .text()
      .then((text) => {
        const contours = parseSvgToContours(text, { advanceWidth: outline.advanceWidth, ascender });
        onBeginEdit();
        onChange({ ...outline, contours: [...outline.contours, ...contours] });
      })
      .catch((err) => alert(err instanceof Error ? err.message : "Couldn't import that SVG."));
  }

  function renderContourPath() {
    if (outline.contours.length === 0) return "";
    return outline.contours.map((contour) => renderClosedSubpath(contour)).join(" ");
  }

  function renderClosedSubpath(contour: Contour) {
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
    return d + "Z";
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

  function renderContourHandles(contourIndex: number) {
    const contour = outline.contours[contourIndex];
    if (!contour) return null;
    const bbox = contourBBox(contour);
    const positions = handlePositions(bbox);
    const corner1 = toScreen(bbox.minX, bbox.maxY);
    const corner2 = toScreen(bbox.maxX, bbox.minY);
    const rectX = Math.min(corner1.sx, corner2.sx);
    const rectY = Math.min(corner1.sy, corner2.sy);
    const rectW = Math.abs(corner2.sx - corner1.sx);
    const rectH = Math.abs(corner2.sy - corner1.sy);
    return (
      <g className="contour-handles">
        <rect x={rectX} y={rectY} width={rectW} height={rectH} className="bbox-outline" />
        {(Object.keys(positions) as HandleKey[]).map((key) => {
          const p = positions[key];
          const { sx, sy } = toScreen(p.x, p.y);
          return (
            <g key={key}>
              {/* generous invisible hit area, same idea as point-hit — the visual square stays small */}
              <circle
                cx={sx}
                cy={sy}
                r={12}
                className="bbox-handle-hit"
                style={{ cursor: HANDLE_CURSOR[key] }}
                onPointerDown={(e) => handleHandlePointerDown(contourIndex, key, e)}
                onClick={(e) => e.stopPropagation()}
              />
              <rect x={sx - 5} y={sy - 5} width={10} height={10} className="bbox-handle" pointerEvents="none" />
            </g>
          );
        })}
      </g>
    );
  }

  const baseline = toScreen(0, 0).sy;
  const ascLine = toScreen(0, ascender).sy;
  const advanceLine = toScreen(outline.advanceWidth, 0).sx;
  const refFontSize = unitsPerEm * scale;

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

        <span className="toolbar-sep" />
        <button
          className={showReference ? "is-active" : ""}
          onClick={() => setShowReference((v) => !v)}
          title="Show a faint outline of this character from the system font, as a tracing guide"
        >
          Reference
        </button>
        <button onClick={() => insertShape("square")} title="Insert square">
          ▢
        </button>
        <button onClick={() => insertShape("circle")} title="Insert circle">
          ○
        </button>
        <button onClick={() => insertShape("star")} title="Insert star">
          ★
        </button>
        <button onClick={() => fileInputRef.current?.click()} title="Import an SVG file as a new contour">
          Import SVG
        </button>
        <input ref={fileInputRef} type="file" accept=".svg,image/svg+xml" className="visually-hidden" onChange={handleImportSvgFile} />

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
        {selectedContour !== null && (
          <button className="ghost" onClick={deleteSelectedContour}>
            Delete shape
          </button>
        )}
        {outline.contours.length > 0 && (
          <button
            className="ghost"
            onClick={smoothOutline}
            title="Round every straight corner into a curve — click again to round further"
          >
            {selectedContour !== null ? "Smooth shape" : "Smooth all"}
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
          {showReference && (
            <text x={originX} y={baseline} fontSize={refFontSize} className="reference-glyph">
              {char}
            </text>
          )}

          <line x1={0} y1={baseline} x2={VIEW} y2={baseline} className="guide-line" />
          <line x1={0} y1={ascLine} x2={VIEW} y2={ascLine} className="guide-line dashed" />
          <line x1={advanceLine} y1={0} x2={advanceLine} y2={VIEW} className="guide-line dashed" />

          <path d={renderContourPath()} className="glyph-fill" fillRule="evenodd" pointerEvents="none" />
          {outline.contours.map((contour, ci) => (
            <g key={ci}>
              <path
                d={renderClosedSubpath(contour)}
                className="glyph-fill-hit"
                onPointerDown={(e) => handleContourPointerDown(ci, e)}
                onClick={(e) => {
                  if (tool === "select") e.stopPropagation();
                }}
              />
              {renderSegmentHitAreas(contour, ci)}
              {renderPoints(contour, ci)}
              {selectedContour === ci && tool === "select" && renderContourHandles(ci)}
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
