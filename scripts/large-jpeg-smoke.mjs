import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 960 });
page.on("pageerror", (error) => console.error("pageerror", String(error)));

try {
  await page.goto("http://127.0.0.1:43123", { waitUntil: "networkidle0", timeout: 60000 });
  await page.waitForFunction(() => document.body.innerText.includes("思源字体已就绪"), { timeout: 40000 });
  const made = await page.evaluate(async () => {
    const width = 6336;
    const height = 8448;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) return { ok: false, reason: "无法创建大画布" };
    context.fillStyle = "#1a3a8a";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#e10600";
    const mark = 900;
    context.fillRect((width - mark) / 2, (height - mark) / 2, mark, mark);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.7));
    if (!blob) return { ok: false, reason: "无法编码 JPEG" };
    const file = new File([blob], "01_大幅原图.jpg", { type: "image/jpeg" });
    const input = document.querySelector('[data-testid="file-input"]');
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return { ok: true, bytes: blob.size };
  });
  if (!made.ok) throw new Error(made.reason || "生成大图失败");
  await page.waitForFunction(
    () => document.body.innerText.includes("6336×8448") && !document.body.innerText.includes("失败"),
    { timeout: 90000 },
  );
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="preview-canvas"]');
    if (!canvas || canvas.width !== 1170 || canvas.height !== 1560) return false;
    const pixel = canvas.getContext("2d").getImageData(585, 780, 1, 1).data;
    return pixel[0] > 180 && pixel[1] < 80;
  }, { timeout: 30000 });
  await page.screenshot({ path: "/opt/cursor/artifacts/large-jpeg-smoke.png" });
  console.log(JSON.stringify({ ok: true, jpegBytes: made.bytes }));
} catch (error) {
  await page.screenshot({ path: "/opt/cursor/artifacts/large-jpeg-smoke-failed.png" }).catch(() => undefined);
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
