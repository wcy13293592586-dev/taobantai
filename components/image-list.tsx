"use client";

import { ChevronDown, ChevronUp, GripVertical, Trash2, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { extensionForKind, outputFileName } from "@/lib/filename";
import type { BatchItem, ItemStatus } from "@/lib/types";

const STATUS_TEXT: Record<ItemStatus, string> = {
  ready: "就绪",
  rendering: "处理中",
  done: "已导出",
  error: "失败",
  cancelled: "已取消",
};

function statusVariant(status: ItemStatus): "outline" | "secondary" | "destructive" | "default" {
  if (status === "error") return "destructive";
  if (status === "done") return "default";
  if (status === "rendering") return "secondary";
  return "outline";
}

export function ImageList({
  items,
  selectedId,
  importing,
  onSelect,
  onPatch,
  onRemove,
  onMove,
  onReorder,
  onAddFiles,
  onDemoImages,
  onDemoOverlays,
  onRenumber,
  onReextract,
  onClear,
  unifiedCopyActive = false,
}: {
  items: BatchItem[];
  selectedId: string | null;
  importing: string;
  onSelect: (id: string) => void;
  onPatch: (id: string, patch: Partial<BatchItem>) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onReorder: (fromId: string, toId: string) => void;
  onAddFiles: (files: FileList | File[]) => void;
  onDemoImages: () => void;
  onDemoOverlays: () => void;
  onRenumber: () => void;
  onReextract: () => void;
  onClear: () => void;
  unifiedCopyActive?: boolean;
}) {
  const used = new Set<string>();
  const names = items.map((item, index) =>
    outputFileName(item.number, item.title, extensionForKind(item.kind), index, used),
  );
  const duplicates = new Set(
    items
      .map((item) => item.number.trim())
      .filter((number, index, all) => number && all.indexOf(number) !== index),
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 border-b border-border p-3">
        <label
          className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-3 py-5 text-center transition hover:bg-primary/10"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            if (event.dataTransfer.files.length) onAddFiles(event.dataTransfer.files);
          }}
        >
          <Upload className="size-5 text-primary" />
          <span className="text-sm">拖入 JPG、PNG、GIF，或点击选择</span>
          <span className="text-[11px] leading-relaxed text-muted-foreground">
            保留原始文件名。先逐张缩小再套版，不会同时展开全部原图。JPG、PNG 和 GIF 不限制原图边长或像素数，导入后按 1170×1560 导出。GIF 原图仍限最多 30 帧。
          </span>
          <input
            data-testid="file-input"
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/gif,.jpg,.jpeg,.png,.gif"
            multiple
            onChange={(event) => {
              if (event.target.files?.length) onAddFiles(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" data-testid="load-demo" onClick={onDemoImages}>
            载入示例图片
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onDemoOverlays}>
            放入示例素材
          </Button>
        </div>
        {importing ? <p className="text-xs text-primary">{importing}</p> : null}
        {duplicates.size > 0 ? (
          <p className="text-xs text-amber-200/90">
            编号 {Array.from(duplicates).join("、")} 有重复。压缩包里会自动加后缀，避免互相覆盖。
          </p>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11px] text-muted-foreground">
        <span>{items.length} 张 · 导出按此顺序</span>
        <div className="flex gap-1">
          <Button type="button" variant="ghost" size="xs" onClick={onRenumber} disabled={!items.length}>
            重编号
          </Button>
          <Button type="button" variant="ghost" size="xs" onClick={onReextract} disabled={!items.length}>
            提取标题
          </Button>
          <Button type="button" variant="ghost" size="xs" onClick={onClear} disabled={!items.length}>
            清空
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {items.length === 0 ? (
          <p className="rounded-lg border border-border bg-card/40 px-3 py-6 text-center text-sm text-muted-foreground">
            还没有图片。文件名里的前置数字会变成编号，扩展名不会进入标题。
          </p>
        ) : (
          <ul className="space-y-2">
            {items.map((item, index) => {
              const selected = item.id === selectedId;
              return (
                <li
                  key={item.id}
                  draggable
                  onClick={() => onSelect(item.id)}
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", item.id);
                    event.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    const fromId = event.dataTransfer.getData("text/plain");
                    if (fromId) onReorder(fromId, item.id);
                  }}
                  className={`rounded-xl border p-2 ${selected ? "border-primary/70 bg-primary/10" : "border-border bg-card/50"}`}
                >
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="mt-1 text-muted-foreground"
                      aria-label="拖动排序"
                      onClick={() => onSelect(item.id)}
                    >
                      <GripVertical className="size-4" />
                    </button>
                    <button type="button" className="shrink-0" onClick={() => onSelect(item.id)}>
                      {item.thumbUrl ? (
                        // GIF thumbs keep their animation so the source is recognizable.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.thumbUrl}
                          alt=""
                          className="h-16 w-12 rounded-md object-cover"
                        />
                      ) : (
                        <span className="grid h-16 w-12 place-items-center rounded-md bg-muted text-[10px] text-muted-foreground">
                          无图
                        </span>
                      )}
                    </button>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <Input
                          aria-label={`${item.fileName} 的编号`}
                          value={item.number}
                          onFocus={() => onSelect(item.id)}
                          onChange={(event) => onPatch(item.id, { number: event.target.value })}
                          className="h-7 w-16 px-2"
                        />
                        <Input
                          aria-label={`${item.fileName} 的标题`}
                          data-testid={selected ? "title-input" : undefined}
                          value={item.title}
                          onFocus={() => onSelect(item.id)}
                          onChange={(event) => onPatch(item.id, { title: event.target.value })}
                          className="h-7 min-w-0 flex-1 px-2"
                        />
                      </div>
                      {unifiedCopyActive ? (
                        <p className="text-[11px] text-muted-foreground">当前使用统一文案，成图会显示统一文字；这里仍可改本图标题，用于导出文件名。</p>
                      ) : null}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={statusVariant(item.status)}>{STATUS_TEXT[item.status]}</Badge>
                        <span className="truncate text-[11px] text-muted-foreground">{item.fileName}</span>
                      </div>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {item.width > 0 ? `${item.width}×${item.height}` : "未读尺寸"}
                        {item.kind === "gif" ? ` · ${item.frameCount} 帧` : ""}
                        {" · "}
                        {names[index]}
                      </p>
                      {item.error ? <p className="text-[11px] text-destructive">{item.error}</p> : null}
                      {item.verifyMessage ? (
                        <p className="text-[11px] text-emerald-200/90">{item.verifyMessage}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-col">
                      <Button type="button" variant="ghost" size="icon-xs" aria-label="上移" onClick={() => onMove(item.id, -1)}>
                        <ChevronUp />
                      </Button>
                      <Button type="button" variant="ghost" size="icon-xs" aria-label="下移" onClick={() => onMove(item.id, 1)}>
                        <ChevronDown />
                      </Button>
                      <Button type="button" variant="ghost" size="icon-xs" aria-label="移除" onClick={() => onRemove(item.id)}>
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
