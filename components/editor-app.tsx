"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, RotateCcw, Save } from "lucide-react";
import { ImageList } from "@/components/image-list";
import { PreviewStage } from "@/components/preview-stage";
import { TemplatePanel } from "@/components/template-panel";
import type { AssetSlot, DecodedFrames, UserAsset } from "@/components/editor-types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { paintComposition, type PaintLayout } from "@/lib/compose";
import { asSurface, bytesToBlob, canvasToBlob, createDomCanvas, downloadBlob } from "@/lib/download";
import { detectKind, extensionForKind, outputFileName, parseFileName } from "@/lib/filename";
import { ensureFonts, installCustomFont, loadFontCoverage, missingGlyphs } from "@/lib/fonts";
import { compositeGif, createGifWriter, decodeGif } from "@/lib/gif";
import { displayTitle, familyName, mimeForKind, resolvePaint, type OverlaySet } from "@/lib/resolve";
import { makeDemoImages, makeDemoOverlays } from "@/lib/samples";
import { clearTemplate, idbClear, idbDelete, idbGet, idbSet, loadTemplate, saveTemplate } from "@/lib/storage";
import { assertStaticSourceAllowed, downsampleSurface, StaticLimitError, storedFrameSize } from "@/lib/static-image";
import {
  DEFAULT_TEMPLATE,
  emptyOverrides,
  LIMITS,
  scaleTemplate,
  uid,
  type BatchItem,
  type ImageOverrides,
  type TemplateSettings,
} from "@/lib/types";
import { readJpegSize, readPngSize } from "@/lib/verify";
import { buildZip } from "@/lib/zip";
import { cn } from "@/lib/utils";

async function thumbnailUrl(source: CanvasImageSource, width: number, height: number): Promise<string> {
  const thumbWidth = 96;
  const thumbHeight = Math.max(1, Math.round(thumbWidth * (height / Math.max(1, width))));
  const canvas = createDomCanvas(thumbWidth, thumbHeight);
  const context = canvas.getContext("2d");
  if (!context) return "";
  context.drawImage(source, 0, 0, thumbWidth, thumbHeight);
  const blob = await canvasToBlob(canvas, "image/jpeg", 0.82);
  return URL.createObjectURL(blob);
}

type Assets = Record<AssetSlot, UserAsset | null>;

const EMPTY_ASSETS: Assets = { left: null, right: null, bottom: null, plate: null };

function overlaysOf(assets: Assets): OverlaySet {
  const map = (asset: UserAsset | null) =>
    asset ? { source: asset.source, width: asset.width, height: asset.height } : null;
  return { left: map(assets.left), right: map(assets.right), bottom: map(assets.bottom), plate: map(assets.plate) };
}

function releaseDecoded(decoded?: DecodedFrames) {
  if (!decoded) return;
  for (const frame of decoded.frames) {
    const closable = frame.source as { close?: () => void };
    closable.close?.();
  }
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "出现未知错误";
}

