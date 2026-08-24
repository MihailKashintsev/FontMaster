import type { GlyphOutline } from "../../types/font";
import { applyHomography, computeHomography, invertMatrix3x3, type Point } from "./homography";
import { binarize, otsuThreshold, toGrayscale } from "./threshold";
import { polygonArea, traceContours } from "./marchingSquares";
import { simplifyClosedPolygon } from "./simplify";
import { markerPoints, PAGE_WIDTH_MM, PAGE_HEIGHT_MM, type TemplatePage } from "./template";

const PX_PER_MM = 6;
const MIN_LOOP_AREA_PX = 6;
const SIMPLIFY_EPSILON_PX = 1.8;

export async function loadImageFile(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Couldn't read that image file."));
      img.src = url;
    });
    return img;
  } finally {
    // the image has decoded its pixels into memory by the time onload fires; safe to revoke
    URL.revokeObjectURL(url);
  }
}

/** Perspective-corrects the photographed page onto template mm-space using the 4 corner markers the user clicked. */
function warpToTemplateSpace(image: HTMLImageElement, photoCorners: Point[]): ImageData {
  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = image.naturalWidth;
  srcCanvas.height = image.naturalHeight;
  const srcCtx = srcCanvas.getContext("2d")!;
  srcCtx.drawImage(image, 0, 0);
  const srcData = srcCtx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);

  const H = computeHomography(photoCorners, markerPoints());
  const Hinv = invertMatrix3x3(H);

  const outW = Math.round(PAGE_WIDTH_MM * PX_PER_MM);
  const outH = Math.round(PAGE_HEIGHT_MM * PX_PER_MM);
  const out = new ImageData(outW, outH);

  for (let oy = 0; oy < outH; oy++) {
    const mmY = oy / PX_PER_MM;
    for (let ox = 0; ox < outW; ox++) {
      const mmX = ox / PX_PER_MM;
      const src = applyHomography(Hinv, mmX, mmY);
      const sx = Math.round(src.x);
      const sy = Math.round(src.y);
      const outIdx = (oy * outW + ox) * 4;
      if (sx < 0 || sy < 0 || sx >= srcCanvas.width || sy >= srcCanvas.height) {
        out.data[outIdx] = 255;
        out.data[outIdx + 1] = 255;
        out.data[outIdx + 2] = 255;
        out.data[outIdx + 3] = 255;
        continue;
      }
      const srcIdx = (sy * srcCanvas.width + sx) * 4;
      out.data[outIdx] = srcData.data[srcIdx];
      out.data[outIdx + 1] = srcData.data[srcIdx + 1];
      out.data[outIdx + 2] = srcData.data[srcIdx + 2];
      out.data[outIdx + 3] = 255;
    }
  }
  return out;
}

function cropRegion(image: ImageData, x0: number, y0: number, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const srcIdx = ((y0 + y) * image.width + (x0 + x)) * 4;
      const dstIdx = (y * w + x) * 4;
      out[dstIdx] = image.data[srcIdx];
      out[dstIdx + 1] = image.data[srcIdx + 1];
      out[dstIdx + 2] = image.data[srcIdx + 2];
      out[dstIdx + 3] = 255;
    }
  }
  return out;
}

function tracesToOutline(loops: Point[][], cellPx: number, advanceWidth: number, ascender: number): GlyphOutline {
  const pad = 0.06; // fraction of the target box left as breathing room
  const targetW = advanceWidth * (1 - pad * 2);
  const targetH = ascender * (1 - pad * 2);
  const scale = Math.min(targetW / cellPx, targetH / cellPx);
  const offsetX = (advanceWidth - cellPx * scale) / 2;
  const offsetY = (ascender - cellPx * scale) / 2;

  const contours = loops.map((loop) =>
    loop.map((p) => ({
      x: offsetX + p.x * scale,
      y: offsetY + (cellPx - p.y) * scale, // pixel y grows downward; font y grows upward
      onCurve: true as const,
    })),
  );
  return { advanceWidth, contours };
}

export interface ProcessPageResult {
  glyphs: Record<string, GlyphOutline>;
  /** base64 PNG data URLs of each cell's traced preview, keyed by char — for the review grid */
  previews: Record<string, string>;
}

export async function processTemplatePage(
  file: File,
  page: TemplatePage,
  photoCorners: Point[],
  fontDefaults: { advanceWidth: number; ascender: number },
): Promise<ProcessPageResult> {
  const image = await loadImageFile(file);
  const warped = warpToTemplateSpace(image, photoCorners);

  const glyphs: Record<string, GlyphOutline> = {};
  const previews: Record<string, string> = {};

  for (const cell of page.cells) {
    const x0 = Math.round(cell.xMM * PX_PER_MM);
    const y0 = Math.round(cell.yMM * PX_PER_MM);
    const sizePx = Math.round(cell.sizeMM * PX_PER_MM);
    const cellRGBA = cropRegion(warped, x0, y0, sizePx, sizePx);

    const gray = toGrayscale(cellRGBA, sizePx, sizePx);
    const threshold = otsuThreshold(gray);
    const ink = binarize(gray, threshold);

    const rawLoops = traceContours(ink, sizePx, sizePx).filter((loop) => polygonArea(loop) >= MIN_LOOP_AREA_PX);
    if (rawLoops.length === 0) continue;
    const loops = rawLoops.map((loop) => simplifyClosedPolygon(loop, SIMPLIFY_EPSILON_PX));

    glyphs[cell.char] = tracesToOutline(loops, sizePx, fontDefaults.advanceWidth, fontDefaults.ascender);
    previews[cell.char] = renderPreviewDataUrl(loops, sizePx);
  }

  return { glyphs, previews };
}

function renderPreviewDataUrl(loops: Point[][], sizePx: number): string {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 96, 96);
  ctx.fillStyle = "#111111";
  const scale = 96 / sizePx;
  ctx.beginPath();
  for (const loop of loops) {
    loop.forEach((p, i) => {
      const x = p.x * scale;
      const y = p.y * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  }
  ctx.fill("evenodd");
  return canvas.toDataURL("image/png");
}
