// Hybrid GLB Asset Manager & Pure-JS GLB Inspector for 3D Stickman v3.0 (Bun / Node, ZERO Blender required!).
// Usage:
//   bun scripts/assets.mjs list                    -> List installed .glb assets in public/assets/glb/ & CC0 pack catalog
//   bun scripts/assets.mjs sync [pack]             -> Initialize manifest + download verified CC0 starter .glb packs
//   bun scripts/assets.mjs inspect <path/to.glb>   -> Instant binary GLB inspection (bones, clips, materials, meshes, bounds)
import fs from "node:fs";
import path from "node:path";

const ASSETS_DIR = path.resolve("public", "assets", "glb");
const MANIFEST_PATH = path.join(ASSETS_DIR, "manifest.json");

// Curated CC0 / Permissive Starter GLB Sources (direct raw .glb URLs from verified open-source repos)
const STARTER_PACKS = {
  core: {
    label: "Core Stylized Starter (CC0 / MIT — Sample Character + Nature/Prop Showcase)",
    license: "CC0 / MIT (Khronos glTF-Sample-Assets & Quaternius/Kenney compatible)",
    files: [
      {
        key: "char_expressive",
        dest: "characters/robot_expressive.glb",
        url: "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/RobotExpressive/RobotExpressive.glb",
        note: "Rigged stylized character with Idle, Walking, Running, Dance, Jump, Wave, Yes, No clips + morph expressions (CC0)",
      },
      {
        key: "char_soldier",
        dest: "characters/humanoid_rig.glb",
        url: "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Soldier.glb",
        note: "Standard Mixamo-skeleton rigged character (Idle, Run, Walk) for testing bone sockets & stylizeGLB",
      },
      {
        key: "prop_duck",
        dest: "props/duck.glb",
        url: "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Duck/glTF-Binary/Duck.glb",
        note: "Classic stylized duck prop for quick GLB pipeline & snapToTerrain verification",
      },
    ],
  },
};

const CC0_RECOMMENDED_LIBRARIES = [
  { name: "Kenney Assets (CC0)", url: "https://kenney.nl/assets", best: "Nature Kit, City Kit, Fantasy Town, Furniture, Car Kit (.glb siap pakai)" },
  { name: "Quaternius (CC0)", url: "https://quaternius.com/packs/", best: "Stylized Nature, Ultimate Modular Characters (rigged), Cute Animals, Buildings" },
  { name: "KayKit (CC0)", url: "https://kaylousberg.itch.io/", best: "Character Packs (rigged + animasi), Dungeon, City Builder, Restaurant" },
  { name: "Poly Pizza (CC0 / CC-BY)", url: "https://poly.pizza/", best: "Ribuan prop satuan .glb cepat dicari (mobil, pohon, kursi, roket, hewan)" },
];

/** Pure-JS binary GLB parser: reads the JSON chunk directly without WebGL or external libraries! */
function inspectGLB(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 20 || buf.toString("ascii", 0, 4) !== "glTF") {
    throw new Error(`File bukan format .glb valid (header magic bukan "glTF"): ${filePath}`);
  }
  const version = buf.readUInt32LE(4);
  const jsonLen = buf.readUInt32LE(12);
  const chunkType = buf.readUInt32LE(16);
  if (chunkType !== 0x4e4f534a) throw new Error("Chunk pertama bukan JSON");
  const gltf = JSON.parse(buf.toString("utf8", 20, 20 + jsonLen));

  const nodes = gltf.nodes ?? [];
  const meshes = (gltf.meshes ?? []).map((m, i) => m.name || `Mesh_${i}`);
  const materials = (gltf.materials ?? []).map((m, i) => m.name || `Material_${i}`);
  const animations = (gltf.animations ?? []).map((a, i) => a.name || `Clip_${i}`);
  const jointIds = new Set();
  for (const s of gltf.skins ?? []) for (const j of s.joints ?? []) jointIds.add(j);
  const bones = Array.from(jointIds).map((id) => nodes[id]?.name || `Joint_${id}`);

  // Compute approximate bounding box from POSITION accessors
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of gltf.meshes ?? []) {
    for (const prim of mesh.primitives ?? []) {
      const posIdx = prim.attributes?.POSITION;
      const acc = posIdx !== undefined ? gltf.accessors?.[posIdx] : null;
      if (acc?.min && acc?.max) {
        for (let k = 0; k < 3; k++) {
          min[k] = Math.min(min[k], acc.min[k]);
          max[k] = Math.max(max[k], acc.max[k]);
        }
      }
    }
  }
  const hasBounds = Number.isFinite(min[0]);
  const size = hasBounds ? [0, 1, 2].map((k) => Number((max[k] - min[k]).toFixed(3))) : null;

  return {
    file: path.relative(process.cwd(), filePath),
    bytes: buf.length,
    gltfVersion: version,
    meshes,
    materials,
    bones,
    animations,
    size,
  };
}

