import { colorWithAlpha } from "@/lib/color";
import { bottomBox, computePlacement, sideBox, type Box, type Placement } from "@/lib/geometry";
import type { Anchor, BannerSettings, BottomSettings, FitMode, PlateFit, SideSettings } from "@/lib/types";

export interface Surface {
  width: number;
  height: number;
  getContext(
    contextId: "2d",
    options?: { willReadFrequently?: boolean },
  ): CanvasRenderingContext2D | null;
}

export type SurfaceFactory = (width: number, height: number) => Surface;

export interface RasterSource {
  source: CanvasImageSource;
  width: number;
  height: number;
}

export interface PaintRequest {
  outputWidth: number;
  outputHeight: number;
  base: RasterSource;
  fit: FitMode;
  anchor: Anchor;
  letterbox: string;
  /** When false, PNG letterbox stays transparent. JPEG and GIF always flatten. */
  opaqueBackground: boolean;
  banner: BannerSettings;
  plate: PlateSettingsPaint;
  left: SidePaint;
  right: SidePaint;
  bottom: BottomPaint;
  title: {
    enabled: boolean;
    text: string;
    font: string;
    color: string;
    strokeWidth: number;
    strokeColor: string;
    right: number;
    top: number;
  };
}

interface PlateSettingsPaint {
  enabled: boolean;
  fit: PlateFit;
  source?: CanvasImageSource | null;
  width?: number;
  height?: number;
}

interface SidePaint extends SideSettings {
  source?: CanvasImageSource | null;
  naturalWidth?: number;
  naturalHeight?: number;
}

interface BottomPaint extends BottomSettings {
  source?: CanvasImageSource | null;
  naturalWidth?: number;
  naturalHeight?: number;
}

export interface PaintLayout {
  base: Box;
  banner: Box | null;
  plate: Box | null;
  left: Box | null;
  right: Box | null;
  title: Box | null;
  bottom: Box | null;
  warnings: string[];
}

