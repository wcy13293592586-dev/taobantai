import type { ImageKind } from "@/lib/types";

const EXT_RE = /\.(jpe?g|png|gif|webp)$/i;

export function basename(filename: string): string {
  const parts = filename.split(/[/\\]/);
  return parts[parts.length - 1] ?? filename;
}

export function cleanTitle(title: string): string {
  let text = title.trim();
  while (EXT_RE.test(text)) text = text.replace(EXT_RE, "").trim();
  return text.replace(/\s+/g, " ").trim();
}

export function parseFileName(filename: string): { number: string; title: string } {
  const base = cleanTitle(basename(filename));
  const match = base.match(/^(\d{1,6})([\s._\-—–、．.]*)(.*)$/);
  if (!match) {
    return { number: "", title: base || "未命名" };
  }
  const number = match[1];
  const separated = match[2].length > 0;
  const rest = cleanTitle(match[3] ?? "");
  if (!rest) return { number, title: number };
  if (separated || number.length <= 3) return { number, title: rest };
  return { number: "", title: base || "未命名" };
}

export function sanitizeFilePart(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  const sliced = Array.from(cleaned).slice(0, 60).join("");
  return sliced || "未命名";
}

export function formatNumber(raw: string, fallbackIndex: number): string {
  const text = raw.trim();
  if (!text) return String(fallbackIndex + 1).padStart(2, "0");
  if (/^\d+$/.test(text)) return text.length >= 2 ? text : text.padStart(2, "0");
  return sanitizeFilePart(text);
}

export function extensionForKind(kind: ImageKind): "jpg" | "png" | "gif" {
  if (kind === "png") return "png";
  if (kind === "gif") return "gif";
  return "jpg";
}

export function outputFileName(
  number: string,
  title: string,
  ext: "jpg" | "png" | "gif",
  index: number,
  used: Set<string>,
): string {
  const num = formatNumber(number, index);
  const safeTitle = sanitizeFilePart(cleanTitle(title));
  const base = `${num}_${safeTitle}`;
  let name = `${base}.${ext}`;
  let n = 2;
  while (used.has(name.toLowerCase())) {
    name = `${base}_${n}.${ext}`;
    n += 1;
  }
  used.add(name.toLowerCase());
  return name;
}

export function detectKind(bytes: Uint8Array): ImageKind | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "png";
  }
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return "gif";
  }
  return null;
}
