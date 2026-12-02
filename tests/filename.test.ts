import { describe, expect, it } from "vitest";
import {
  cleanTitle,
  extensionForKind,
  outputFileName,
  parseFileName,
} from "@/lib/filename";

describe("parseFileName", () => {
  it("strips the leading order number and the image extension", () => {
    expect(parseFileName("01_奖牌正面.jpg")).toEqual({ number: "01", title: "奖牌正面" });
    expect(parseFileName("12-未亮灯.png")).toEqual({ number: "12", title: "未亮灯" });
    expect(parseFileName("003 正面.gif")).toEqual({ number: "003", title: "正面" });
    expect(parseFileName("02.front.GIF")).toEqual({ number: "02", title: "front" });
    expect(parseFileName("01标题.png")).toEqual({ number: "01", title: "标题" });
  });

  it("keeps a bare name and does not leave an extension in the title", () => {
    expect(parseFileName("奖牌.jpg")).toEqual({ number: "", title: "奖牌" });
    expect(parseFileName("image.jpeg")).toEqual({ number: "", title: "image" });
    expect(cleanTitle("你好.gif")).toBe("你好");
    expect(parseFileName("foo.jpg.png")).toEqual({ number: "", title: "foo" });
    expect(parseFileName("01.jpg")).toEqual({ number: "01", title: "01" });
  });

  it("does not treat a long unseparated digit run as an order number", () => {
    expect(parseFileName("1234标题.png").number).toBe("");
    expect(parseFileName("2024_新品.jpg")).toEqual({ number: "2024", title: "新品" });
  });
});

describe("outputFileName", () => {
  it("builds numbered titles without baking the source extension into the title", () => {
    const used = new Set<string>();
    expect(outputFileName("1", "奖牌.jpg", "png", 0, used)).toBe("01_奖牌.png");
    expect(outputFileName("01", "正面静物", extensionForKind("jpeg"), 0, used)).toBe("01_正面静物.jpg");
    expect(outputFileName("03", "序列动图", extensionForKind("gif"), 2, used)).toBe("03_序列动图.gif");
  });

  it("avoids collisions inside a zip", () => {
    const used = new Set<string>();
    expect(outputFileName("01", "同名", "jpg", 0, used)).toBe("01_同名.jpg");
    expect(outputFileName("01", "同名", "jpg", 1, used)).toBe("01_同名_2.jpg");
  });
});