function drawHighQuality(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  place: Placement,
  factory: SurfaceFactory,
) {
  let current = src;
  let { sx, sy, sw, sh } = place;
  const { dx, dy, dw, dh } = place;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  while (dw / sw < 0.5) {
    const nw = Math.max(dw, Math.round(sw / 2));
    const nh = Math.max(dh, Math.round(sh / 2));
    const scratch = factory(nw, nh);
    const sctx = scratch.getContext("2d");
    if (!sctx) break;
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(current, sx, sy, sw, sh, 0, 0, nw, nh);
    current = scratch as CanvasImageSource;
    sx = 0;
    sy = 0;
    sw = nw;
    sh = nh;
  }
  ctx.drawImage(current, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawBox(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  box: Box,
  naturalWidth: number,
  naturalHeight: number,
) {
  const crisp =
    Math.abs(box.w - naturalWidth) < 0.5 && Math.abs(box.h - naturalHeight) < 0.5;
  ctx.imageSmoothingEnabled = !crisp;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, box.x, box.y, box.w, box.h);
}

export function paintComposition(
  ctx: CanvasRenderingContext2D,
  request: PaintRequest,
  factory: SurfaceFactory,
): PaintLayout {
  const width = Math.max(1, Math.round(request.outputWidth));
  const height = Math.max(1, Math.round(request.outputHeight));
  const warnings: string[] = [];
  ctx.clearRect(0, 0, width, height);
  if (request.opaqueBackground) {
    ctx.fillStyle = request.letterbox || "#14110e";
    ctx.fillRect(0, 0, width, height);
  }

  const placement = computePlacement(
    request.base.width,
    request.base.height,
    width,
    height,
    request.fit,
    request.anchor,
  );
  drawHighQuality(ctx, request.base.source, placement, factory);
  const baseBox = { x: placement.dx, y: placement.dy, w: placement.dw, h: placement.dh };

  let bannerBox: Box | null = null;
  if (request.banner.enabled && request.banner.height > 0) {
    bannerBox = {
      x: 0,
      y: Math.round(request.banner.top),
      w: width,
      h: Math.round(request.banner.height),
    };
    if (request.banner.fill === "gradient") {
      const gradient = ctx.createLinearGradient(0, bannerBox.y, 0, bannerBox.y + bannerBox.h);
      gradient.addColorStop(0, colorWithAlpha(request.banner.color, 1));
      gradient.addColorStop(1, colorWithAlpha(request.banner.color, 0));
      ctx.fillStyle = gradient;
    } else {
      ctx.fillStyle = request.banner.color;
    }
    ctx.fillRect(bannerBox.x, bannerBox.y, bannerBox.w, bannerBox.h);
  }

  const alignTop = request.banner.top;
  const alignHeight = request.banner.height;
  let plateBox: Box | null = null;
  if (request.plate.enabled && request.plate.source && request.plate.width && request.plate.height) {
    plateBox = platePlacement(request, width);
    if (plateBox) {
      drawBox(ctx, request.plate.source, plateBox, request.plate.width, request.plate.height);
    }
  }

  const leftBox = paintSide(ctx, "left", request.left, width, alignTop, alignHeight);
  const rightBox = paintSide(ctx, "right", request.right, width, alignTop, alignHeight);

  let titleBox: Box | null = null;
  if (request.title.enabled && request.title.text) {
    ctx.save();
    ctx.font = request.title.font;
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    const measured = ctx.measureText(request.title.text);
    const textWidth = measured.width;
    if (request.title.strokeWidth > 0) {
      ctx.lineWidth = request.title.strokeWidth * 2;
      ctx.strokeStyle = request.title.strokeColor;
      ctx.strokeText(request.title.text, request.title.right, request.title.top);
    }
    ctx.fillStyle = request.title.color;
    ctx.fillText(request.title.text, request.title.right, request.title.top);
    ctx.restore();
    titleBox = {
      x: request.title.right - textWidth,
      y: request.title.top,
      w: textWidth,
      h: fontSizeOf(request.title.font),
    };
    if (titleBox.x < 8) warnings.push("标题可能超出画面左缘");
    if (request.title.right > width + 1) warnings.push("标题右缘超出画面");
  } else if (request.title.enabled && !request.title.text) {
    warnings.push("标题为空");
  }

  let marker: Box | null = null;
  if (
    request.bottom.enabled &&
    request.bottom.source &&
    request.bottom.naturalWidth &&
    request.bottom.naturalHeight
  ) {
    marker = bottomBox(
      width,
      height,
      request.bottom.height,
      request.bottom.bottom,
      request.bottom.naturalWidth,
      request.bottom.naturalHeight,
      request.bottom.offsetX,
    );
    drawBox(
      ctx,
      request.bottom.source,
      marker,
      request.bottom.naturalWidth,
      request.bottom.naturalHeight,
    );
    if (marker.y < 0 || marker.y + marker.h > height) warnings.push("底部标记超出画面");
  }

  return {
    base: baseBox,
    banner: bannerBox,
    plate: plateBox,
    left: leftBox,
    right: rightBox,
    title: titleBox,
    bottom: marker,
    warnings,
  };
}

function paintSide(
  ctx: CanvasRenderingContext2D,
  side: "left" | "right",
  slot: SidePaint,
  outputWidth: number,
  bannerTop: number,
  bannerHeight: number,
): Box | null {
  if (!slot.enabled || !slot.source || !slot.naturalWidth || !slot.naturalHeight) return null;
  const box = sideBox(
    side,
    outputWidth,
    bannerTop,
    bannerHeight,
    slot.margin,
    slot.offsetY,
    slot.height,
    slot.naturalWidth,
    slot.naturalHeight,
  );
  drawBox(ctx, slot.source, box, slot.naturalWidth, slot.naturalHeight);
  return box;
}

function platePlacement(request: PaintRequest, outputWidth: number): Box | null {
  const sourceW = request.plate.width ?? 0;
  const sourceH = request.plate.height ?? 0;
  if (!sourceW || !sourceH) return null;
  const bannerH = Math.max(1, request.banner.height);
  const top = Math.round(request.banner.top);
  if (request.plate.fit === "width") {
    const w = outputWidth;
    const h = Math.max(1, Math.round(outputWidth * (sourceH / sourceW)));
    const y = Math.round(top + (bannerH - h) / 2);
    return { x: 0, y, w, h };
  }
  const place = computePlacement(
    sourceW,
    sourceH,
    outputWidth,
    bannerH,
    request.plate.fit,
    "center",
  );
  return { x: place.dx, y: top + place.dy, w: place.dw, h: place.dh };
}

function fontSizeOf(font: string): number {
  const match = font.match(/(\d+(?:\.\d+)?)px/);
  return match ? Number(match[1]) : 36;
}

export function canvasFont(weight: number, size: number, family: string): string {
  const stack = [`"${family}"`, '"Noto Serif SC"', '"Noto Sans SC"'];
  const unique: string[] = [];
  for (const name of stack) {
    if (!unique.includes(name)) unique.push(name);
  }
  return `${Math.round(weight)} ${Math.max(1, size)}px ${unique.join(", ")}`;
}
