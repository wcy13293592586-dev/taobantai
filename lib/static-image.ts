import type { Surface, SurfaceFactory } from "@/lib/compose";

export class StaticLimitError extends Error {}

export function staticPixelCount(width: number, height: number): number {
  return Math.max(0, width) * Math.max(0, height);
}

/** Header check before decode. Does not cap side length or megapixels, and does not allocate pixel buffers. */
export function assertStaticSourceAllowed(width: number, height: number): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new StaticLimitError(`无法读取静图尺寸：${width}×${height}`);
  }
}

/**
 * Full-frame size to keep after import. Uniform scale, no crop.
 * Large sources shrink to the smallest size that can still cover the current
 * output without upscaling. Smaller sources stay at their own size.
 */
export function storedFrameSize(
  srcW: number,
  srcH: number,
  outW: number,
  outH: number,
): { width: number; height: number } {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const coverScale = Math.max(outW / safeSrcW, outH / safeSrcH);
  const factor = Math.min(1, coverScale);
  return {
    width: Math.max(1, Math.round(safeSrcW * factor)),
    height: Math.max(1, Math.round(safeSrcH * factor)),
  };
}

/** Stepwise halving, then a final draw. One source at a time; caller closes the original. */
export function downsampleSurface(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  destW: number,
  destH: number,
  factory: SurfaceFactory,
): Surface {
  let current = source;
  let sw = Math.max(1, srcW);
  let sh = Math.max(1, srcH);
  const width = Math.max(1, destW);
  const height = Math.max(1, destH);
  while (width / sw < 0.5 || height / sh < 0.5) {
    const nextW = Math.max(width, Math.round(sw / 2));
    const nextH = Math.max(height, Math.round(sh / 2));
    const scratch = factory(nextW, nextH);
    const context = scratch.getContext("2d");
    if (!context) break;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(current, 0, 0, sw, sh, 0, 0, nextW, nextH);
    current = scratch as CanvasImageSource;
    sw = nextW;
    sh = nextH;
  }
  const output = factory(width, height);
  const context = output.getContext("2d");
  if (!context) throw new Error("无法创建缩小后的画布");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(current, 0, 0, sw, sh, 0, 0, width, height);
  return output;
}
