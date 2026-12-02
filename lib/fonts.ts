export const CUSTOM_FONT_FAMILY = "TaobanCustom";

type Range = [number, number];

let coveragePromise: Promise<{ serif: Range[]; sans: Range[] }> | null = null;
let customFace: FontFace | null = null;

function wildcard(hex: string, upper: boolean): number {
  const filled = hex.replace(/\?/g, upper ? "F" : "0");
  return Number.parseInt(filled, 16);
}

export function parseUnicodeRanges(css: string): Range[] {
  const ranges: Range[] = [];
  const pattern = /U\+([0-9a-fA-F?]+)(?:-([0-9a-fA-F?]+))?/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(css))) {
    const start = wildcard(match[1], false);
    const end = wildcard(match[2] ?? match[1], true);
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start) ranges.push([start, end]);
  }
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return ranges;
}

function covered(codePoint: number, ranges: Range[]): boolean {
  let low = 0;
  let high = ranges.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const [start, end] = ranges[mid];
    if (codePoint < start) high = mid - 1;
    else if (codePoint > end) low = mid + 1;
    else return true;
  }
  return false;
}

export function missingGlyphs(text: string, ranges: Range[]): string[] {
  const missing: string[] = [];
  for (const char of Array.from(text)) {
    const codePoint = char.codePointAt(0);
    if (codePoint === undefined || codePoint < 32) continue;
    if (!covered(codePoint, ranges) && !missing.includes(char)) missing.push(char);
  }
  return missing;
}

const FONT_STYLESHEETS = ["/fonts/noto-serif-sc.css", "/fonts/noto-sans-sc.css"] as const;

/** Public-folder URL, prefixed when the site is hosted under basePath. */
export function publicAsset(path: string): string {
  const configured = process.env.__NEXT_ROUTER_BASEPATH || process.env.NEXT_PUBLIC_BASE_PATH || "";
  const base = configured.replace(/\/$/, "");
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalized}`;
}

export async function loadFontCoverage(): Promise<{ serif: Range[]; sans: Range[] }> {
  if (!coveragePromise) {
    coveragePromise = Promise.all(
      FONT_STYLESHEETS.map((href) => fetch(publicAsset(href)).then((response) => response.text())),
    ).then(([serif, sans]) => ({
      serif: parseUnicodeRanges(serif),
      sans: parseUnicodeRanges(sans),
    }));
  }
  return coveragePromise;
}

function ensureFontStylesheet(href: string) {
  const existing = document.querySelector(`link[href="${href}"]`);
  if (existing) return existing as HTMLLinkElement;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
  return link;
}

async function waitForFontStyles() {
  const links = FONT_STYLESHEETS.map((href) => ensureFontStylesheet(publicAsset(href)));
  await Promise.all(
    links.map(
      (node) =>
        new Promise<void>((resolve) => {
          const link = node as HTMLLinkElement;
          if (link.sheet) {
            resolve();
            return;
          }
          const done = () => resolve();
          link.addEventListener("load", done, { once: true });
          link.addEventListener("error", done, { once: true });
          window.setTimeout(done, 8000);
        }),
    ),
  );
}

export async function ensureFonts(
  requests: { family: string; weight: number; text: string }[],
): Promise<void> {
  await waitForFontStyles();
  const jobs = requests.map((request) => {
    const sample = request.text || "汉";
    return document.fonts.load(
      `${Math.round(request.weight)} 36px "${request.family}"`,
      sample,
    );
  });
  jobs.push(document.fonts.load('700 36px "Noto Serif SC"', "汉字标题"));
  jobs.push(document.fonts.load('700 36px "Noto Sans SC"', "汉字标题"));
  await Promise.all(jobs);
  await document.fonts.ready;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if (document.fonts.check('700 36px "Noto Serif SC"', "汉")) return;
    await new Promise((resolve) => window.setTimeout(resolve, 100));
    await document.fonts.load('700 36px "Noto Serif SC"', "汉字标题");
  }
  throw new Error("思源宋体还没有加载完成，已停止绘制，避免标题缺字。");
}

export async function installCustomFont(data: ArrayBuffer): Promise<void> {
  const face = new FontFace(CUSTOM_FONT_FAMILY, data, {
    weight: "100 900",
    style: "normal",
    display: "swap",
  });
  await face.load();
  if (customFace) document.fonts.delete(customFace);
  document.fonts.add(face);
  customFace = face;
}
