import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import type { Surface, SurfaceFactory } from "@/lib/compose";
import { assertStaticSourceAllowed, downsampleSurface, storedFrameSize } from "@/lib/static-image";
import { readJpegSize, readPngSize } from "@/lib/verify";

const ORIGINAL_WIDTH = 6336;
const ORIGINAL_HEIGHT = 8448;

function jpegHeader(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xc0,
    0x00, 0x0b,
    0x08,
    (height >> 8) & 255,
    height & 255,
    (width >> 8) & 255,
    width & 255,
    0x01,
    0x01, 0x11, 0x00,
    0xff, 0xd9,
  ]);
}

function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

describe("6336×8448 static originals", () => {
  it("reads that size from JPEG and PNG headers and accepts it", () => {
    expect(readJpegSize(jpegHeader(ORIGINAL_WIDTH, ORIGINAL_HEIGHT))).toEqual({
      width: ORIGINAL_WIDTH,
      height: ORIGINAL_HEIGHT,
    });
    expect(readPngSize(pngHeader(ORIGINAL_WIDTH, ORIGINAL_HEIGHT))).toEqual({
      width: ORIGINAL_WIDTH,
      height: ORIGINAL_HEIGHT,
    });
    const pixels = ORIGINAL_WIDTH * ORIGINAL_HEIGHT;
    expect(pixels).toBeGreaterThan(20_000_000);
    expect(() => assertStaticSourceAllowed(ORIGINAL_WIDTH, ORIGINAL_HEIGHT)).not.toThrow();
  });

  it("does not refuse long, high, or large-megapixel sources before decode", () => {
    expect(() => assertStaticSourceAllowed(10001, 1000)).not.toThrow();
    expect(() => assertStaticSourceAllowed(10000, 6401)).not.toThrow();
    expect(() => assertStaticSourceAllowed(1170, 1560)).not.toThrow();
  });

  it("plans a full-frame 1170×1560 working image for these 3:4 originals", () => {
    expect(storedFrameSize(ORIGINAL_WIDTH, ORIGINAL_HEIGHT, 1170, 1560)).toEqual({
      width: 1170,
      height: 1560,
    });
    expect(storedFrameSize(800, 600, 1170, 1560)).toEqual({ width: 800, height: 600 });
  });
});

describe("stepwise downscale", () => {
  const factory: SurfaceFactory = (width, height) => createCanvas(width, height) as unknown as Surface;

  it("halves a large frame down to the output without stretching", () => {
    const source = createCanvas(2400, 3200);
    const ctx = source.getContext("2d");
    ctx.fillStyle = "#123456";
    ctx.fillRect(0, 0, 2400, 3200);
    ctx.fillStyle = "#ff0000";
    ctx.fillRect(1000, 1400, 400, 400);
    const target = storedFrameSize(2400, 3200, 1170, 1560);
    const reduced = downsampleSurface(source as unknown as CanvasImageSource, 2400, 3200, target.width, target.height, factory);
    expect(reduced.width).toBe(1170);
    expect(reduced.height).toBe(1560);
    const out = reduced.getContext("2d");
    if (!out) throw new Error("no context");
    const center = out.getImageData(585, 780, 1, 1).data;
    const corner = out.getImageData(8, 8, 1, 1).data;
    expect(center[0]).toBeGreaterThan(200);
    expect(corner[2]).toBeGreaterThan(corner[0]);
  });
});
