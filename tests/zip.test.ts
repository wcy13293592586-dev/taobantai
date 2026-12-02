import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { outputFileName } from "@/lib/filename";
import { buildZip } from "@/lib/zip";

describe("zip export", () => {
  it("stores stable numbered titles", async () => {
    const used = new Set<string>();
    const names = [
      outputFileName("1", "正面静物", "png", 0, used),
      outputFileName("2", "宽幅场景.jpg", "jpg", 1, used),
      outputFileName("03", "序列动图", "gif", 2, used),
    ];
    const zipBytes = await buildZip(
      names.map((name) => ({ name, data: new Uint8Array([1, 2, 3, 4]) })),
    );
    const zip = await JSZip.loadAsync(zipBytes);
    expect(Object.keys(zip.files).sort()).toEqual([...names].sort());
    const gif = await zip.file("03_序列动图.gif")?.async("uint8array");
    expect(gif).toEqual(new Uint8Array([1, 2, 3, 4]));
  });
});