function scanLocalGLBs(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scanLocalGLBs(full, out);
    else if (entry.name.toLowerCase().endsWith(".glb")) out.push(full);
  }
  return out;
}

function writeManifest() {
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  const files = scanLocalGLBs(ASSETS_DIR);
  const entries = {};
  for (const f of files) {
    const rel = path.relative(ASSETS_DIR, f).split(path.sep).join("/");
    const key = rel.replace(/\.glb$/i, "").replace(/[^a-zA-Z0-9]+/g, "_");
    try {
      const info = inspectGLB(f);
      entries[key] = {
        path: `assets/glb/${rel}`,
        bones: info.bones.length,
        clips: info.animations,
        materials: info.materials,
        size: info.size,
      };
    } catch {
      entries[key] = { path: `assets/glb/${rel}` };
    }
  }
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify({ updatedAt: new Date().toISOString(), assets: entries }, null, 2));
  return entries;
}

const [cmd = "list", arg] = process.argv.slice(2);

if (cmd === "inspect") {
  if (!arg) {
    console.error("Pakai: bun scripts/assets.mjs inspect <path/to/model.glb>");
    process.exit(1);
  }
  const info = inspectGLB(path.resolve(arg));
  console.log(JSON.stringify(info, null, 2));
} else if (cmd === "sync") {
  const packName = arg || "core";
  const pack = STARTER_PACKS[packName];
  if (!pack) {
    console.error(`Pack tidak dikenal: "${packName}". Tersedia: ${Object.keys(STARTER_PACKS).join(", ")}`);
    process.exit(1);
  }
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  console.log(`Sinkronisasi pack "${packName}" (${pack.label})...`);
  for (const item of pack.files) {
    const target = path.join(ASSETS_DIR, item.dest);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (fs.existsSync(target) && fs.statSync(target).size > 1024) {
      console.log(`  [ada] ${item.dest}`);
      continue;
    }
    try {
      const res = await fetch(item.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const arr = new Uint8Array(await res.arrayBuffer());
      fs.writeFileSync(target, arr);
      console.log(`  [unduh] ${item.dest} (${(arr.length / 1024).toFixed(1)} KB)`);
    } catch (err) {
      console.warn(`  [gagal] ${item.dest}: ${err.message} (bisa taruh .glb manual di public/assets/glb/)`);
    }
  }
  const manifest = writeManifest();
  console.log(`Manifest diperbarui -> ${MANIFEST_PATH} (${Object.keys(manifest).length} aset .glb)`);
} else {
  const manifest = writeManifest();
  console.log(`=== Aset .glb Lokal (${ASSETS_DIR}) ===`);
  const keys = Object.keys(manifest);
  if (!keys.length) {
    console.log("  (belum ada .glb lokal — jalankan `bun scripts/assets.mjs sync` atau taruh file .glb di public/assets/glb/)");
  } else {
    for (const k of keys) {
      const a = manifest[k];
      console.log(`  - ${k}: ${a.path} (bones: ${a.bones ?? 0}, clips: [${(a.clips ?? []).join(", ")}])`);
    }
  }
  console.log("\n=== Sumber Paket .glb CC0 Gratis (Drop-In ke public/assets/glb/) ===");
  for (const lib of CC0_RECOMMENDED_LIBRARIES) {
    console.log(`  - ${lib.name}: ${lib.url} — ${lib.best}`);
  }
}
