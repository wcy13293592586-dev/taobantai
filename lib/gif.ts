import { decompressFrames, parseGIF, type ParsedFrame, type ParsedGif } from "gifuct-js";
import { applyPalette, GIFEncoder, quantize } from "gifenc/dist/gifenc.esm.js";
import type { Surface, SurfaceFactory } from "@/lib/compose";

export interface GifPatchFrame {
  dims: { width: number; height: number; top: number; left: number };
  patch: Uint8ClampedArray;
  delayMs: number;
  disposalType: number;
}

export interface DecodedGif {
  width: number;
  height: number;
  /** null = play once, 0 = forever, otherwise Netscape loop count. */
  loop: number | null;
  frames: GifPatchFrame[];
}

export interface CompositedFrame {
  canvas: Surface;
  delayMs: number;
}

export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function blockBytes(blocks: unknown): number[] {
  if (!blocks) return [];
  if (Array.isArray(blocks)) return blocks.map((value) => Number(value));
  if (typeof blocks === "object") {
    return Object.keys(blocks as Record<string, unknown>)
      .sort((a, b) => Number(a) - Number(b))
      .map((key) => Number((blocks as Record<string, unknown>)[key]));
  }
  return [];
}

export function readLoopCount(parsed: ParsedGif): number | null {
  for (const frame of parsed.frames) {
    const application = (frame as { application?: { id?: string; blocks?: unknown } }).application;
    if (!application?.id || !String(application.id).includes("NETSCAPE")) continue;
    const bytes = blockBytes(application.blocks);
    if (bytes[0] === 1 && bytes.length >= 3) {
      return (bytes[1] & 255) + ((bytes[2] & 255) << 8);
    }
  }
  return null;
}

export function decodeGif(input: ArrayBuffer | Uint8Array): DecodedGif {
  const buffer = input instanceof Uint8Array ? toArrayBuffer(input) : input;
  const parsed = parseGIF(buffer);
  const rawFrames = parsed.frames.filter((frame) => "image" in frame && frame.image);
  const decoded = decompressFrames(parsed, true) as ParsedFrame[];
  if (!decoded.length) throw new Error("GIF 里没有可绘制的帧");
  const frames: GifPatchFrame[] = decoded.map((frame, index) => {
    const raw = rawFrames[index] as { gce?: { delay?: number } } | undefined;
    const centiseconds = raw?.gce ? Number(raw.gce.delay ?? 0) : 10;
    return {
      dims: frame.dims,
      patch: frame.patch,
      delayMs: centiseconds * 10,
      disposalType: frame.disposalType ?? 0,
    };
  });
  return {
    width: parsed.lsd.width,
    height: parsed.lsd.height,
    loop: readLoopCount(parsed),
    frames,
  };
}

export function compositeGif(decoded: DecodedGif, factory: SurfaceFactory): CompositedFrame[] {
  const width = Math.max(1, decoded.width);
  const height = Math.max(1, decoded.height);
  const full = factory(width, height);
  const ctx = full.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("无法创建画布");
  ctx.clearRect(0, 0, width, height);
  let previousDisposal = 0;
  let previousRect: GifPatchFrame["dims"] | null = null;
  let restoreSnapshot: ImageData | null = null;
  const output: CompositedFrame[] = [];

  for (const frame of decoded.frames) {
    if (previousDisposal === 2 && previousRect) {
      ctx.clearRect(previousRect.left, previousRect.top, previousRect.width, previousRect.height);
    } else if (previousDisposal === 3 && restoreSnapshot) {
      ctx.putImageData(restoreSnapshot, 0, 0);
    }

    if (frame.disposalType === 3) {
      restoreSnapshot = ctx.getImageData(0, 0, width, height);
    }

    if (frame.patch && frame.dims.width > 0 && frame.dims.height > 0) {
      const patch = factory(frame.dims.width, frame.dims.height);
      const patchCtx = patch.getContext("2d");
      if (patchCtx) {
        const image = patchCtx.createImageData(frame.dims.width, frame.dims.height);
        image.data.set(frame.patch);
        patchCtx.putImageData(image, 0, 0);
        ctx.drawImage(patch as CanvasImageSource, frame.dims.left, frame.dims.top);
      }
    }

    const snap = factory(width, height);
    const snapCtx = snap.getContext("2d");
    if (!snapCtx) throw new Error("无法复制 GIF 帧");
    snapCtx.drawImage(full as CanvasImageSource, 0, 0);
    output.push({ canvas: snap, delayMs: frame.delayMs });

    previousDisposal = frame.disposalType;
    previousRect = frame.dims;
  }
  return output;
}

const BAYER4 = new Int8Array([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]);

function clamp8(value: number): number {
  if (value < 0) return 0;
  if (value > 255) return 255;
  return value | 0;
}

export function bayerDither(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 12,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const count = width * height;
  for (let pixel = 0; pixel < count; pixel += 1) {
    const x = pixel % width;
    const y = (pixel / width) | 0;
    const threshold = ((BAYER4[(y & 3) * 4 + (x & 3)] - 7.5) * strength) / 8;
    const index = pixel * 4;
    out[index] = clamp8(out[index] + threshold);
    out[index + 1] = clamp8(out[index + 1] + threshold);
    out[index + 2] = clamp8(out[index + 2] + threshold);
  }
  return out;
}

export interface GifWriter {
  addFrame(rgba: Uint8ClampedArray, width: number, height: number, delayMs: number, dither: boolean): void;
  finish(): Uint8Array;
}

export function createGifWriter(loop: number | null): GifWriter {
  const gif = GIFEncoder();
  const repeat = loop === null ? -1 : loop;
  return {
    addFrame(rgba, width, height, delayMs, dither) {
      const source = dither ? bayerDither(rgba, width, height) : rgba;
      const palette = quantize(rgba, 256, { format: "rgb444" });
      if (!palette.length) throw new Error("GIF 调色失败");
      const index = applyPalette(source, palette, "rgb444");
      gif.writeFrame(index, width, height, {
        palette,
        delay: Math.max(0, delayMs),
        repeat,
        dispose: 1,
      });
    },
    finish() {
      gif.finish();
      return gif.bytes();
    },
  };
}
