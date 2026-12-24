// Cross-OS Bun Project Scaffolder for 3D Stickman v3.0 (replaces Bash mkdir -p / cp -r!).
// Usage:
//   bun scripts/init.mjs <target-folder> [--style stylized3d|toon2d] [--format 9:16|16:9] [--from-script SCRIPT.md] [--vasa]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const targetArg = args.find((a) => !a.startsWith("--"));

if (!targetArg) {
  console.error("Pakai: bun scripts/init.mjs <folder-proyek> [--style stylized3d|toon2d] [--format 9:16|16:9] [--from-script SCRIPT.md] [--vasa]");
  process.exit(1);
}

const getFlag = (name, def = null) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

const useVasa = args.includes("--vasa");
let style = getFlag("--style", useVasa ? "toon2d" : "stylized3d");
let format = getFlag("--format", useVasa ? "16:9" : "9:16");
const scriptPath = getFlag("--from-script");

if (scriptPath && fs.existsSync(scriptPath)) {
  const md = fs.readFileSync(scriptPath, "utf8");
  if (/\*\*Format:\*\*\s*`?16:9`?/i.test(md)) format = "16:9";
  else if (/\*\*Format:\*\*\s*`?9:16`?/i.test(md)) format = "9:16";
  if (/gaya\s+vasa|toon2d/i.test(md)) style = "toon2d";
}

const dest = path.resolve(targetArg);
for (const sub of ["src/engine", "src/videos/active", "voice", "audio/out", "scripts", "public/assets/glb", "out"]) {
  fs.mkdirSync(path.join(dest, sub), { recursive: true });
}

const copyDir = (src, dst) => {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
};

copyDir(path.join(SKILL_ROOT, "templates", "project"), dest);
copyDir(path.join(SKILL_ROOT, "templates", "engine"), path.join(dest, "src", "engine"));
copyDir(path.join(SKILL_ROOT, "templates", "audio"), path.join(dest, "audio"));
copyDir(path.join(SKILL_ROOT, "scripts"), path.join(dest, "scripts"));

if (useVasa) {
  copyDir(path.join(SKILL_ROOT, "templates", "examples", "vasa"), path.join(dest, "src", "videos", "active"));
  const vasaRoot = path.join(dest, "src", "Root.tsx");
  fs.writeFileSync(
    vasaRoot,
    `import React from "react";\nimport { Composition } from "remotion";\nimport { FilmShort, FILM_FRAMES, FILM_W, FILM_H } from "./videos/active/Film";\n\nexport const RemotionRoot: React.FC = () => (\n  <Composition id="Film" component={FilmShort} durationInFrames={FILM_FRAMES} fps={30} width={FILM_W} height={FILM_H} />\n);\n`
  );
} else {
  copyDir(path.join(SKILL_ROOT, "templates", "starter"), path.join(dest, "src", "videos", "active"));
  const fmtFile = path.join(dest, "src", "videos", "active", "format.ts");
  let fmtTxt = fs.readFileSync(fmtFile, "utf8");
  fmtTxt = fmtTxt.replace(/FORMAT:\s*Format\s*=\s*"[^"]+"/, `FORMAT: Format = "${format}"`);
  fmtTxt = fmtTxt.replace(/STYLE:\s*VisualStyle\s*=\s*"[^"]+"/, `STYLE: VisualStyle = "${style}"`);
  fs.writeFileSync(fmtFile, fmtTxt);
}

if (scriptPath && fs.existsSync(scriptPath)) {
  const targetScript = path.join(dest, "SCRIPT.md");
  if (path.resolve(scriptPath) !== path.resolve(targetScript)) {
    fs.copyFileSync(scriptPath, targetScript);
  }
}

console.log(`Proyek 3D Stickman v3.0 siap di: ${dest}`);
console.log(`  Format: ${format} | Gaya: ${style} | Template: ${useVasa ? "examples/vasa" : "starter"}`);
console.log(`Langkah berikutnya:\n  cd "${dest}"\n  bun install\n  bun run typecheck\n  bun run assets:sync   # (opsional, unduh starter .glb CC0)`);
