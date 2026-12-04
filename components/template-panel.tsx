"use client";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { ColorField, Field, NumberField, ToggleRow } from "@/components/fields";
import { Input } from "@/components/ui/input";
import type { UserAsset } from "@/components/editor-types";
import {
  emptyOverrides,
  type Anchor,
  type BatchItem,
  type FitMode,
  type FontId,
  type ImageOverrides,
  type PlateFit,
  type TemplateSettings,
} from "@/lib/types";

function withPatch(template: TemplateSettings, key: keyof TemplateSettings, value: object): TemplateSettings {
  const current = template[key];
  const base = typeof current === "object" && current ? current : {};
  return { ...template, [key]: { ...base, ...value } } as TemplateSettings;
}

const ANCHORS: { value: Anchor; label: string }[] = [
  { value: "center", label: "居中" },
  { value: "top", label: "靠上" },
  { value: "bottom", label: "靠下" },
  { value: "left", label: "靠左" },
  { value: "right", label: "靠右" },
];

function Choice({
  label,
  value,
  onChange,
  options,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  const text = options.find((option) => option.value === value)?.label ?? "请选择";
  const select = (
    <Select value={value} onValueChange={(next) => next && onChange(String(next))}>
      <SelectTrigger className="w-full">
        <SelectValue>{() => text}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  return label ? <Field label={label}>{select}</Field> : select;
}

function Section({
  title,
  children,
  open = false,
}: {
  title: string;
  children: React.ReactNode;
  open?: boolean;
}) {
  return (
    <details open={open} className="border-b border-border">
      <summary className="cursor-pointer list-none px-3 py-2.5 text-sm font-medium">{title}</summary>
      <div className="space-y-3 px-3 pb-4">{children}</div>
    </details>
  );
}

function AssetSlot({
  asset,
  onFile,
  onClear,
}: {
  asset: UserAsset | null;
  onFile: (file: File) => void;
  onClear: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {asset ? (
          <div className="relative h-10 w-24 shrink-0 overflow-hidden rounded bg-[repeating-conic-gradient(#3a332c_0_25%,#241f1a_0_50%)] bg-[length:12px_12px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={asset.url} alt="" className="absolute inset-0 h-full w-full object-contain" />
          </div>
        ) : (
          <div className="grid h-10 w-16 shrink-0 place-items-center rounded border border-dashed text-[10px] text-muted-foreground">空</div>
        )}
        <div className="min-w-0 flex-1 text-[11px] text-muted-foreground">
          <div className="truncate">{asset ? asset.fileName : "未上传"}</div>
          {asset ? <div>{asset.width}×{asset.height} · 透明 PNG 会保留</div> : <div>建议透明 PNG</div>}
        </div>
      </div>
      <div className="flex gap-2">
        <label className="file-trigger inline-flex">
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onFile(file);
              event.target.value = "";
            }}
          />
          <span className="inline-flex h-7 cursor-pointer items-center rounded-md border border-border px-2 text-xs">上传</span>
        </label>
        <Button type="button" variant="ghost" size="xs" onClick={onClear} disabled={!asset}>
          移除
        </Button>
      </div>
    </div>
  );
}

