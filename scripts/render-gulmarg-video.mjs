import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const DIST = path.resolve("dist");
const OUT_DIR = path.resolve("out");
const FRAMES_DIR = path.join(OUT_DIR, "frames");
const WAV_PATH = path.join(OUT_DIR, "audio.wav");
const MP4_PATH = path.join(OUT_DIR, "gulmarg-raw-gameplay.mp4");

const durationSec = Number(process.env.DURATION_SEC || 15);
const warmupSec = Number(process.env.WARMUP_SEC || 8);
const resolution = process.env.RESOLUTION || "1080p";
const fps = Number(process.env.FPS || 30);
const msaa = Number(process.env.MSAA || 4);
const width = resolution === "720p" ? 1280 : 1920;
const height = resolution === "720p" ? 720 : 1080;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = (req.url || "/").split("?")[0];
      const rel = reqUrl === "/" ? "index.html" : reqUrl.replace(/^\/+/, "");
      const filePath = path.join(DIST, rel);
      if (!filePath.startsWith(DIST) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/minus-34.html?capture=1` });
    });
  });
}

function loadPlaywright() {
  const candidates = ["/tmp/pw/node_modules/playwright", "playwright"];
  const req = createRequire(import.meta.url);
  for (const id of candidates) {
    try {
      return req(id);
    } catch {}
  }
  throw new Error("Playwright not found. Install it in /tmp/pw first.");
}

async function main() {
  if (!fs.existsSync(path.join(DIST, "minus-34.html"))) {
    throw new Error("dist/minus-34.html missing — run npm run build first.");
  }
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(FRAMES_DIR, { recursive: true });

  const { chromium } = loadPlaywright();
  const { server, url } = await startServer();
  console.log(`[server] ${url}`);

  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--ignore-gpu-blocklist",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
      ],
    });

    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
    });
    await context.addInitScript(() => {
      try {
        localStorage.setItem("kashmir.road", "gulmarg");
      } catch {}
    });

    const page = await context.newPage();
    page.on("pageerror", (err) => console.error("[pageerror]", err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") console.error("[console.error]", msg.text());
    });

    console.log(`[load] Opening Gulmarg at ${width}x${height} (${fps} fps, MSAA ${msaa})...`);
    await page.goto(url, { waitUntil: "networkidle", timeout: 120_000 });
    await page.waitForFunction(() => Boolean(window.__gulmargCapture?.ready), { timeout: 120_000 });
    // Let TextureLoader finish uploading compressed Gulmarg JPEG textures into WebGL
    await page.waitForTimeout(3000);

    console.log(`[prepare] Simulating ${warmupSec}s warmup + ${durationSec}s clip + 48kHz stereo audio...`);
    const info = await page.evaluate(
      (opts) => window.__gulmargCapture.prepare(opts),
      { durationSec, warmupSec, width, height, fps, msaa }
    );
    console.log("[prepare]", JSON.stringify(info));
    if (!info.canvasW || !info.canvasH) {
      throw new Error("Canvas failed to initialize.");
    }

    // Stream 48 kHz stereo PCM WAV out of browser in 512 KB chunks
    const wavChunks = [];
    const chunkSize = 512 * 1024;
    for (let off = 0; off < info.wavSize; off += chunkSize) {
      const b64 = await page.evaluate(
        ([o, l]) => window.__gulmargCapture.audioChunkBase64(o, l),
        [off, chunkSize]
      );
      wavChunks.push(Buffer.from(b64, "base64"));
    }
    fs.writeFileSync(WAV_PATH, Buffer.concat(wavChunks));
    console.log(`[audio] Wrote ${WAV_PATH} (${(fs.statSync(WAV_PATH).size / 1e6).toFixed(2)} MB)`);

    // Render frame by frame on deterministic virtual clock
    const t0 = Date.now();
    for (let i = 0; i < info.frames; i++) {
      const dataUrl = await page.evaluate((idx) => window.__gulmargCapture.renderFrame(idx), i);
      const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
      const framePath = path.join(FRAMES_DIR, `frame_${String(i).padStart(5, "0")}.jpg`);
      fs.writeFileSync(framePath, Buffer.from(b64, "base64"));

      if (i === 0 || (i + 1) % 15 === 0 || i + 1 === info.frames) {
        const elapsed = (Date.now() - t0) / 1000;
        const perFrame = elapsed / (i + 1);
        const eta = perFrame * (info.frames - i - 1);
        const pct = ((i + 1) * 100 / info.frames).toFixed(1);
        console.log(
          `[render] ${i + 1}/${info.frames} (${pct}%) · ${perFrame.toFixed(2)}s/frame · ETA ${Math.round(eta)}s`
        );
      }
    }

    const done = await page.evaluate(() => window.__gulmargCapture.finish());
    console.log("[finish]", JSON.stringify(done));
  } finally {
    if (browser) await browser.close();
    server.close();
  }

  console.log("[ffmpeg] Encoding final H.264 + AAC MP4...");
  const ff = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-framerate", String(fps),
      "-i", path.join(FRAMES_DIR, "frame_%05d.jpg"),
      "-i", WAV_PATH,
      "-c:v", "libx264",
      "-preset", "slow",
      "-crf", "17",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "192k",
      "-shortest",
      "-movflags", "+faststart",
      MP4_PATH,
    ],
    { stdio: "inherit" }
  );
  if (ff.status !== 0) throw new Error(`ffmpeg exited with code ${ff.status}`);

  fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
  const sizeMb = (fs.statSync(MP4_PATH).size / 1e6).toFixed(2);
  console.log(`[done] ${MP4_PATH} (${sizeMb} MB)`);

  spawnSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration,size:stream=codec_name,width,height,r_frame_rate", "-of", "default=noprint_wrappers=1", MP4_PATH],
    { stdio: "inherit" }
  );
}

main().catch((err) => {
  console.error("[ERROR]", err);
  process.exit(1);
});
