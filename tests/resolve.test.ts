import { describe, expect, it } from "vitest";
import { displayTitle, resolvePaint } from "@/lib/resolve";
import { DEFAULT_TEMPLATE, emptyOverrides, sanitizeTemplate } from "@/lib/types";

function canvasStub() {
  return { source: {} as CanvasImageSource, width: 1170, height: 1560 };
}

describe("unified title copy", () => {
  it("uses the shared text for every image when the mode is on and the copy is not empty", () => {
    const template = structuredClone(DEFAULT_TEMPLATE);
    template.title.unifiedEnabled = true;
    template.title.unifiedText = "  统一奖牌  ";
    expect(displayTitle(template, "奖牌正面")).toBe("统一奖牌");
    expect(displayTitle(template, "奖牌背面")).toBe("统一奖牌");
    const request = resolvePaint(
      template,
      { title: "单图标题", overrides: emptyOverrides(), kind: "png" },
      canvasStub(),
      {},
      false,
    );
    expect(request.title.text).toBe("统一奖牌");
    expect(request.title.enabled).toBe(true);
  });

  it("falls back to the per-image title when unified copy is off or empty", () => {
    const off = structuredClone(DEFAULT_TEMPLATE);
    off.title.unifiedEnabled = false;
    off.title.unifiedText = "不会用到";
    expect(displayTitle(off, "奖牌正面")).toBe("奖牌正面");
    const empty = structuredClone(DEFAULT_TEMPLATE);
    empty.title.unifiedEnabled = true;
    empty.title.unifiedText = "   ";
    expect(displayTitle(empty, "奖牌背面")).toBe("奖牌背面");
  });

  it("still hides the title when the global or per-image switch is off", () => {
    const template = structuredClone(DEFAULT_TEMPLATE);
    template.title.unifiedEnabled = true;
    template.title.unifiedText = "统一奖牌";
    const hiddenGlobal = structuredClone(template);
    hiddenGlobal.title.enabled = false;
    const hiddenRequest = resolvePaint(
      hiddenGlobal,
      { title: "单图标题", overrides: emptyOverrides(), kind: "png" },
      canvasStub(),
      {},
      false,
    );
    expect(hiddenRequest.title.enabled).toBe(false);
    const hiddenOne = resolvePaint(
      template,
      { title: "单图标题", overrides: { ...emptyOverrides(), titleMode: "off" }, kind: "png" },
      canvasStub(),
      {},
      false,
    );
    expect(hiddenOne.title.enabled).toBe(false);
  });

  it("sanitizes missing unified fields as off and empty", () => {
    const dirty = structuredClone(DEFAULT_TEMPLATE);
    delete (dirty.title as { unifiedEnabled?: boolean }).unifiedEnabled;
    delete (dirty.title as { unifiedText?: string }).unifiedText;
    const clean = sanitizeTemplate(dirty);
    expect(clean?.title.unifiedEnabled).toBe(false);
    expect(clean?.title.unifiedText).toBe("");
  });
});
