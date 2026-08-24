import { useMemo, useRef, useState } from "react";
import type { FontProject, GlyphOutline } from "../types/font";
import { codePointKey } from "../types/font";
import { buildTemplatePages } from "../lib/handwriting/template";
import { processTemplatePage, type ProcessPageResult } from "../lib/handwriting/processPage";
import type { Point } from "../lib/handwriting/homography";
import TemplatePrint from "./TemplatePrint";
import "./HandwritingImport.css";

type Step = "intro" | "template" | "calibrate" | "processing" | "review";

const CORNER_LABELS = ["top-left", "top-right", "bottom-right", "bottom-left"];

export default function HandwritingImport({
  project,
  onImportGlyphs,
  onClose,
}: {
  project: FontProject;
  onImportGlyphs: (glyphs: Record<string, GlyphOutline>) => void;
  onClose: () => void;
}) {
  const pages = useMemo(() => buildTemplatePages(), []);
  const [step, setStep] = useState<Step>("intro");
  const [pageIndex, setPageIndex] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [corners, setCorners] = useState<Point[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessPageResult | null>(null);
  const [included, setIncluded] = useState<Set<string>>(new Set());
  const imgRef = useRef<HTMLImageElement>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setImageUrl(URL.createObjectURL(f));
    setCorners([]);
    setError(null);
    setStep("calibrate");
  }

  function handleImageClick(e: React.MouseEvent<HTMLImageElement>) {
    if (corners.length >= 4 || !imgRef.current) return;
    const rect = imgRef.current.getBoundingClientRect();
    const scaleX = imgRef.current.naturalWidth / rect.width;
    const scaleY = imgRef.current.naturalHeight / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    setCorners((prev) => [...prev, { x, y }]);
  }

  async function handleProcess() {
    if (!file || corners.length !== 4) return;
    setStep("processing");
    setError(null);
    try {
      const advanceWidth = Math.round(project.meta.unitsPerEm * 0.55);
      const res = await processTemplatePage(file, pages[pageIndex], corners, {
        advanceWidth,
        ascender: project.meta.ascender,
      });
      setResult(res);
      setIncluded(new Set(Object.keys(res.glyphs)));
      setStep("review");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't process that photo.");
      setStep("calibrate");
    }
  }

  function toggleIncluded(char: string) {
    setIncluded((prev) => {
      const next = new Set(prev);
      if (next.has(char)) next.delete(char);
      else next.add(char);
      return next;
    });
  }

  function commitImport() {
    if (!result) return;
    const chosen: Record<string, GlyphOutline> = {};
    for (const char of included) chosen[char] = result.glyphs[char];
    onImportGlyphs(chosen);
    resetForAnotherPage();
  }

  function resetForAnotherPage() {
    setFile(null);
    setImageUrl(null);
    setCorners([]);
    setResult(null);
    setIncluded(new Set());
    setStep("intro");
  }

  if (step === "template") {
    return <TemplatePrint onClose={() => setStep("intro")} />;
  }

  return (
    <div className="hw-import">
      <div className="hw-topbar">
        <button className="back-btn" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <span className="hw-title">Import handwriting</span>
      </div>

      <div className="hw-body">
        {step === "intro" && (
          <div className="hw-panel">
            <h2>Draw your font on paper</h2>
            <p>
              Print the template — one box per character, with four black squares marking the corners. Draw each
              letter in solid dark ink, photograph or scan the page, then upload it here. The four corner squares let
              the app straighten out any angle or perspective in the photo before tracing each box.
            </p>
            <p className="hw-note">
              Tracing gives you a rough polygon, not a polished curve — expect to clean up stray points and round off
              corners afterward in the regular editor, the same way you would any imported shape.
            </p>
            <div className="hw-actions">
              <button className="primary" onClick={() => setStep("template")}>
                Open printable template ({pages.length} page{pages.length === 1 ? "" : "s"})
              </button>
            </div>
            <div className="hw-upload">
              <label>
                Which page did you photograph?
                <select value={pageIndex} onChange={(e) => setPageIndex(Number(e.target.value))}>
                  {pages.map((p) => (
                    <option key={p.index} value={p.index}>
                      Page {p.index + 1} ({p.cells[0].char}–{p.cells[p.cells.length - 1].char})
                    </option>
                  ))}
                </select>
              </label>
              <label className="hw-file-btn">
                Upload photo or scan
                <input type="file" accept="image/*" className="visually-hidden" onChange={handleFileChange} />
              </label>
            </div>
          </div>
        )}

        {step === "calibrate" && imageUrl && (
          <div className="hw-panel hw-calibrate">
            <h2>Mark the four corner squares</h2>
            <p>
              Click each black square once, in this order: <strong>{CORNER_LABELS.join(" → ")}</strong>.
              {corners.length < 4 && ` Next: ${CORNER_LABELS[corners.length]}.`}
            </p>
            {error && <p className="hw-error">{error}</p>}
            <div className="hw-image-wrap">
              <img ref={imgRef} src={imageUrl} alt="Uploaded template" onClick={handleImageClick} />
              {corners.map((c, i) => (
                <div
                  key={i}
                  className="hw-corner-dot"
                  style={{
                    left: `${(c.x / (imgRef.current?.naturalWidth || 1)) * 100}%`,
                    top: `${(c.y / (imgRef.current?.naturalHeight || 1)) * 100}%`,
                  }}
                >
                  {i + 1}
                </div>
              ))}
            </div>
            <div className="hw-actions">
              <button onClick={() => setCorners([])} disabled={corners.length === 0}>
                Reset corners
              </button>
              <button onClick={resetForAnotherPage}>Choose a different photo</button>
              <button className="primary" onClick={handleProcess} disabled={corners.length !== 4}>
                Trace this page
              </button>
            </div>
          </div>
        )}

        {step === "processing" && (
          <div className="hw-panel hw-centered">
            <p>Straightening the photo and tracing each box…</p>
          </div>
        )}

        {step === "review" && result && (
          <div className="hw-panel">
            <h2>Review what was traced</h2>
            <p>
              Uncheck anything that came out wrong — you can always redraw a letter by hand afterward.{" "}
              {Object.keys(result.glyphs).length} of {pages[pageIndex].cells.length} boxes on this page had visible
              ink.
            </p>
            <div className="hw-review-grid">
              {Object.entries(result.previews).map(([char, dataUrl]) => {
                const key = codePointKey(char);
                const hasExisting = (project.glyphs[key]?.contours.length ?? 0) > 0;
                return (
                  <label key={char} className={`hw-review-cell ${included.has(char) ? "checked" : ""}`}>
                    <input type="checkbox" checked={included.has(char)} onChange={() => toggleIncluded(char)} />
                    <img src={dataUrl} alt={char} />
                    <span>{char}</span>
                    {hasExisting && <span className="hw-overwrite-badge">replaces existing</span>}
                  </label>
                );
              })}
            </div>
            <div className="hw-actions">
              <button onClick={resetForAnotherPage}>Discard</button>
              <button className="primary" onClick={commitImport} disabled={included.size === 0}>
                Add {included.size} glyph{included.size === 1 ? "" : "s"} to font
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
