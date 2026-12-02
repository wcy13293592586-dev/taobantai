export function hexToRgb(color: string): { r: number; g: number; b: number } | null {
  const value = color.trim();
  const six = /^#([0-9a-fA-F]{6})$/.exec(value);
  if (six) {
    const n = Number.parseInt(six[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  const three = /^#([0-9a-fA-F]{3})$/.exec(value);
  if (three) {
    const [r, g, b] = [...three[1]].map((ch) => Number.parseInt(ch + ch, 16));
    return { r, g, b };
  }
  return null;
}

export function colorWithAlpha(color: string, alpha: number): string {
  const rgb = hexToRgb(color) ?? hexToRgb("#502C12");
  if (!rgb) return `rgba(80, 44, 18, ${alpha})`;
  const a = Math.min(1, Math.max(0, alpha));
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${a})`;
}
