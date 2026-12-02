import type { Anchor, FitMode } from "@/lib/types";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Placement {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

export function computePlacement(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  mode: FitMode,
  anchor: Anchor,
): Placement {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const safeDstW = Math.max(1, dstW);
  const safeDstH = Math.max(1, dstH);
  if (mode === "contain") {
    const scale = Math.min(safeDstW / safeSrcW, safeDstH / safeSrcH);
    const dw = Math.max(1, Math.round(safeSrcW * scale));
    const dh = Math.max(1, Math.round(safeSrcH * scale));
    const slackX = safeDstW - dw;
    const slackY = safeDstH - dh;
    const dx = anchor === "left" ? 0 : anchor === "right" ? slackX : Math.round(slackX / 2);
    const dy = anchor === "top" ? 0 : anchor === "bottom" ? slackY : Math.round(slackY / 2);
    return { sx: 0, sy: 0, sw: safeSrcW, sh: safeSrcH, dx, dy, dw, dh };
  }
  const scale = Math.max(safeDstW / safeSrcW, safeDstH / safeSrcH);
  const sw = safeDstW / scale;
  const sh = safeDstH / scale;
  const slackX = safeSrcW - sw;
  const slackY = safeSrcH - sh;
  const sx = anchor === "left" ? 0 : anchor === "right" ? slackX : slackX / 2;
  const sy = anchor === "top" ? 0 : anchor === "bottom" ? slackY : slackY / 2;
  return { sx, sy, sw, sh, dx: 0, dy: 0, dw: safeDstW, dh: safeDstH };
}

export function sideBox(
  side: "left" | "right",
  outputWidth: number,
  bannerTop: number,
  bannerHeight: number,
  margin: number,
  offsetY: number,
  boxHeight: number,
  naturalWidth: number,
  naturalHeight: number,
): Box {
  const dh = Math.max(1, Math.round(boxHeight));
  const dw = Math.max(1, Math.round(dh * (naturalWidth / Math.max(1, naturalHeight))));
  const y = Math.round(bannerTop + (bannerHeight - dh) / 2 + offsetY);
  const x = side === "left" ? Math.round(margin) : Math.round(outputWidth - margin - dw);
  return { x, y, w: dw, h: dh };
}

export function bottomBox(
  outputWidth: number,
  outputHeight: number,
  markerHeight: number,
  bottomGap: number,
  naturalWidth: number,
  naturalHeight: number,
  offsetX: number,
): Box {
  const h = Math.max(1, Math.round(markerHeight));
  const w = Math.max(1, Math.round(h * (naturalWidth / Math.max(1, naturalHeight))));
  const y = Math.round(outputHeight - bottomGap - h);
  const x = Math.round((outputWidth - w) / 2 + offsetX);
  return { x, y, w, h };
}

export function aspectsDiffer(srcW: number, srcH: number, dstW: number, dstH: number): boolean {
  if (srcW <= 0 || srcH <= 0 || dstW <= 0 || dstH <= 0) return false;
  const src = srcW / srcH;
  const dst = dstW / dstH;
  return Math.abs(src - dst) / dst > 0.015;
}
