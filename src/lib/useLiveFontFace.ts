import { useEffect, useState } from "react";
import type { FontProject } from "../types/font";
import { buildOpentypeFont } from "./exportFont";

/** Compiles the project's drawn glyphs into a real @font-face so previews show actual glyphs, not a stand-in. */
export function useLiveFontFace(project: FontProject): string {
  const family = `fm-preview-${project.id}`;
  const [, forceRender] = useState(0);

  useEffect(() => {
    let url: string | null = null;
    let styleEl: HTMLStyleElement | null = null;
    try {
      const font = buildOpentypeFont(project);
      const blob = new Blob([font.toArrayBuffer()], { type: "font/otf" });
      url = URL.createObjectURL(blob);
      styleEl = document.createElement("style");
      styleEl.textContent = `@font-face { font-family: "${family}"; src: url("${url}") format("opentype"); }`;
      document.head.appendChild(styleEl);
      forceRender((v) => v + 1);
    } catch {
      // mid-edit outlines can be malformed momentarily; keep the previous face
    }
    return () => {
      if (styleEl) styleEl.remove();
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, project.updatedAt]);

  return family;
}
