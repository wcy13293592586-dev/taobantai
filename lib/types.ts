export const OUTPUT_PRESET = { width: 1170, height: 1560 } as const;

export type FitMode = "cover" | "contain";
export type Anchor = "center" | "top" | "bottom" | "left" | "right";
export type ImageKind = "jpeg" | "png" | "gif";
export type FontId = "noto-serif" | "noto-sans" | "custom";
export type InheritFontId = "inherit" | FontId;
export type TriState = "inherit" | "on" | "off";
export type InheritFit = "inherit" | FitMode;
export type InheritAnchor = "inherit" | Anchor;
export type PlateFit = "width" | "contain" | "cover";
export type BannerFill = "solid" | "gradient";
export type ItemStatus = "ready" | "rendering" | "done" | "error" | "cancelled";

export interface OutputSettings {
  width: number;
  height: number;
  fit: FitMode;
  anchor: Anchor;
  letterbox: string;
  letterboxTransparent: boolean;
  jpegQuality: number;
  gifDither: boolean;
}

export interface BannerSettings {
  enabled: boolean;
  color: string;
  fill: BannerFill;
  height: number;
  top: number;
}

export interface SideSettings {
  enabled: boolean;
  height: number;
  margin: number;
  offsetY: number;
}

export interface PlateSettings {
  enabled: boolean;
  fit: PlateFit;
}

export interface TitleSettings {
  enabled: boolean;
  fontId: FontId;
  fontWeight: number;
  fontSize: number;
  color: string;
  strokeWidth: number;
  strokeColor: string;
  right: number;
  top: number;
  unifiedEnabled: boolean;
  unifiedText: string;
}

export interface BottomSettings {
  enabled: boolean;
  height: number;
  bottom: number;
  offsetX: number;
}

export interface TemplateSettings {
  version: 1;
  output: OutputSettings;
  banner: BannerSettings;
  left: SideSettings;
  right: SideSettings;
  plate: PlateSettings;
  title: TitleSettings;
  bottom: BottomSettings;
}

export interface ImageOverrides {
  titleMode: TriState;
  fit: InheritFit;
  anchor: InheritAnchor;
  fontId: InheritFontId;
  fontWeight: number | null;
  fontSize: number | null;
  color: string | null;
  strokeWidth: number | null;
  strokeColor: string | null;
  right: number | null;
  top: number | null;
}

export interface BatchItem {
  id: string;
  fileName: string;
  kind: ImageKind;
  number: string;
  title: string;
  overrides: ImageOverrides;
  status: ItemStatus;
  error?: string;
  width: number;
  height: number;
  frameCount: number;
  delays: number[];
  loop: number | null;
  thumbUrl: string;
  verifyMessage?: string;
}

export const LIMITS = {
  maxItems: 60,
  maxFileBytes: 24 * 1024 * 1024,
  maxGifFrames: 30,
} as const;

export function emptyOverrides(): ImageOverrides {
  return {
    titleMode: "inherit",
    fit: "inherit",
    anchor: "inherit",
    fontId: "inherit",
    fontWeight: null,
    fontSize: null,
    color: null,
    strokeWidth: null,
    strokeColor: null,
    right: null,
    top: null,
  };
}

export const FIXED_BANNER_HEIGHT = 100;
export const FIXED_BANNER_TOP = 0;
export const FIXED_TITLE_RIGHT = 1140;
export const FIXED_TITLE_TOP = 120;

export const DEFAULT_TEMPLATE: TemplateSettings = {
  version: 1,
  output: {
    width: OUTPUT_PRESET.width,
    height: OUTPUT_PRESET.height,
    fit: "cover",
    anchor: "center",
    letterbox: "#14110e",
    letterboxTransparent: false,
    jpegQuality: 0.95,
    gifDither: true,
  },
  banner: {
    enabled: true,
    color: "#502C12",
    fill: "solid",
    height: FIXED_BANNER_HEIGHT,
    top: FIXED_BANNER_TOP,
  },
  left: { enabled: false, height: 64, margin: 36, offsetY: 0 },
  right: { enabled: false, height: 64, margin: 36, offsetY: 0 },
  plate: { enabled: false, fit: "width" },
  title: {
    enabled: true,
    fontId: "noto-serif",
    fontWeight: 700,
    fontSize: 36,
    color: "#FFFFFF",
    strokeWidth: 3,
    strokeColor: "#502C12",
    right: FIXED_TITLE_RIGHT,
    top: FIXED_TITLE_TOP,
    unifiedEnabled: false,
    unifiedText: "",
  },
  bottom: {
    enabled: false,
    height: 24,
    bottom: 60,
    offsetX: 0,
  },
};

