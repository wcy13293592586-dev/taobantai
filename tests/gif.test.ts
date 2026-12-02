import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { paintComposition, type Surface, type SurfaceFactory } from "@/lib/compose";
import { compositeGif, createGifWriter, decodeGif, toArrayBuffer } from "@/lib/gif";
import { GIFEncoder, applyPalette, quantize } from "gifenc/dist/gifenc.esm.js";

const factory: SurfaceFactory = (width, height) => createCanvas(width, height) as unknown as Surface;

function solidGif(colors: [number, number, number][], delays: number[], repeat: number) {
  const gif = GIFEncoder();
  colors.forEach((color, index) => {
    const rgba = new Uint8Array(8 * 8 * 4);
    for (let p = 0; p < 64; p += 1) {
      rgba[p * 4] = color[0];
      rgba[p * 4 + 1] = color[1];
      rgba[p * 4 + 2] = color[2];
      rgba[p * 4 + 3] = 255;
    }
    const palette = quantize(rgba, 16);
    gif.writeFrame(applyPalette(rgba, palette), 8, 8, {
      palette,
      delay: delays[index],
      repeat,
      dispose: index === 0 ? 2 : 1,
    });
  });
  gif.finish();
  return gif.bytes();
}

describe("gif pipeline", () => {
  it("preserves frame count, delays and infinite loop through overlay and re-encode", () => {
    const source = solidGif(
      [
        [220, 30, 30],
        [30, 180, 60],
        [30, 60, 220],
      ],
      [100, 250, 80],
      0,
    );
    const decoded = decodeGif(source);
    expect(decoded.frames).toHaveLength(3);
    expect(decoded.frames.map((frame) => frame.delayMs)).toEqual([100, 250, 80]);
    expect(decoded.loop).toBe(0);
    expect(decoded.frames[0].disposalType).toBe(2);

    const composited = compositeGif(decoded, factory);
    expect(composited).toHaveLength(3);
    const writer = createGifWriter(decoded.loop);
    const centers: number[][] = [];
    for (const frame of composited) {
      const out = createCanvas(64, 80);
      const ctx = out.getContext("2d");
      paintComposition(
        ctx as unknown as CanvasRenderingContext2D,
        {
          outputWidth: 64,
          outputHeight: 80,
          base: { source: frame.canvas as unknown as CanvasImageSource, width: 8, height: 8 },
          fit: "cover",
          anchor: "center",
          letterbox: "#14110e",
          opaqueBackground: true,
          banner: { enabled: true, color: "#502C12", fill: "solid", height: 10, top: 0 },
          plate: { enabled: false, fit: "width" },
          left: { enabled: false, height: 1, margin: 0, offsetY: 0 },
          right: { enabled: false, height: 1, margin: 0, offsetY: 0 },
          bottom: { enabled: false, height: 1, bottom: 0, offsetX: 0 },
          title: {
            enabled: false,
            text: "",
            font: "16px sans-serif",
            color: "#fff",
            strokeWidth: 0,
            strokeColor: "#000",
            right: 0,
            top: 0,
          },
        },
        factory,
      );
      const banner = ctx.getImageData(2, 2, 1, 1).data;
      expect(banner[0]).toBeGreaterThan(60);
      expect(banner[0]).toBeLessThan(100);
      expect(banner[1]).toBeLessThan(70);
      const center = ctx.getImageData(32, 50, 1, 1).data;
      centers.push([center[0], center[1], center[2]]);
      writer.addFrame(ctx.getImageData(0, 0, 64, 80).data, 64, 80, frame.delayMs, false);
    }
    expect(centers[0][0]).toBeGreaterThan(centers[1][0]);
    expect(centers[1][1]).toBeGreaterThan(centers[0][1]);
    expect(centers[2][2]).toBeGreaterThan(centers[0][2]);

    const encoded = writer.finish();
    const again = decodeGif(toArrayBuffer(encoded));
    expect(again.width).toBe(64);
    expect(again.height).toBe(80);
    expect(again.frames).toHaveLength(3);
    expect(again.frames.map((frame) => frame.delayMs)).toEqual([100, 250, 80]);
    expect(again.loop).toBe(0);
  });

  it("preserves a finite loop and a play-once gif", () => {
    const finite = decodeGif(solidGif([[10, 10, 10], [240, 240, 240]], [100, 100], 3));
    expect(finite.loop).toBe(3);
    const once = decodeGif(solidGif([[10, 10, 10], [240, 240, 240]], [40, 40], -1));
    expect(once.loop).toBeNull();
    expect(once.frames.map((frame) => frame.delayMs)).toEqual([40, 40]);
    const writer = createGifWriter(once.loop);
    for (const frame of compositeGif(once, factory)) {
      const canvas = frame.canvas as unknown as ReturnType<typeof createCanvas>;
      const ctx = canvas.getContext("2d");
      writer.addFrame(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, frame.delayMs, false);
    }
    const round = decodeGif(writer.finish());
    expect(round.loop).toBeNull();
    expect(round.frames.map((frame) => frame.delayMs)).toEqual([40, 40]);
  });

  it("applies disposal 2 before the next partial patch", () => {
    const decoded = {
      width: 4,
      height: 4,
      loop: 0,
      frames: [
        {
          dims: { left: 0, top: 0, width: 4, height: 4 },
          patch: solidPatch(4, 4, [255, 0, 0, 255]),
          delayMs: 100,
          disposalType: 2,
        },
        {
          dims: { left: 0, top: 0, width: 2, height: 2 },
          patch: solidPatch(2, 2, [0, 255, 0, 255]),
          delayMs: 100,
          disposalType: 1,
        },
      ],
    };
    const frames = compositeGif(decoded, factory);
    const first = read(frames[0].canvas, 3, 3);
    const secondCorner = read(frames[1].canvas, 0, 0);
    const secondOutside = read(frames[1].canvas, 3, 3);
    expect(first[0]).toBeGreaterThan(200);
    expect(secondCorner[1]).toBeGreaterThan(200);
    expect(secondOutside[3]).toBe(0);
  });
});

function solidPatch(width: number, height: number, rgba: [number, number, number, number]) {
  const patch = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < patch.length; i += 4) {
    patch[i] = rgba[0];
    patch[i + 1] = rgba[1];
    patch[i + 2] = rgba[2];
    patch[i + 3] = rgba[3];
  }
  return patch;
}

function read(surface: Surface, x: number, y: number) {
  const ctx = surface.getContext("2d");
  if (!ctx) throw new Error("no context");
  const data = ctx.getImageData(x, y, 1, 1).data;
  return [data[0], data[1], data[2], data[3]];
}