export function TemplatePanel({
  template,
  assets,
  fontName,
  customReady,
  selected,
  scaleHint,
  onTemplate,
  onOutputSize,
  onApplyScale,
  onAsset,
  onClearAsset,
  onFont,
  onClearFont,
  onOverride,
  onClearOverride,
}: {
  template: TemplateSettings;
  assets: { left: UserAsset | null; right: UserAsset | null; bottom: UserAsset | null; plate: UserAsset | null };
  fontName: string;
  customReady: boolean;
  selected: BatchItem | null;
  scaleHint: boolean;
  onTemplate: (template: TemplateSettings) => void;
  onOutputSize: (width: number, height: number) => void;
  onApplyScale: () => void;
  onAsset: (slot: "left" | "right" | "bottom" | "plate", file: File) => void;
  onClearAsset: (slot: "left" | "right" | "bottom" | "plate") => void;
  onFont: (file: File) => void;
  onClearFont: () => void;
  onOverride: (patch: Partial<ImageOverrides>) => void;
  onClearOverride: () => void;
}) {
  const patch = (key: keyof TemplateSettings, value: object) => {
    onTemplate(withPatch(template, key, value));
  };
  const overrides = selected?.overrides ?? emptyOverrides();

  return (
    <div className="h-full min-h-0 overflow-y-auto">
      <div className="space-y-3 border-b border-border p-3">
        <div className="text-sm font-medium">当前图片</div>
        {selected ? (
          <>
            <p className="text-[11px] text-muted-foreground">
              {selected.number || "无编号"} · {selected.title || "未命名"}。下面的覆盖只影响这一张，其余图片继续用全局模板。
            </p>
            <Choice
              label="本图标题"
              value={overrides.titleMode}
              onChange={(value) => onOverride({ titleMode: value as ImageOverrides["titleMode"] })}
              options={[
                { value: "inherit", label: "跟随全局" },
                { value: "on", label: "显示" },
                { value: "off", label: "隐藏" },
              ]}
            />
            <div className="grid grid-cols-2 gap-2">
              <Choice
                label="适配"
                value={overrides.fit}
                onChange={(value) => onOverride({ fit: value as ImageOverrides["fit"] })}
                options={[
                  { value: "inherit", label: "跟随全局" },
                  { value: "cover", label: "裁切铺满" },
                  { value: "contain", label: "完整适配" },
                ]}
              />
              <Choice
                label="对齐"
                value={overrides.anchor}
                onChange={(value) => onOverride({ anchor: value as ImageOverrides["anchor"] })}
                options={[{ value: "inherit", label: "跟随全局" }, ...ANCHORS]}
              />
            </div>
            <NullableNumber label="本图字号" value={overrides.fontSize} onChange={(fontSize) => onOverride({ fontSize })} />
            <Button type="button" variant="outline" size="sm" onClick={onClearOverride}>清除本图覆盖</Button>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">先在图片列表里选中一张，才能做单图修正。</p>
        )}
      </div>

      <Section title="输出与适配" open>
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="宽" value={template.output.width} min={32} max={4096} onChange={(width) => onOutputSize(width, template.output.height)} />
          <NumberField label="高" value={template.output.height} min={32} max={4096} onChange={(height) => onOutputSize(template.output.width, height)} />
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => onOutputSize(1170, 1560)}>1170×1560</Button>
          {scaleHint ? (
            <Button type="button" variant="outline" size="sm" onClick={onApplyScale}>按比例调整坐标</Button>
          ) : null}
        </div>
        <Choice
          label="适配方式"
          value={template.output.fit}
          onChange={(value) => patch("output", { fit: value as FitMode })}
          options={[
            { value: "cover", label: "裁切铺满" },
            { value: "contain", label: "完整适配，留边" },
          ]}
        />
        <Choice
          label="对齐"
          value={template.output.anchor}
          onChange={(value) => patch("output", { anchor: value as Anchor })}
          options={ANCHORS}
        />
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          横图裁切时可左右对齐，竖图可上下对齐。留边时，多出来的方向会靠向所选一侧。两种方式都保持原比例。
        </p>
        <ColorField label="留边颜色" value={template.output.letterbox} onChange={(letterbox) => patch("output", { letterbox })} />
        <ToggleRow
          label="PNG 留边透明"
          hint="只对 PNG 生效。JPG 与 GIF 会铺上留边颜色。"
          checked={template.output.letterboxTransparent}
          onCheckedChange={(letterboxTransparent) => patch("output", { letterboxTransparent })}
        />
        <Field label={`JPEG 质量 ${Math.round(template.output.jpegQuality * 100)}`}>
          <Slider
            min={80}
            max={100}
            step={1}
            value={[Math.round(template.output.jpegQuality * 100)]}
            onValueChange={(value) => {
              const next = Array.isArray(value) ? value[0] : value;
              patch("output", { jpegQuality: next / 100 });
            }}
          />
        </Field>
        <ToggleRow
          label="动图抖动"
          hint="减轻色带。GIF 仍是 256 色，照片会有轻微色阶。"
          checked={template.output.gifDither}
          onCheckedChange={(gifDither) => patch("output", { gifDither })}
        />
      </Section>

      <Section title="顶部横条" open>
        <ToggleRow label="启用横条" checked={template.banner.enabled} onCheckedChange={(enabled) => patch("banner", { enabled })} />
        <Choice
          label="底色方式"
          value={template.banner.fill === "gradient" ? "gradient" : "solid"}
          onChange={(value) => patch("banner", { fill: value === "gradient" ? "gradient" : "solid" })}
          options={[
            { value: "solid", label: "横条底色" },
            { value: "gradient", label: "渐变底色" },
          ]}
        />
        <ColorField label="颜色" value={template.banner.color} onChange={(color) => patch("banner", { color })} />
        <p className="text-[11px] text-muted-foreground">
          全宽横条，距顶 0，高 100，已写死，不能修改。左右图仍在这 100 像素高的区域内垂直居中。横条可以关掉。
        </p>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          渐变说明：先选一种颜色。渐变条与横条同样全宽、高 100、从画面最顶端开始。最上面（第 0 行）为该颜色、透明度 100%，到横条最底部（第 100 行）透明度降为 0%，只做上下直线渐变。横条底色则是同一颜色的不透明铺满。
        </p>
      </Section>

      <Section title="横条左侧图" open>
        <ToggleRow label="显示左侧图" checked={template.left.enabled} onCheckedChange={(enabled) => patch("left", { enabled })} />
        <AssetSlot asset={assets.left} onFile={(file) => onAsset("left", file)} onClear={() => onClearAsset("left")} />
        <div className="grid grid-cols-3 gap-2">
          <NumberField label="高度" value={template.left.height} min={1} max={800} onChange={(height) => patch("left", { height })} />
          <NumberField label="左边距" value={template.left.margin} min={-500} max={2000} onChange={(margin) => patch("left", { margin })} />
          <NumberField label="垂直偏移" value={template.left.offsetY} min={-500} max={500} onChange={(offsetY) => patch("left", { offsetY })} />
        </div>
      </Section>

      <Section title="横条右侧图" open>
        <ToggleRow label="显示右侧图" checked={template.right.enabled} onCheckedChange={(enabled) => patch("right", { enabled })} />
        <AssetSlot asset={assets.right} onFile={(file) => onAsset("right", file)} onClear={() => onClearAsset("right")} />
        <div className="grid grid-cols-3 gap-2">
          <NumberField label="高度" value={template.right.height} min={1} max={800} onChange={(height) => patch("right", { height })} />
          <NumberField label="右边距" value={template.right.margin} min={-500} max={2000} onChange={(margin) => patch("right", { margin })} />
          <NumberField label="垂直偏移" value={template.right.offsetY} min={-500} max={500} onChange={(offsetY) => patch("right", { offsetY })} />
        </div>
      </Section>

      <Section title="整条底图">
        <ToggleRow label="使用上传的整条图" hint="盖在底色上，左右图仍可叠加。" checked={template.plate.enabled} onCheckedChange={(enabled) => patch("plate", { enabled })} />
        <AssetSlot asset={assets.plate} onFile={(file) => onAsset("plate", file)} onClear={() => onClearAsset("plate")} />
        <Choice
          label="放入方式"
          value={template.plate.fit}
          onChange={(value) => patch("plate", { fit: value as PlateFit })}
          options={[
            { value: "width", label: "按横条宽度等比" },
            { value: "contain", label: "在横条内完整显示" },
            { value: "cover", label: "铺满横条并裁切" },
          ]}
        />
      </Section>

      <Section title="标题" open>
        <ToggleRow label="全局显示标题" checked={template.title.enabled} onCheckedChange={(enabled) => patch("title", { enabled })} />
        <ToggleRow
          label="使用统一文案"
          hint="打开后，所有显示标题的图片都用下面这段文字。"
          checked={Boolean(template.title.unifiedEnabled)}
          onCheckedChange={(unifiedEnabled) => patch("title", { unifiedEnabled })}
        />
        <Field label="统一文案" hint="用于横条右下角（实际画在横条下方靠右）的标题文字">
          <Input
            value={template.title.unifiedText ?? ""}
            spellCheck={false}
            placeholder="例如：2026 联名奖牌"
            onChange={(event) => patch("title", { unifiedText: event.target.value })}
          />
        </Field>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          打开「使用统一文案」并填写内容后，预览和导出都会用这段统一文字，不再用各图文件名或单独标题。关掉，或文案留空时，仍用每张图自己的标题。全局或单图仍可隐藏标题。
        </p>
        <Choice
          label="字体"
          value={template.title.fontId}
          onChange={(value) => patch("title", { fontId: value as FontId })}
          options={[
            { value: "noto-serif", label: "思源宋体 / Noto Serif SC" },
            { value: "noto-sans", label: "思源黑体 / Noto Sans SC" },
            { value: "custom", label: "自定义字体" },
          ]}
        />
        <div className="space-y-2 rounded-lg border border-border p-2">
          <div className="text-[11px] text-muted-foreground">{fontName ? `已载入 ${fontName}` : "可上传 ttf、otf、woff 或 woff2。缺字会改用思源宋体。"}</div>
          <div className="flex gap-2">
            <label className="file-trigger inline-flex">
              <input
                type="file"
                accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) onFont(file);
                  event.target.value = "";
                }}
              />
              <span className="inline-flex h-7 cursor-pointer items-center rounded-md border border-border px-2 text-xs">上传字体</span>
            </label>
            <Button type="button" variant="ghost" size="xs" disabled={!customReady} onClick={onClearFont}>移除字体</Button>
          </div>
          {template.title.fontId === "custom" && !customReady ? (
            <p className="text-[11px] text-amber-100/90">还没有自定义字体，标题暂时用思源宋体绘制。</p>
          ) : null}
        </div>
        <Choice
          label="字重"
          value={String(template.title.fontWeight)}
          onChange={(value) => patch("title", { fontWeight: Number(value) })}
          options={[
            { value: "400", label: "400 常规" },
            { value: "500", label: "500 中等" },
            { value: "700", label: "700 粗体" },
            { value: "900", label: "900 特粗" },
          ]}
        />
        <NumberField label="字号" value={template.title.fontSize} min={8} max={240} onChange={(fontSize) => patch("title", { fontSize })} />
        <div className="grid grid-cols-2 gap-2">
          <ColorField label="字色" value={template.title.color} onChange={(color) => patch("title", { color })} />
          <ColorField label="描边色" value={template.title.strokeColor} onChange={(strokeColor) => patch("title", { strokeColor })} />
        </div>
        <NumberField
          label="描边宽度"
          hint="外轮廓大约像素"
          value={template.title.strokeWidth}
          min={0}
          max={24}
          step={0.5}
          onChange={(strokeWidth) => patch("title", { strokeWidth })}
        />
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          标题画在横条下方、靠近画面右上，不是整张图的右下角。右缘 1140、顶边 120 已写死，不能修改。默认思源宋体粗体 36px 白色、3px 描边。扩展名不会写进标题。
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => patch("title", { strokeColor: template.banner.color })}
        >
          描边改成横条颜色
        </Button>
      </Section>

      <Section title="底部标记" open>
        <ToggleRow label="显示底部标记" checked={template.bottom.enabled} onCheckedChange={(enabled) => patch("bottom", { enabled })} />
        <AssetSlot asset={assets.bottom} onFile={(file) => onAsset("bottom", file)} onClear={() => onClearAsset("bottom")} />
        <div className="grid grid-cols-3 gap-2">
          <NumberField label="高度" value={template.bottom.height} min={1} max={800} onChange={(height) => patch("bottom", { height })} />
          <NumberField label="距底" value={template.bottom.bottom} min={0} max={2000} onChange={(bottom) => patch("bottom", { bottom })} />
          <NumberField label="水平偏移" value={template.bottom.offsetX} min={-2000} max={2000} onChange={(offsetX) => patch("bottom", { offsetX })} />
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          高度和距底都按最终成图像素计算。默认高 24、距底 60，水平居中，因此在 1170×1560 上占据第 1476 到 1499 行。比例保持不变。
        </p>
      </Section>
    </div>
  );
}

function NullableNumber({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <Field label={label} hint="空 = 跟随全局">
      <input
        className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring"
        type="number"
        value={value ?? ""}
        placeholder="跟随全局"
        onChange={(event) => {
          const raw = event.target.value;
          onChange(raw === "" ? null : Number(raw));
        }}
      />
    </Field>
  );
}
