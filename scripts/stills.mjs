// Fast visual QA stills + contact sheet (v3.0: openBrowser() reuse, --shots auto mode, auto temp cleanup).
// Usage:
//   bun scripts/stills.mjs out/r1/v_ 40,240,560 0.5
//   bun scripts/stills.mjs out/r1/v_ --shots 0.5     (auto-picks midpoint frame of every shot in out/shots.json!)
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = process.env.TEMP_DIR || (fs.existsSync("D:/") ? "D:/remotion-tmp" : path.join(os.tmpdir(), "remotion-tmp"));
fs.mkdirSync(tmp, { recursive: true });
process.env.TEMP = process.env.TMP = tmp;

const [prefix, framesArg, scale = "0.5"] = process.argv.slice(2);
if (!prefix || !framesArg) {
  console.error("Pakai: bun scripts/stills.mjs <prefix> <f1,f2,...|--shots> [skala=0.5]");
  process.exit(1);
}

let frameList = [];
if (framesArg === "--shots") {
  const shotsPath = path.resolve("out", "shots.json");
  if (!fs.existsSync(shotsPath)) {
    console.error("out/shots.json belum ada. Jalankan `bun run export:shots` dulu.");
    process.exit(1);
  }
  const meta = JSON.parse(fs.readFileSync(shotsPath, "utf8"));
  if (Array.isArray(meta.shotDefs) && meta.shotDefs.length) {
    frameList = meta.shotDefs.map((s) => Math.round((s.a + s.b) * 0.5));
  } else {
    frameList = (meta.shots ?? [0]).map((a) => a + 10);
  }
} else {
  frameList = framesArg.split(",").map(Number).filter((n) => Number.isFinite(n));
}

const id = process.env.FILM_COMP || "Film";
const entry = path.resolve(process.env.FILM_ENTRY || "src/index.ts");
const inputProps = process.env.FILM_PROPS ? JSON.parse(process.env.FILM_PROPS) : {};
const gl = process.platform === "linux" ? "egl" : "angle";

fs.mkdirSync(path.dirname(prefix), { recursive: true });
const serveUrl = await bundle({ entryPoint: entry, publicDir: path.resolve("public") });
const browser = await openBrowser("chrome", { chromiumOptions: { gl } });

const files = [];
try {
  const composition = await selectComposition({ serveUrl, id, inputProps, puppeteerInstance: browser, chromiumOptions: { gl } });
  for (const f of frameList) {
    const clamped = Math.min(Math.max(0, f), composition.durationInFrames - 1);
    const output = `${prefix}${String(clamped).padStart(5, "0")}.jpg`;
    const t0 = Date.now();
    await renderStill({
      serveUrl,
      composition,
      frame: clamped,
      output,
      imageFormat: "jpeg",
      jpegQuality: 90,
      scale: Number(scale),
      inputProps,
      puppeteerInstance: browser,
      chromiumOptions: { gl },
      timeoutInMilliseconds: 240000,
      onBrowserLog: (l) => {
        if (l.type === "error" && !l.text.includes("404")) console.log("[browser]", l.text.slice(0, 300));
      },
    });
    files.push(output);
    console.log("still", clamped, "->", output, ((Date.now() - t0) / 1000).toFixed(1) + "s");
  }

  if (files.length > 1) {
    const portrait = composition.height > composition.width;
    const cols = Math.min(portrait ? 6 : 4, files.length);
    const rows = Math.ceil(files.length / cols);
    const list = `${prefix}_list.txt`;
    fs.writeFileSync(list, files.map((f) => `file '${path.resolve(f).split(path.sep).join("/")}'`).join("\n"));
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list,
      "-vf", `scale=${portrait ? 270 : 480}:-1,tile=${cols}x${rows}:padding=4:color=black`,
      "-frames:v", "1", `${prefix}sheet.jpg`,
    ]);
    fs.rmSync(list, { force: true });
    console.log("sheet ->", `${prefix}sheet.jpg`);
  }
} finally {
  await browser.close({ silent: true });
  if (serveUrl && fs.existsSync(serveUrl) && serveUrl.includes("remotion-webpack-bundle")) {
    fs.rmSync(serveUrl, { recursive: true, force: true });
  }
}
