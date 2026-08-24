import {
  buildTemplatePages,
  markerPoints,
  MARKER_SIZE_MM,
  PAGE_WIDTH_MM,
  PAGE_HEIGHT_MM,
} from "../lib/handwriting/template";
import "./TemplatePrint.css";

export default function TemplatePrint({ onClose }: { onClose: () => void }) {
  const pages = buildTemplatePages();
  const markers = markerPoints();

  return (
    <div className="template-print">
      <div className="template-print-bar no-print">
        <button onClick={onClose}>← Back to editor</button>
        <span>
          {pages.length} page{pages.length === 1 ? "" : "s"} — print it, draw each letter in its box, then come back
          and import the photo.
        </span>
        <button className="primary" onClick={() => window.print()}>
          Print
        </button>
      </div>

      {pages.map((page) => (
        <div
          key={page.index}
          className="template-page"
          style={{ width: `${PAGE_WIDTH_MM}mm`, height: `${PAGE_HEIGHT_MM}mm` }}
        >
          {markers.map((m, i) => (
            <div
              key={i}
              className="template-marker"
              style={{
                left: `${m.x - MARKER_SIZE_MM / 2}mm`,
                top: `${m.y - MARKER_SIZE_MM / 2}mm`,
                width: `${MARKER_SIZE_MM}mm`,
                height: `${MARKER_SIZE_MM}mm`,
              }}
            />
          ))}

          {page.index === 0 && (
            <p className="template-instructions" style={{ left: `${markers[0].x}mm`, top: `${markers[0].y + 4}mm` }}>
              Draw one character per box in solid dark ink. Leave the four black corner squares untouched — the app
              uses them to align your photo.
            </p>
          )}

          {page.cells.map((cell) => (
            <div
              key={cell.char}
              className="template-cell"
              style={{
                left: `${cell.xMM}mm`,
                top: `${cell.yMM}mm`,
                width: `${cell.sizeMM}mm`,
                height: `${cell.sizeMM}mm`,
              }}
            >
              <span className="template-cell-label">{cell.char}</span>
              <span className="template-cell-baseline" />
            </div>
          ))}

          <span className="template-page-number no-print">Page {page.index + 1}</span>
        </div>
      ))}
    </div>
  );
}
