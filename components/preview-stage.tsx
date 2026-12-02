"use client";

import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { PaintLayout } from "@/lib/compose";
import { aspectsDiffer } from "@/lib/geometry";
import type { BatchItem, TemplateSettings } from "@/lib/types";

function loopLabel(loop: number | null): string {
  if (loop === null) return "播放一次";
  if (loop === 0) return "无限循环";
  return `循环 ${loop} 次`;
}

export function PreviewStage({
  canvasRef,
  item,
  template,
  layout,
  guides,
  zoom,
  frameIndex,
  playing,
  fontNote,
  previewError,
  onGuides,
  onZoom,
  onFrame,
  onPlaying,
}: {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  item: BatchItem | null;
  template: TemplateSettings;
  layout: PaintLayout | null;
  guides: boolean;
  zoom: "fit" | "pixel";
  frameIndex: number;
  playing: boolean;
  fontNote: string;
  previewError: string;
  onGuides: (value: boolean) => void;
  onZoom: (value: "fit" | "pixel") => void;
  onFrame: (index: number) => void;
  onPlaying: (value: boolean) => void;
}) {
  const width = template.output.width;
  const height = template.output.height;
  const markerTop = height - template.bottom.bottom - template.bottom.height;
  const markerBottom = height - template.bottom.bottom - 1;
  const aspectWarning =
    item && item.width > 0 && aspectsDiffer(item.width, item.height, width, height)
      ? template.output.fit === "cover"
        ? "原图不是输出比例。当前为裁切铺满，多出的边缘会被裁掉，不会拉伸。"
        : "原图不是输出比例。当前为完整适配，四周会留出底色，不会拉伸。"
      : "";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm">{item ? item.title || "未命名" : "预览"}</div>
          <div className="text-[11px] text-muted-foreground">
            输出 {width}×{height}
            {item ? ` · 原图 ${item.fileName}` : ""}
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch checked={guides} onCheckedChange={onGuides} aria-label="显示参考线" />
          参考线
        </label>
        <div className="flex gap-1">
          <Button type="button" size="xs" variant={zoom === "fit" ? "secondary" : "ghost"} onClick={() => onZoom("fit")}>
            适应
          </Button>
          <Button type="button" size="xs" variant={zoom === "pixel" ? "secondary" : "ghost"} onClick={() => onZoom("pixel")}>
            100%
          </Button>
        </div>
      </div>
      <div className="checker min-h-0 flex-1 overflow-auto p-4">
        {item && item.status !== "error" ? (
          <div className={zoom === "fit" ? "mx-auto w-full max-w-3xl" : "w-max"}>
            <div className="relative inline-block max-w-full align-top">
              <canvas
                ref={canvasRef}
                data-testid="preview-canvas"
                width={width}
                height={height}
                className={`block bg-transparent ${zoom === "fit" ? "h-auto w-full" : "h-auto max-w-none"}`}
                style={zoom === "pixel" ? { width, height } : undefined}
              />
              {guides && layout ? (
                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox={`0 0 ${width} ${height}`}
                  preserveAspectRatio="xMidYMid meet"
                >
                  {layout.banner ? (
                    <rect x={layout.banner.x} y={layout.banner.y} width={layout.banner.w} height={layout.banner.h} fill="none" stroke="#e0b56a" strokeDasharray="10 6" />
                  ) : null}
                  {layout.left ? (
                    <rect x={layout.left.x} y={layout.left.y} width={layout.left.w} height={layout.left.h} fill="none" stroke="#f0d7a2" />
                  ) : null}
                  {layout.right ? (
                    <rect x={layout.right.x} y={layout.right.y} width={layout.right.w} height={layout.right.h} fill="none" stroke="#f0d7a2" />
                  ) : null}
                  {layout.title ? (
                    <rect x={layout.title.x} y={layout.title.y} width={layout.title.w} height={layout.title.h} fill="none" stroke="#ffffff" />
                  ) : null}
                  {layout.bottom ? (
                    <rect x={layout.bottom.x} y={layout.bottom.y} width={layout.bottom.w} height={layout.bottom.h} fill="none" stroke="#8fceab" />
                  ) : null}
                </svg>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="grid h-full min-h-64 place-items-center text-center text-sm text-muted-foreground">
            {item?.error ? item.error : "选择一张图片后，这里会按当前模板即时合成。改标题、横条和字体都会更新这张预览。"}
          </div>
        )}
      </div>
      <div className="space-y-2 border-t border-border px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
        {previewError ? <p className="text-destructive">{previewError}</p> : null}
        {aspectWarning ? <p className="text-amber-100/90">{aspectWarning}</p> : null}
        {fontNote ? <p>{fontNote}</p> : null}
        {layout?.warnings.length ? <p>{layout.warnings.join(" · ")}</p> : null}
        <p>
          横条 y={template.banner.top} 高 {template.banner.height} · 标题右缘 {template.title.right}px、顶 {template.title.top}px · 底标高 {template.bottom.height}px，
          下沿距底 {template.bottom.bottom}px，像素行 {markerTop}–{markerBottom}
        </p>
        {item?.kind === "gif" && item.frameCount > 0 ? (
          <div className="flex flex-wrap items-center gap-2 text-foreground">
            <Button type="button" size="xs" variant="secondary" onClick={() => onPlaying(!playing)}>
              {playing ? <Pause /> : <Play />}
              {playing ? "暂停" : "播放"}
            </Button>
            <span>
              第 {Math.min(frameIndex + 1, item.frameCount)}/{item.frameCount} 帧 · {loopLabel(item.loop)} ·{" "}
              {item.delays.map((delay) => `${delay}ms`).join(" / ")}
            </span>
            <input
              aria-label="帧"
              type="range"
              min={0}
              max={Math.max(0, item.frameCount - 1)}
              value={Math.min(frameIndex, Math.max(0, item.frameCount - 1))}
              onChange={(event) => onFrame(Number(event.target.value))}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
