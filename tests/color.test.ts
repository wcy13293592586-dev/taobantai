import { describe, expect, it } from "vitest";
import { colorWithAlpha, hexToRgb } from "@/lib/color";

describe("banner color parsing", () => {
  it("reads six-digit and three-digit hex colors", () => {
    expect(hexToRgb("#FF0000")).toEqual({ r: 255, g: 0, b: 0 });
    expect(hexToRgb("#502C12")).toEqual({ r: 80, g: 44, b: 18 });
    expect(hexToRgb("#f00")).toEqual({ r: 255, g: 0, b: 0 });
  });

  it("builds rgba stops for a vertical fade", () => {
    expect(colorWithAlpha("#FF0000", 1)).toBe("rgba(255, 0, 0, 1)");
    expect(colorWithAlpha("#FF0000", 0)).toBe("rgba(255, 0, 0, 0)");
  });
});
