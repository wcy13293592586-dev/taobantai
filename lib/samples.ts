import { GIFEncoder, applyPalette, quantize } from "gifenc/dist/gifenc.esm.js";

function canvasFile(
  canvas: HTMLCanvasElement,
  name: string,
  type: string,
  quality?: number,
): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error("无法生成示例"));
        else resolve(new File([blob], name, { type: blob.type || type }));
      },
      type,
      quality,
    );
  });
}

function drawScene(ctx: CanvasRenderingContext2D, width: number, height: number, tick: number) {
  const backdrop = ctx.createRadialGradient(
    width * 0.5,
    height * 0.4,
    20,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72,
  );
  backdrop.addColorStop(0, "#4a3428");
  backdrop.addColorStop(0.45, "#241812");
  backdrop.addColorStop(1, "#100d0b");
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, width, height);
  for (let index = 0; index < 16; index += 1) {
    const x = (Math.sin(index * 2.2) * 0.38 + 0.5) * width;
    const y = (Math.cos(index * 1.3) * 0.42 + 0.48) * height;
    ctx.fillStyle = `rgba(255, 206, 140, ${0.035 + (index % 4) * 0.02})`;
    ctx.beginPath();
    ctx.arc(x, y, 12 + (index % 5) * 14, 0, Math.PI * 2);
    ctx.fill();
  }
  const cx = width * 0.5;
  const cy = height * 0.5;
  const radius = Math.min(width, height) * 0.3;
  ctx.strokeStyle = "#d7b56a";
  ctx.lineWidth = Math.max(4, radius * 0.07);
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(215, 181, 106, 0.45)";
  ctx.lineWidth = Math.max(2, radius * 0.02);
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#17382c";
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2f7a4d";
  ctx.beginPath();
  ctx.moveTo(cx, cy - radius * 0.5);
  ctx.lineTo(cx + radius * 0.36, cy + radius * 0.22);
  ctx.lineTo(cx - radius * 0.36, cy + radius * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#1f5a38";
  ctx.fillRect(cx - radius * 0.05, cy + radius * 0.2, radius * 0.1, radius * 0.16);
  for (let index = 0; index < 8; index += 1) {
    const angle = tick + (index / 8) * Math.PI * 2;
    ctx.fillStyle = index % 2 === 0 ? "#f4e2b0" : "#fffaf0";
    ctx.beginPath();
    ctx.arc(
      cx + Math.cos(angle) * radius * 0.42,
      cy + Math.sin(angle) * radius * 0.26,
      Math.max(2, radius * 0.035),
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
}

function drawMedallion(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, 160, 160);
  ctx.strokeStyle = "#e4c27a";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(80, 80, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#8d6230";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(80, 80, 38, 0, Math.PI * 2);
  ctx.stroke();
}

function drawOrnament(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, 360, 96);
  for (let index = 0; index < 3; index += 1) {
    const cx = 60 + index * 120;
    ctx.fillStyle = index === 1 ? "#f0d7a2" : "#d7b56a";
    ctx.beginPath();
    ctx.moveTo(cx, 18);
    ctx.lineTo(cx + 28, 48);
    ctx.lineTo(cx, 78);
    ctx.lineTo(cx - 28, 48);
    ctx.closePath();
    ctx.fill();
  }
}

function drawDiamond(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, 48, 48);
  ctx.fillStyle = "#e7c98a";
  ctx.beginPath();
  ctx.moveTo(24, 2);
  ctx.lineTo(46, 24);
  ctx.lineTo(24, 46);
  ctx.lineTo(2, 24);
  ctx.closePath();
  ctx.fill();
}

export async function makeDemoImages(): Promise<File[]> {
  const portrait = document.createElement("canvas");
  portrait.width = 1170;
  portrait.height = 1560;
  drawScene(portrait.getContext("2d")!, 1170, 1560, 0.4);
  const wide = document.createElement("canvas");
  wide.width = 1800;
  wide.height = 1000;
  drawScene(wide.getContext("2d")!, 1800, 1000, 1.2);
  const gif = GIFEncoder();
  const frameSize = { width: 320, height: 426 };
  const delays = [100, 200, 150, 300];
  for (let index = 0; index < delays.length; index += 1) {
    const frame = document.createElement("canvas");
    frame.width = frameSize.width;
    frame.height = frameSize.height;
    drawScene(frame.getContext("2d")!, frameSize.width, frameSize.height, index * 0.7);
    const image = frame.getContext("2d")!.getImageData(0, 0, frameSize.width, frameSize.height);
    const palette = quantize(image.data, 64, { format: "rgb444" });
    gif.writeFrame(applyPalette(image.data, palette, "rgb444"), frameSize.width, frameSize.height, {
      palette,
      delay: delays[index],
      repeat: 0,
      dispose: 1,
    });
  }
  gif.finish();
  const bytes = gif.bytes();
  const gifBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const portraitFile = await canvasFile(portrait, "01_正面静物.png", "image/png");
  const wideFile = await canvasFile(wide, "02_宽幅场景.jpg", "image/jpeg", 0.92);
  const gifFile = new File([gifBuffer], "03_序列动图.gif", { type: "image/gif" });
  return [portraitFile, wideFile, gifFile];
}

export async function makeDemoOverlays(): Promise<{ left: File; right: File; bottom: File }> {
  const left = document.createElement("canvas");
  left.width = 160;
  left.height = 160;
  drawMedallion(left.getContext("2d")!);
  const right = document.createElement("canvas");
  right.width = 360;
  right.height = 96;
  drawOrnament(right.getContext("2d")!);
  const bottom = document.createElement("canvas");
  bottom.width = 48;
  bottom.height = 48;
  drawDiamond(bottom.getContext("2d")!);
  return {
    left: await canvasFile(left, "示例-左侧圆环.png", "image/png"),
    right: await canvasFile(right, "示例-右侧纹样.png", "image/png"),
    bottom: await canvasFile(bottom, "示例-底部菱形.png", "image/png"),
  };
}
