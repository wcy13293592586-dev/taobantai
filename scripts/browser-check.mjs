import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import puppeteer from "puppeteer-core";
import JSZip from "jszip";
import { parseGIF, decompressFrames } from "gifuct-js";

const downloadDir = "/tmp/taoban-dl";
const shotDir = "/opt/cursor/artifacts";
await rm(downloadDir, { recursive: true, force: true });
await mkdir(downloadDir, { recursive: true });
await mkdir(shotDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 960, deviceScaleFactor: 1 });
const client = await page.createCDPSession();
await client.send("Page.setDownloadBehavior", {
  behavior: "allow",
  downloadPath: downloadDir,
});

const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitForText(text, timeout = 30000) {
  await page.waitForFunction(
    (expected) => document.body.innerText.includes(expected),
    { timeout },
    text,
  );
}

try {
  await page.goto("http://127.0.0.1:43123", { waitUntil: "networkidle0", timeout: 60000 });
  await waitForText("思源字体已就绪", 40000);
  await page.click('[data-testid="load-demo"]');
  await waitForText("正面静物");
  await waitForText("序列动图");
  const overlayButton = await page.evaluateHandle(() => {
    const button = [...document.querySelectorAll("button")].find((node) => node.textContent?.includes("放入示例素材"));
    if (!button) throw new Error("找不到示例素材按钮");
    return button;
  });
  await overlayButton.asElement().click();
  await waitForText("已放入几何示例素材");
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="preview-canvas"]');
    if (!canvas || canvas.width !== 1170) return false;
    const ctx = canvas.getContext("2d");
    const banner = ctx.getImageData(8, 8, 1, 1).data;
    const marker = ctx.getImageData(573, 1476, 24, 24).data;
    let gold = 0;
    for (let i = 0; i < marker.length; i += 4) {
      if (marker[i] > 180 && marker[i + 1] > 140 && marker[i + 2] < 190 && marker[i + 3] > 180) gold += 1;
    }
    return banner[0] > 60 && banner[0] < 110 && gold > 20;
  }, { timeout: 20000 });

  const before = await page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="preview-canvas"]');
    const ctx = canvas.getContext("2d");
    const title = ctx.getImageData(900, 120, 270, 90).data;
    let white = 0;
    for (let i = 0; i < title.length; i += 4) {
      if (title[i] > 220 && title[i + 1] > 220 && title[i + 2] > 220) white += 1;
    }
    const marker = ctx.getImageData(573, 1476, 24, 24).data;
    let gold = 0;
    for (let i = 0; i < marker.length; i += 4) {
      if (marker[i] > 180 && marker[i + 1] > 140 && marker[i + 2] < 180 && marker[i + 3] > 200) gold += 1;
    }
    const side = ctx.getImageData(20, 30, 90, 80).data;
    let bright = 0;
    for (let i = 0; i < side.length; i += 4) {
      if (side[i] > 170 && side[i + 1] > 120) bright += 1;
    }
    return {
      width: canvas.width,
      height: canvas.height,
      white,
      gold,
      bright,
      banner: Array.from(ctx.getImageData(8, 8, 1, 1).data),
    };
  });
  assert(before.width === 1170 && before.height === 1560, `预览尺寸 ${before.width}x${before.height}`);
  assert(before.white > 40, `标题白色像素过少 ${before.white}`);
  assert(before.gold > 20, `底标金色像素过少 ${before.gold}`);
  assert(before.bright > 20, `左侧素材像素过少 ${before.bright}`);
  await page.screenshot({ path: path.join(shotDir, "preview-composed.png"), fullPage: false });

  await page.click('[aria-label="全局显示标题"]');
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="preview-canvas"]');
    const ctx = canvas.getContext("2d");
    const title = ctx.getImageData(900, 120, 270, 90).data;
    let white = 0;
    for (let i = 0; i < title.length; i += 4) {
      if (title[i] > 220 && title[i + 1] > 220 && title[i + 2] > 220) white += 1;
    }
    return white < 8;
  }, { timeout: 10000 });
  await page.screenshot({ path: path.join(shotDir, "preview-title-off.png") });
  await page.click('[aria-label="全局显示标题"]');
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="preview-canvas"]');
    const data = canvas.getContext("2d").getImageData(900, 120, 270, 90).data;
    let white = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 220 && data[i + 1] > 220 && data[i + 2] > 220) white += 1;
    }
    return white > 40;
  }, { timeout: 10000 });

  const titleInput = await page.$('[data-testid="title-input"]');
  await titleInput.click();
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
  await page.keyboard.type("未亮灯状态");
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="preview-canvas"]');
    const data = canvas.getContext("2d").getImageData(700, 120, 470, 90).data;
    let white = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 220 && data[i + 1] > 220 && data[i + 2] > 220) white += 1;
    }
    return white > 80;
  }, { timeout: 10000 });

  const gifRow = await page.evaluateHandle(() => {
    const item = [...document.querySelectorAll("li")].find((node) => node.innerText.includes("序列动图"));
    if (!item) throw new Error("找不到动图");
    return item;
  });
  await gifRow.asElement().click();
  await waitForText("无限循环");
  await page.screenshot({ path: path.join(shotDir, "preview-gif.png") });

  await page.click('[data-testid="export-current"]');
  await waitForText("已核对 4 帧", 30000);
  const gifPath = await waitForDownload(".gif");
  const gifBytes = new Uint8Array(await readFile(gifPath));
  const parsed = parseGIF(gifBytes.buffer.slice(gifBytes.byteOffset, gifBytes.byteOffset + gifBytes.byteLength));
  const frames = decompressFrames(parsed, false);
  assert(parsed.lsd.width === 1170 && parsed.lsd.height === 1560, "GIF 输出尺寸不对");
  assert(frames.length === 4, `GIF 帧数 ${frames.length}`);
  const delays = frames.map((frame) => frame.delay);
  assert(JSON.stringify(delays) === JSON.stringify([100, 200, 150, 300]), `GIF 延迟 ${delays}`);
  const apps = parsed.frames.filter((frame) => frame.application);
  assert(apps.length === 1, "GIF 缺少循环信息");

  await page.click('[data-testid="export-zip"]');
  await waitForText("已打包", 40000);
  const zipPath = await waitForDownload(".zip");
  const zip = await JSZip.loadAsync(await readFile(zipPath));
  const names = Object.keys(zip.files).sort();
  assert(names.includes("01_未亮灯状态.png"), `压缩包文件名 ${names}`);
  assert(names.includes("02_宽幅场景.jpg"), `压缩包文件名 ${names}`);
  assert(names.includes("03_序列动图.gif"), `压缩包文件名 ${names}`);

  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  await page.screenshot({ path: path.join(shotDir, "mobile-preview.png") });
  console.log(JSON.stringify({ ok: true, before, gif: gifPath, zip: names, consoleErrors: errors }, null, 2));
} catch (error) {
  await page.screenshot({ path: path.join(shotDir, "browser-check-failed.png") }).catch(() => undefined);
  console.error(error);
  console.error("page errors", errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}

async function waitForDownload(extension) {
  const started = Date.now();
  while (Date.now() - started < 40000) {
    const files = await readdir(downloadDir);
    const ready = files.find((file) => file.endsWith(extension) && !file.endsWith(".crdownload"));
    if (ready) return path.join(downloadDir, ready);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`没有等到 ${extension} 下载`);
}