function num(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function mergeSide(value: unknown, fallback: SideSettings): SideSettings {
  const v = (value ?? {}) as Partial<SideSettings>;
  return {
    enabled: Boolean(v.enabled),
    height: num(v.height, fallback.height),
    margin: num(v.margin, fallback.margin),
    offsetY: num(v.offsetY, fallback.offsetY),
  };
}

export function sanitizeTemplate(input: unknown): TemplateSettings | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Partial<TemplateSettings>;
  if (!raw.output || !raw.banner || !raw.title || !raw.bottom) return null;
  const d = DEFAULT_TEMPLATE;
  const output = raw.output;
  const banner = raw.banner;
  const title = raw.title;
  const bottom = raw.bottom;
  const plate = raw.plate;
  return {
    version: 1,
    output: {
      width: Math.max(16, Math.round(num(output.width, d.output.width))),
      height: Math.max(16, Math.round(num(output.height, d.output.height))),
      fit: output.fit === "contain" ? "contain" : "cover",
      anchor: isAnchor(output.anchor) ? output.anchor : d.output.anchor,
      letterbox:
        typeof output.letterbox === "string" ? output.letterbox : d.output.letterbox,
      letterboxTransparent: Boolean(output.letterboxTransparent),
      jpegQuality: Math.min(1, Math.max(0.5, num(output.jpegQuality, d.output.jpegQuality))),
      gifDither: output.gifDither !== false,
    },
    banner: {
      enabled: banner.enabled !== false,
      color: typeof banner.color === "string" ? banner.color : d.banner.color,
      fill: banner.fill === "gradient" ? "gradient" : "solid",
      height: FIXED_BANNER_HEIGHT,
      top: FIXED_BANNER_TOP,
    },
    left: mergeSide(raw.left, d.left),
    right: mergeSide(raw.right, d.right),
    plate: {
      enabled: Boolean(plate?.enabled),
      fit: plate?.fit === "contain" || plate?.fit === "cover" ? plate.fit : "width",
    },
    title: {
      enabled: title.enabled !== false,
      fontId: title.fontId === "noto-sans" || title.fontId === "custom" ? title.fontId : "noto-serif",
      fontWeight: Math.round(num(title.fontWeight, d.title.fontWeight)),
      fontSize: Math.max(1, num(title.fontSize, d.title.fontSize)),
      color: typeof title.color === "string" ? title.color : d.title.color,
      strokeWidth: Math.max(0, num(title.strokeWidth, d.title.strokeWidth)),
      strokeColor: typeof title.strokeColor === "string" ? title.strokeColor : d.title.strokeColor,
      right: FIXED_TITLE_RIGHT,
      top: FIXED_TITLE_TOP,
      unifiedEnabled: Boolean(title.unifiedEnabled),
      unifiedText: typeof title.unifiedText === "string" ? title.unifiedText : "",
    },
    bottom: {
      enabled: Boolean(bottom.enabled),
      height: Math.max(1, num(bottom.height, d.bottom.height)),
      bottom: Math.max(0, num(bottom.bottom, d.bottom.bottom)),
      offsetX: num(bottom.offsetX, d.bottom.offsetX),
    },
  };
}

function isAnchor(value: unknown): value is Anchor {
  return value === "center" || value === "top" || value === "bottom" || value === "left" || value === "right";
}

export function scaleTemplate(template: TemplateSettings, sx: number, sy: number): TemplateSettings {
  const r = (value: number, scale: number) => Math.round(value * scale);
  return {
    ...template,
    banner: {
      ...template.banner,
      height: FIXED_BANNER_HEIGHT,
      top: FIXED_BANNER_TOP,
    },
    left: {
      ...template.left,
      height: Math.max(1, r(template.left.height, sy)),
      margin: r(template.left.margin, sx),
      offsetY: r(template.left.offsetY, sy),
    },
    right: {
      ...template.right,
      height: Math.max(1, r(template.right.height, sy)),
      margin: r(template.right.margin, sx),
      offsetY: r(template.right.offsetY, sy),
    },
    title: {
      ...template.title,
      fontSize: Math.max(1, r(template.title.fontSize, sy)),
      strokeWidth: Math.max(0, Math.round(template.title.strokeWidth * sy * 10) / 10),
      right: FIXED_TITLE_RIGHT,
      top: FIXED_TITLE_TOP,
    },
    bottom: {
      ...template.bottom,
      height: Math.max(1, r(template.bottom.height, sy)),
      bottom: Math.max(0, r(template.bottom.bottom, sy)),
      offsetX: r(template.bottom.offsetX, sx),
    },
  };
}

export function uid(): string {
  return `${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}
