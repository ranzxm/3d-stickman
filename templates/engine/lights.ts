// Light presets per time of day (v3.0: day, golden, overcast, night, space).
// Used by BOTH visual modes:
//   - "stylized3d" (PBR + PMREM sky IBL + soft PCF shadows + physical PointLights)
//   - "toon2d"     (camera-relative sun + TWO_TONE cel shading + 8 local toon lights)
type C3 = [number, number, number];
export type LightName = "day" | "golden" | "overcast" | "night" | "space";

export type LightPreset = {
  az: number; el: number;
  lit: C3; shade: C3; lift: C3; lambert: number; sideK: number; term: number;
  charTint: C3; charShade: number; charGrad: number; bodyGrad: number; sideTint: C3;
  blob: C3; actorShadow: boolean;
  top: string; hor: string; skyCurve: C3; fog: string; fogNear: number; fogFar: number; sunDisc: string;
  sunCol: string; sunI: number; sky: string; ground: string; hemiI: number;
  bias: number; normalBias: number;
  stars?: number; // 0..1.5 procedural starfield intensity
};

export const LIGHTS: Record<LightName, LightPreset> = {
  day: {
    az: 128, el: 42,
    lit: [1.58, 1.5, 1.33], shade: [0.3, 0.29, 0.36], lift: [0.05, 0.06, 0.11], lambert: 0.35, sideK: 0.84, term: 0.2,
    charTint: [1.0, 0.94, 0.92], charShade: 0.86, charGrad: 0.07, bodyGrad: 0.2, sideTint: [0.92, 0.9, 0.96],
    blob: [0.62, 0.58, 0.58], actorShadow: false,
    top: "#3e7fd2", hor: "#b8d0ec", skyCurve: [0.0, 0.5, 0.6], fog: "#b8d0ec", fogNear: 70, fogFar: 340, sunDisc: "#000000",
    sunCol: "#fff3e0", sunI: 2.6, sky: "#dcecff", ground: "#8da06e", hemiI: 0.85,
    bias: -0.0003, normalBias: 0.02, stars: 0,
  },
  golden: {
    az: 132, el: 16,
    lit: [1.5, 0.68, 0.24], shade: [0.15, 0.15, 0.3], lift: [0.04, 0.06, 0.17], lambert: 0.35, sideK: 0.82, term: 0.07,
    charTint: [1.0, 0.78, 0.56], charShade: 0.88, charGrad: 0.1, bodyGrad: 0.25, sideTint: [0.85, 0.8, 0.95],
    blob: [0.75, 0.74, 0.9], actorShadow: true,
    top: "#6a4f8c", hor: "#ffd08a", skyCurve: [0.05, 0.6, 1.0], fog: "#efb489", fogNear: 50, fogFar: 380, sunDisc: "#ffcf9e",
    sunCol: "#ffab5e", sunI: 3.4, sky: "#d8b0b8", ground: "#785a50", hemiI: 0.6,
    bias: -0.0005, normalBias: 0.028, stars: 0,
  },
  overcast: {
    az: 132, el: 50,
    lit: [1.24, 1.26, 1.3], shade: [0.46, 0.48, 0.56], lift: [0.06, 0.07, 0.1], lambert: 0.32, sideK: 0.88, term: 0.36,
    charTint: [0.95, 0.97, 1.0], charShade: 0.9, charGrad: 0.05, bodyGrad: 0.15, sideTint: [0.88, 0.9, 0.96],
    blob: [0.68, 0.68, 0.74], actorShadow: false,
    top: "#6d7f9a", hor: "#c4cddb", skyCurve: [0.0, 0.45, 0.65], fog: "#c4cddb", fogNear: 55, fogFar: 290, sunDisc: "#000000",
    sunCol: "#e6eef8", sunI: 1.7, sky: "#cfd9e6", ground: "#848b94", hemiI: 0.9,
    bias: -0.0003, normalBias: 0.02, stars: 0,
  },
  night: {
    az: 136, el: 34,
    lit: [0.76, 0.86, 1.22], shade: [0.16, 0.19, 0.34], lift: [0.05, 0.07, 0.14], lambert: 0.35, sideK: 0.8, term: 0.16,
    charTint: [0.8, 0.88, 1.0], charShade: 0.8, charGrad: 0.09, bodyGrad: 0.24, sideTint: [0.68, 0.74, 0.96],
    blob: [0.5, 0.52, 0.68], actorShadow: false,
    top: "#0c1632", hor: "#273a66", skyCurve: [0.0, 0.45, 0.75], fog: "#22345c", fogNear: 45, fogFar: 280, sunDisc: "#dce9ff",
    sunCol: "#8fb0ec", sunI: 0.9, sky: "#4b649c", ground: "#1c2236", hemiI: 0.58,
    bias: -0.00035, normalBias: 0.02, stars: 1.0,
  },
  space: {
    az: 118, el: 28,
    lit: [1.35, 1.38, 1.48], shade: [0.1, 0.12, 0.22], lift: [0.02, 0.03, 0.08], lambert: 0.45, sideK: 0.74, term: 0.12,
    charTint: [0.94, 0.96, 1.04], charShade: 0.72, charGrad: 0.11, bodyGrad: 0.28, sideTint: [0.6, 0.7, 0.95],
    blob: [0.38, 0.4, 0.54], actorShadow: true,
    top: "#03050d", hor: "#0e1730", skyCurve: [0.0, 0.4, 0.8], fog: "#0a1124", fogNear: 90, fogFar: 460, sunDisc: "#9ad4ff",
    sunCol: "#e6f0ff", sunI: 2.2, sky: "#182442", ground: "#0a0e1a", hemiI: 0.3,
    bias: -0.00035, normalBias: 0.02, stars: 1.5,
  },
};

