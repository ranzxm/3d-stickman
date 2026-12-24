// Resume-able chunked MP4 renderer + audio mux (v3.0: browser reuse, code-hash safe chunks, auto temp cleanup).
// Usage:
//   bun scripts/render.mjs out/final.mp4 [scale=1|0.5|4/3] [chunkFrames=1800] [--clean]
//   env: FILM_COMP, FILM_CONCURRENCY (default 2), FILM_CRF (default 16), FILM_MAXFRAMES, TEMP_DIR
import { bundle } from "@remotion/bundler";
import { openBrowser, renderMedia, selectComposition } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const rawArgs = process.argv.slice(2);
const cleanFlag = rawArgs.includes("--clean");
const posArgs = rawArgs.filter((a) => !a.startsWith("--"));
const [out = "out/final.mp4", scaleArg = "1", chunkArg = "1800"] = posArgs;

const scale = scaleArg === "4/3" || scaleArg.startsWith("1.33") ? 4 / 3 : Number(scaleArg);
const chunk = Math.max(60, Number(chunkArg));
const id = process.env.FILM_COMP || "Film";
const concurrency = Math.max(1, Number(process.env.FILM_CONCURRENCY || 2));
const crf = Number(process.env.FILM_CRF || 16);
const gl = process.platform === "linux" ? "egl" : "angle";

const tmp = process.env.TEMP_DIR || (fs.existsSync("D:/") ? "D:/remotion-tmp" : path.join(os.tmpdir(), "remotion-tmp"));
fs.mkdirSync(tmp, { recursive: true });
process.env.TEMP = process.env.TMP = tmp;

const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts"), publicDir: path.resolve("public") });
// Short hash of bundle.js so revised code never accidentally reuses stale chunks from an older edit!
const bundleJs = path.join(serveUrl, "bundle.js");
const buildHash = fs.existsSync(bundleJs)
  ? crypto.createHash("sha1").update(fs.readFileSync(bundleJs)).digest("hex").slice(0, 7)
  : "dev";

const browser = await openBrowser("chrome", { chromiumOptions: { gl } });
const dir = path.join(path.dirname(out), "_chunks");
if (cleanFlag && fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });

try {
  const composition = await selectComposition({ serveUrl, id, puppeteerInstance: browser, chromiumOptions: { gl } });
  const total = Math.min(composition.durationInFrames, Number(process.env.FILM_MAXFRAMES || Infinity));
  console.log(`${id}: ${composition.width}x${composition.height}, ${total} frame, skala ${scale.toFixed(4)}, potongan ${chunk}, hash ${buildHash}`);

  const parts = [];
  for (let a = 0, k = 0; a < total; a += chunk, k++) {
    const b = Math.min(total, a + chunk) - 1;
    const p = path.join(dir, `${id}_${buildHash}_part${String(k).padStart(3, "0")}_x${Math.round(scale * 1000)}.mp4`);
    parts.push(p);
    if (fs.existsSync(p) && fs.statSync(p).size > 1000) {
      console.log("lewati (sudah ada):", path.basename(p));
      continue;
    }
    const t0 = Date.now();
    let lastPct = -1;
    await renderMedia({
      serveUrl,
      composition,
      codec: "h264",
      crf,
      scale,
      frameRange: [a, b],
      outputLocation: p + ".part.mp4",
      muted: true,
      concurrency,
      puppeteerInstance: browser,
      chromiumOptions: { gl },
      timeoutInMilliseconds: 240000,
      onProgress: ({ progress }) => {
        const pct = Math.floor(progress * 10) * 10;
        if (pct !== lastPct) {
          lastPct = pct;
          process.stdout.write(`\r  potongan ${k}: ${pct}%   `);
        }
      },
    });
    fs.renameSync(p + ".part.mp4", p);
    console.log(`\n  potongan ${k} (${a}-${b}) selesai dalam ${((Date.now() - t0) / 60000).toFixed(1)} menit`);
  }

  const list = path.join(dir, `list_${buildHash}.txt`);
  fs.writeFileSync(list, parts.map((p) => `file '${path.resolve(p).split(path.sep).join("/")}'`).join("\n"));
  const parsed = path.parse(out);
  const video = path.join(parsed.dir || ".", `${parsed.name}_video.mp4`);
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", video], { stdio: "inherit" });

  const mix = path.join("audio", "out", "mix.wav");
  if (fs.existsSync(mix)) {
    execFileSync(
      "ffmpeg",
      ["-y", "-v", "error", "-i", video, "-i", mix, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "320k", "-shortest", out],
      { stdio: "inherit" }
    );
    fs.rmSync(video, { force: true });
    console.log("selesai ->", out);
  } else {
    fs.renameSync(video, out);
    console.log("selesai (tanpa audio: audio/out/mix.wav belum ada) ->", out);
  }
} finally {
  await browser.close({ silent: true });
  if (serveUrl && fs.existsSync(serveUrl) && serveUrl.includes("remotion-webpack-bundle")) {
    fs.rmSync(serveUrl, { recursive: true, force: true });
  }
}
