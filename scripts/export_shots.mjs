// Auto-exports out/shots.json from src/videos/active/story.ts (for qa.py, stills.mjs --shots, & audio/mixer.py).
// Usage: bun scripts/export_shots.mjs [storyPath] [outPath]
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const storyPath = path.resolve(process.argv[2] || "src/videos/active/story.ts");
const outPath = path.resolve(process.argv[3] || "out/shots.json");

if (!fs.existsSync(storyPath)) {
  console.error(`story.ts tidak ditemukan: ${storyPath}`);
  process.exit(1);
}

const mod = await import(pathToFileURL(storyPath).href);
let meta;
if (typeof mod.exportShotsMeta === "function") {
  meta = mod.exportShotsMeta();
} else if (Array.isArray(mod.SHOTS)) {
  // Backward-compatible fallback for v2.1 story.ts (e.g. Vasa)
  const shots = mod.SHOTS;
  const xfade = mod.XFADE ?? {};
  const cuts = new Set();
  for (const s of shots) if (s.a > 0 && !(s.a in xfade)) cuts.add(s.a);
  if (mod.CAMS) {
    for (const list of Object.values(mod.CAMS)) {
      for (const k of list) if (k.cut && k.f > 0) cuts.add(k.f);
    }
  }
  const flashes = Array.isArray(mod.FLASHES) ? mod.FLASHES : typeof mod.FLASH_AT === "number" && mod.FLASH_AT >= 0 ? [mod.FLASH_AT] : [];
  meta = {
    total: mod.TOTAL ?? (shots.length ? shots[shots.length - 1].b : 0),
    shots: shots.map((s) => s.a),
    shotDefs: shots.map((s) => ({ id: s.id, a: s.a, b: s.b, light: s.light })),
    cuts: Array.from(cuts).sort((a, b) => a - b),
    xfade,
    flash: flashes,
    kicks: Array.isArray(mod.KICKS) ? mod.KICKS.map((k) => (typeof k === "number" ? k : k.f)) : [],
  };
} else {
  console.error("story.ts tidak mengekspor exportShotsMeta() maupun SHOTS.");
  process.exit(1);
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(meta, null, 2));
console.log(`shots.json diekspor (${meta.shots.length} shot, ${meta.total} frame) -> ${outPath}`);