export default function EditorApp() {
  const [items, setItems] = useState<BatchItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [template, setTemplate] = useState<TemplateSettings>(DEFAULT_TEMPLATE);
  const [assets, setAssets] = useState<Assets>(EMPTY_ASSETS);
  const [fontName, setFontName] = useState("");
  const [customReady, setCustomReady] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [bootError, setBootError] = useState("");
  const [notice, setNotice] = useState("");
  const [importing, setImporting] = useState("");
  const [guides, setGuides] = useState(true);
  const [zoom, setZoom] = useState<"fit" | "pixel">("fit");
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [layout, setLayout] = useState<PaintLayout | null>(null);
  const [fontNote, setFontNote] = useState("");
  const [previewError, setPreviewError] = useState("");
  const [pane, setPane] = useState<"files" | "preview" | "template">("files");
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<{ label: string; value: number } | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [scaleHint, setScaleHint] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [extractOpen, setExtractOpen] = useState(false);

  const itemsRef = useRef(items);
  const templateRef = useRef(template);
  const assetsRef = useRef(assets);
  const customReadyRef = useRef(customReady);
  itemsRef.current = items;
  templateRef.current = template;
  assetsRef.current = assets;
  customReadyRef.current = customReady;
  const framesRef = useRef(new Map<string, DecodedFrames>());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const baselineRef = useRef({ width: DEFAULT_TEMPLATE.output.width, height: DEFAULT_TEMPLATE.output.height });
  const baselineReady = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const selected = items.find((item) => item.id === selectedId) ?? null;

  useEffect(() => {
    let cancel = false;
    const urls: string[] = [];
    (async () => {
      try {
        await ensureFonts([{ family: "Noto Serif SC", weight: 700, text: "汉字标题" }]);
        if (cancel) return;
        const saved = loadTemplate();
        if (saved) setTemplate(saved);
        for (const slot of ["left", "right", "bottom", "plate"] as const) {
          const stored = await idbGet(slot);
          if (!stored || cancel) continue;
          const bitmap = await createImageBitmap(stored.blob);
          const url = URL.createObjectURL(stored.blob);
          urls.push(url);
          setAssets((current) => ({
            ...current,
            [slot]: { fileName: stored.fileName, width: bitmap.width, height: bitmap.height, source: bitmap, url },
          }));
        }
        const font = await idbGet("font");
        if (font && !cancel) {
          await installCustomFont(await font.blob.arrayBuffer());
          setFontName(font.fileName);
          setCustomReady(true);
        }
        if (!cancel) setFontsReady(true);
      } catch (error) {
        if (!cancel) setBootError(errorText(error));
      } finally {
        if (!cancel) setHydrated(true);
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      saveTemplate(template);
      setSavedAt(Date.now());
    }, 400);
    return () => window.clearTimeout(timer);
  }, [template, hydrated]);

  useEffect(() => {
    if (!hydrated || baselineReady.current) return;
    baselineReady.current = true;
    baselineRef.current = { width: template.output.width, height: template.output.height };
  }, [hydrated, template.output.width, template.output.height]);

  useEffect(() => {
    if (selectedId && items.some((item) => item.id === selectedId)) return;
    setSelectedId(items.find((item) => item.status !== "error")?.id ?? items[0]?.id ?? null);
  }, [items, selectedId]);

  useEffect(() => {
    setFrameIndex(0);
    const item = itemsRef.current.find((entry) => entry.id === selectedId);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPlaying(!reduce && !!item && item.kind === "gif" && item.frameCount > 1);
  }, [selectedId]);

  useEffect(() => {
    if (!playing || !selected || selected.kind !== "gif" || selected.frameCount < 2) return;
    const delay = Math.max(20, selected.delays[frameIndex] ?? 100);
    const timer = window.setTimeout(() => {
      setFrameIndex((index) => (index + 1) % selected.frameCount);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [playing, frameIndex, selected]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !selected || !fontsReady || selected.status === "error") return;
    const decoded = framesRef.current.get(selected.id);
    if (!decoded?.frames.length) return;
    let cancel = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const currentTemplate = templateRef.current;
          const fontId = selected.overrides.fontId === "inherit" ? currentTemplate.title.fontId : selected.overrides.fontId;
          const family = familyName(fontId, customReadyRef.current);
          const weight = selected.overrides.fontWeight ?? currentTemplate.title.fontWeight;
          await ensureFonts([{ family, weight, text: displayTitle(currentTemplate, selected.title) || "汉" }]);
          if (cancel) return;
          const frame = decoded.frames[Math.min(frameIndex, decoded.frames.length - 1)];
          canvas.width = currentTemplate.output.width;
          canvas.height = currentTemplate.output.height;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("无法创建预览画布");
          const request = resolvePaint(currentTemplate, selected, frame, overlaysOf(assetsRef.current), customReadyRef.current);
          const nextLayout = paintComposition(context, request, (width, height) => asSurface(createDomCanvas(width, height)));
          if (cancel) return;
          setLayout(nextLayout);
          setPreviewError("");
          const coverage = await loadFontCoverage().catch(() => null);
          if (!coverage || cancel) {
            setFontNote("");
            return;
          }
          const chosen = fontId === "noto-sans" ? coverage.sans : coverage.serif;
          const missing = fontId === "custom" ? [] : missingGlyphs(displayTitle(currentTemplate, selected.title), chosen);
          const missingBoth = missing.filter(
            (char) => missingGlyphs(char, coverage.serif).length > 0 && missingGlyphs(char, coverage.sans).length > 0,
          );
          if (fontId === "custom") {
            const outside = missingGlyphs(displayTitle(currentTemplate, selected.title), coverage.serif).filter((char) =>
              missingGlyphs(char, coverage.sans).length > 0,
            );
            setFontNote(
              outside.length
                ? `自定义字体缺字时改用思源字体。这些字两套内置字体都没有，会依赖系统字体：${outside.join(" ")}`
                : "自定义字体如果缺少某个汉字，会改用思源宋体补上。",
            );
          } else if (missingBoth.length) {
            setFontNote(`这些字符不在内置思源字体中，将依赖系统字体：${missingBoth.join(" ")}`);
          } else if (missing.length) {
            setFontNote(`所选字体缺少「${missing.join("")}」，已改用另一套思源字体补字。`);
          } else {
            setFontNote("");
          }
        } catch (error) {
          if (!cancel) setPreviewError(errorText(error));
        }
      })();
    }, 70);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, [selected, template, assets, frameIndex, fontsReady, customReady]);

  const addFiles = useCallback(async (list: FileList | File[]) => {
    const files = Array.from(list);
    if (!files.length) return;
    const room = LIMITS.maxItems - itemsRef.current.length;
    if (room <= 0) {
      setNotice(`一次最多处理 ${LIMITS.maxItems} 张。`);
      return;
    }
    const accepted = files.slice(0, room);
    if (accepted.length < files.length) setNotice(`超出 ${LIMITS.maxItems} 张上限，多出的文件没有加入。`);
    const created: BatchItem[] = [];
    for (let index = 0; index < accepted.length; index += 1) {
      const file = accepted[index];
      setImporting(`正在读取 ${index + 1}/${accepted.length} · ${file.name}`);
      const parsed = parseFileName(file.name);
      const id = uid();
      const base: BatchItem = {
        id,
        fileName: file.name,
        kind: "jpeg",
        number: parsed.number || String(itemsRef.current.length + created.length + 1).padStart(2, "0"),
        title: parsed.title,
        overrides: emptyOverrides(),
        status: "ready",
        width: 0,
        height: 0,
        frameCount: 1,
        delays: [],
        loop: null,
        thumbUrl: "",
      };
      try {
        if (file.size > LIMITS.maxFileBytes) {
          throw new Error(`文件超过 ${Math.round(LIMITS.maxFileBytes / 1024 / 1024)}MB`);
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const kind = detectKind(bytes);
        if (!kind) throw new Error("只支持 JPG、PNG 和 GIF");
        base.kind = kind;
        if (kind === "gif") {
          base.thumbUrl = URL.createObjectURL(file);
          const decoded = decodeGif(bytes);
          if (decoded.frames.length > LIMITS.maxGifFrames) {
            throw new Error(`动图有 ${decoded.frames.length} 帧，超过 ${LIMITS.maxGifFrames} 帧上限`);
          }
          const composited = compositeGif(decoded, (width, height) => asSurface(createDomCanvas(width, height)));
          framesRef.current.set(id, {
            frames: composited.map((frame) => ({
              source: frame.canvas as unknown as CanvasImageSource,
              width: decoded.width,
              height: decoded.height,
            })),
            delays: composited.map((frame) => frame.delayMs),
            loop: decoded.loop,
          });
          base.width = decoded.width;
          base.height = decoded.height;
          base.frameCount = composited.length;
          base.delays = composited.map((frame) => frame.delayMs);
          base.loop = decoded.loop;
        } else {
          try {
            const header = kind === "png" ? readPngSize(bytes) : readJpegSize(bytes);
            assertStaticSourceAllowed(header.width, header.height);
          } catch (error) {
            if (error instanceof StaticLimitError) throw error;
          }
          const bitmap = await createImageBitmap(file);
          try {
            assertStaticSourceAllowed(bitmap.width, bitmap.height);
            const output = templateRef.current.output;
            const target = storedFrameSize(bitmap.width, bitmap.height, output.width, output.height);
            const reduced = downsampleSurface(bitmap, bitmap.width, bitmap.height, target.width, target.height, (width, height) =>
              asSurface(createDomCanvas(width, height)),
            );
            base.thumbUrl = await thumbnailUrl(reduced as unknown as CanvasImageSource, target.width, target.height);
            framesRef.current.set(id, {
              frames: [{ source: reduced as unknown as CanvasImageSource, width: target.width, height: target.height }],
              delays: [],
              loop: null,
            });
            base.width = bitmap.width;
            base.height = bitmap.height;
          } finally {
            bitmap.close();
          }
        }
      } catch (error) {
        base.status = "error";
        base.error = errorText(error);
      }
      created.push(base);
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    }
    setItems((current) => [...current, ...created]);
    const firstOk = created.find((item) => item.status !== "error");
    if (firstOk) {
      setSelectedId(firstOk.id);
      if (window.innerWidth < 1024) setPane("preview");
    }
    setImporting("");
  }, []);

  useEffect(() => {
    const onDragOver = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    };
    const onDrop = (event: DragEvent) => {
      if (!event.dataTransfer?.files.length) return;
      event.preventDefault();
      void addFiles(event.dataTransfer.files);
    };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [addFiles]);

  function patchItem(id: string, patch: Partial<BatchItem>) {
    setItems((current) =>
      current.map((item) => {
        if (item.id !== id) return item;
        const status = item.status === "done" || item.status === "cancelled" ? "ready" : item.status;
        return { ...item, ...patch, status, verifyMessage: undefined };
      }),
    );
  }

  function removeItem(id: string) {
    const item = itemsRef.current.find((entry) => entry.id === id);
    if (item?.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
    releaseDecoded(framesRef.current.get(id));
    framesRef.current.delete(id);
    setItems((current) => current.filter((entry) => entry.id !== id));
  }

  function moveItem(id: string, direction: -1 | 1) {
    setItems((current) => {
      const index = current.findIndex((item) => item.id === id);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(nextIndex, 0, item);
      return next;
    });
  }

  function reorder(fromId: string, toId: string) {
    if (!fromId || fromId === toId) return;
    setItems((current) => {
      const from = current.findIndex((item) => item.id === fromId);
      const to = current.findIndex((item) => item.id === toId);
      if (from < 0 || to < 0) return current;
      const next = [...current];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  }

  async function setSlot(slot: AssetSlot, file: File) {
    const bitmap = await createImageBitmap(file);
    const url = URL.createObjectURL(file);
    setAssets((current) => {
      const previous = current[slot];
      if (previous) URL.revokeObjectURL(previous.url);
      return { ...current, [slot]: { fileName: file.name, width: bitmap.width, height: bitmap.height, source: bitmap, url } };
    });
    setTemplate((current) => {
      if (slot === "plate") return { ...current, plate: { ...current.plate, enabled: true } };
      return { ...current, [slot]: { ...current[slot], enabled: true } };
    });
    try {
      await idbSet(slot, { blob: file, fileName: file.name });
    } catch (error) {
      setNotice(`素材已用于本次预览，但没能写入浏览器存储：${errorText(error)}`);
    }
  }

  async function clearSlot(slot: AssetSlot) {
    setAssets((current) => {
      const previous = current[slot];
      if (previous) URL.revokeObjectURL(previous.url);
      return { ...current, [slot]: null };
    });
    setTemplate((current) => {
      if (slot === "plate") return { ...current, plate: { ...current.plate, enabled: false } };
      return { ...current, [slot]: { ...current[slot], enabled: false } };
    });
    await idbDelete(slot).catch(() => undefined);
  }

  async function setFont(file: File) {
    try {
      const buffer = await file.arrayBuffer();
      await installCustomFont(buffer);
      setFontName(file.name);
      setCustomReady(true);
      setTemplate((current) => ({ ...current, title: { ...current.title, fontId: "custom" } }));
      await idbSet("font", { blob: new Blob([buffer]), fileName: file.name });
    } catch (error) {
      setNotice(`字体无法使用：${errorText(error)}`);
    }
  }

  async function clearFont() {
    setCustomReady(false);
    setFontName("");
    setTemplate((current) => ({
      ...current,
      title: { ...current.title, fontId: current.title.fontId === "custom" ? "noto-serif" : current.title.fontId },
    }));
    await idbDelete("font").catch(() => undefined);
  }

  async function renderItem(item: BatchItem, signal: AbortSignal, index: number, total: number, used: Set<string>) {
    const decoded = framesRef.current.get(item.id);
    if (!decoded?.frames.length) throw new Error(item.error || "没有可渲染的图像");
    const currentTemplate = templateRef.current;
    const fontId = item.overrides.fontId === "inherit" ? currentTemplate.title.fontId : item.overrides.fontId;
    const family = familyName(fontId, customReadyRef.current);
    const weight = item.overrides.fontWeight ?? currentTemplate.title.fontWeight;
    await ensureFonts([{ family, weight, text: displayTitle(currentTemplate, item.title) || "汉" }]);
    const canvas = createDomCanvas(currentTemplate.output.width, currentTemplate.output.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("无法创建导出画布");
    const name = outputFileName(item.number, item.title, extensionForKind(item.kind), index, used);
    if (item.kind === "gif") {
      const writer = createGifWriter(decoded.loop);
      for (let frameIndex = 0; frameIndex < decoded.frames.length; frameIndex += 1) {
        if (signal.aborted) throw new DOMException("已取消", "AbortError");
        setProgress({
          label: `正在处理 ${index + 1}/${total} · ${item.fileName} · 第 ${frameIndex + 1}/${decoded.frames.length} 帧`,
          value: ((index + frameIndex / decoded.frames.length) / total) * 100,
        });
        const request = resolvePaint(
          currentTemplate,
          item,
          decoded.frames[frameIndex],
          overlaysOf(assetsRef.current),
          customReadyRef.current,
        );
        paintComposition(context, request, (width, height) => asSurface(createDomCanvas(width, height)));
        writer.addFrame(
          context.getImageData(0, 0, canvas.width, canvas.height).data,
          canvas.width,
          canvas.height,
          decoded.delays[frameIndex] ?? 100,
          currentTemplate.output.gifDither,
        );
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }
      const bytes = writer.finish();
      const check = decodeGif(bytes);
      if (check.frames.length !== decoded.frames.length) {
        throw new Error(`导出后是 ${check.frames.length} 帧，原图是 ${decoded.frames.length} 帧`);
      }
      if (check.loop !== decoded.loop) throw new Error("动图循环次数没有保持住");
      const expected = decoded.delays.map((delay) => Math.round(delay / 10) * 10);
      const actual = check.frames.map((frame) => frame.delayMs);
      const delayOk = actual.every((delay, frame) => delay === expected[frame]);
      const loopText = decoded.loop === null ? "播放一次" : decoded.loop === 0 ? "无限循环" : `循环 ${decoded.loop} 次`;
      const message = delayOk
        ? `已核对 ${check.frames.length} 帧 · ${actual.join("/")}ms · ${loopText}`
        : `已核对 ${check.frames.length} 帧，延迟按 10ms 舍入为 ${actual.join("/")}ms · ${loopText}`;
      return { name, data: bytes, message, mime: "image/gif" };
    }
    if (signal.aborted) throw new DOMException("已取消", "AbortError");
    setProgress({ label: `正在处理 ${index + 1}/${total} · ${item.fileName}`, value: (index / total) * 100 });
    const request = resolvePaint(currentTemplate, item, decoded.frames[0], overlaysOf(assetsRef.current), customReadyRef.current);
    paintComposition(context, request, (width, height) => asSurface(createDomCanvas(width, height)));
    const mime = mimeForKind(item.kind);
    const blob = await canvasToBlob(canvas, mime, item.kind === "jpeg" ? currentTemplate.output.jpegQuality : undefined);
    const data = new Uint8Array(await blob.arrayBuffer());
    const size = item.kind === "png" ? readPngSize(data) : readJpegSize(data);
    if (size.width !== currentTemplate.output.width || size.height !== currentTemplate.output.height) {
      throw new Error(`导出尺寸是 ${size.width}×${size.height}`);
    }
    return { name, data, message: `已核对 ${size.width}×${size.height}`, mime };
  }

  async function exportItems(queue: BatchItem[]) {
    if (!fontsReady) {
      setNotice(bootError || "字体还没准备好，先等思源字体加载完成。");
      return;
    }
    if (!queue.length) {
      setNotice("没有可导出的图片。");
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setExporting(true);
    setNotice("");
    const used = new Set<string>();
    const finished: { name: string; data: Uint8Array }[] = [];
    let failed = 0;
    let cancelled = false;
    for (let index = 0; index < queue.length; index += 1) {
      const item = queue[index];
      setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, status: "rendering", error: undefined } : entry)));
      try {
        const result = await renderItem(item, controller.signal, index, queue.length, used);
        finished.push(result);
        setItems((current) =>
          current.map((entry) =>
            entry.id === item.id ? { ...entry, status: "done", verifyMessage: result.message, error: undefined } : entry,
          ),
        );
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          cancelled = true;
          setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, status: "cancelled", error: "已取消" } : entry)));
          break;
        }
        failed += 1;
        setItems((current) =>
          current.map((entry) => (entry.id === item.id ? { ...entry, status: "error", error: errorText(error) } : entry)),
        );
      }
    }
    setProgress(null);
    setExporting(false);
    abortRef.current = null;
    return { finished, failed, cancelled };
  }

  async function exportCurrent() {
    if (!selected || selected.status === "error") {
      setNotice("请选择一张可以导出的图片。");
      return;
    }
    const result = await exportItems([selected]);
    if (!result?.finished.length) return;
    const file = result.finished[0];
    downloadBlob(bytesToBlob(file.data, selected.kind === "png" ? "image/png" : selected.kind === "gif" ? "image/gif" : "image/jpeg"), file.name);
  }

  async function exportAll() {
    const queue = itemsRef.current.filter((item) => item.status !== "error" && framesRef.current.has(item.id));
    const result = await exportItems(queue);
    if (!result) return;
    if (result.finished.length) {
      const zip = await buildZip(result.finished.map((file) => ({ name: file.name, data: file.data })));
      const stamp = new Date();
      const pad = (value: number) => String(value).padStart(2, "0");
      const name = `套版导出_${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}_${pad(stamp.getHours())}${pad(stamp.getMinutes())}.zip`;
      downloadBlob(bytesToBlob(zip, "application/zip"), name);
    }
    const summary = [
      result.finished.length ? `已打包 ${result.finished.length} 张` : "没有成功的成图",
      result.failed ? `${result.failed} 张失败` : "",
      result.cancelled ? "导出已取消" : "",
    ].filter(Boolean);
    setNotice(summary.join("，"));
  }

  async function resetAll() {
    clearTemplate();
    await idbClear().catch(() => undefined);
    setAssets((current) => {
      for (const asset of Object.values(current)) if (asset) URL.revokeObjectURL(asset.url);
      return EMPTY_ASSETS;
    });
    setTemplate(DEFAULT_TEMPLATE);
    setCustomReady(false);
    setFontName("");
    baselineRef.current = { width: DEFAULT_TEMPLATE.output.width, height: DEFAULT_TEMPLATE.output.height };
    setScaleHint(false);
    setResetOpen(false);
    setNotice("模板已恢复默认，保存在浏览器里的素材已清除。");
  }

  const savedLabel = savedAt
    ? `已存于本机 ${new Date(savedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`
    : "模板会自动存在这台浏览器";

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background text-foreground">
      <header className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <div className="mr-auto min-w-0">
          <div className="font-heading text-xl leading-none">套版台</div>
          <p className="mt-1 text-[11px] text-muted-foreground">本地批量套版 · 图片不上传 · {fontsReady ? "思源字体已就绪" : "正在加载思源字体"} · {savedLabel}</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => { saveTemplate(template); setSavedAt(Date.now()); setNotice("模板已写入这台浏览器。"); }}>
          <Save /> 保存模板
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setResetOpen(true)}>
          <RotateCcw /> 重置
        </Button>
        <Button type="button" data-testid="export-current" disabled={exporting || !fontsReady} onClick={() => void exportCurrent()}>
          <Download /> 下载当前
        </Button>
        <Button type="button" variant="secondary" data-testid="export-zip" disabled={exporting || !fontsReady} onClick={() => void exportAll()}>
          <Download /> 打包全部
        </Button>
        {exporting ? (
          <Button type="button" variant="destructive" size="sm" onClick={() => abortRef.current?.abort()}>
            取消
          </Button>
        ) : null}
      </header>
      {bootError ? <p className="bg-destructive/15 px-3 py-2 text-sm text-destructive">{bootError}</p> : null}
      {notice ? <p className="bg-primary/10 px-3 py-2 text-sm">{notice}</p> : null}
      {progress ? (
        <div className="space-y-1 border-b border-border px-3 py-2">
          <Progress value={progress.value}>
            <span className="text-xs text-muted-foreground">{progress.label}</span>
          </Progress>
        </div>
      ) : null}
      <div className="border-b border-border px-3 py-2 lg:hidden">
        <Tabs value={pane} onValueChange={(value) => setPane(value as typeof pane)}>
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="files">图片</TabsTrigger>
            <TabsTrigger value="preview">预览</TabsTrigger>
            <TabsTrigger value="template">模板</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <main className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[320px_minmax(0,1fr)_380px]">
        <section className={cn("h-full min-h-0 overflow-hidden border-border lg:border-r", pane !== "files" && "max-lg:hidden")}>
          <ImageList
            items={items}
            selectedId={selectedId}
            importing={importing}
            unifiedCopyActive={Boolean(template.title.unifiedEnabled && template.title.unifiedText.trim())}
            onSelect={(id) => {
              setSelectedId(id);
              if (window.innerWidth < 1024) setPane("preview");
            }}
            onPatch={patchItem}
            onRemove={removeItem}
            onMove={moveItem}
            onReorder={reorder}
            onAddFiles={(files) => void addFiles(files)}
            onDemoImages={() => void makeDemoImages().then((files) => addFiles(files)).catch((error) => setNotice(errorText(error)))}
            onDemoOverlays={() =>
              void makeDemoOverlays()
                .then(async (files) => {
                  await setSlot("left", files.left);
                  await setSlot("right", files.right);
                  await setSlot("bottom", files.bottom);
                  setTemplate((current) => ({
                    ...current,
                    left: { ...current.left, enabled: true, height: 72, margin: 36, offsetY: 0 },
                    right: { ...current.right, enabled: true, height: 46, margin: 36, offsetY: 0 },
                    bottom: { ...current.bottom, enabled: true, height: 24, bottom: 60, offsetX: 0 },
                  }));
                  setNotice("已放入几何示例素材。它们不是任何品牌标识，可以随时换成你自己的透明 PNG。");
                })
                .catch((error) => setNotice(errorText(error)))
            }
            onRenumber={() =>
              setItems((current) =>
                current.map((item, index) => ({
                  ...item,
                  number: String(index + 1).padStart(2, "0"),
                  verifyMessage: undefined,
                  status: item.status === "done" || item.status === "cancelled" ? "ready" : item.status,
                })),
              )
            }
            onReextract={() => setExtractOpen(true)}
            onClear={() => {
              for (const item of itemsRef.current) {
                if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
                releaseDecoded(framesRef.current.get(item.id));
              }
              framesRef.current.clear();
              setItems([]);
            }}
          />
        </section>
        <section className={cn("h-full min-h-0 overflow-hidden", pane !== "preview" && "max-lg:hidden")}>
          <PreviewStage
            canvasRef={canvasRef}
            item={selected}
            template={template}
            layout={layout}
            guides={guides}
            zoom={zoom}
            frameIndex={frameIndex}
            playing={playing}
            fontNote={fontNote}
            previewError={previewError}
            onGuides={setGuides}
            onZoom={setZoom}
            onFrame={(index) => {
              setPlaying(false);
              setFrameIndex(index);
            }}
            onPlaying={setPlaying}
          />
        </section>
        <section className={cn("h-full min-h-0 overflow-hidden border-border lg:border-l", pane !== "template" && "max-lg:hidden")}>
          <TemplatePanel
            template={template}
            assets={assets}
            fontName={fontName}
            customReady={customReady}
            selected={selected}
            scaleHint={scaleHint}
            onTemplate={setTemplate}
            onOutputSize={(width, height) => {
              const nextWidth = Math.max(32, Math.min(4096, Math.round(width)));
              const nextHeight = Math.max(32, Math.min(4096, Math.round(height)));
              setTemplate((current) => ({ ...current, output: { ...current.output, width: nextWidth, height: nextHeight } }));
              setScaleHint(nextWidth !== baselineRef.current.width || nextHeight !== baselineRef.current.height);
            }}
            onApplyScale={() => {
              const sx = template.output.width / baselineRef.current.width;
              const sy = template.output.height / baselineRef.current.height;
              setTemplate((current) => scaleTemplate(current, sx, sy));
              baselineRef.current = { width: template.output.width, height: template.output.height };
              setScaleHint(false);
            }}
            onAsset={(slot, file) => void setSlot(slot, file)}
            onClearAsset={(slot) => void clearSlot(slot)}
            onFont={(file) => void setFont(file)}
            onClearFont={() => void clearFont()}
            onOverride={(patch: Partial<ImageOverrides>) => {
              if (!selected) return;
              patchItem(selected.id, { overrides: { ...selected.overrides, ...patch } });
            }}
            onClearOverride={() => {
              if (selected) patchItem(selected.id, { overrides: emptyOverrides() });
            }}
          />
        </section>
      </main>
      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>重置模板</DialogTitle>
            <DialogDescription>
              恢复 1170×1560 的默认横条、标题和底标，并删除保存在这台浏览器里的横条素材和自定义字体。已加入的产品图仍留在本次会话中，原始文件不会被修改。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setResetOpen(false)}>取消</Button>
            <Button type="button" onClick={() => void resetAll()}>重置</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={extractOpen} onOpenChange={setExtractOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>从文件名重新提取</DialogTitle>
            <DialogDescription>
              用每张图的原始文件名覆盖现在的编号和标题，并去掉前置序号和 .jpg / .png / .gif。你改过的文字会被换掉。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setExtractOpen(false)}>取消</Button>
            <Button
              type="button"
              onClick={() => {
                setItems((current) =>
                  current.map((item) => {
                    const parsed = parseFileName(item.fileName);
                    return {
                      ...item,
                      number: parsed.number || item.number,
                      title: parsed.title,
                      verifyMessage: undefined,
                      status: item.status === "done" || item.status === "cancelled" ? "ready" : item.status,
                    };
                  }),
                );
                setExtractOpen(false);
              }}
            >
              提取
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
