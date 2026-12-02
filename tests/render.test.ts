import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { readdirSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { canvasFont, paintComposition, type Surface, type SurfaceFactory } from "@/lib/compose";
import { bottomBox, computePlacement, sideBox } from "@/lib/geometry";
import { DEFAULT_TEMPLATE, emptyOverrides, sanitizeTemplate } from "@/lib/types";
import { resolvePaint } from "@/lib/resolve";
import { readPngSize } from "@/lib/verify";

const factory: SurfaceFactory = (width, height) => createCanvas(width, height) as unknown as Surface;

function fill(canvas: ReturnType<typeof createCanvas>, rgba: [number, number, number, number]) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = `rgba(${rgba[0]}, ${rgba[1]}, ${rgba[2]}, ${rgba[3] / 255})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function pixel(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const data = ctx.getImageData(x, y, 1, 1).data;
  return [data[0], data[1], data[2], data[3]] as const;
}

function near(actual: readonly number[], expected: number[], tolerance = 6) {
  expect(Math.abs(actual[0] - expected[0])).toBeLessThanOrEqual(tolerance);
  expect(Math.abs(actual[1] - expected[1])).toBeLessThanOrEqual(tolerance);
  expect(Math.abs(actual[2] - expected[2])).toBeLessThanOrEqual(tolerance);
}

beforeAll(() => {
  for (const family of [
    ["noto-serif-sc", "Noto Serif SC"],
    ["noto-sans-sc", "Noto Sans SC"],
  ] as const) {
    const dir = path.join(process.cwd(), "node_modules/@fontsource-variable", family[0], "files");
    for (const file of readdirSync(dir)) {
      if (file.endsWith(".woff2")) GlobalFonts.registerFromPath(path.join(dir, file), family[1]);
    }
  }
});

describe("geometry", () => {
  it("keeps aspect ratio for contain and cover", () => {
    const contain = computePlacement(200, 100, 100, 100, "contain", "center");
    expect(contain.dw / contain.dh).toBeCloseTo(2, 1);
    expect(contain.dw).toBeLessThanOrEqual(100);
    expect(contain.dh).toBeLessThanOrEqual(100);
    const cover = computePlacement(200, 100, 100, 100, "cover", "center");
    expect(cover.dw).toBe(100);
    expect(cover.dh).toBe(100);
    expect(cover.sw / cover.sh).toBeCloseTo(1, 5);
    const bottom = bottomBox(1170, 1560, 24, 60, 40, 24, 0);
    expect(bottom.y).toBe(1476);
    expect(bottom.h).toBe(24);
    expect(bottom.y + bottom.h - 1).toBe(1499);
  });
});

describe("banner fill modes", () => {
  it("sanitizes a missing fill as solid and keeps an explicit gradient", () => {
    const solidSource = structuredClone(DEFAULT_TEMPLATE);
    delete (solidSource.banner as { fill?: string }).fill;
    const solid = sanitizeTemplate(solidSource);
    expect(solid?.banner.fill).toBe("solid");
    const gradientSource = structuredClone(DEFAULT_TEMPLATE);
    gradientSource.banner.fill = "gradient";
    const gradient = sanitizeTemplate(gradientSource);
    expect(gradient?.banner.fill).toBe("gradient");
    expect(DEFAULT_TEMPLATE.banner.fill).toBe("solid");
  });

  it("paints a vertical fade of the chosen color from opaque at y=0 to transparent at y=100", () => {
    const base = createCanvas(1170, 1560);
    fill(base, [20, 60, 180, 255]);
    const template = structuredClone(DEFAULT_TEMPLATE);
    template.banner.fill = "gradient";
    template.banner.color = "#FF0000";
    template.left.enabled = false;
    template.right.enabled = false;
    template.bottom.enabled = false;
    template.title.enabled = false;
    const output = createCanvas(1170, 1560);
    const ctx = output.getContext("2d");
    const request = resolvePaint(
      template,
      { title: "", overrides: emptyOverrides(), kind: "jpeg" },
      { source: base as unknown as CanvasImageSource, width: 1170, height: 1560 },
      {},
      false,
    );
    paintComposition(ctx as unknown as CanvasRenderingContext2D, request, factory);
    const top = pixel(ctx, 8, 0);
    const mid = pixel(ctx, 8, 50);
    const low = pixel(ctx, 8, 90);
    const below = pixel(ctx, 8, 120);
    near(top, [255, 0, 0], 8);
    expect(top[0]).toBeGreaterThan(mid[0]);
    expect(mid[0]).toBeGreaterThan(low[0]);
    expect(mid[2]).toBeGreaterThan(top[2]);
    expect(low[2]).toBeGreaterThan(mid[2]);
    near(below, [20, 60, 180], 8);
  });
});

describe("fixed banner geometry", () => {
  it("always sanitizes banner height to 100 and top to 0", () => {
    const dirty = structuredClone(DEFAULT_TEMPLATE);
    dirty.banner.height = 103;
    dirty.banner.top = 40;
    const clean = sanitizeTemplate(dirty);
    expect(clean?.banner.height).toBe(100);
    expect(clean?.banner.top).toBe(0);
    expect(DEFAULT_TEMPLATE.banner.height).toBe(100);
    expect(DEFAULT_TEMPLATE.banner.top).toBe(0);
  });

  it("always sanitizes title right to 1140 and top to 120", () => {
    const dirty = structuredClone(DEFAULT_TEMPLATE);
    dirty.title.right = 1136;
    dirty.title.top = 134;
    const clean = sanitizeTemplate(dirty);
    expect(clean?.title.right).toBe(1140);
    expect(clean?.title.top).toBe(120);
    expect(DEFAULT_TEMPLATE.title.right).toBe(1140);
    expect(DEFAULT_TEMPLATE.title.top).toBe(120);
  });
});

describe("full-size composition", () => {
  it("exports 1170×1560 with banner, title, side PNGs and a 24px bottom marker", () => {
    const base = createCanvas(1170, 1560);
    fill(base, [20, 60, 180, 255]);
    const left = createCanvas(16, 16);
    const lctx = left.getContext("2d");
    lctx.clearRect(0, 0, 16, 16);
    lctx.fillStyle = "#ff2040";
    lctx.fillRect(0, 0, 8, 16);
    const right = createCanvas(16, 16);
    const rctx = right.getContext("2d");
    rctx.clearRect(0, 0, 16, 16);
    rctx.fillStyle = "#20c060";
    rctx.fillRect(0, 0, 8, 16);
    const marker = createCanvas(40, 24);
    fill(marker, [255, 0, 255, 255]);

    const template = structuredClone(DEFAULT_TEMPLATE);
    template.left = { enabled: true, height: 16, margin: 20, offsetY: 0 };
    template.right = { enabled: true, height: 16, margin: 20, offsetY: 0 };
    template.bottom = { enabled: true, height: 24, bottom: 60, offsetX: 0 };
    template.title.strokeWidth = 0;

    const output = createCanvas(1170, 1560);
    const ctx = output.getContext("2d");
    const request = resolvePaint(
      template,
      { title: "测", overrides: emptyOverrides(), kind: "png" },
      { source: base as unknown as CanvasImageSource, width: 1170, height: 1560 },
      {
        left: { source: left as unknown as CanvasImageSource, width: 16, height: 16 },
        right: { source: right as unknown as CanvasImageSource, width: 16, height: 16 },
        bottom: { source: marker as unknown as CanvasImageSource, width: 40, height: 24 },
      },
      false,
    );
    const layout = paintComposition(ctx as unknown as CanvasRenderingContext2D, request, factory);

    const png = readPngSize(output.toBuffer("image/png"));
    expect(png).toEqual({ width: 1170, height: 1560 });
    expect(output.width).toBe(1170);
    expect(output.height).toBe(1560);

    near(pixel(ctx, 8, 8), [80, 44, 18]);
    near(pixel(ctx, 8, 120), [20, 60, 180]);

    const leftBox = sideBox("left", 1170, 0, 100, 20, 0, 16, 16, 16);
    expect(layout.left).toEqual(leftBox);
    near(pixel(ctx, leftBox.x + 1, leftBox.y + 4), [255, 32, 64], 20);
    near(pixel(ctx, leftBox.x + 12, leftBox.y + 4), [80, 44, 18]);

    const rightBox = sideBox("right", 1170, 0, 100, 20, 0, 16, 16, 16);
    expect(layout.right).toEqual(rightBox);
    near(pixel(ctx, rightBox.x + 1, rightBox.y + 4), [32, 192, 96], 24);
    near(pixel(ctx, rightBox.x + 12, rightBox.y + 4), [80, 44, 18]);

    expect(layout.bottom?.y).toBe(1476);
    expect(layout.bottom?.h).toBe(24);
    const bx = layout.bottom!.x + 4;
    near(pixel(ctx, bx, 1476), [255, 0, 255]);
    near(pixel(ctx, bx, 1499), [255, 0, 255]);
    near(pixel(ctx, bx, 1475), [20, 60, 180]);
    near(pixel(ctx, bx, 1500), [20, 60, 180]);

    let white = 0;
    let minY = 9999;
    let maxX = 0;
    const image = ctx.getImageData(900, 120, 270, 80);
    for (let y = 0; y < 80; y += 1) {
      for (let x = 0; x < 270; x += 1) {
        const i = (y * 270 + x) * 4;
        if (image.data[i] > 230 && image.data[i + 1] > 230 && image.data[i + 2] > 230) {
          white += 1;
          minY = Math.min(minY, 120 + y);
          maxX = Math.max(maxX, 900 + x);
        }
      }
    }
    expect(white).toBeGreaterThan(30);
    expect(minY).toBeGreaterThanOrEqual(120);
    expect(minY).toBeLessThan(140);
    expect(maxX).toBeGreaterThan(1080);
    expect(maxX).toBeLessThanOrEqual(1144);

    const off = createCanvas(1170, 1560);
    const offCtx = off.getContext("2d");
    const hidden = resolvePaint(
      template,
      { title: "测", overrides: { ...emptyOverrides(), titleMode: "off" }, kind: "png" },
      { source: base as unknown as CanvasImageSource, width: 1170, height: 1560 },
      {
        left: { source: left as unknown as CanvasImageSource, width: 16, height: 16 },
        right: { source: right as unknown as CanvasImageSource, width: 16, height: 16 },
        bottom: { source: marker as unknown as CanvasImageSource, width: 40, height: 24 },
      },
      false,
    );
    const hiddenLayout = paintComposition(offCtx as unknown as CanvasRenderingContext2D, hidden, factory);
    const hiddenData = offCtx.getImageData(900, 120, 270, 80);
    let changed = 0;
    for (let i = 0; i < image.data.length; i += 4) {
      if (image.data[i] !== hiddenData.data[i] || image.data[i + 1] !== hiddenData.data[i + 1]) changed += 1;
    }
    expect(changed).toBeGreaterThan(30);
    expect(layout.title).not.toBeNull();
    expect(hiddenLayout.title).toBeNull();
  });

  it("draws Source Han serif and sans as different glyphs", () => {
    const base = createCanvas(400, 200);
    fill(base, [20, 60, 180, 255]);
    function render(family: string) {
      const canvas = createCanvas(400, 200);
      const ctx = canvas.getContext("2d");
      paintComposition(
        ctx as unknown as CanvasRenderingContext2D,
        {
          outputWidth: 400,
          outputHeight: 200,
          base: { source: base as unknown as CanvasImageSource, width: 400, height: 200 },
          fit: "cover",
          anchor: "center",
          letterbox: "#14110e",
          opaqueBackground: true,
          banner: { enabled: false, color: "#502C12", fill: "solid", height: 0, top: 0 },
          plate: { enabled: false, fit: "width" },
          left: { enabled: false, height: 16, margin: 0, offsetY: 0 },
          right: { enabled: false, height: 16, margin: 0, offsetY: 0 },
          bottom: { enabled: false, height: 24, bottom: 60, offsetX: 0 },
          title: {
            enabled: true,
            text: "国",
            font: canvasFont(700, 96, family),
            color: "#ffffff",
            strokeWidth: 0,
            strokeColor: "#502C12",
            right: 360,
            top: 40,
          },
        },
        factory,
      );
      return ctx.getImageData(0, 0, 400, 200).data;
    }
    const serif = render("Noto Serif SC");
    const sans = render("Noto Sans SC");
    let diff = 0;
    for (let i = 0; i < serif.length; i += 4) {
      if (serif[i] !== sans[i] || serif[i + 1] !== sans[i + 1]) diff += 1;
    }
    expect(diff).toBeGreaterThan(80);
  });
});

describe("fit modes", () => {
  it("does not stretch a wide image", () => {
    const source = createCanvas(200, 100);
    const sctx = source.getContext("2d");
    sctx.fillStyle = "#ff0000";
    sctx.fillRect(0, 0, 150, 100);
    sctx.fillStyle = "#0000ff";
    sctx.fillRect(150, 0, 50, 100);
    const base = { source: source as unknown as CanvasImageSource, width: 200, height: 100 };

    function render(fit: "cover" | "contain") {
      const canvas = createCanvas(100, 100);
      const ctx = canvas.getContext("2d");
      paintComposition(
        ctx as unknown as CanvasRenderingContext2D,
        {
          outputWidth: 100,
          outputHeight: 100,
          base,
          fit,
          anchor: "center",
          letterbox: "#101010",
          opaqueBackground: true,
          banner: { enabled: false, color: "#502C12", fill: "solid", height: 0, top: 0 },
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
      return ctx;
    }

    const cover = render("cover");
    near(pixel(cover, 90, 50), [255, 0, 0], 12);
    const contain = render("contain");
    near(pixel(contain, 50, 4), [16, 16, 16], 8);
    near(pixel(contain, 90, 50), [0, 0, 255], 20);
    near(pixel(contain, 10, 50), [255, 0, 0], 12);
  });
});
