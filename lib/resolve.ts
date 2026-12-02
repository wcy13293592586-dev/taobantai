import { canvasFont, type PaintRequest, type RasterSource } from "@/lib/compose";
import { cleanTitle } from "@/lib/filename";
import type { BatchItem, FontId, ImageKind, TemplateSettings } from "@/lib/types";
import { FIXED_BANNER_HEIGHT, FIXED_BANNER_TOP, FIXED_TITLE_RIGHT, FIXED_TITLE_TOP } from "@/lib/types";

export interface OverlayAsset {
  source: CanvasImageSource;
  width: number;
  height: number;
}

export interface OverlaySet {
  left?: OverlayAsset | null;
  right?: OverlayAsset | null;
  bottom?: OverlayAsset | null;
  plate?: OverlayAsset | null;
}

export function displayTitle(template: TemplateSettings, itemTitle: string): string {
  const unified = template.title.unifiedEnabled ? cleanTitle(template.title.unifiedText ?? "") : "";
  if (unified) return unified;
  return cleanTitle(itemTitle);
}

export function familyName(fontId: FontId, customReady: boolean): string {
  if (fontId === "custom" && customReady) return "TaobanCustom";
  if (fontId === "noto-sans") return "Noto Sans SC";
  return "Noto Serif SC";
}

export function resolvePaint(
  template: TemplateSettings,
  item: Pick<BatchItem, "title" | "overrides" | "kind">,
  base: RasterSource,
  overlays: OverlaySet,
  customReady: boolean,
): PaintRequest {
  const overrides = item.overrides;
  const fontId = overrides.fontId === "inherit" ? template.title.fontId : overrides.fontId;
  const weight = overrides.fontWeight ?? template.title.fontWeight;
  const size = overrides.fontSize ?? template.title.fontSize;
  const family = familyName(fontId, customReady);
  const titleEnabled =
    overrides.titleMode === "on"
      ? true
      : overrides.titleMode === "off"
        ? false
        : template.title.enabled;
  return {
    outputWidth: template.output.width,
    outputHeight: template.output.height,
    base,
    fit: overrides.fit === "inherit" ? template.output.fit : overrides.fit,
    anchor: overrides.anchor === "inherit" ? template.output.anchor : overrides.anchor,
    letterbox: template.output.letterbox,
    opaqueBackground: item.kind !== "png" || !template.output.letterboxTransparent,
    banner: {
      ...template.banner,
      height: FIXED_BANNER_HEIGHT,
      top: FIXED_BANNER_TOP,
    },
    plate: {
      ...template.plate,
      source: overlays.plate?.source ?? null,
      width: overlays.plate?.width,
      height: overlays.plate?.height,
    },
    left: {
      ...template.left,
      source: overlays.left?.source ?? null,
      naturalWidth: overlays.left?.width,
      naturalHeight: overlays.left?.height,
    },
    right: {
      ...template.right,
      source: overlays.right?.source ?? null,
      naturalWidth: overlays.right?.width,
      naturalHeight: overlays.right?.height,
    },
    bottom: {
      ...template.bottom,
      source: overlays.bottom?.source ?? null,
      naturalWidth: overlays.bottom?.width,
      naturalHeight: overlays.bottom?.height,
    },
    title: {
      enabled: titleEnabled,
      text: displayTitle(template, item.title),
      font: canvasFont(weight, size, family),
      color: overrides.color ?? template.title.color,
      strokeWidth: overrides.strokeWidth ?? template.title.strokeWidth,
      strokeColor: overrides.strokeColor ?? template.title.strokeColor,
      right: FIXED_TITLE_RIGHT,
      top: FIXED_TITLE_TOP,
    },
  };
}

export function mimeForKind(kind: ImageKind): string {
  if (kind === "png") return "image/png";
  if (kind === "gif") return "image/gif";
  return "image/jpeg";
}