export type WorldLook = {
  sky: { c: string[]; e: number[] };
  water: { near: string; mid: string; far: string; crest: string; trough: string; glint: string; shade: C3 };
  bounce: C3;
  sat: number;
  cloud: { lit: string; mid: string; shade: string };
};

export const LOOK: Record<LightName, WorldLook> = {
  day: {
    sky: { c: ["#b8d0ec", "#9cbfea", "#6a9fe0", "#4f8cdb", "#3373cc"], e: [0, 3, 8, 16, 40] },
    water: { near: "#22a7b6", mid: "#167fb2", far: "#1a5596", crest: "#7ddfe8", trough: "#0e4a80", glint: "#ffffff", shade: [0.5, 0.56, 0.72] },
    cloud: { lit: "#fbf8f1", mid: "#e1e5f3", shade: "#c3cbe9" },
    bounce: [0, 0, 0],
    sat: 1.08,
  },
  golden: {
    sky: { c: ["#ffc47c", "#f7ae78", "#e8967c", "#c4848e", "#8a6f8a"], e: [0, 4, 10, 20, 40] },
    water: { near: "#1e3a6e", mid: "#355f96", far: "#d4a48e", crest: "#d9a088", trough: "#16294f", glint: "#ffe2b0", shade: [0.42, 0.46, 0.72] },
    cloud: { lit: "#ffd2a8", mid: "#f2a08f", shade: "#a98fc4" },
    bounce: [0.04, 0.02, 0.0],
    sat: 1.1,
  },
  overcast: {
    sky: { c: ["#c4cddb", "#b2bfd1", "#93a3ba", "#7c8ea8", "#657792"], e: [0, 4, 10, 20, 40] },
    water: { near: "#386b7a", mid: "#2d576e", far: "#4b627a", crest: "#a5c2d1", trough: "#223f54", glint: "#dce7f2", shade: [0.58, 0.62, 0.72] },
    cloud: { lit: "#dde3ec", mid: "#b7c2d2", shade: "#8c99ad" },
    bounce: [0.01, 0.01, 0.02],
    sat: 0.94,
  },
  night: {
    sky: { c: ["#273a66", "#1e2e56", "#162447", "#111c3b", "#0b142d"], e: [0, 4, 10, 20, 40] },
    water: { near: "#142748", mid: "#10203d", far: "#1b2e52", crest: "#5b7fb5", trough: "#0a1326", glint: "#d8e8ff", shade: [0.35, 0.4, 0.62] },
    cloud: { lit: "#5a6e96", mid: "#3b4c72", shade: "#253152" },
    bounce: [0.01, 0.02, 0.05],
    sat: 0.92,
  },
  space: {
    sky: { c: ["#121d38", "#0d152c", "#080e1f", "#050914", "#02040a"], e: [0, 4, 12, 24, 48] },
    water: { near: "#0e2240", mid: "#0a1932", far: "#102446", crest: "#68b8e8", trough: "#060e1c", glint: "#cceeff", shade: [0.3, 0.35, 0.55] },
    cloud: { lit: "#354566", mid: "#202b44", shade: "#121828" },
    bounce: [0.0, 0.02, 0.04],
    sat: 1.0,
  },
};
