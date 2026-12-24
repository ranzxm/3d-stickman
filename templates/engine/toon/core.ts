// Flat 2D cartoon cast + 2D comic/action effects (v2.1), drawn on a canvas.
// Construction v2: superellipse heads (pointed crown 1.75 / full jaw 2.3, chin taper, seeded side bulge + tilt),
// bean torsos, single-stroke limbs with ink-dot hands, thick-thin plum outline weighted away from the light,
// soft painted crescents, deadpan lidded eyes, no catchlights.
// v2.1 built-ins: lip-sync `talk` (0..1), 24 facial expressions, 39 hairstyles & headwear, 20 outfit styles + capes,
// 14 face accessories, 30 hand props, 13 arm gestures, diverseFolk() crowd generator, and 36 comic/spectacle fx* functions.
// Design space 600 x 1000 units (soles at y = 975); the canvas transform scales it.
export const INK = "#241726";
export const SKIN = "#ffe2c2";
const WHITE = "#ffffff";
const MOUTH = "#5a1e28";
const TONGUE = "#e86e78";
type C3 = [number, number, number];
const SH_SKIN: C3 = [0.96, 0.86, 0.84]; // measured shadow/lit ratio on skin heads
const SH_CLOTH: C3 = [0.64, 0.66, 0.74]; // torsos: lit side -> far side ~0.65
const SH_FELT: C3 = [0.62, 0.62, 0.7];

export type Build = "adult" | "stout" | "kid";

export type HatKind =
  // Native v1 (9)
  | "shako" | "shako_tall" | "brim" | "crown" | "tophat" | "bonnet" | "beanie" | "cap" | "hair"
  // v2.0 anti-monoton hairstyles (8)
  | "hair_spiky" | "hair_curly" | "hair_bun" | "hair_ponytail" | "hair_bob"
  | "hair_bald_tuft" | "hair_pompadour" | "hair_messy"
  // v2.0 modern, profession & cultural headwear (12)
  | "hijab" | "hardhat" | "pilot_goggles" | "astronaut_helmet"
  | "chef_hat" | "beret" | "headphones" | "headband" | "fedora" | "mortarboard" | "turban" | "peci"
  // v2.1 expanded hairstyles & themed headwear (10)
  | "hair_afro" | "hair_pigtails" | "hair_sidepart" | "hair_long" | "hair_short_curly"
  | "blangkon" | "caping" | "cowboy" | "pirate_hat" | "wizard_hat" | "party_hat";

export type OutfitStyle =
  | "lab_coat" | "suit_tie" | "bowtie" | "vest" | "overalls" | "apron"
  | "uniform_medals" | "hoodie" | "striped_shirt" | "suspenders" | "cape"
  | "sarung_batik" | "kebaya"
  // v2.1 expanded outfit styles (7)
  | "tshirt_star" | "kimono" | "armor" | "tracksuit" | "doctor_scrubs" | "police_uniform" | "chef_double"
  // v3.0 Indonesian & everyday stylized cartoon outfits
  | "open_jacket" | "gamis" | "plaid_shirt";

export type FaceAcc =
  | "glasses_round" | "glasses_square" | "sunglasses" | "monocle"
  | "goatee" | "eyebrows_bushy" | "bandaid"
  // v2.1 expanded face accessories (6)
  | "blush" | "freckles" | "scar" | "eyepatch" | "face_mask" | "earrings";

export type Outfit = {
  jacket: string; pants: string; boots: string;
  hat?: HatKind | string | null;
  belt?: string | null; buttons?: string; rifle?: boolean;
  sash?: string; sword?: boolean; moustache?: string; skin?: string; head?: number;
  cap?: string; hair?: string; dress?: string; hatCol?: string; feather?: string; beard?: string;
  build?: Build;
  // v2.0 + v2.1 anti-monoton styling fields (all optional; 100% backwards-compatible with v1)
  style?: OutfitStyle;
  accent?: string;
  shirt?: string;
  cape?: string;
  glasses?: "round" | "square" | "sunglasses" | "monocle";
  faceAcc?: FaceAcc[];
  bushyBrows?: boolean;
  goatee?: string;
  bandaid?: boolean;
  blush?: boolean;
  freckles?: boolean;
  scar?: boolean;
  eyepatch?: boolean;
  faceMask?: string | boolean;
  earrings?: string | boolean;
  // v3.0 refined cartoon character styling (hands, sleeves, footwear, hijab layers, pleats, rim highlight)
  hands?: "mitten" | "fingers" | "dot";
  sleeves?: "short" | "long" | "none";
  sleeveCol?: string;
  footwear?: "sandal" | "sneaker" | "shoe" | "boot" | "stroke";
  lashes?: boolean;
  pleats?: boolean;
  brooch?: string | boolean;
  innerHijab?: string;
  shorts?: string;
  rimLight?: boolean;
};
type P2 = [number, number];

const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const mul = (c: string, m: C3) => {
  const n = parseInt(c.slice(1), 16);
  const ch = (v: number, k: number) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255, m[0])}${ch((n >> 8) & 255, m[1])}${ch(n & 255, m[2])}`;
};
export const shade = (c: string, k: number) => mul(c, [k, k, k]);
export const mix = (a: string, b: string, t: number) => {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t).toString(16).padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};
/** deterministic per-character random in [0, 1) */
const rnd = (seed: number, k: number) => { const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const rotPts = (pts: P2[], a: number, cx: number, cy: number): P2[] =>
  pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
const rotAbout = (q: P2, a: number, c: P2): P2 => rotPts([q], a, c[0], c[1])[0];
const lerp2 = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** smooth curve from a through (near) k to b, as a polyline */
const curve = (a: P2, k: P2, b: P2, n = 10): P2[] => {
  const c: P2 = [2 * k[0] - (a[0] + b[0]) / 2, 2 * k[1] - (a[1] + b[1]) / 2], out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = 1 - t;
    out.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]);
  }
  return out;
};

export const RIFLEMAN: Outfit = { jacket: "#357650", pants: "#3d4440", boots: INK, hat: "shako", belt: "#f1efe6", buttons: "#d9dde0", rifle: true };
export const OFFICER: Outfit = { ...RIFLEMAN, hat: "shako_tall", buttons: "#e8c45a", sash: "#c0353a", sword: true, moustache: "#4a3020", rifle: false, belt: null, build: "stout" };
export const KID: Outfit = { jacket: "#f08a2c", pants: "#3b5b9a", boots: "#f4f1ea", hat: "cap", cap: "#e2453c", build: "kid" };
export const PARENT: Outfit = { jacket: "#7b5ac9", pants: "#3b3f52", boots: "#5a3b2a", hat: "hair", hair: "#5a3b2a" };
export const SKINS = [SKIN, "#f5c9a0", "#ecd0b6", "#c99067", "#9c6b49", "#744b32"];

export const soldier = (v = 0, extra: Partial<Outfit> = {}): Outfit => {
  const o: Outfit = { ...RIFLEMAN, skin: SKINS[v % 4] };
  if (v % 4 === 1) o.moustache = "#4a3426";
  if (v % 4 === 3) o.moustache = "#2a201a";
  return { ...o, ...extra };
};

export const townsfolk = (v = 0): Outfit => {
  const coats = ["#3f6fb5", "#8c3b4a", "#5d7a3a", "#b5653f", "#2f5f6a", "#7b5ac9"];
  const o: Outfit = { jacket: coats[v % 6], pants: "#3b3f52", boots: "#4a3426", skin: SKINS[v % 4] };
  return v % 2 ? { ...o, hat: "bonnet", dress: ["#d9a441", "#c25a7a", "#5a8fc2"][v % 3] } : { ...o, hat: "tophat" };
};

const CROWD_COATS = ["#c4482c", "#2f4f9a", "#d97724", "#2e7d5b", "#7b4fa3", "#a63a50", "#3a7ca5", "#c9963b", "#4e6e44", "#8c4a32"];
const CROWD_HAIR = ["#2a201a", "#4a3222", "#7a4e2d", "#c99a4a", "#6e6863", "#8a3828"];
const CROWD_DRESS = ["#d9a441", "#c25a7a", "#5a8fc2", "#6aa05a", "#d97742", "#8e6ad8"];

/** v2.0 anti-clone crowd generator: 10 saturated palettes, 6 skin tones, varied hair/hats, outfit styles & face accents */
export const diverseFolk = (v = 0, era: "modern" | "historic" | "worker" | "scientist" | "nusantara" = "modern"): Outfit => {
  const jacket = CROWD_COATS[v % CROWD_COATS.length];
  const hair = CROWD_HAIR[(v * 3 + 1) % CROWD_HAIR.length];
  const skin = SKINS[v % SKINS.length];
  const accent = CROWD_COATS[(v + 4) % CROWD_COATS.length];
  const base: Outfit = {
    jacket,
    pants: v % 3 === 0 ? "#3b5b9a" : v % 3 === 1 ? "#3b3f52" : "#5a4a3c",
    boots: v % 4 === 0 ? "#e9e2d0" : "#3a2a22",
    skin,
    hair,
    accent,
    build: v % 9 === 0 ? "stout" : "adult",
    ...(v % 5 === 1 ? { glasses: v % 2 ? "round" : "square" } : {}),
    ...(v % 7 === 2 ? { moustache: hair } : {}),
    ...(v % 11 === 4 ? { beard: hair } : {}),
  };
  if (era === "worker") {
    const hats: HatKind[] = ["hardhat", "cap", "beanie", "headband", "hair_spiky"];
    const styles: OutfitStyle[] = ["overalls", "apron", "vest", "suspenders", "striped_shirt"];
    return { ...base, hat: hats[v % hats.length], hatCol: ["#f2c14e", "#e07a2c", "#3f6fb5", "#d23b3b"][v % 4], cap: accent, style: styles[v % styles.length] };
  }
  if (era === "scientist") {
    const hats: HatKind[] = ["hair_messy", "hair_bald_tuft", "hair_bun", "hair_bob", "hair_pompadour", "hijab"];
    return {
      ...base,
      jacket: v % 3 === 0 ? jacket : "#ece6da",
      hat: hats[v % hats.length],
      hatCol: accent,
      style: v % 3 === 0 ? (v % 2 ? "suit_tie" : "bowtie") : "lab_coat",
      glasses: v % 2 === 0 ? "round" : "square",
    };
  }
  if (era === "historic") {
    const hats: HatKind[] = ["brim", "tophat", "bonnet", "fedora", "beret", "hair_bun", "hair_pompadour", "beanie"];
    const h = hats[v % hats.length];
    return {
      ...base,
      hat: h,
      hatCol: ["#2e2a36", "#4a3426", "#3a3d47", "#6e4429"][v % 4],
      cap: "#c9a24a",
      style: v % 3 === 0 ? "vest" : v % 3 === 1 ? "suit_tie" : "suspenders",
      ...(h === "bonnet" || h === "hair_bun" ? { dress: CROWD_DRESS[v % CROWD_DRESS.length] } : {}),
    };
  }
  if (era === "nusantara") {
    const hats: HatKind[] = ["peci", "hijab", "hair_bun", "hair_bob", "hair_spiky", "cap", "headband", "blangkon", "caping", "hair_long"];
    const h = hats[v % hats.length];
    return {
      ...base,
      hat: h,
      hatCol: h === "peci" ? "#1e1d24" : h === "blangkon" ? "#6b4426" : h === "caping" ? "#dfb872" : accent,
      style: h === "hijab" || h === "hair_bun" || h === "hair_long" ? "kebaya" : v % 2 ? "sarung_batik" : "vest",
      ...(h === "hijab" || h === "hair_bun" ? { dress: CROWD_DRESS[v % CROWD_DRESS.length] } : {}),
    };
  }
  const hats: HatKind[] = ["hair_spiky", "hair_curly", "hair_bun", "hair_ponytail", "hair_bob", "hair_pompadour", "hair_afro", "hair_sidepart", "hair_long", "hijab", "cap", "beanie", "beret", "headphones", "fedora"];
  const styles: (OutfitStyle | undefined)[] = ["hoodie", "striped_shirt", "suit_tie", "vest", "tshirt_star", "tracksuit", undefined, "bowtie", "overalls", "suspenders"];
  const h = hats[v % hats.length];
  return {
    ...base,
    hat: h,
    hatCol: accent,
    cap: accent,
    style: styles[v % styles.length],
    ...(h === "hair_bob" || h === "hair_ponytail" ? (v % 2 ? { dress: CROWD_DRESS[v % CROWD_DRESS.length] } : {}) : {}),
  };
};

export class Pen {
  g: CanvasRenderingContext2D;
  ol = 12;
  /** [angle, cx, cy] rotation about (cx, cy), optional post-translation [.., dx, dy] */
  rot: number[] | null = null;
  constructor(g: CanvasRenderingContext2D) { this.g = g; }
  P(x: number, y: number): P2 {
    if (!this.rot) return [x, y];
    const r = this.rot, a = r[0], cx = r[1], cy = r[2], dx = r.length > 3 ? r[3] : 0, dy = r.length > 4 ? r[4] : 0, c = Math.cos(a), s = Math.sin(a);
    return [cx + (x - cx) * c - (y - cy) * s + dx, cy + (x - cx) * s + (y - cy) * c + dy];
  }
  path(pts: P2[], close: boolean) {
    const g = this.g;
    g.beginPath();
    pts.forEach((p, i) => { const [x, y] = this.P(p[0], p[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    if (close) g.closePath();
  }
  /** filled shape with an ink outline; fill=null draws the outline only */
  poly(pts: P2[], fill: string | null, ol?: number) {
    const g = this.g, w = ol ?? this.ol;
    this.path(pts, true);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (w) { g.lineWidth = w; g.strokeStyle = INK; g.lineJoin = "round"; g.stroke(); }
  }
  ell(cx: number, cy: number, rx: number, ry: number, fill: string | null, ol?: number, a0 = 0, a1 = 360, rot = 0) {
    this.poly(ellPts(cx, cy, rx, ry, a0, a1, rot), fill, ol);
  }
  /** thick round-capped limb with an ink rim (effects, rope) */
  line(pts: P2[], fill: string, w: number, ink = true) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    if (ink) { this.path(pts, false); g.strokeStyle = INK; g.lineWidth = w + 2 * this.ol * 0.9; g.stroke(); }
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  stroke(pts: P2[], w: number, fill = INK) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w: number, fill = INK) {
    const pts: P2[] = [];
    for (let i = 0; i <= 24; i++) pts.push([cx + rx * Math.cos(rad(a0 + ((a1 - a0) * i) / 24)), cy + ry * Math.sin(rad(a0 + ((a1 - a0) * i) / 24))]);
    this.stroke(pts, w, fill);
  }
  dot(cx: number, cy: number, r: number, fill = INK) {
    const [x, y] = this.P(cx, cy);
    this.g.beginPath(); this.g.arc(x, y, r, 0, Math.PI * 2); this.g.fillStyle = fill; this.g.fill();
  }
  /** draw with a closed shape as clip */
  clip(pts: P2[], fn: () => void) { const g = this.g; g.save(); this.path(pts, true); g.clip(); fn(); g.restore(); }
  /** flat fill + soft crescent on the side away from the light (light = canvas angle the light comes FROM).
   *  Radial ramp centred `shift` R toward the light: flat out to ~0.6 R on the far side, full shadow by ~0.8 R. */
  shadedFill(pts: P2[], base: string, shadow: string, light: number, R: number, shift = 0.45, r0 = 1.05, r1 = 1.25) {
    const g = this.g, n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const [gx, gy] = this.P(cx + Math.cos(light) * shift * R, cy + Math.sin(light) * shift * R);
    const gr = g.createRadialGradient(gx, gy, 0, gx, gy, r1 * R);
    gr.addColorStop(0, base); gr.addColorStop(r0 / r1, base); gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  /** broad gradient across a shape along the light: lit edge = base, far edge = shadow (torsos, coats) */
  gradFill(pts: P2[], base: string, shadow: string, light: number, flat = 0.22) {
    const g = this.g, dx = Math.cos(light), dy = Math.sin(light), n = pts.length;
    let cx = 0, cy = 0, lo = Infinity, hi = -Infinity;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; const d = x * dx + y * dy; lo = Math.min(lo, d); hi = Math.max(hi, d); }
    const dc = cx * dx + cy * dy;
    const [ax, ay] = this.P(cx + dx * (hi - dc), cy + dy * (hi - dc)), [bx, by] = this.P(cx + dx * (lo - dc), cy + dy * (lo - dc));
    const gr = g.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, base); gr.addColorStop(flat, base); gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  /** thick-thin ink ring: w(θ) = w0 (1 + k cos(θ − thick)), θ from the contour centroid (canvas angles) */
  inkRing(pts: P2[], w0: number, thick: number, k = 0.45, col = INK) {
    const n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const out: P2[] = [], inn: P2[] = [];
    pts.forEach((q, i) => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      let nx = b[1] - a[1], ny = a[0] - b[0]; // outward normal for clockwise-on-screen contours
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const h = 0.5 * w0 * (1 + k * Math.cos(Math.atan2(q[1] - cy, q[0] - cx) - thick));
      out.push([q[0] + nx * h, q[1] + ny * h]); inn.push([q[0] - nx * h, q[1] - ny * h]);
    });
    const g = this.g;
    const trace = (r: P2[]) => { r.forEach(([x0, y0], i) => { const [x, y] = this.P(x0, y0); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); };
    g.beginPath(); trace(out); trace(inn.reverse());
    g.fillStyle = col; g.fill("evenodd");
  }
  /** flat strap with a thin ink rim (cross belts, sash, rifle, handles) */
  band(pts: P2[], fill: string, w: number, rim: number, cap: CanvasLineCap = "butt") {
    const g = this.g; g.lineCap = cap; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = INK; g.lineWidth = w + 2 * rim; g.stroke();
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
    g.lineCap = "round";
  }
}

const ellPts = (cx: number, cy: number, rx: number, ry: number, a0 = 0, a1 = 360, rot = 0, n = 48): P2[] => {
  const r = rad(rot), pts: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = rad(a0 + ((a1 - a0) * i) / n), x = rx * Math.cos(a), y = ry * Math.sin(a);
    pts.push([cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)]);
  }
  return pts;
};

const rrect = (x0: number, y0: number, x1: number, y1: number, r: number, n = 8): P2[] => {
  const pts: P2[] = [];
  for (const [cx, cy, a] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]])
    for (let i = 0; i <= n; i++) pts.push([cx + r * Math.cos(rad(a + (90 * i) / n)), cy + r * Math.sin(rad(a + (90 * i) / n))]);
  return pts;
};

/** tapered stroke, thick end at a: brows, moustache halves */
const taper = (p: Pen, a: P2, b: P2, wa: number, wb: number, col = INK) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  p.poly([[a[0] + nx * wa / 2, a[1] + ny * wa / 2], [b[0] + nx * wb / 2, b[1] + ny * wb / 2],
    [b[0] - nx * wb / 2, b[1] - ny * wb / 2], [a[0] - nx * wa / 2, a[1] - ny * wa / 2]], col, 0);
  p.dot(a[0], a[1], wa / 2, col); p.dot(b[0], b[1], wb / 2, col);
};

// ---------------- contours ----------------
export type Blob = { a: number; b: number; nTop: number; nBot: number; egg: number; asym: number; rot: number; noise: number; seed: number };

/** superellipse "bean": separate crown / jaw exponents, egg taper (neg = narrower chin), one-side bulge, soft noise.
 *  Points run right -> down -> left -> up (clockwise on screen). */
export const blobPts = (cx: number, cy: number, B: Blob, n = 72): P2[] => {
  const ph = [rnd(B.seed, 11), rnd(B.seed, 12), rnd(B.seed, 13)].map((v) => v * Math.PI * 2);
  const pts: P2[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / (s < 0 ? B.nTop : B.nBot);
    let X = Math.sign(c) * Math.abs(c) ** e;
    const Y = Math.sign(s) * Math.abs(s) ** e;
    X *= (1 + B.egg * Y) * (1 + B.asym * Math.sign(X));
    const r = 1 + B.noise * (Math.cos(2 * t + ph[0]) + 0.7 * Math.cos(3 * t + ph[1]) + 0.5 * Math.cos(4 * t + ph[2]));
    const x = B.a * X * r, y = B.b * Y * r;
    pts.push([cx + x * Math.cos(B.rot) - y * Math.sin(B.rot), cy + x * Math.sin(B.rot) + y * Math.cos(B.rot)]);
  }
  return pts;
};

/** measured head: H/W 0.94, slightly pointed crown (1.75), fuller jaw (2.3), chin taper -0.12, 8 % bulge to the facing side */
export const headBlob = (seed: number, a = 118, facing = 0): Blob => ({
  a, b: a * (0.94 + 0.08 * (rnd(seed, 1) - 0.5)),
  nTop: 1.75 + 0.3 * (rnd(seed, 2) - 0.5), nBot: 2.3 + 0.3 * (rnd(seed, 3) - 0.5),
  egg: -0.12 + 0.06 * (rnd(seed, 4) - 0.5),
  asym: (0.06 + 0.04 * rnd(seed, 5)) * (facing || (rnd(seed, 6) < 0.5 ? -1 : 1)),
  rot: rad(8 * (rnd(seed, 7) - 0.5)), noise: 0.008, seed,
});

/** thickest outline direction: away from the light, pulled toward the ground (64 deg measured for upper-left light) */
export const thickAngle = (light: number) => Math.atan2(-Math.sin(light) + 0.8, -Math.cos(light));
const DEF_LIGHT = rad(-120);

// ---------------- faces (24 expressions + lip-sync `talk`) ----------------
export type Expr =
  | "neutral" | "stern" | "grin" | "laugh" | "whistle" | "nervous" | "shock" | "relief" | "relief_open" | "dazed"
  | "pained" | "smile" | "smile_closed" | "lick"
  // v2.1 expressive dialogue & comedy faces (10)
  | "angry" | "furious" | "sad" | "cry" | "confused" | "smug" | "excited" | "love" | "sleepy" | "wink";
type EyeK = "dot" | "small" | "lid" | "slit" | "happy" | "dash" | "squeeze" | "shock" | "shockHalf" | "spiral" | "star" | "heart" | "angry";
type MouthK = "dash" | "frown" | "smirk" | "smile" | "smileWide" | "grin" | "laugh" | "o" | "O" | "wave" | "teeth" | "lick" | "snarl" | "hmm" | "sadOpen";
/** eyes [back, front], brows [inner, outer] offsets in u (+ = down), mouth kind */
const FACE: Record<Expr, { eye: [EyeK, EyeK]; brow: [number, number]; mouth: MouthK; asymBrow?: [number, number] }> = {
  neutral: { eye: ["lid", "lid"], brow: [0, -1], mouth: "dash" },
  stern: { eye: ["lid", "lid"], brow: [3, -2], mouth: "frown" },
  grin: { eye: ["happy", "happy"], brow: [-3, -3], mouth: "grin" },
  laugh: { eye: ["squeeze", "squeeze"], brow: [-4, -4], mouth: "laugh" },
  whistle: { eye: ["dash", "dash"], brow: [-2, -4], mouth: "o" },
  nervous: { eye: ["small", "small"], brow: [-3, 2], mouth: "wave" },
  shock: { eye: ["shock", "shock"], brow: [-7, -6], mouth: "O" },
  relief: { eye: ["happy", "happy"], brow: [-2, 1], mouth: "smileWide" },
  relief_open: { eye: ["happy", "happy"], brow: [-2, 1], mouth: "grin" },
  dazed: { eye: ["spiral", "spiral"], brow: [-3, 2], mouth: "wave" },
  pained: { eye: ["squeeze", "lid"], brow: [-3, 2], mouth: "teeth" },
  smile: { eye: ["dot", "dot"], brow: [0, -1], mouth: "smirk" },
  smile_closed: { eye: ["happy", "happy"], brow: [0, -1], mouth: "smile" },
  lick: { eye: ["dot", "dot"], brow: [0, -1], mouth: "lick" },
  // v2.1 faces
  angry: { eye: ["angry", "angry"], brow: [7, -5], mouth: "snarl" },
  furious: { eye: ["angry", "angry"], brow: [9, -6], mouth: "laugh" },
  sad: { eye: ["lid", "lid"], brow: [-5, 4], mouth: "frown" },
  cry: { eye: ["squeeze", "squeeze"], brow: [-6, 5], mouth: "sadOpen" },
  confused: { eye: ["small", "dot"], brow: [-5, -2], asymBrow: [2, 0], mouth: "hmm" },
  smug: { eye: ["lid", "lid"], brow: [1, -4], asymBrow: [-4, -1], mouth: "smirk" },
  excited: { eye: ["star", "star"], brow: [-6, -5], mouth: "laugh" },
  love: { eye: ["heart", "heart"], brow: [-4, -3], mouth: "smileWide" },
  sleepy: { eye: ["slit", "slit"], brow: [2, 2], mouth: "o" },
  wink: { eye: ["happy", "dot"], brow: [-3, -2], mouth: "smirk" },
};
const halfLid = (k: EyeK): EyeK => (k === "dot" || k === "small" ? "lid" : k === "lid" ? "slit" : k === "shock" ? "shockHalf" : k);
const eyeKind = (k: EyeK, lid: number): EyeK =>
  lid >= 1 && k !== "happy" && k !== "squeeze" && k !== "spiral" && k !== "star" && k !== "heart" ? "dash" : lid > 0 ? halfLid(k) : k;
const lidOf = (b: boolean | number | undefined) => (b === true ? 1 : Number(b) || 0);
const hasFaceAcc = (o: Outfit, k: FaceAcc) => !!o.faceAcc?.includes(k);
const glassesOf = (o: Outfit): "round" | "square" | "sunglasses" | "monocle" | null =>
  o.glasses ?? (hasFaceAcc(o, "glasses_round") ? "round" : hasFaceAcc(o, "glasses_square") ? "square" : hasFaceAcc(o, "sunglasses") ? "sunglasses" : hasFaceAcc(o, "monocle") ? "monocle" : null);

const eye = (p: Pen, kind: EyeK, x: number, ey: number, u: number, side: number, look: number, skin: string, lashes = false) => {
  const lx = x + look * 3 * u, lw = 3.8 * u;
  switch (kind) {
    case "dot": p.ell(lx, ey, 3.8 * u, 5.5 * u, INK, 0); break;
    case "small": p.ell(lx, ey, 3 * u, 4.4 * u, INK, 0); break;
    case "lid":
      p.ell(lx, ey - u, 8.2 * u, 6.2 * u, INK, 0, 0, 180);
      p.stroke([[x - 10.2 * u, ey - u], [x + 10.2 * u, ey - u]], lw);
      if (lashes) {
        const ox = x + side * 9.5 * u;
        p.stroke([[ox, ey - u], [ox + side * 4.5 * u, ey - 4.2 * u]], 2.6 * u, INK);
        p.stroke([[ox - side * 1.5 * u, ey - 0.5 * u], [ox + side * 3.5 * u, ey - 1.4 * u]], 2.0 * u, INK);
      }
      break;
    case "slit": p.ell(lx, ey, 7.5 * u, 2.8 * u, INK, 0, 0, 180); p.stroke([[x - 9.5 * u, ey], [x + 9.5 * u, ey]], lw); break;
    case "happy": p.arc(x, ey + 3 * u, 8 * u, 6 * u, 200, 340, lw); break;
    case "dash": p.stroke([[x - 8.5 * u, ey], [x + 8.5 * u, ey]], lw); break;
    case "squeeze": p.stroke([[x + 6 * u * side, ey - 5 * u], [x - 6 * u * side, ey], [x + 6 * u * side, ey + 5 * u]], lw); break;
    case "angry":
      p.ell(x, ey + u, 9.5 * u, 8.5 * u, WHITE, 2.4 * u);
      p.dot(lx, ey + 2.2 * u, 3.4 * u, INK);
      // angled upper eyelid clipping the eye for fierce intensity
      p.poly([[x - 11 * u, ey - 10 * u], [x + 11 * u, ey - 10 * u], [x + 11 * u, ey - (side > 0 ? 5 : 0) * u], [x - 11 * u, ey - (side > 0 ? 0 : 5) * u]], skin, 0);
      p.stroke([[x - side * 10 * u, ey - 1 * u], [x + side * 10 * u, ey - 5.5 * u]], 3.6 * u);
      break;
    case "star": {
      const pts: P2[] = [];
      for (let i = 0; i < 10; i++) {
        const r = (i % 2 ? 4.5 : 10.5) * u, a = rad(i * 36 - 90);
        pts.push([lx + r * Math.cos(a), ey + r * Math.sin(a)]);
      }
      p.poly(pts, "#ffd84a", 2.2 * u);
      break;
    }
    case "heart": {
      const s = u * 0.95;
      const pts: P2[] = [
        [lx, ey + 9 * s], [lx - 9.5 * s, ey + 1 * s], [lx - 10 * s, ey - 5 * s],
        [lx - 5 * s, ey - 9 * s], [lx, ey - 4 * s], [lx + 5 * s, ey - 9 * s],
        [lx + 10 * s, ey - 5 * s], [lx + 9.5 * s, ey + 1 * s],
      ];
      p.poly(pts, "#e84a5f", 2.2 * u);
      break;
    }
    case "shock": case "shockHalf":
      p.ell(x, ey, 11 * u, 11 * u, WHITE, 2.6 * u); p.dot(lx - side * 1.5 * u, ey + 1.5 * u, 3 * u);
      if (kind === "shockHalf") { p.ell(x, ey, 11 * u, 11 * u, skin, 0, 180, 360); p.stroke([[x - 11 * u, ey], [x + 11 * u, ey]], 2.6 * u); }
      break;
    default: {
      const s: P2[] = [];
      for (let t = 1; t < 15; t++) s.push([x + Math.cos(t * 0.9) * t * 0.55 * u, ey + Math.sin(t * 0.9) * t * 0.55 * u]);
      p.stroke(s, 2.4 * u);
    }
  }
};

/** open "D" mouth with a white teeth band (+ tongue) */
const dmouth = (p: Pen, mx: number, y: number, rx: number, ry: number, u: number, tongue = false) => {
  p.ell(mx, y, rx, ry, MOUTH, 0, 0, 180);
  p.clip([[mx - rx, y], [mx + rx, y], [mx + rx, y + 3 * u], [mx - rx, y + 3 * u]], () => p.ell(mx, y, rx, ry, WHITE, 0, 0, 180));
  if (tongue) p.ell(mx + 2 * u, y + 0.62 * ry, 0.4 * rx, 0.28 * ry, TONGUE, 0);
  p.ell(mx, y, rx, ry, null, 3 * u, 0, 180);
};

/** lip-sync speaking mouth driven by `talk` in (0..1], preserving the mood of `expr` */
const talkMouth = (p: Pen, talk: number, expr: Expr, mx: number, my: number, u: number, k = 1) => {
  const lv = clamp(talk, 0, 1);
  const upset = expr === "angry" || expr === "furious" || expr === "sad" || expr === "cry" || expr === "stern" || expr === "pained" || expr === "nervous";
  if (lv < 0.36) {
    // light syllable: compact oval / parted lips
    p.ell(mx, my + 0.5 * u, 6.2 * u * k, 4.2 * u, MOUTH, 2.8 * u);
    return;
  }
  if (lv < 0.72) {
    // active mid syllable
    if (upset) {
      p.ell(mx, my + 1.5 * u, 8.8 * u * k, 6.8 * u, MOUTH, 3 * u);
      p.ell(mx, my + 4.8 * u, 4.2 * u * k, 2.2 * u, TONGUE, 0);
    } else {
      dmouth(p, mx, my - 1.5 * u, 11 * u * k, 7.8 * u, u, true);
    }
    return;
  }
  // loud / stressed syllable or shouting
  if (upset) {
    const rx = 11.5 * u * k, ry = 9.5 * u;
    p.ell(mx, my + 2 * u, rx, ry, MOUTH, 3.2 * u);
    p.ell(mx, my + 6.2 * u, 5.2 * u * k, 3.0 * u, TONGUE, 0);
    p.stroke([[mx - rx * 0.65, my - ry * 0.45], [mx + rx * 0.65, my - ry * 0.45]], 2.6 * u, WHITE);
  } else {
    dmouth(p, mx, my - 2 * u, 14.5 * u * k, 10.5 * u, u, true);
  }
};

const mouth = (p: Pen, kind: MouthK, mx: number, my: number, u: number, k = 1) => {
  const mw = 4 * u;
  switch (kind) {
    case "dash": p.stroke([[mx - 5.5 * u * k, my], [mx + 5.5 * u * k, my - 0.8 * u]], mw); break;
    case "frown": p.arc(mx, my + 3 * u, 6.5 * u * k, 3.5 * u, 200, 340, mw); break;
    case "smirk": p.arc(mx + u, my - 3 * u, 7 * u * k, 4 * u, 10, 150, mw); break;
    case "smile": p.arc(mx, my - 3 * u, 8 * u * k, 4.5 * u, 20, 160, mw); break;
    case "smileWide": p.arc(mx, my - 4 * u, 11 * u * k, 6 * u, 15, 165, mw); break;
    case "grin": dmouth(p, mx, my - u, 12 * u * k, 8 * u, u); break;
    case "laugh": dmouth(p, mx, my, 16 * u * k, 11 * u, u, true); break;
    case "o": p.ell(mx + 4 * u, my, 3.5 * u, 4 * u, MOUTH, 2.8 * u); break;
    case "O": p.ell(mx, my + 2 * u, 9 * u * k, 11 * u, MOUTH, 3.2 * u); break;
    case "wave": { const s: P2[] = []; for (let i = 0; i <= 12; i++) s.push([mx - 9 * u * k + i * 1.5 * u * k, my + 1.5 * u * Math.sin(i * 1.3)]); p.stroke(s, 3 * u); break; }
    case "teeth":
      p.poly([[mx - 12 * u * k, my - 4 * u], [mx + 12 * u * k, my - 4 * u], [mx + 11 * u * k, my + 4 * u], [mx - 11 * u * k, my + 4 * u]], WHITE, 3 * u);
      for (const j of [-1, 0, 1]) p.stroke([[mx + j * 6 * u * k, my - 4 * u], [mx + j * 6 * u * k, my + 4 * u]], 1.5 * u);
      break;
    case "lick": p.arc(mx, my - 3 * u, 8 * u * k, 4.5 * u, 20, 160, mw); p.ell(mx + 6 * u * k, my + 3 * u, 3.6 * u, 4.6 * u, TONGUE, 2.4 * u); break;
    case "snarl":
      p.poly([[mx - 11 * u * k, my + 3 * u], [mx - 8 * u * k, my - 4 * u], [mx + 8 * u * k, my - 4 * u], [mx + 11 * u * k, my + 3 * u]], WHITE, 2.8 * u);
      p.stroke([[mx - 9 * u * k, my - 0.5 * u], [mx + 9 * u * k, my - 0.5 * u]], 1.6 * u);
      break;
    case "hmm":
      p.stroke([[mx - 7 * u * k, my + 2 * u], [mx, my - 1 * u], [mx + 7 * u * k, my - 2.5 * u]], mw);
      break;
    case "sadOpen":
      p.ell(mx, my + 3 * u, 8.5 * u * k, 7.5 * u, MOUTH, 3 * u);
      p.ell(mx, my + 6.5 * u, 4.5 * u * k, 2.6 * u, TONGUE, 0);
      break;
  }
};

/** face v2.1 (front / 3-4). Supports lip-sync `talk`, 24 expressions, and 14 face accessories. */
const faceFront = (p: Pen, cx: number, cy: number, W: number, expr: Expr, facing: number, look: number, lid: number, brim: boolean,
  skin: string, o: Outfit, hp?: P2[], talk = 0) => {
  const u = W / 100, F = FACE[expr], fx = cx + 7 * u * facing, stout = o.build === "stout";
  const ex = (F.eye[0] === "shock" ? 12 : 13) * u, ey = cy;
  const mx = cx + 8 * u * facing, my = cy + 20 * u;
  // earrings on sides of head
  if (o.earrings || hasFaceAcc(o, "earrings")) {
    const ecol = typeof o.earrings === "string" ? o.earrings : (o.accent ?? "#f2c445");
    for (const s of [-1, 1]) p.ell(cx + s * 49 * u, cy + 12 * u, 5.2 * u, 5.2 * u, ecol, 2 * u);
  }
  // blush cheeks
  if (o.blush || hasFaceAcc(o, "blush") || expr === "love") {
    for (const s of [-1, 1]) p.ell(fx + s * 22 * u, ey + 13 * u, 8.5 * u, 5 * u, "rgba(240,120,135,0.42)", 0);
  }
  // freckles
  if (o.freckles || hasFaceAcc(o, "freckles")) {
    for (const s of [-1, 1]) {
      for (const [dx, dy] of [[18, 10], [23, 12], [20, 15]]) p.dot(fx + s * dx * u, ey + dy * u, 1.4 * u, "#9e6644");
    }
  }
  // beard (clipped cleanly to lower head contour so it hugs the jaw)
  if (o.beard) {
    const drawBeard = () => {
      p.poly([
        [cx - 46 * u, cy + 8 * u], [cx - 32 * u, cy + 18 * u], [mx - 12 * u, cy + 16 * u],
        [mx + 12 * u, cy + 16 * u], [cx + 32 * u, cy + 18 * u], [cx + 46 * u, cy + 8 * u],
        [cx + 46 * u, cy + 56 * u], [cx - 46 * u, cy + 56 * u],
      ], o.beard!, 2.4 * u);
    };
    if (hp) p.clip(hp, drawBeard); else drawBeard();
  }
  const bushy = !!o.bushyBrows || hasFaceAcc(o, "eyebrows_bushy");
  const browCol = bushy ? (o.hair ?? o.moustache ?? INK) : INK;
  for (const side of [-1, 1]) {
    const x = fx + side * ex;
    const isFrontEye = facing ? side === facing : side > 0;
    const kind = eyeKind(F.eye[isFrontEye ? 1 : 0], lid);
    eye(p, kind, x, ey, u, side, look, skin, !!o.lashes);
    const [dI, dO] = (F.asymBrow && !isFrontEye) ? F.asymBrow : F.brow;
    const by = ey - (brim ? 17 : 20) * u;
    if (kind === "shock" || kind === "shockHalf") p.arc(x, by - 6 * u, 9 * u, 3 * u, 200, 340, bushy ? 6.5 * u : 4 * u, browCol);
    else taper(p, [x - side * (bushy ? 10.5 : 8.5) * u, by + dI * u], [x + side * (bushy ? 10.5 : 8.5) * u, by + dO * u], (bushy ? 8.2 : 5) * u, (bushy ? 4.2 : 2.5) * u, browCol);
  }
  // eyepatch over left/back eye
  if (o.eyepatch || hasFaceAcc(o, "eyepatch")) {
    const ps = -(facing || 1), px = fx + ps * ex;
    p.stroke([[cx - 46 * u, ey - 14 * u], [cx + 46 * u, ey + 6 * u]], 3.2 * u, "#201c24");
    p.ell(px, ey + u, 11.5 * u, 10.5 * u, "#201c24", 2.4 * u);
  }
  // comic tears when crying
  if (expr === "cry") {
    for (const s of [-1, 1]) {
      p.ell(fx + s * (ex + 5 * u), ey + 11 * u, 3.8 * u, 6.2 * u, "#7fd4ff", 1.8 * u);
      p.ell(fx + s * (ex + 8 * u), ey + 21 * u, 2.8 * u, 4.4 * u, "#7fd4ff", 1.5 * u);
    }
  }
  // comic anger vein pop on temple when furious
  if (expr === "furious") {
    const vx = cx + 32 * u * (facing || 1), vy = cy - 26 * u;
    p.arc(vx - 5 * u, vy - 5 * u, 5 * u, 5 * u, 10, 80, 2.6 * u, "#d93636");
    p.arc(vx + 5 * u, vy - 5 * u, 5 * u, 5 * u, 100, 170, 2.6 * u, "#d93636");
    p.arc(vx - 5 * u, vy + 5 * u, 5 * u, 5 * u, 280, 350, 2.6 * u, "#d93636");
    p.arc(vx + 5 * u, vy + 5 * u, 5 * u, 5 * u, 190, 260, 2.6 * u, "#d93636");
  }
  // goatee under mouth
  const goateeCol = o.goatee ?? (hasFaceAcc(o, "goatee") ? (o.hair ?? o.moustache ?? INK) : undefined);
  if (goateeCol) p.poly([[mx - 7 * u, my + 8 * u], [mx + 7 * u, my + 8 * u], [mx, my + 24 * u]], goateeCol, 2 * u);
  if (talk > 0.08) talkMouth(p, talk, expr, mx, my, u);
  else mouth(p, F.mouth, mx, my, u);
  if (o.moustache) for (const s of [-1, 1])
    taper(p, [mx + s * 1.5 * u, cy + 12.5 * u], [mx + s * (stout ? 19 : 15) * u, cy + (stout ? 10.5 : 15) * u], stout ? 5.5 * u : 4.5 * u, 1.6 * u, o.moustache);
  // face mask (medical/ninja) drawn over mouth/nose
  if (o.faceMask || hasFaceAcc(o, "face_mask")) {
    const mcol = typeof o.faceMask === "string" ? o.faceMask : "#e8f4fa";
    p.stroke([[cx - 46 * u, my - 4 * u], [mx - 18 * u, my - 4 * u]], 2.2 * u, WHITE);
    p.stroke([[cx + 46 * u, my - 4 * u], [mx + 18 * u, my - 4 * u]], 2.2 * u, WHITE);
    p.poly(rrect(mx - 22 * u, my - 11 * u, mx + 22 * u, my + 12 * u, 5 * u), mcol, 2.2 * u);
    p.stroke([[mx - 16 * u, my - 3 * u], [mx + 16 * u, my - 3 * u]], 1.4 * u, shade(mcol, 0.8));
    p.stroke([[mx - 16 * u, my + 4 * u], [mx + 16 * u, my + 4 * u]], 1.4 * u, shade(mcol, 0.8));
  }
  // scar across cheek
  if (o.scar || hasFaceAcc(o, "scar")) {
    const ss = facing || 1, sx = fx + ss * 20 * u, sy = ey + 11 * u;
    p.stroke([[sx - 6 * u, sy - 6 * u], [sx + 7 * u, sy + 7 * u]], 2.8 * u, "#b5524c");
    p.stroke([[sx - 2 * u, sy + 3 * u], [sx + 3 * u, sy - 2 * u]], 1.6 * u, "#b5524c");
  }
  // glasses / sunglasses / monocle
  const gl = glassesOf(o);
  if (gl === "round") {
    for (const side of [-1, 1]) p.ell(fx + side * ex, ey, 11.5 * u, 11.5 * u, "rgba(210,242,255,0.28)", 2.8 * u);
    p.stroke([[fx - ex + 11.5 * u, ey - u], [fx + ex - 11.5 * u, ey - u]], 2.6 * u);
    p.stroke([[fx - ex - 11.5 * u, ey - 2 * u], [cx - 44 * u, ey - 4 * u]], 2.2 * u);
    p.stroke([[fx + ex + 11.5 * u, ey - 2 * u], [cx + 44 * u, ey - 4 * u]], 2.2 * u);
  } else if (gl === "square") {
    for (const side of [-1, 1]) {
      const gx = fx + side * ex;
      p.poly(rrect(gx - 12 * u, ey - 9 * u, gx + 12 * u, ey + 9 * u, 3 * u), "rgba(210,242,255,0.26)", 2.8 * u);
    }
    p.stroke([[fx - ex + 12 * u, ey - 2 * u], [fx + ex - 12 * u, ey - 2 * u]], 2.8 * u);
    p.stroke([[fx - ex - 12 * u, ey - 3 * u], [cx - 44 * u, ey - 4 * u]], 2.2 * u);
    p.stroke([[fx + ex + 12 * u, ey - 3 * u], [cx + 44 * u, ey - 4 * u]], 2.2 * u);
  } else if (gl === "sunglasses") {
    for (const side of [-1, 1]) {
      const gx = fx + side * ex;
      p.poly(rrect(gx - 13 * u, ey - 9.5 * u, gx + 13 * u, ey + 9.5 * u, 4 * u), "#23262e", 2.8 * u);
      p.stroke([[gx - 7 * u, ey - 4 * u], [gx - 1 * u, ey + 4 * u]], 2.4 * u, "rgba(255,255,255,0.55)");
    }
    p.stroke([[fx - ex + 13 * u, ey - 3 * u], [fx + ex - 13 * u, ey - 3 * u]], 3.4 * u);
    p.stroke([[fx - ex - 13 * u, ey - 3 * u], [cx - 45 * u, ey - 4 * u]], 2.4 * u);
    p.stroke([[fx + ex + 13 * u, ey - 3 * u], [cx + 45 * u, ey - 4 * u]], 2.4 * u);
  } else if (gl === "monocle") {
    const ms = facing || 1, gx = fx + ms * ex;
    p.ell(gx, ey, 12 * u, 12 * u, "rgba(235,248,255,0.3)", 0);
    p.arc(gx, ey, 12 * u, 12 * u, 0, 360, 3.4 * u, "#e8bc4c");
    p.arc(gx, ey, 13.5 * u, 13.5 * u, 0, 360, 1.3 * u, INK);
    p.stroke(curve([gx + ms * 11 * u, ey + 6 * u], [gx + ms * 16 * u, ey + 24 * u], [gx + ms * 10 * u, ey + 42 * u]), 1.8 * u, "#d4a644");
  }
  // comic cheek bandaid
  if (o.bandaid || hasFaceAcc(o, "bandaid")) {
    const bs = -(facing || 1), bx = cx + bs * 25 * u, by = cy + 13 * u;
    const pts = rotPts(rrect(bx - 9 * u, by - 4.5 * u, bx + 9 * u, by + 4.5 * u, 2.5 * u), rad(-18 * bs), bx, by);
    p.poly(pts, "#ecc59a", 1.8 * u);
    for (const dx of [-3, 3]) p.dot(bx + dx * u, by, 1.1 * u, "#9e7048");
  }
  if (expr === "nervous") p.ell(cx + 40 * u * (facing || 1), cy - 22 * u, 3 * u, 5 * u, "#9fd4ff", 2 * u);
};

/** profile face (facing screen-right): supports lip-sync `talk`, 24 expressions, and v2.1 face accessories */
const faceSide = (p: Pen, hx: number, hy: number, W: number, expr: Expr, lid: number, brim: boolean, skin: string, o: Outfit, hp?: P2[], talk = 0) => {
  const u = W / 100, F = FACE[expr], ex = hx + 27 * u, ey = hy, stout = o.build === "stout";
  if (o.earrings || hasFaceAcc(o, "earrings")) {
    const ecol = typeof o.earrings === "string" ? o.earrings : (o.accent ?? "#f2c445");
    p.ell(hx - 6 * u, hy + 14 * u, 5 * u, 5 * u, ecol, 2 * u);
  }
  if (o.blush || hasFaceAcc(o, "blush") || expr === "love") p.ell(hx + 24 * u, hy + 13 * u, 8 * u, 5 * u, "rgba(240,120,135,0.42)", 0);
  if (o.freckles || hasFaceAcc(o, "freckles")) {
    for (const [dx, dy] of [[20, 10], [26, 12], [22, 15]]) p.dot(hx + dx * u, hy + dy * u, 1.4 * u, "#9e6644");
  }
  if (o.beard) {
    const drawBeard = () => p.poly([[hx + 8 * u, hy + 10 * u], [hx + 46 * u, hy + 16 * u], [hx + 44 * u, hy + 54 * u], [hx + 2 * u, hy + 54 * u]], o.beard!, 2.4 * u);
    if (hp) p.clip(hp, drawBeard); else drawBeard();
  }
  const bushy = !!o.bushyBrows || hasFaceAcc(o, "eyebrows_bushy");
  const browCol = bushy ? (o.hair ?? o.moustache ?? INK) : INK;
  const kind = eyeKind(F.eye[1], lid);
  eye(p, kind, ex, ey, u, 1, 0.6, skin, !!o.lashes);
  const by = ey - (brim ? 17 : 20) * u, [dI, dO] = F.brow;
  if (kind === "shock" || kind === "shockHalf") p.arc(ex, by - 6 * u, 9 * u, 3 * u, 200, 340, bushy ? 6.5 * u : 4 * u, browCol);
  else taper(p, [ex + 8 * u, by + dI * u], [ex - 7 * u, by - u + dO * u], (bushy ? 8 : 5) * u, (bushy ? 4 : 2.5) * u, browCol);
  if (o.eyepatch || hasFaceAcc(o, "eyepatch")) {
    p.stroke([[hx - 12 * u, ey - 8 * u], [ex + 12 * u, ey + 2 * u]], 3 * u, "#201c24");
    p.ell(ex, ey + u, 10.5 * u, 10 * u, "#201c24", 2.2 * u);
  }
  if (expr === "cry") p.ell(ex + 3 * u, ey + 12 * u, 3.6 * u, 6 * u, "#7fd4ff", 1.8 * u);
  p.stroke([[hx + 44 * u, hy + 4 * u], [hx + 47.5 * u, hy + 9 * u], [hx + 43 * u, hy + 10 * u]], 3 * u);
  const goateeCol = o.goatee ?? (hasFaceAcc(o, "goatee") ? (o.hair ?? o.moustache ?? INK) : undefined);
  if (goateeCol) p.poly([[hx + 30 * u, hy + 28 * u], [hx + 42 * u, hy + 26 * u], [hx + 44 * u, hy + 44 * u]], goateeCol, 2 * u);
  if (talk > 0.08) talkMouth(p, talk, expr, hx + 33 * u, hy + 21 * u, u, 0.65);
  else mouth(p, F.mouth, hx + 33 * u, hy + 21 * u, u, 0.62);
  if (o.moustache) taper(p, [hx + 41 * u, hy + 13.5 * u], [hx + 25 * u, hy + (stout ? 11.5 : 16) * u], stout ? 5.5 * u : 4.5 * u, 1.6 * u, o.moustache);
  if (o.faceMask || hasFaceAcc(o, "face_mask")) {
    const mcol = typeof o.faceMask === "string" ? o.faceMask : "#e8f4fa";
    p.stroke([[hx - 6 * u, hy + 16 * u], [hx + 22 * u, hy + 18 * u]], 2.2 * u, WHITE);
    p.poly(rrect(hx + 20 * u, hy + 10 * u, hx + 46 * u, hy + 32 * u, 5 * u), mcol, 2.2 * u);
  }
  if (o.scar || hasFaceAcc(o, "scar")) p.stroke([[hx + 16 * u, hy + 8 * u], [hx + 28 * u, hy + 20 * u]], 2.6 * u, "#b5524c");
  const gl = glassesOf(o);
  if (gl === "round") {
    p.ell(ex + 2 * u, ey, 10 * u, 11 * u, "rgba(210,242,255,0.28)", 2.8 * u);
    p.stroke([[ex - 8 * u, ey - 2 * u], [hx - 8 * u, ey - 3 * u]], 2.4 * u);
  } else if (gl === "square") {
    p.poly(rrect(ex - 8 * u, ey - 9 * u, ex + 12 * u, ey + 9 * u, 3 * u), "rgba(210,242,255,0.26)", 2.8 * u);
    p.stroke([[ex - 8 * u, ey - 3 * u], [hx - 8 * u, ey - 3 * u]], 2.4 * u);
  } else if (gl === "sunglasses") {
    p.poly(rrect(ex - 9 * u, ey - 9 * u, ex + 13 * u, ey + 9 * u, 4 * u), "#23262e", 2.8 * u);
    p.stroke([[ex - 9 * u, ey - 3 * u], [hx - 8 * u, ey - 3 * u]], 2.8 * u);
  } else if (gl === "monocle") {
    p.ell(ex + 2 * u, ey, 11 * u, 11 * u, "rgba(235,248,255,0.3)", 0);
    p.arc(ex + 2 * u, ey, 11 * u, 11 * u, 0, 360, 3.2 * u, "#e8bc4c");
    p.stroke([[ex - 6 * u, ey + 8 * u], [ex - 12 * u, ey + 34 * u]], 1.8 * u, "#d4a644");
  }
  if (o.bandaid || hasFaceAcc(o, "bandaid")) {
    p.poly(rrect(hx + 6 * u, hy + 10 * u, hx + 20 * u, hy + 18 * u, 2.5 * u), "#ecc59a", 1.8 * u);
  }
  if (expr === "nervous") p.ell(hx - 30 * u, hy - 24 * u, 3 * u, 5 * u, "#9fd4ff", 2 * u);
};

// ---------------- hats & hairstyles ----------------
const BONNET = "#e9cf8f", BONNET_BRIM = "#d6b46a";

/** parts of headwear / long hair that sit behind the head (bonnet, bob, ponytail, curly back, hijab, headband tails, astronaut collar) */
const hatBehind = (p: Pen, o: Outfit, H: Blob, cx: number, hc: number, light: number, thick: number, ow: number, side: boolean) => {
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100;
  const hcol = o.hair ?? "#3d2c22";
  if (o.hat === "bonnet") {
    const bb = blobPts(cx - (side ? 12 : 0) * (H.a / 50), hc - 0.07 * HH, { ...H, a: H.a * 1.17, b: H.b * 1.13, asym: 0, egg: 0.04, seed: H.seed + 3 });
    p.shadedFill(bb, BONNET, mul(BONNET, SH_CLOTH), light, H.a * 1.17);
    p.inkRing(bb, ow * 0.85, thick);
  } else if (o.hat === "hair_bob") {
    const bb = blobPts(cx - (side ? 10 : 0) * u, hc + 0.08 * HH, { ...H, a: H.a * 1.18, b: H.b * 1.15, nTop: 2.0, nBot: 2.8, egg: 0.14, asym: 0, seed: H.seed + 4 });
    p.shadedFill(bb, hcol, mul(hcol, SH_FELT), light, H.a * 1.2);
    p.inkRing(bb, ow * 0.9, thick);
  } else if (o.hat === "hair_ponytail") {
    const s = side ? -1 : -1;
    const tail: P2[] = side
      ? [[cx - 34 * u, hc - 16 * u], [cx - 64 * u, hc - 6 * u], [cx - 76 * u, hc + 28 * u], [cx - 56 * u, hc + 54 * u], [cx - 42 * u, hc + 24 * u], [cx - 34 * u, hc + 2 * u]]
      : [[cx + s * 32 * u, hc - 22 * u], [cx + s * 62 * u, hc - 10 * u], [cx + s * 72 * u, hc + 28 * u], [cx + s * 50 * u, hc + 52 * u], [cx + s * 36 * u, hc + 18 * u]];
    p.shadedFill(tail, hcol, mul(hcol, SH_FELT), light, 35 * u);
    p.poly(tail, null, ow * 0.9);
    p.ell(cx + s * 42 * u, hc - 16 * u, 9 * u, 9 * u, o.accent ?? o.cap ?? "#d94a4a", 2.2 * u);
  } else if (o.hat === "hair_curly") {
    const r = 24 * u;
    const lobes: P2[] = side
      ? [[-46, -24], [-54, 4], [-42, 32], [-22, -48], [6, -54], [32, -44]]
      : [[-50, -18], [-54, 10], [-44, 34], [50, -18], [54, 10], [44, 34], [-34, -42], [0, -52], [34, -42]];
    for (const [dx, dy] of lobes) p.ell(cx + dx * u, hc + dy * u, r, r, hcol, ow * 0.85);
  } else if (o.hat === "hijab") {
    const col = o.hatCol ?? o.cap ?? o.accent ?? "#eab6d0";
    // Outer soft voluminous hijab silhouette framing head + draping naturally onto shoulders
    const bb = blobPts(cx - (side ? 8 : 0) * u, hc + 0.02 * HH, { ...H, a: H.a * 1.32, b: H.b * 1.24, nTop: 1.85, nBot: 2.35, egg: 0.14, asym: 0, seed: H.seed + 5 });
    p.shadedFill(bb, col, mul(col, SH_CLOTH), light, H.a * 1.35, 0.42);
    // Subtle fold line along top-right of hijab hood + rim highlight on lit side
    p.arc(cx, hc - 0.02 * HH, H.a * 1.14, H.b * 1.06, 195, 290, 3.2 * u, mix(col, WHITE, 0.55));
    p.arc(cx + (side ? -4 : 6) * u, hc + 0.02 * HH, H.a * 1.08, H.b * 1.02, -30, 58, 2.2 * u, shade(col, 0.72));
    p.inkRing(bb, ow * 0.95, thick);
    // Soft curved chest drape shawl (replaces stiff trapezoid)
    const drape: P2[] = [
      [cx - 60 * u, hc + 26 * u],
      ...curve([cx - 60 * u, hc + 26 * u], [cx - 62 * u, hc + 64 * u], [cx - 48 * u, hc + 82 * u], 6),
      ...curve([cx - 48 * u, hc + 82 * u], [cx, hc + 94 * u], [cx + 50 * u, hc + 80 * u], 8),
      ...curve([cx + 50 * u, hc + 80 * u], [cx + 62 * u, hc + 62 * u], [cx + 58 * u, hc + 24 * u], 6),
    ];
    p.shadedFill(drape, col, mul(col, SH_CLOTH), light, 58 * u, 0.42);
    p.stroke(curve([cx - 44 * u, hc + 48 * u], [cx + 2 * u, hc + 62 * u], [cx + 42 * u, hc + 42 * u], 8), 2.2 * u, shade(col, 0.72));
    p.poly(drape, null, ow * 0.9);
  } else if (o.hat === "headband") {
    const col = o.cap ?? o.hatCol ?? "#d93b3b", s = side ? -1 : -1;
    const t1: P2[] = [[cx + s * 42 * u, hc - 26 * u], [cx + s * 76 * u, hc - 14 * u], [cx + s * 66 * u, hc - 2 * u], [cx + s * 40 * u, hc - 14 * u]];
    const t2: P2[] = [[cx + s * 42 * u, hc - 18 * u], [cx + s * 72 * u, hc + 6 * u], [cx + s * 58 * u, hc + 14 * u], [cx + s * 38 * u, hc - 8 * u]];
    p.poly(t1, col, 2.4 * u); p.poly(t2, shade(col, 0.85), 2.4 * u);
  } else if (o.hat === "astronaut_helmet") {
    const col = o.hatCol ?? "#eef2f7";
    p.ell(cx, hc - 2 * u, H.a * 1.38, H.b * 1.38, col, ow * 0.95);
    // antenna nub on side
    p.stroke([[cx - H.a * 1.36, hc - 14 * u], [cx - H.a * 1.44, hc - 56 * u]], 3.5 * u, INK);
    p.dot(cx - H.a * 1.44, hc - 58 * u, 5 * u, "#e2453c");
    // inner dark visor recess
    p.ell(cx + (side ? 10 * u : 0), hc + 2 * u, H.a * 1.12, H.b * 1.08, "#263348", 2.5 * u);
  // ---- v2.1 expanded hairstyles behind head ----
  } else if (o.hat === "hair_afro") {
    const af = blobPts(cx - (side ? 8 : 0) * u, hc - 16 * u, { ...H, a: H.a * 1.44, b: H.b * 1.32, nTop: 2.0, nBot: 2.2, egg: -0.05, asym: 0, noise: 0.035, seed: H.seed + 19 });
    p.shadedFill(af, hcol, mul(hcol, SH_FELT), light, H.a * 1.42, 0.35);
    p.inkRing(af, ow * 0.95, thick);
  } else if (o.hat === "hair_pigtails") {
    const sides = side ? [-1] : [-1, 1];
    for (const s of sides) {
      const tail: P2[] = [
        [cx + s * 36 * u, hc - 16 * u], [cx + s * 66 * u, hc - 4 * u], [cx + s * 74 * u, hc + 26 * u],
        [cx + s * 54 * u, hc + 44 * u], [cx + s * 38 * u, hc + 16 * u],
      ];
      p.shadedFill(tail, hcol, mul(hcol, SH_FELT), light, 32 * u);
      p.poly(tail, null, ow * 0.85);
      p.ell(cx + s * 46 * u, hc - 10 * u, 8 * u, 8 * u, o.accent ?? o.cap ?? "#e84a5f", 2 * u);
    }
  } else if (o.hat === "hair_long") {
    const lh: P2[] = side
      ? [[cx - 42 * u, hc - 34 * u], [cx + 20 * u, hc - 42 * u], [cx - 8 * u, hc + 92 * u], [cx - 58 * u, hc + 88 * u], [cx - 54 * u, hc + 16 * u]]
      : [[cx - 56 * u, hc - 26 * u], [cx + 56 * u, hc - 26 * u], [cx + 66 * u, hc + 84 * u], [cx + 36 * u, hc + 92 * u], [cx - 36 * u, hc + 92 * u], [cx - 66 * u, hc + 84 * u]];
    p.shadedFill(lh, hcol, mul(hcol, SH_FELT), light, H.a * 1.25);
    p.poly(lh, null, ow * 0.9);
  } else if (o.hat === "blangkon") {
    // traditional Javanese mondolan bun at the back of the head
    const col = o.hatCol ?? "#6b4426";
    const [mx, my] = [cx + (side ? -48 : 34) * u, hc + 6 * u];
    p.ell(mx, my, 18 * u, 20 * u, col, ow * 0.85);
  }
};

/** overlay glass dome / neck ring / hijab inner ciput & chest pin drawn AFTER the face */
const hatOverFace = (p: Pen, o: Outfit, H: Blob, cx: number, hc: number, ow: number, side: boolean, hp?: P2[]) => {
  const W = 2 * H.a, u = W / 100;
  if (o.hat === "hijab") {
    // Inner ciput cap cleanly clipped inside face oval hugging upper forehead (zero spill outside!)
    const innerCol = o.innerHijab ?? "#3d2c36";
    const hx = cx + (side ? 8 * u : 0);
    const drawInner = () => {
      p.ell(hx, hc - 44 * u, H.a * 0.96, H.b * 0.42, innerCol, 2.4 * u);
    };
    if (hp) p.clip(hp, drawInner);
    else drawInner();
    // Re-stroke clean head inner face rim
    if (hp) p.poly(hp, null, ow * 0.65);
    // Optional diagonal fold + round brooch pin on the draped hijab front
    if (o.brooch !== false) {
      const bCol = typeof o.brooch === "string" ? o.brooch : "#f4d378";
      const bx = cx + (side ? 22 : 26) * u, by = hc + H.b + 24 * u;
      p.stroke([[cx + (side ? -4 : 6) * u, hc + H.b + 4 * u], [bx + 7 * u, by + 9 * u]], 2.2 * u, INK);
      p.ell(bx, by, 7.2 * u, 7.2 * u, bCol, 2.4 * u);
      p.dot(bx - 2 * u, by - 2 * u, 2 * u, WHITE);
    }
    return;
  }
  if (o.hat !== "astronaut_helmet") return;
  p.ell(cx + (side ? 10 * u : 0), hc + 2 * u, H.a * 1.12, H.b * 1.08, "rgba(180,230,255,0.22)", 2.8 * u);
  // curved specular glass gleam
  p.arc(cx - (side ? 2 : 14) * u, hc - 18 * u, H.a * 0.72, H.b * 0.65, 205, 255, 5.5 * u, "rgba(255,255,255,0.75)");
  // metal neck collar ring
  p.poly(rrect(cx - 46 * u, hc + H.b * 0.92, cx + 46 * u, hc + H.b * 1.18, 6 * u), "#d4dce6", ow * 0.8);
  p.stroke([[cx - 28 * u, hc + H.b * 1.05], [cx + 28 * u, hc + H.b * 1.05]], 2.2 * u, "#e05a47");
};

const drawHairCap = (p: Pen, hp: P2[], H: Blob, cx: number, hc: number, cut: number, col: string, light: number, ow: number, side: boolean, scallop = true) => {
  const W = 2 * H.a, u = W / 100;
  const keep = (x: number, y: number) => y < cut || (side && x < cx - 6 * u && y < hc + 0.42 * H.b);
  const n = hp.length, startIdx = Math.max(0, hp.findIndex(([x, y], i) => keep(x, y) && !keep(hp[(i + n - 1) % n][0], hp[(i + n - 1) % n][1])));
  const arc = [...hp.slice(startIdx), ...hp.slice(0, startIdx)].filter(([x, y]) => keep(x, y))
    .map(([x, y]) => [cx + (x - cx) * 1.03, hc + (y - hc) * 1.03] as P2);
  if (arc.length < 3) return;
  if (scallop) {
    const [x0, y0] = arc[arc.length - 1], [x1, y1] = arc[0];
    for (let i = 1; i < 6; i++) arc.push([x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6 + (i % 2 ? 4 * u : 0)]);
  }
  p.shadedFill(arc, col, mul(col, SH_FELT), light, H.a, 0.35);
  p.poly(arc, null, ow);
};

const hatOn = (p: Pen, o: Outfit, hp: P2[], H: Blob, cx: number, hc: number, light: number, seed: number, facing: number, side: boolean) => {
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, crown = hc - H.b, ow = 0.85 * 5 * u;
  const a = H.rot + rad(4 * (rnd(seed, 20) - 0.5)); // tilt with the head, +-2 deg extra
  const R = (pts: P2[]) => rotPts(pts, a, cx, hc);
  const deg = (a * 180) / Math.PI;
  const hcol = o.hair ?? "#3d2c22";
  const sag = (yb: number, wb: number): P2[] => {
    const base: P2[] = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; base.push([cx + wb * (2 * t - 1), yb + 3 * u * (1 - (2 * t - 1) ** 2)]); }
    return base;
  };
  if (o.hat === "shako" || o.hat === "shako_tall") {
    const tall = o.hat === "shako_tall", yb = crown + 0.25 * HH, ht = (tall ? 0.66 : 0.56) * HH, wb = 46 * u, wt = 52 * u;
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx + wt, yb - ht]]);
    p.shadedFill(body, "#3a3d47", "#24262d", light, wt, 0.4);
    if (tall) p.clip(body, () => p.band(R([[cx - wt - 5 * u, yb - ht + 0.07 * HH], [cx + wt + 5 * u, yb - ht + 0.07 * HH]]), "#e8c45a", 0.06 * HH, 1.5 * u));
    p.poly(body, null, ow);
    if (side) {
      p.poly(R([[cx + 36 * u, yb - 1 * u], [cx + 60 * u, yb + 8 * u], [cx + 34 * u, yb + 6 * u]]), "#16171b", 2.5 * u);
      const [tx, ty] = R([[cx + 24 * u, yb - ht - 6 * u]])[0];
      p.ell(tx, ty, 7 * u, 7 * u, "#2b7a4b", 2.5 * u);
    } else {
      const [px, py] = R([[cx + 3 * u * facing, yb + 3 * u]])[0];
      p.ell(px, py, 34 * u, 0.045 * HH, "#16171b", 2.5 * u, 0, 180, deg);
      const [bx, by] = R([[cx, yb - 0.45 * ht]])[0];
      p.ell(bx, by, 7 * u, 6 * u, tall ? "#e8c45a" : "#c9ccd2", 2 * u, 0, 360, deg);
      p.arc(bx, by, 3.5 * u, 2.8 * u, 200, 500, 1.6 * u);
      const [tx, ty] = R([[cx, yb - ht - 6 * u]])[0];
      p.ell(tx, ty, 7 * u, 7 * u, "#2b7a4b", 2.5 * u);
    }
  } else if (o.hat === "cap" || o.hat === "hair" || o.hat === "beanie") {
    const cut = crown + (o.hat === "cap" ? 0.3 : o.hat === "beanie" ? 0.36 : 0.42) * HH;
    const keep = (x: number, y: number) => y < cut || (side && o.hat === "hair" && x < cx - 6 * u && y < hc + 0.42 * H.b);
    const n = hp.length, startIdx = Math.max(0, hp.findIndex(([x, y], i) => keep(x, y) && !keep(hp[(i + n - 1) % n][0], hp[(i + n - 1) % n][1])));
    const arc = [...hp.slice(startIdx), ...hp.slice(0, startIdx)].filter(([x, y]) => keep(x, y))
      .map(([x, y]) => [cx + (x - cx) * 1.03, hc + (y - hc) * 1.03] as P2);
    if (arc.length < 3) return;
    if (o.hat === "hair") {
      const [x0, y0] = arc[arc.length - 1], [x1, y1] = arc[0];
      for (let i = 1; i < 6; i++) arc.push([x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6 + (i % 2 ? 4 * u : 0)]);
    }
    const col = o.hat === "hair" ? hcol : (o.cap ?? o.hatCol ?? "#3f6fb5");
    p.shadedFill(arc, col, mul(col, SH_FELT), light, H.a, 0.35);
    p.poly(arc, null, ow);
    if (o.hat === "hair") {
      const s = side ? -1 : facing || 1;
      p.stroke([[cx + s * 10 * u, cut - 30 * u], [cx + s * 2 * u, cut - 12 * u]], 1.2 * u);
    }
    if (o.hat === "beanie") {
      p.stroke(R([[cx - 0.5 * W, cut - 0.04 * HH], [cx, cut - 0.01 * HH], [cx + 0.5 * W, cut - 0.04 * HH]]), 0.08 * HH, shade(col, 0.78));
      const [tx, ty] = R([[cx + (side ? -6 : 2) * u, crown - 0.03 * HH]])[0];
      p.ell(tx, ty, 7 * u, 7 * u, shade(col, 0.9), 2.2 * u);
    }
    if (o.hat === "cap") {
      if (side) p.poly(R([[cx + 40 * u, cut - 2 * u], [cx + 74 * u, cut + 4 * u], [cx + 40 * u, cut + 6 * u]]), shade(col, 0.8), ow);
      else {
        const s = facing || (rnd(seed, 21) < 0.5 ? -1 : 1), [px, py] = R([[cx + s * 4 * u, cut + 1.5 * u]])[0];
        p.ell(px, py, 32 * u, 0.06 * HH, shade(col, 0.8), ow, 0, 180, deg);
      }
    }
  } else if (o.hat === "brim") {
    const yb = crown + 0.2 * HH, col = o.hatCol ?? "#2e2a36";
    const body = R([[cx - 0.31 * W, yb], [cx - 0.27 * W, yb - 0.3 * HH], [cx - 0.16 * W, yb - 0.44 * HH], [cx + 0.16 * W, yb - 0.44 * HH], [cx + 0.27 * W, yb - 0.3 * HH], [cx + 0.31 * W, yb]]);
    if (o.feather) { const f = R([[cx + 0.12 * W, yb - 0.32 * HH], [cx - 0.2 * W, yb - 0.62 * HH], [cx - 0.5 * W, yb - 0.52 * HH], [cx - 0.3 * W, yb - 0.42 * HH]]); p.poly(f, o.feather, ow * 0.8); }
    p.shadedFill(body, col, mul(col, SH_FELT), light, 0.3 * W, 0.4);
    p.clip(body, () => p.band(R([[cx - 0.4 * W, yb - 0.08 * HH], [cx + 0.4 * W, yb - 0.08 * HH]]), o.cap ?? "#c9a24a", 0.08 * HH, 0.8 * u));
    p.poly(body, null, ow);
    const [bx, by] = R([[cx, yb + 1 * u]])[0];
    p.ell(bx, by, 0.66 * W, 0.075 * HH, shade(col, 0.85), ow, 0, 360, deg);
  } else if (o.hat === "crown") {
    const yb = crown + 0.14 * HH, ht = 0.34 * HH, w = 0.34 * W;
    const body = R([[cx - w, yb], [cx - w * 1.08, yb - ht], [cx - w * 0.55, yb - ht * 0.6], [cx, yb - ht * 1.12], [cx + w * 0.55, yb - ht * 0.6], [cx + w * 1.08, yb - ht], [cx + w, yb]]);
    p.shadedFill(body, "#f2c445", "#c08a2a", light, w, 0.4);
    p.poly(body, null, ow);
    for (const [k, c] of [[-0.55, "#d23b3b"], [0, "#3f6fb5"], [0.55, "#d23b3b"]] as const) { const [jx, jy] = R([[cx + k * w, yb - 0.12 * HH]])[0]; p.ell(jx, jy, 4.5 * u, 4.5 * u, c, 1.6 * u); }
    for (const k of [-1.08, 0, 1.08]) { const [jx, jy] = R([[cx + k * w, yb - ht * (k ? 1 : 1.12)]])[0]; p.ell(jx, jy, 4 * u, 4 * u, "#f7e08a", 1.6 * u); }
  } else if (o.hat === "tophat") {
    const yb = crown + 0.22 * HH, ht = 0.8 * HH, wb = 0.31 * W, wt = 0.33 * W, col = o.hatCol ?? "#2e2a36";
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx + wt, yb - ht]]);
    p.shadedFill(body, col, mul(col, SH_FELT), light, wt, 0.4);
    p.clip(body, () => p.band(R([[cx - wt - 4 * u, yb - 0.13 * HH], [cx + wt + 4 * u, yb - 0.13 * HH]]), o.cap ?? shade(o.jacket, 0.9), 0.14 * HH, 0.8 * u));
    p.poly(body, null, ow);
    const [bx, by] = R([[cx, yb + 1 * u]])[0];
    p.ell(bx, by, 0.45 * W, 0.05 * HH, "#1d1b22", ow, 0, 360, deg);
  } else if (o.hat === "bonnet") {
    const [bx, by] = R([[cx + (side ? 6 * u : 0), crown + 0.16 * HH]])[0];
    p.arc(bx, by, 0.5 * W, 0.2 * HH, 200, 340, 7 * u, BONNET_BRIM);
    p.arc(bx, by, 0.5 * W + 3.5 * u, 0.2 * HH + 3.5 * u, 200, 340, 1.2 * u);
    const cy = hc + H.b * 0.98;
    p.stroke([[cx - 14 * u, cy - 4 * u], [cx, cy + 2 * u], [cx + 14 * u, cy - 4 * u]], 2 * u, BONNET_BRIM);
  // ---- v2.0 + v3.0 built-in hairstyles ----
  } else if (o.hat === "hair_spiky") {
    const yb = crown + 0.36 * HH;
    const pts = R([
      [cx - 50 * u, yb + 12 * u], [cx - 60 * u, yb - 12 * u], [cx - 44 * u, yb - 16 * u],
      [cx - 46 * u, yb - 46 * u], [cx - 24 * u, yb - 28 * u], [cx - 12 * u, yb - 58 * u],
      [cx + 6 * u, yb - 32 * u], [cx + 22 * u, yb - 56 * u], [cx + 30 * u, yb - 24 * u],
      [cx + 48 * u, yb - 40 * u], [cx + 46 * u, yb - 8 * u], [cx + 54 * u, yb + 10 * u],
      [cx + 42 * u, yb + 14 * u], [cx + 36 * u, yb - 4 * u], [cx + 16 * u, yb - 8 * u],
      [cx, yb - 2 * u], [cx - 20 * u, yb - 8 * u], [cx - 38 * u, yb + 2 * u],
    ]);
    p.shadedFill(pts, hcol, mul(hcol, SH_FELT), light, H.a * 1.15, 0.38);
    // Crisp cartoon rim highlight streaks along lit spikes
    p.stroke(R([[cx - 41 * u, yb - 36 * u], [cx - 35 * u, yb - 20 * u]]), 3.0 * u, mix(hcol, WHITE, 0.45));
    p.stroke(R([[cx - 12 * u, yb - 48 * u], [cx - 10 * u, yb - 28 * u]]), 3.0 * u, mix(hcol, WHITE, 0.45));
    p.poly(pts, null, ow);
  } else if (o.hat === "hair_short_curly") {
    // Neat cropped wavy/curly hair hugging the scalp & temples (like street-vendor reference!)
    const yb = crown + 0.34 * HH;
    const pts = R([
      [cx - 48 * u, yb + 8 * u], [cx - 52 * u, yb - 6 * u], [cx - 44 * u, yb - 20 * u],
      [cx - 32 * u, yb - 32 * u], [cx - 14 * u, yb - 38 * u], [cx, yb - 36 * u],
      [cx + 14 * u, yb - 38 * u], [cx + 32 * u, yb - 32 * u], [cx + 44 * u, yb - 20 * u],
      [cx + 52 * u, yb - 6 * u], [cx + 48 * u, yb + 8 * u],
      [cx + 40 * u, yb + 2 * u], [cx + 32 * u, yb - 10 * u], [cx + 16 * u, yb - 14 * u],
      [cx, yb - 12 * u], [cx - 16 * u, yb - 14 * u], [cx - 32 * u, yb - 10 * u], [cx - 40 * u, yb + 2 * u],
    ]);
    p.shadedFill(pts, hcol, mul(hcol, SH_FELT), light, H.a, 0.35);
    p.arc(cx - 10 * u, yb - 24 * u, 20 * u, 6 * u, 195, 290, 2.8 * u, mix(hcol, WHITE, 0.45));
    p.poly(pts, null, ow);
  } else if (o.hat === "hair_curly") {
    // Neat textured curly hair crown hugging the forehead & temples (like street-vendor reference)
    const yb = crown + 0.34 * HH;
    const puffs: [number, number, number][] = [[-44, 6, 15], [-38, -12, 18], [-20, -24, 20], [0, -28, 21], [20, -24, 20], [38, -12, 18], [44, 6, 15]];
    for (const [dx, dy, r] of puffs) {
      const [px, py] = R([[cx + dx * u, yb + dy * u]])[0];
      p.ell(px, py, r * u, r * 0.85 * u, hcol, ow * 0.88);
    }
    // Clean inner fill + subtle specular sheen
    const inner = R([[cx - 42 * u, yb + 4 * u], [cx - 34 * u, yb - 18 * u], [cx, yb - 24 * u], [cx + 34 * u, yb - 18 * u], [cx + 42 * u, yb + 4 * u], [cx + 24 * u, yb - 6 * u], [cx, yb - 8 * u], [cx - 24 * u, yb - 6 * u]]);
    p.shadedFill(inner, hcol, mul(hcol, SH_FELT), light, H.a, 0.35);
    p.arc(cx - 8 * u, yb - 16 * u, 24 * u, 8 * u, 195, 290, 2.6 * u, mix(hcol, WHITE, 0.42));
  } else if (o.hat === "hair_bun") {
    drawHairCap(p, hp, H, cx, hc, crown + 0.38 * HH, hcol, light, ow, side, true);
    const [bx, by] = R([[cx + (side ? -26 * u : 0), crown - 14 * u]])[0];
    p.ell(bx, by, 21 * u, 19 * u, hcol, ow * 0.9);
    p.band(R([[cx + (side ? -34 : -14) * u, crown - 2 * u], [cx + (side ? -16 : 14) * u, crown - 2 * u]]), o.accent ?? o.cap ?? "#d94a4a", 5 * u, 1.4 * u, "round");
  } else if (o.hat === "hair_ponytail" || o.hat === "hair_bob") {
    drawHairCap(p, hp, H, cx, hc, crown + 0.38 * HH, hcol, light, ow, side, true);
    const s = side ? -1 : facing || 1;
    p.stroke([[cx + s * 12 * u, crown + 0.14 * HH], [cx + s * 2 * u, crown + 0.32 * HH]], 1.4 * u);
  } else if (o.hat === "hair_bald_tuft") {
    // shiny bald highlight on crown + side hair tufts
    p.arc(cx - 12 * u, crown + 16 * u, 18 * u, 8 * u, 205, 290, 3.2 * u, "rgba(255,255,255,0.65)");
    const sides = side ? [-1] : [-1, 1];
    for (const s of sides) {
      const [tx, ty] = R([[cx + s * 49 * u, hc - 6 * u]])[0];
      p.ell(tx, ty, 13 * u, 16 * u, hcol, ow * 0.8);
      p.ell(tx + s * 4 * u, ty - 12 * u, 9 * u, 10 * u, hcol, ow * 0.75);
    }
  } else if (o.hat === "hair_pompadour") {
    drawHairCap(p, hp, H, cx, hc, crown + 0.34 * HH, hcol, light, ow, side, false);
    const s = side ? 1 : facing || 1;
    const wave = R([
      [cx - 40 * u * s, crown + 22 * u], [cx - 28 * u * s, crown - 14 * u], [cx + 12 * u * s, crown - 34 * u],
      [cx + 56 * u * s, crown - 22 * u], [cx + 48 * u * s, crown + 8 * u], [cx + 10 * u * s, crown + 18 * u],
    ]);
    p.shadedFill(wave, hcol, mul(hcol, SH_FELT), light, 42 * u, 0.35);
    p.poly(wave, null, ow);
    p.arc(cx + 10 * u * s, crown - 12 * u, 20 * u, 9 * u, 200, 330, 2.4 * u, mix(hcol, WHITE, 0.32));
  } else if (o.hat === "hair_messy") {
    const yb = crown + 0.34 * HH;
    const pts = R([
      [cx - 52 * u, yb + 10 * u], [cx - 64 * u, yb - 8 * u], [cx - 44 * u, yb - 14 * u],
      [cx - 54 * u, yb - 36 * u], [cx - 24 * u, yb - 26 * u], [cx - 18 * u, yb - 54 * u],
      [cx + 4 * u, yb - 32 * u], [cx + 22 * u, yb - 52 * u], [cx + 26 * u, yb - 24 * u],
      [cx + 58 * u, yb - 34 * u], [cx + 44 * u, yb - 8 * u], [cx + 62 * u, yb + 4 * u],
      [cx + 44 * u, yb + 12 * u], [cx + 16 * u, yb - 2 * u], [cx - 6 * u, yb + 10 * u], [cx - 26 * u, yb - 2 * u],
    ]);
    p.shadedFill(pts, hcol, mul(hcol, SH_FELT), light, H.a, 0.35);
    p.poly(pts, null, ow);
  // ---- v2.0 built-in modern / profession / cultural headwear ----
  } else if (o.hat === "hijab") {
    const col = o.hatCol ?? o.cap ?? o.accent ?? "#3f6fb5";
    const cut = crown + 0.3 * HH;
    const keep = (x: number, y: number) => y < cut;
    const n = hp.length, startIdx = Math.max(0, hp.findIndex(([x, y], i) => keep(x, y) && !keep(hp[(i + n - 1) % n][0], hp[(i + n - 1) % n][1])));
    const arc = [...hp.slice(startIdx), ...hp.slice(0, startIdx)].filter(([x, y]) => keep(x, y))
      .map(([x, y]) => [cx + (x - cx) * 1.08, hc + (y - hc) * 1.08] as P2);
    if (arc.length >= 3) {
      p.shadedFill(arc, col, mul(col, SH_CLOTH), light, H.a, 0.35);
      p.poly(arc, null, ow * 0.9);
      // subtle inner underscarf rim
      p.arc(cx, hc - 4 * u, H.a * 0.88, H.b * 0.84, 200, 340, 3.2 * u, shade(col, 0.78));
    }
  } else if (o.hat === "hardhat") {
    const col = o.hatCol ?? o.cap ?? "#f2c14e", yb = crown + 0.28 * HH;
    const dome = R(ellPts(cx, yb, 54 * u, 42 * u, 180, 360, 0, 24));
    p.shadedFill(dome, col, mul(col, SH_FELT), light, 52 * u, 0.35);
    p.poly(dome, null, ow);
    // raised center safety crest
    p.poly(R([[cx - 9 * u, yb - 12 * u], [cx - 7 * u, yb - 46 * u], [cx + 7 * u, yb - 46 * u], [cx + 9 * u, yb - 12 * u]]), shade(col, 1.06), ow * 0.7);
    if (side) p.poly(R([[cx - 56 * u, yb - 4 * u], [cx + 72 * u, yb - 2 * u], [cx + 68 * u, yb + 7 * u], [cx - 54 * u, yb + 5 * u]]), shade(col, 0.88), ow * 0.9);
    else {
      const [bx, by] = R([[cx, yb + 2 * u]])[0];
      p.ell(bx, by, 62 * u, 8 * u, shade(col, 0.88), ow * 0.9, 0, 360, deg);
    }
  } else if (o.hat === "pilot_goggles") {
    const col = o.hatCol ?? "#6a4228", cut = crown + 0.36 * HH;
    drawHairCap(p, hp, H, cx, hc, cut, col, light, ow, side, false);
    // leather ear flaps
    const sides = side ? [-1] : [-1, 1];
    for (const s of sides) p.poly(R([[cx + s * 46 * u, cut - 4 * u], [cx + s * 56 * u, cut + 26 * u], [cx + s * 42 * u, cut + 30 * u], [cx + s * 38 * u, cut + 2 * u]]), col, ow * 0.8);
    // forehead strap + twin brass goggles
    p.band(R([[cx - 48 * u, cut - 10 * u], [cx + 48 * u, cut - 10 * u]]), "#2a2422", 6 * u, 1.4 * u);
    const gxList = side ? [24] : [-17, 17];
    for (const gx of gxList) {
      const [px, py] = R([[cx + gx * u, cut - 10 * u]])[0];
      p.ell(px, py, 13 * u, 11 * u, "#c9a24a", 2.6 * u);
      p.ell(px, py, 8.5 * u, 7 * u, "#8fd6f2", 2 * u);
      p.dot(px - 3 * u, py - 2 * u, 2.2 * u, WHITE);
    }
  } else if (o.hat === "chef_hat") {
    const yb = crown + 0.24 * HH, wb = 44 * u;
    const puffs: [number, number, number][] = [[-26, -42, 24], [0, -52, 28], [26, -42, 24], [-34, -24, 18], [34, -24, 18]];
    for (const [dx, dy, r] of puffs) {
      const [px, py] = R([[cx + dx * u, yb + dy * u]])[0];
      p.ell(px, py, r * u, r * 0.9 * u, "#f7f4ec", ow * 0.85);
    }
    const band = R([...sag(yb, wb).reverse(), [cx - wb, yb - 24 * u], [cx + wb, yb - 24 * u]]);
    p.shadedFill(band, "#f7f4ec", "#dcd6c8", light, wb, 0.35);
    p.poly(band, null, ow);
    for (const dx of [-18, 0, 18]) p.stroke(R([[cx + dx * u, yb - 24 * u], [cx + dx * u, yb - 42 * u]]), 2 * u, "#c4bdb0");
  } else if (o.hat === "beret") {
    const col = o.hatCol ?? o.cap ?? "#8c3b4a", yb = crown + 0.2 * HH;
    const [bx, by] = R([[cx - 6 * u, yb - 10 * u]])[0];
    p.ell(bx, by, 58 * u, 20 * u, col, ow, 0, 360, deg - 10);
    p.stroke(R([[cx - 8 * u, yb - 30 * u], [cx - 12 * u, yb - 40 * u]]), 4 * u, INK);
  } else if (o.hat === "headphones") {
    if (o.hair) drawHairCap(p, hp, H, cx, hc, crown + 0.38 * HH, o.hair, light, ow, side, true);
    const col = o.hatCol ?? o.cap ?? "#2e3440", acc = o.accent ?? "#e05a47";
    const [ax, ay] = R([[cx, hc - 4 * u]])[0];
    p.arc(ax, ay, H.a * 1.12, H.b * 1.12, 188, 352, 9 * u, INK);
    p.arc(ax, ay, H.a * 1.12, H.b * 1.12, 188, 352, 5.5 * u, col);
    if (side) {
      const [ex, ey] = R([[cx - 8 * u, hc + 4 * u]])[0];
      p.ell(ex, ey, 14 * u, 20 * u, col, ow * 0.85);
      p.ell(ex, ey, 7 * u, 11 * u, acc, 2 * u);
    } else {
      for (const s of [-1, 1]) {
        const [ex, ey] = R([[cx + s * 54 * u, hc + 2 * u]])[0];
        p.ell(ex, ey, 11 * u, 20 * u, col, ow * 0.85);
        p.stroke(R([[cx + s * 58 * u, hc - 8 * u], [cx + s * 58 * u, hc + 12 * u]]), 3 * u, acc);
      }
    }
  } else if (o.hat === "headband") {
    if (o.hair) drawHairCap(p, hp, H, cx, hc, crown + 0.34 * HH, o.hair, light, ow, side, true);
    const col = o.cap ?? o.hatCol ?? "#d93b3b", yb = crown + 0.3 * HH;
    p.band(R([[cx - 48 * u, yb], [cx, yb + 3 * u], [cx + 48 * u, yb]]), col, 11 * u, 2 * u, "round");
  } else if (o.hat === "fedora") {
    const col = o.hatCol ?? "#4a4340", yb = crown + 0.22 * HH;
    const body = R([[cx - 42 * u, yb], [cx - 34 * u, yb - 36 * u], [cx - 12 * u, yb - 42 * u], [cx, yb - 35 * u], [cx + 12 * u, yb - 42 * u], [cx + 34 * u, yb - 36 * u], [cx + 42 * u, yb]]);
    p.shadedFill(body, col, mul(col, SH_FELT), light, 42 * u, 0.35);
    p.clip(body, () => p.band(R([[cx - 46 * u, yb - 8 * u], [cx + 46 * u, yb - 8 * u]]), o.cap ?? "#c9a24a", 9 * u, 1.2 * u));
    p.poly(body, null, ow);
    const [bx, by] = R([[cx + (side ? 6 * u : 0), yb + 2 * u]])[0];
    p.ell(bx, by, 62 * u, 8.5 * u, shade(col, 0.82), ow, 0, 360, deg + (side ? 4 : -3));
  } else if (o.hat === "mortarboard") {
    const col = o.hatCol ?? "#262833", yb = crown + 0.22 * HH;
    const skull = R([...sag(yb, 38 * u).reverse(), [cx - 34 * u, yb - 18 * u], [cx + 34 * u, yb - 18 * u]]);
    p.poly(skull, col, ow * 0.9);
    const board = R([[cx, yb - 32 * u], [cx + 68 * u, yb - 18 * u], [cx, yb - 6 * u], [cx - 68 * u, yb - 18 * u]]);
    p.shadedFill(board, col, "#171820", light, 60 * u, 0.35);
    p.poly(board, null, ow);
    const tas = o.accent ?? "#e8c45a";
    p.stroke(R([[cx, yb - 19 * u], [cx + 44 * u, yb - 14 * u], [cx + 50 * u, yb + 18 * u]]), 3.2 * u, tas);
    p.ell(...R([[cx + 50 * u, yb + 22 * u]])[0], 5 * u, 7 * u, tas, 1.6 * u);
  } else if (o.hat === "turban") {
    const col = o.hatCol ?? o.cap ?? "#e9e2d0", yb = crown + 0.28 * HH;
    const wrap = R(ellPts(cx, yb - 18 * u, 56 * u, 36 * u, 0, 360, 0, 36));
    p.shadedFill(wrap, col, mul(col, SH_CLOTH), light, 52 * u, 0.35);
    p.poly(wrap, null, ow);
    p.stroke(R([[cx - 46 * u, yb - 8 * u], [cx + 34 * u, yb - 34 * u]]), 3.2 * u, INK);
    p.stroke(R([[cx + 46 * u, yb - 8 * u], [cx - 34 * u, yb - 34 * u]]), 3.2 * u, INK);
    const [gx, gy] = R([[cx + (side ? 30 * u : 0), yb - 20 * u]])[0];
    p.ell(gx, gy, 8 * u, 11 * u, o.accent ?? "#c4482c", 2.2 * u);
  } else if (o.hat === "peci") {
    const col = o.hatCol ?? "#1e1d24", yb = crown + 0.26 * HH, ht = 36 * u, w = 45 * u;
    const body = R([...sag(yb, w).reverse(), [cx - w * 0.94, yb - ht], [cx, yb - ht - 6 * u], [cx + w * 0.94, yb - ht]]);
    p.shadedFill(body, col, "#111016", light, w, 0.4);
    p.poly(body, null, ow);
    p.stroke(R([[cx - w * 0.7, yb - ht + 6 * u], [cx + w * 0.7, yb - ht + 6 * u]]), 2 * u, "rgba(255,255,255,0.16)");
  // ---- v2.1 expanded hairstyles & themed headwear ----
  } else if (o.hat === "hair_afro") {
    drawHairCap(p, hp, H, cx, hc, crown + 0.28 * HH, hcol, light, ow * 0.75, side, true);
  } else if (o.hat === "hair_pigtails" || o.hat === "hair_long") {
    drawHairCap(p, hp, H, cx, hc, crown + 0.36 * HH, hcol, light, ow, side, true);
  } else if (o.hat === "hair_sidepart") {
    drawHairCap(p, hp, H, cx, hc, crown + 0.34 * HH, hcol, light, ow, side, false);
    const s = side ? 1 : facing || 1;
    p.stroke(R([[cx - 20 * u * s, crown + 0.1 * HH], [cx - 26 * u * s, crown + 0.32 * HH]]), 2.2 * u, skin_part(hcol));
    p.arc(cx + 12 * u * s, crown + 0.16 * HH, 24 * u, 9 * u, 195, 335, 2.2 * u, mix(hcol, WHITE, 0.25));
  } else if (o.hat === "blangkon") {
    const col = o.hatCol ?? "#6b4426", yb = crown + 0.3 * HH, w = 48 * u;
    const body = R([...sag(yb, w).reverse(), [cx - w * 0.9, yb - 24 * u], [cx, yb - 32 * u], [cx + w * 0.9, yb - 24 * u]]);
    p.shadedFill(body, col, mul(col, SH_CLOTH), light, w, 0.35);
    p.clip(body, () => {
      for (let i = -3; i <= 3; i++) p.stroke(R([[cx + i * 14 * u, yb - 32 * u], [cx + (i + 1.5) * 14 * u, yb + 6 * u]]), 3 * u, o.accent ?? "#d4a644");
    });
    p.poly(body, null, ow);
    // iconic front batik fold V
    p.poly(R([[cx - 16 * u, yb - 4 * u], [cx, yb - 16 * u], [cx + 16 * u, yb - 4 * u], [cx, yb + 3 * u]]), shade(col, 0.8), 2 * u);
  } else if (o.hat === "caping") {
    const col = o.hatCol ?? "#dfb872", yb = crown + 0.26 * HH;
    const cone = R([[cx - 78 * u, yb + 6 * u], [cx, yb - 44 * u], [cx + 78 * u, yb + 6 * u], [cx, yb + 14 * u]]);
    p.shadedFill(cone, col, mul(col, SH_FELT), light, 65 * u, 0.35);
    p.poly(cone, null, ow);
    for (const dx of [-42, -18, 18, 42]) p.stroke(R([[cx, yb - 42 * u], [cx + dx * u, yb + 8 * u]]), 1.6 * u, shade(col, 0.72));
  } else if (o.hat === "cowboy") {
    const col = o.hatCol ?? "#8a5a34", yb = crown + 0.22 * HH;
    const body = R([[cx - 38 * u, yb], [cx - 32 * u, yb - 36 * u], [cx - 12 * u, yb - 42 * u], [cx, yb - 33 * u], [cx + 12 * u, yb - 42 * u], [cx + 32 * u, yb - 36 * u], [cx + 38 * u, yb]]);
    p.shadedFill(body, col, mul(col, SH_FELT), light, 38 * u, 0.35);
    p.clip(body, () => p.band(R([[cx - 42 * u, yb - 7 * u], [cx + 42 * u, yb - 7 * u]]), o.cap ?? "#3a2518", 8 * u, 1.2 * u));
    p.poly(body, null, ow);
    // wide curved-up cowboy brim
    const brim = R([[cx - 74 * u, yb - 10 * u], [cx - 48 * u, yb + 6 * u], [cx, yb + 9 * u], [cx + 48 * u, yb + 6 * u], [cx + 74 * u, yb - 10 * u], [cx + 68 * u, yb - 2 * u], [cx + 44 * u, yb + 12 * u], [cx, yb + 14 * u], [cx - 44 * u, yb + 12 * u], [cx - 68 * u, yb - 2 * u]]);
    p.poly(brim, shade(col, 0.86), ow * 0.9);
  } else if (o.hat === "pirate_hat") {
    const col = o.hatCol ?? "#232028", yb = crown + 0.24 * HH;
    const tri = R([[cx - 72 * u, yb + 2 * u], [cx - 44 * u, yb - 44 * u], [cx, yb - 54 * u], [cx + 44 * u, yb - 44 * u], [cx + 72 * u, yb + 2 * u], [cx + 42 * u, yb + 10 * u], [cx - 42 * u, yb + 10 * u]]);
    p.shadedFill(tri, col, "#110f14", light, 60 * u, 0.35);
    p.poly(tri, null, ow);
    // gold trim + skull dot emblem
    p.stroke(R([[cx - 60 * u, yb - 2 * u], [cx - 38 * u, yb - 38 * u], [cx, yb - 46 * u], [cx + 38 * u, yb - 38 * u], [cx + 60 * u, yb - 2 * u]]), 3 * u, "#e8bc4c");
    const [sx, sy] = R([[cx, yb - 20 * u]])[0];
    p.ell(sx, sy, 9 * u, 9 * u, "#f4f1ea", 2 * u);
    p.stroke(R([[cx - 12 * u, yb - 12 * u], [cx + 12 * u, yb - 28 * u]]), 2.6 * u, "#f4f1ea");
    p.stroke(R([[cx + 12 * u, yb - 12 * u], [cx - 12 * u, yb - 28 * u]]), 2.6 * u, "#f4f1ea");
  } else if (o.hat === "wizard_hat") {
    const col = o.hatCol ?? "#3a2e7a", yb = crown + 0.22 * HH;
    const cone = R([[cx - 46 * u, yb], [cx - 12 * u, yb - 86 * u], [cx + 22 * u, yb - 96 * u], [cx + 10 * u, yb - 64 * u], [cx + 46 * u, yb]]);
    p.shadedFill(cone, col, mul(col, SH_FELT), light, 55 * u, 0.35);
    p.poly(cone, null, ow);
    p.band(R([[cx - 46 * u, yb - 7 * u], [cx + 46 * u, yb - 7 * u]]), o.accent ?? "#e8bc4c", 9 * u, 1.4 * u);
    const [bx, by] = R([[cx, yb + 2 * u]])[0];
    p.ell(bx, by, 72 * u, 11 * u, shade(col, 0.85), ow, 0, 360, deg);
    const [sx, sy] = R([[cx - 4 * u, yb - 36 * u]])[0];
    p.ell(sx, sy, 7 * u, 7 * u, "#ffd84a", 1.6 * u);
  } else if (o.hat === "party_hat") {
    const col = o.hatCol ?? o.accent ?? "#e84a5f", yb = crown + 0.2 * HH;
    const cone = R([[cx - 32 * u, yb], [cx, yb - 72 * u], [cx + 32 * u, yb]]);
    p.shadedFill(cone, col, mul(col, SH_FELT), light, 36 * u, 0.35);
    p.clip(cone, () => {
      for (const dy of [-18, -40]) p.band(R([[cx - 34 * u, yb + dy * u], [cx + 34 * u, yb + dy * u]]), "#ffd84a", 7 * u, 1 * u);
    });
    p.poly(cone, null, ow);
    const [px, py] = R([[cx, yb - 76 * u]])[0];
    p.ell(px, py, 9 * u, 9 * u, "#ffd84a", 2.2 * u);
  }
};

const skin_part = (hcol: string) => mix(hcol, WHITE, 0.45);

const hasFrontBrim = (hat?: string | null) =>
  !!hat && ["shako", "shako_tall", "brim", "tophat", "hardhat", "fedora", "pilot_goggles", "mortarboard", "peci", "turban", "chef_hat", "blangkon", "caping", "cowboy", "pirate_hat", "wizard_hat"].includes(hat);

// ---------------- outfit styles & hand props ----------------
const drawOutfitStyle = (p: Pen, o: Outfit, tcx: number, chin: number, torsoBot: number, T: Blob, HH: number, u: number, facing: number, side: boolean) => {
  const st = o.style;
  if (!st || st === "cape") return;
  const acc = o.accent ?? o.cap ?? "#c4482c";
  const shirt = o.shirt ?? "#f4f1ea";
  const fx = side ? tcx + 0.65 * T.a : tcx + 4 * u * facing;
  if (st === "lab_coat") {
    p.poly([[fx - 18 * u, chin - 4 * u], [fx + 18 * u, chin - 4 * u], [fx + 9 * u, torsoBot + 8 * u], [fx - 9 * u, torsoBot + 8 * u]], shirt, 2 * u);
    // tie inside open lab coat
    p.poly([[fx - 4 * u, chin + 4 * u], [fx + 4 * u, chin + 4 * u], [fx + 6 * u, chin + 0.56 * HH], [fx, chin + 0.68 * HH], [fx - 6 * u, chin + 0.56 * HH]], acc, 1.8 * u);
    // lapels
    p.stroke([[fx - 18 * u, chin], [fx - 11 * u, chin + 0.44 * HH], [fx - 9 * u, torsoBot]], 2.4 * u);
    p.stroke([[fx + 18 * u, chin], [fx + 11 * u, chin + 0.44 * HH], [fx + 9 * u, torsoBot]], 2.4 * u);
    // pocket + pens
    const px = side ? tcx + 0.2 * T.a : tcx - 0.42 * T.a, py = chin + 0.38 * HH;
    p.poly(rrect(px - 10 * u, py, px + 10 * u, py + 15 * u, 2 * u), shade(o.jacket, 0.93), 1.8 * u);
    p.stroke([[px - 4 * u, py], [px - 6 * u, py - 9 * u]], 2.4 * u, "#2f4f9a");
    p.stroke([[px + 3 * u, py], [px + 5 * u, py - 8 * u]], 2.4 * u, "#c4482c");
  } else if (st === "suit_tie") {
    p.poly([[fx - 18 * u, chin - 6 * u], [fx + 18 * u, chin - 6 * u], [fx, chin + 0.52 * HH]], shirt, 2.2 * u);
    p.poly([[fx - 4 * u, chin + 4 * u], [fx + 4 * u, chin + 4 * u], [fx + 6.5 * u, chin + 0.46 * HH], [fx, chin + 0.56 * HH], [fx - 6.5 * u, chin + 0.46 * HH]], acc, 1.8 * u);
    // notched lapels
    p.poly([[fx - 18 * u, chin - 2 * u], [fx - 26 * u, chin + 0.24 * HH], [fx, chin + 0.52 * HH]], shade(o.jacket, 0.85), 1.8 * u);
    p.poly([[fx + 18 * u, chin - 2 * u], [fx + 26 * u, chin + 0.24 * HH], [fx, chin + 0.52 * HH]], shade(o.jacket, 0.85), 1.8 * u);
  } else if (st === "bowtie") {
    p.poly([[fx - 16 * u, chin - 6 * u], [fx + 16 * u, chin - 6 * u], [fx, chin + 0.34 * HH]], shirt, 2 * u);
    const by = chin + 0.1 * HH;
    p.poly([[fx - 14 * u, by - 7 * u], [fx - 2 * u, by], [fx - 14 * u, by + 7 * u]], acc, 1.8 * u);
    p.poly([[fx + 14 * u, by - 7 * u], [fx + 2 * u, by], [fx + 14 * u, by + 7 * u]], acc, 1.8 * u);
    p.ell(fx, by, 4 * u, 4 * u, shade(acc, 0.85), 1.6 * u);
  } else if (st === "vest") {
    p.poly([[fx - 18 * u, chin - 6 * u], [fx + 18 * u, chin - 6 * u], [fx, chin + 0.38 * HH]], shirt, 2 * u);
    p.poly([[tcx - 0.65 * T.a, chin + 0.12 * HH], [tcx + 0.65 * T.a, chin + 0.12 * HH], [tcx + 0.72 * T.a, torsoBot], [tcx - 0.72 * T.a, torsoBot]], acc, 2 * u);
    p.poly([[fx - 15 * u, chin + 0.1 * HH], [fx + 15 * u, chin + 0.1 * HH], [fx, chin + 0.42 * HH]], shirt, 1.8 * u);
  } else if (st === "overalls") {
    // shirt top + overall bib + dual straps + brass buttons
    p.poly([[tcx - 1.2 * T.a, chin - 10 * u], [tcx + 1.2 * T.a, chin - 10 * u], [tcx + 1.2 * T.a, chin + 0.36 * HH], [tcx - 1.2 * T.a, chin + 0.36 * HH]], shirt, 0);
    p.poly([[tcx - 0.68 * T.a, chin + 0.28 * HH], [tcx + 0.68 * T.a, chin + 0.28 * HH], [tcx + 0.85 * T.a, torsoBot + 10 * u], [tcx - 0.85 * T.a, torsoBot + 10 * u]], o.jacket, 2.2 * u);
    for (const s of [-1, 1]) {
      const sx = tcx + s * 0.44 * T.a;
      p.band([[sx, chin - 4 * u], [sx, chin + 0.34 * HH]], o.jacket, 11 * u, 1.8 * u);
      p.dot(sx, chin + 0.34 * HH, 4 * u, INK); p.dot(sx, chin + 0.34 * HH, 3 * u, "#e8bc4c");
    }
    p.poly(rrect(fx - 14 * u, chin + 0.48 * HH, fx + 14 * u, chin + 0.68 * HH, 3 * u), shade(o.jacket, 0.9), 1.8 * u);
  } else if (st === "apron") {
    const apCol = o.accent ?? "#f4efe4";
    p.poly([[tcx - 0.68 * T.a, chin + 0.24 * HH], [tcx + 0.68 * T.a, chin + 0.24 * HH], [tcx + 0.84 * T.a, torsoBot + 8 * u], [tcx - 0.84 * T.a, torsoBot + 8 * u]], apCol, 2.2 * u);
    p.band([[tcx - 1.2 * T.a, torsoBot - 0.34 * HH], [tcx + 1.2 * T.a, torsoBot - 0.34 * HH]], shade(apCol, 0.86), 6 * u, 1.5 * u);
    p.poly(rrect(fx - 16 * u, torsoBot - 0.24 * HH, fx + 16 * u, torsoBot - 0.06 * HH, 2 * u), shade(apCol, 0.92), 1.8 * u);
  } else if (st === "uniform_medals") {
    // shoulder epaulettes + double breasted line + colorful medal ribbon bar
    for (const s of [-1, 1]) p.band([[tcx + s * 0.48 * T.a, chin + 0.08 * HH], [tcx + s * 0.96 * T.a, chin + 0.14 * HH]], "#e8bc4c", 8 * u, 1.8 * u, "round");
    p.band([[tcx - 1.2 * T.a, torsoBot - 0.28 * HH], [tcx + 1.2 * T.a, torsoBot - 0.28 * HH]], "#2b2422", 10 * u, 1.8 * u);
    p.poly(rrect(fx - 7 * u, torsoBot - 0.34 * HH, fx + 7 * u, torsoBot - 0.22 * HH, 2 * u), "#e8bc4c", 1.8 * u);
    const mx = side ? tcx + 0.3 * T.a : tcx - 0.42 * T.a, my = chin + 0.26 * HH;
    const cols = ["#d23b3b", "#f2c445", "#2f6fb5", "#2e7d5b"];
    cols.forEach((c, idx) => p.poly(rrect(mx + (idx - 1.5) * 6.5 * u, my, mx + (idx - 0.5) * 6.5 * u, my + 8 * u, 1 * u), c, 1.2 * u));
  } else if (st === "hoodie") {
    p.arc(fx, chin + 0.08 * HH, 26 * u, 14 * u, 15, 165, 5 * u, shade(o.jacket, 0.82));
    for (const s of [-1, 1]) {
      p.stroke([[fx + s * 9 * u, chin + 0.14 * HH], [fx + s * 10 * u, chin + 0.44 * HH]], 3 * u, "#f4f1ea");
      p.dot(fx + s * 10 * u, chin + 0.45 * HH, 2.5 * u, "#f4f1ea");
    }
    p.poly([[fx - 26 * u, torsoBot - 0.26 * HH], [fx + 26 * u, torsoBot - 0.26 * HH], [fx + 32 * u, torsoBot - 0.04 * HH], [fx - 32 * u, torsoBot - 0.04 * HH]], shade(o.jacket, 0.9), 2 * u);
  } else if (st === "striped_shirt") {
    for (let i = 0; i < 6; i++) {
      const y = chin + 0.08 * HH + i * 0.18 * HH;
      p.band([[tcx - 1.2 * T.a, y], [tcx + 1.2 * T.a, y]], o.accent ?? "#f4f1ea", 8.5 * u, 1.2 * u);
    }
  } else if (st === "suspenders") {
    for (const s of [-1, 1]) {
      const sx = tcx + s * 0.36 * T.a;
      p.band([[sx, chin - 4 * u], [sx, torsoBot + 6 * u]], acc, 8 * u, 1.8 * u);
      p.poly(rrect(sx - 5 * u, torsoBot - 0.26 * HH, sx + 5 * u, torsoBot - 0.18 * HH, 1 * u), "#e8bc4c", 1.4 * u);
    }
  } else if (st === "sarung_batik") {
    // traditional diagonal woven sash + geometric batik lower wrap
    p.band([[tcx - 0.95 * T.a, chin + 0.02 * HH], [tcx + 0.95 * T.a, torsoBot - 0.16 * HH]], acc, 15 * u, 2 * u);
    p.poly([[tcx - 1.2 * T.a, torsoBot - 0.32 * HH], [tcx + 1.2 * T.a, torsoBot - 0.32 * HH], [tcx + 1.2 * T.a, torsoBot + 10 * u], [tcx - 1.2 * T.a, torsoBot + 10 * u]], shade(acc, 0.78), 2 * u);
    for (let k = -2; k <= 2; k++) {
      const dx = tcx + k * 18 * u, dy = torsoBot - 0.16 * HH;
      p.poly([[dx, dy - 7 * u], [dx + 6 * u, dy], [dx, dy + 7 * u], [dx - 6 * u, dy]], "#f2c445", 1.2 * u);
    }
  } else if (st === "kebaya") {
    // kutubaru center panel + 3 gold brooches
    p.poly([[fx - 13 * u, chin + 0.04 * HH], [fx + 13 * u, chin + 0.04 * HH], [fx + 10 * u, torsoBot + 4 * u], [fx - 10 * u, torsoBot + 4 * u]], shade(o.jacket, 0.88), 2 * u);
    for (let i = 0; i < 3; i++) p.ell(fx, chin + (0.18 + i * 0.22) * HH, 5 * u, 4 * u, "#f2c445", 1.6 * u);
  // ---- v2.1 expanded outfit styles ----
  } else if (st === "tshirt_star") {
    p.arc(fx, chin + 0.03 * HH, 18 * u, 9 * u, 10, 170, 4 * u, shade(o.jacket, 0.78));
    const sy = chin + 0.44 * HH, pts: P2[] = [];
    for (let i = 0; i < 10; i++) {
      const r = (i % 2 ? 7 : 16) * u, a = rad(i * 36 - 90);
      pts.push([fx + r * Math.cos(a), sy + r * Math.sin(a)]);
    }
    p.poly(pts, acc, 1.8 * u);
  } else if (st === "kimono") {
    // overlapping Y-collar + wide obi sash
    p.poly([[fx - 18 * u, chin - 4 * u], [fx + 18 * u, chin - 4 * u], [fx, chin + 0.36 * HH]], shirt, 2 * u);
    p.band([[fx - 22 * u, chin - 2 * u], [fx + 8 * u, chin + 0.42 * HH]], acc, 7 * u, 1.6 * u);
    p.band([[fx + 22 * u, chin - 2 * u], [fx - 4 * u, chin + 0.36 * HH]], shade(acc, 0.86), 7 * u, 1.6 * u);
    p.band([[tcx - 1.2 * T.a, torsoBot - 0.34 * HH], [tcx + 1.2 * T.a, torsoBot - 0.34 * HH]], acc, 22 * u, 2 * u);
    p.band([[tcx - 1.2 * T.a, torsoBot - 0.34 * HH], [tcx + 1.2 * T.a, torsoBot - 0.34 * HH]], "#f2c445", 4 * u, 1 * u);
  } else if (st === "armor") {
    // metallic chest plate + pauldrons + rivet belt
    p.poly([[tcx - 0.9 * T.a, chin + 0.08 * HH], [tcx + 0.9 * T.a, chin + 0.08 * HH], [tcx + 0.75 * T.a, torsoBot - 0.25 * HH], [tcx, torsoBot - 0.1 * HH], [tcx - 0.75 * T.a, torsoBot - 0.25 * HH]], "#b8c2cc", 2.2 * u);
    p.stroke([[tcx, chin + 0.12 * HH], [tcx, torsoBot - 0.14 * HH]], 2.2 * u, "#6e7680");
    for (const s of [-1, 1]) p.ell(tcx + s * 0.78 * T.a, chin + 0.14 * HH, 16 * u, 12 * u, "#9aa4b0", 2.2 * u);
    p.band([[tcx - 1.2 * T.a, torsoBot - 0.2 * HH], [tcx + 1.2 * T.a, torsoBot - 0.2 * HH]], "#5a3b2a", 10 * u, 1.6 * u);
    p.poly(rrect(fx - 7 * u, torsoBot - 0.26 * HH, fx + 7 * u, torsoBot - 0.14 * HH, 2 * u), "#e8bc4c", 1.6 * u);
  } else if (st === "tracksuit") {
    // sporty collar + center zip + twin racing stripes
    p.band([[fx, chin + 0.02 * HH], [fx, torsoBot + 6 * u]], WHITE, 3.2 * u, 1 * u);
    for (const s of [-1, 1]) {
      p.band([[tcx + s * 0.68 * T.a, chin + 0.04 * HH], [tcx + s * 0.78 * T.a, torsoBot + 6 * u]], acc, 6 * u, 1 * u);
      p.band([[tcx + s * 0.86 * T.a, chin + 0.08 * HH], [tcx + s * 0.94 * T.a, torsoBot + 6 * u]], WHITE, 4 * u, 1 * u);
    }
  } else if (st === "doctor_scrubs") {
    p.poly([[fx - 15 * u, chin - 4 * u], [fx + 15 * u, chin - 4 * u], [fx, chin + 0.28 * HH]], shade(o.jacket, 0.76), 2 * u);
    // stethoscope draped around neck
    p.arc(fx, chin + 0.16 * HH, 24 * u, 28 * u, 10, 170, 4.4 * u, "#2a2e38");
    p.ell(fx + 22 * u, chin + 0.42 * HH, 7 * u, 7 * u, "#cfd6de", 2.2 * u);
    p.stroke([[fx - 22 * u, chin + 0.34 * HH], [fx - 18 * u, chin + 0.48 * HH]], 3.6 * u, "#cfd6de");
  } else if (st === "police_uniform") {
    p.poly([[fx - 16 * u, chin - 6 * u], [fx + 16 * u, chin - 6 * u], [fx, chin + 0.44 * HH]], "#dfe7f0", 2 * u);
    p.poly([[fx - 4 * u, chin + 4 * u], [fx + 4 * u, chin + 4 * u], [fx + 5.5 * u, chin + 0.42 * HH], [fx, chin + 0.52 * HH], [fx - 5.5 * u, chin + 0.42 * HH]], "#1e2230", 1.6 * u);
    // gold star badge + duty belt
    const bx = side ? tcx + 0.3 * T.a : tcx - 0.42 * T.a, by = chin + 0.28 * HH;
    p.ell(bx, by, 8.5 * u, 9.5 * u, "#f2c445", 1.8 * u);
    p.band([[tcx - 1.2 * T.a, torsoBot - 0.26 * HH], [tcx + 1.2 * T.a, torsoBot - 0.26 * HH]], "#1d1b22", 11 * u, 1.8 * u);
    p.poly(rrect(fx - 7 * u, torsoBot - 0.32 * HH, fx + 7 * u, torsoBot - 0.2 * HH, 2 * u), "#e8bc4c", 1.6 * u);
  } else if (st === "chef_double") {
    // double-breasted white chef jacket + red neckerchief
    p.poly([[fx - 18 * u, chin - 2 * u], [fx + 18 * u, chin - 2 * u], [fx, chin + 0.24 * HH]], acc, 2 * u);
    p.stroke([[fx - 16 * u, chin + 0.14 * HH], [fx - 14 * u, torsoBot + 4 * u]], 2 * u, shade(o.jacket, 0.72));
    for (let i = 0; i < 4; i++) {
      const y = chin + (0.24 + i * 0.16) * HH;
      p.dot(fx - 10 * u, y, 2.8 * u, "#2e323b");
      p.dot(fx + 10 * u, y, 2.8 * u, "#2e323b");
    }
  } else if (st === "open_jacket") {
    // Open jacket / zip hoodie over inner shirt (like street-vendor orange jacket + white tee reference)
    const jCol = o.jacket, shCol = o.shirt ?? "#f6f5f0";
    p.poly([[tcx - 1.2 * T.a, chin - 10 * u], [tcx + 1.2 * T.a, chin - 10 * u], [tcx + 1.2 * T.a, torsoBot + 10 * u], [tcx - 1.2 * T.a, torsoBot + 10 * u]], shCol, 0);
    const gap = side ? 0.15 * T.a : 0.42 * T.a;
    // Left & right jacket panels
    p.poly([[tcx - 1.25 * T.a, chin - 8 * u], [fx - gap, chin - 8 * u], [fx - gap * 0.9, torsoBot + 8 * u], [tcx - 1.25 * T.a, torsoBot + 8 * u]], jCol, 2.6 * u);
    if (!side) {
      p.poly([[fx + gap, chin - 8 * u], [tcx + 1.25 * T.a, chin - 8 * u], [tcx + 1.25 * T.a, torsoBot + 8 * u], [fx + gap * 0.9, torsoBot + 8 * u]], jCol, 2.6 * u);
    }
    // Clean white inner piping trim along jacket opening
    p.stroke([[fx - gap, chin], [fx - gap * 0.9, torsoBot]], 2.4 * u, WHITE);
    if (!side) p.stroke([[fx + gap, chin], [fx + gap * 0.9, torsoBot]], 2.4 * u, WHITE);
  } else if (st === "plaid_shirt") {
    // Crisp checkered/flannel shirt pattern (like blue plaid reference)
    const stripeCol = o.accent ?? shade(o.jacket, 0.52);
    for (let i = -3; i <= 3; i++) {
      p.stroke([[tcx + i * 16 * u, chin - 6 * u], [tcx + i * 16 * u, torsoBot + 6 * u]], 4.2 * u, stripeCol);
    }
    for (let j = 0; j < 7; j++) {
      const y = chin + 0.06 * HH + j * 0.16 * HH;
      p.stroke([[tcx - 1.25 * T.a, y], [tcx + 1.25 * T.a, y]], 4.2 * u, stripeCol);
    }
  } else if (st === "gamis") {
    // Clean modest top bodice seam + vertical pleat accents
    p.arc(fx, chin + 0.06 * HH, 20 * u, 9 * u, 15, 165, 2.4 * u, shade(o.jacket, 0.72));
  }
  // Optional lower shorts / pants band inside torso pill (like striped tee + green shorts reference!)
  if (o.shorts) {
    const sy = torsoBot - 0.28 * HH;
    p.poly([[tcx - 1.25 * T.a, sy], [tcx + 1.25 * T.a, sy], [tcx + 1.25 * T.a, torsoBot + 14 * u], [tcx - 1.25 * T.a, torsoBot + 14 * u]], o.shorts, 2.4 * u);
    p.stroke([[tcx - 1.15 * T.a, sy + 2 * u], [tcx + 1.15 * T.a, sy + 2 * u]], 1.8 * u, shade(o.shorts, 0.72));
  }
};

// ---------------- bodies ----------------
export type Arms = [P2[], P2[]];
/** held prop (30 built-in); animated props like ["hammer", k] or ["gavel", k] take strike k in 0 (raised) .. 1 (struck) */
export type Prop =
  | null
  | "icecream" | "shako" | ["hammer", number] | ["gavel", number]
  | "clipboard" | "blueprint" | "megaphone" | "wrench" | "magnifying_glass"
  | "briefcase" | "gavel" | "coffee_mug" | "telescope" | "flag"
  | "trophy" | "walkie_talkie" | "folder_red" | "remote" | "camera" | "torch" | "money"
  // v2.1 expanded story, comedy & everyday props (10)
  | "phone" | "mic" | "umbrella" | "sword_prop" | "pan" | "book" | "gift" | "balloon" | "kite_spool" | "bowl"
  // v3.0 everyday Indonesian story props (2)
  | "basket" | "spatula";

const BUILD: Record<Build, { a: number; torso: number; legs: number; tw: number }> = {
  adult: { a: 118, torso: 1.1, legs: 1.4, tw: 0.8 },
  stout: { a: 118, torso: 1.15, legs: 1.32, tw: 0.92 },
  kid: { a: 112, torso: 0.85, legs: 1.0, tw: 0.72 },
};

export type ArmGesture =
  | "up" | "cheer" | "point" | "shrug" | "fist" | "hold"
  // v2.1 expressive dialogue & comedy gestures (7)
  | "cross" | "hips" | "facepalm" | "think" | "pray" | "wave_both" | "talk"
  // v3.0 natural action gestures (2)
  | "carry" | "cook";

export type FrontOpts = {
  phase?: number; expr?: Expr; mode?: "march" | "stroll" | "walk" | "run" | "stand" | "sit" | "fall"; look?: number; blink?: boolean | number; lift?: number;
  prop?: Prop; tilt?: number; headTilt?: number; wave?: number;
  /** lip-sync mouth openness 0..1 (0 = closed/expression default, >0.08 = speaking mouth) */
  talk?: number;
  /** arm gesture overriding the idle arms (13 gestures built-in) */
  arms?: ArmGesture;
  /** canvas angle the key light comes FROM (painted crescent + thick outline side) */
  light?: number; facing?: -1 | 0 | 1; seed?: number;
};

const footStroke = (p: Pen, a: P2, b: P2, w: number, col: string) => {
  if (col !== INK) p.stroke([a, b], w + 3, INK);
  p.stroke([a, b], w, col);
};

/** v3.0 cartoon footwear (sandal jepit, sneaker, shoe, boot) rotated cleanly with ankle stride pitch */
const drawFootwear = (p: Pen, ank: P2, pitch: number, dir: number, u: number, o: Outfit, col: string) => {
  const fw = o.footwear ?? "stroke";
  const c = Math.cos(pitch), s = Math.sin(pitch);
  if (fw === "stroke") {
    footStroke(p, [ank[0] - dir * 3 * u * c, ank[1] - dir * 3 * u * s], [ank[0] + dir * 13 * u * c, ank[1] + dir * 13 * u * s + 0.5 * u], 7.5 * u, col);
    return;
  }
  const R = (pts: P2[]) => rotPts(pts.map(([x, y]) => [ank[0] + x * dir * u, ank[1] + y * u] as P2), pitch * dir, ank[0], ank[1]);
  const ol = 2.6 * u;
  const skinCol = o.skin ?? WHITE;
  if (fw === "sandal") {
    // Flip-flop sandal (like boy walking reference: blue sole + white foot + V-strap)
    const soleCol = col === INK ? "#4aa3d8" : col;
    const footPoly = R([[-6, -4], [6, -5], [16, -2], [18, 3], [-6, 3]]);
    p.poly(footPoly, skinCol, ol);
    const solePoly = R([[-8, 2], [19, 2], [20, 6.5], [-7, 6.5]]);
    p.poly(solePoly, soleCol, ol);
    // V-strap across top of foot
    p.stroke(R([[0, -4.5], [11, 2]]), 3.0 * u, soleCol);
    p.stroke(R([[0, -4.5], [11, 2]]), 1.2 * u, INK);
  } else if (fw === "sneaker") {
    const upper = R([[-7, -6], [3, -6], [10, -2], [18, 0], [18, 4], [-7, 4]]);
    p.poly(upper, col, ol);
    const sole = R([[-7.5, 3.5], [19, 3.5], [19, 7], [-7.5, 7]]);
    p.poly(sole, "#f6f5f0", ol);
    p.stroke(R([[5, -4], [9, -2]]), 2.0 * u, WHITE);
  } else if (fw === "boot") {
    const body = R([[-6, -14], [4, -14], [5, -3], [17, -1], [18, 6], [-7, 6]]);
    p.poly(body, col, ol);
    p.stroke(R([[-6, 3.5], [17, 3.5]]), 2.2 * u, shade(col, 0.65));
  } else {
    // Clean rounded cartoon shoe
    const body = R([[-7, -5], [5, -5], [16, -1], [17, 5.5], [-7, 5.5]]);
    p.poly(body, col, ol);
    p.stroke(R([[4, -2.5], [11, -1]]), 2.0 * u, mix(col, WHITE, 0.45));
  }
};

/** v3.0 cartoon hand (mitten with thumb, 4 tiny fingers, or classic ink dot) oriented along forearm angle */
const drawCartoonHand = (p: Pen, elbow: P2, hand: P2, u: number, o: Outfit, side: number) => {
  const style = o.hands ?? "dot";
  if (style === "dot") {
    p.dot(hand[0], hand[1], 5.5 * u);
    return;
  }
  const ang = Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0]);
  const fill = o.skin ?? WHITE;
  const ol = 2.6 * u;
  const R = (pts: P2[]) => rotPts(pts.map(([x, y]) => [hand[0] + x * u, hand[1] + y * u] as P2), ang, hand[0], hand[1]);
  if (style === "fingers") {
    // Soft rounded palm + 3 small cute cartoon fingers + thumb (like hijabi reference)
    const s = side || 1;
    const pts = R([
      [-3, -5], [3, -6.5], [10, -5], [11, -2.2], [7, -1.5],
      [12, -0.5], [12, 2.2], [7, 2.5],
      [10, 4.5], [8, 6.5], [2, 5.5], [-2, 7.5 * s * 0.6], [-5, 4],
    ]);
    p.poly(pts, fill, ol);
  } else {
    // Clean cartoon mitten with thumb (like boy holding basket & street vendor references)
    const s = side || 1;
    const pts = R([
      [-3, -5.5], [5, -6.5], [11, -3.5], [11.5, 2.5], [6, 6],
      [0, 5.5], [3, 8.5 * (s > 0 ? 1 : -1)], [-2.5, 7 * (s > 0 ? 1 : -1)], [-5, 3],
    ]);
    p.poly(pts, fill, ol);
  }
};

/** v3.0 articulated arm: smooth stick curve + optional short/long clothing sleeve + cartoon hand */
const drawArticulatedArm = (
  p: Pen,
  pts: [P2, P2, P2],
  u: number,
  o: Outfit,
  armCol: string,
  side: number,
  light: number
) => {
  const [S, E, H] = pts;
  const cPts = curve(S, E, H, 12);
  const sl = o.sleeves ?? "none";
  const slCol = o.sleeveCol ?? o.jacket;
  const ol = 2.8 * u;

  if (sl === "long") {
    // Full-length clothed sleeve following shoulder -> elbow -> wrist with smooth shading & cuff
    const w0 = 11.5 * u, w1 = 8.5 * u;
    const left: P2[] = [], right: P2[] = [];
    for (let i = 0; i < cPts.length; i++) {
      const t = i / (cPts.length - 1);
      const a = cPts[Math.max(0, i - 1)], b = cPts[Math.min(cPts.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      const nx = -dy / l, ny = dx / l, hw = w0 * (1 - t) + w1 * t;
      left.push([cPts[i][0] + nx * hw, cPts[i][1] + ny * hw]);
      right.push([cPts[i][0] - nx * hw, cPts[i][1] - ny * hw]);
    }
    const poly = [...left, ...right.reverse()];
    p.gradFill(poly, slCol, mul(slCol, SH_CLOTH), light);
    p.poly(poly, null, ol);
    drawCartoonHand(p, E, H, u, o, side);
    return;
  }

  // Stick arm stroke (slightly sleeker when paired with sleeves/mitten hands)
  p.stroke(cPts, (o.hands && o.hands !== "dot" ? 4.8 : 5.2) * u, armCol);

  if (sl === "short") {
    // Tailored short sleeve hugging the upper arm cleanly without flaring out
    const seg = cPts.slice(0, 5);
    const w0 = 8.4 * u, w1 = 7.4 * u;
    const left: P2[] = [], right: P2[] = [];
    for (let i = 0; i < seg.length; i++) {
      const t = i / (seg.length - 1);
      const a = seg[Math.max(0, i - 1)], b = seg[Math.min(seg.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      const nx = -dy / l, ny = dx / l, hw = w0 * (1 - t) + w1 * t;
      left.push([seg[i][0] + nx * hw, seg[i][1] + ny * hw]);
      right.push([seg[i][0] - nx * hw, seg[i][1] - ny * hw]);
    }
    const poly = [...left, ...right.reverse()];
    p.gradFill(poly, slCol, mul(slCol, SH_CLOTH), light);
    p.poly(poly, null, ol);
    // Clean cuff hem line
    const cL = left[left.length - 1], cR = right[right.length - 1];
    p.stroke([lerp2(cL, left[left.length - 2], 0.25), lerp2(cR, right[right.length - 2], 0.25)], 1.6 * u, shade(slCol, 0.72));
  }

  drawCartoonHand(p, E, H, u, o, side);
};

const drawHandProp = (p: Pen, prop: Prop, hx: number, hy: number, u: number, o: Outfit, phase: number) => {
  if (!prop || prop === "shako") return;
  if (prop === "icecream") {
    p.poly([[hx - 8 * u, hy - 12 * u], [hx + 8 * u, hy - 12 * u], [hx, hy + 7 * u]], "#e0a35a", 1.8 * u);
    p.ell(hx, hy - 19 * u, 11 * u, 10 * u, "#f7c6d9", 2.2 * u);
  } else if (Array.isArray(prop)) {
    const isGavel = prop[0] === "gavel";
    const ang = rad(-70 + 105 * clamp(prop[1], 0, 1));
    const Rh = (pts: P2[]) => rotPts(pts, ang, hx, hy);
    p.band(Rh([[hx, hy + 12 * u], [hx, hy - 44 * u]]), isGavel ? "#7a4626" : "#8a5a34", 5 * u, 1.5 * u, "round");
    if (isGavel) {
      p.poly(Rh(rrect(hx - 18 * u, hy - 58 * u, hx + 18 * u, hy - 40 * u, 4 * u)), "#8a522e", 2.2 * u);
      p.band(Rh([[hx - 16 * u, hy - 49 * u], [hx + 16 * u, hy - 49 * u]]), "#e8bc4c", 3.5 * u, 1 * u);
    } else {
      p.poly(Rh([[hx - 12 * u, hy - 58 * u], [hx + 20 * u, hy - 58 * u], [hx + 20 * u, hy - 42 * u], [hx - 12 * u, hy - 42 * u]]), "#7d848c", 2.2 * u);
    }
  } else if (prop === "gavel") {
    const Rh = (pts: P2[]) => rotPts(pts, rad(-35), hx, hy);
    p.band(Rh([[hx, hy + 10 * u], [hx, hy - 42 * u]]), "#7a4626", 5 * u, 1.5 * u, "round");
    p.poly(Rh(rrect(hx - 17 * u, hy - 56 * u, hx + 17 * u, hy - 38 * u, 4 * u)), "#8a522e", 2.2 * u);
  } else if (prop === "clipboard") {
    const Rc = (pts: P2[]) => rotPts(pts, rad(-12), hx, hy);
    p.poly(Rc(rrect(hx - 16 * u, hy - 34 * u, hx + 18 * u, hy + 8 * u, 3 * u)), "#9e6b40", 2.2 * u);
    p.poly(Rc(rrect(hx - 12 * u, hy - 28 * u, hx + 14 * u, hy + 3 * u, 1 * u)), "#f7f4ec", 1.4 * u);
    p.poly(Rc(rrect(hx - 7 * u, hy - 37 * u, hx + 9 * u, hy - 28 * u, 2 * u)), "#8d949c", 1.8 * u);
    for (const dy of [-20, -13, -6]) p.stroke(Rc([[hx - 8 * u, hy + dy * u], [hx + 9 * u, hy + dy * u]]), 1.8 * u, "#5a6270");
  } else if (prop === "blueprint") {
    const Rb = (pts: P2[]) => rotPts(pts, rad(-32), hx, hy);
    p.poly(Rb(rrect(hx - 28 * u, hy - 10 * u, hx + 28 * u, hy + 10 * u, 5 * u)), "#2e6fb8", 2.2 * u);
    p.ell(...Rb([[hx + 26 * u, hy]])[0], 4.5 * u, 9.5 * u, "#78b4eb", 2 * u);
    p.band(Rb([[hx - 3 * u, hy - 11 * u], [hx - 3 * u, hy + 11 * u]]), "#f2e6c8", 4.5 * u, 1.2 * u);
  } else if (prop === "megaphone") {
    p.band([[hx, hy + 12 * u], [hx + 2 * u, hy - 6 * u]], "#3a3d47", 5 * u, 1.4 * u, "round");
    p.poly([[hx - 4 * u, hy - 14 * u], [hx + 44 * u, hy - 28 * u], [hx + 44 * u, hy + 8 * u], [hx - 4 * u, hy - 2 * u]], "#f4efe4", 2.4 * u);
    p.poly([[hx + 34 * u, hy - 25 * u], [hx + 44 * u, hy - 28 * u], [hx + 44 * u, hy + 8 * u], [hx + 34 * u, hy + 5 * u]], "#d23b3b", 2 * u);
    p.ell(hx + 44 * u, hy - 10 * u, 5 * u, 18 * u, "#c4482c", 2 * u);
  } else if (prop === "wrench") {
    const Rw = (pts: P2[]) => rotPts(pts, rad(-40), hx, hy);
    p.band(Rw([[hx, hy + 10 * u], [hx, hy - 44 * u]]), "#9aa2ad", 6.5 * u, 1.8 * u, "round");
    p.poly(Rw([[hx - 12 * u, hy - 42 * u], [hx - 13 * u, hy - 58 * u], [hx - 5 * u, hy - 58 * u], [hx - 4 * u, hy - 48 * u], [hx + 4 * u, hy - 48 * u], [hx + 5 * u, hy - 58 * u], [hx + 13 * u, hy - 58 * u], [hx + 12 * u, hy - 42 * u]]), "#9aa2ad", 2.2 * u);
  } else if (prop === "magnifying_glass") {
    const Rm = (pts: P2[]) => rotPts(pts, rad(-25), hx, hy);
    p.band(Rm([[hx, hy + 10 * u], [hx, hy - 24 * u]]), "#6e4429", 5.5 * u, 1.6 * u, "round");
    const [gx, gy] = Rm([[hx, hy - 40 * u]])[0];
    p.ell(gx, gy, 17 * u, 17 * u, "rgba(185,235,255,0.45)", 0);
    p.arc(gx, gy, 17 * u, 17 * u, 0, 360, 4.2 * u, "#d4a644");
    p.arc(gx, gy, 19 * u, 19 * u, 0, 360, 1.8 * u, INK);
    p.arc(gx - 3 * u, gy - 3 * u, 9 * u, 9 * u, 200, 260, 3 * u, WHITE);
  } else if (prop === "briefcase") {
    p.arc(hx, hy + 8 * u, 9 * u, 7 * u, 180, 360, 3.2 * u, "#4a2e1b");
    p.poly(rrect(hx - 24 * u, hy + 8 * u, hx + 24 * u, hy + 42 * u, 4 * u), "#6e4429", 2.4 * u);
    p.stroke([[hx - 24 * u, hy + 20 * u], [hx + 24 * u, hy + 20 * u]], 2 * u, INK);
    for (const dx of [-10, 10]) p.poly(rrect(hx + dx * u - 3 * u, hy + 17 * u, hx + dx * u + 3 * u, hy + 24 * u, 1 * u), "#e8bc4c", 1.4 * u);
  } else if (prop === "coffee_mug") {
    p.arc(hx + 11 * u, hy - 8 * u, 7 * u, 7 * u, -90, 90, 3.2 * u, "#e8e2d5");
    p.poly(rrect(hx - 10 * u, hy - 20 * u, hx + 10 * u, hy + 4 * u, 3 * u), "#f2ece0", 2.2 * u);
    p.ell(hx, hy - 20 * u, 9 * u, 3 * u, "#5a3620", 1.4 * u);
    const w = Math.sin(phase * Math.PI * 2) * 3 * u;
    p.stroke(curve([hx - 3 * u, hy - 25 * u], [hx - 5 * u + w, hy - 34 * u], [hx - 2 * u - w, hy - 42 * u]), 2 * u, "rgba(255,255,255,0.75)");
    p.stroke(curve([hx + 4 * u, hy - 25 * u], [hx + 6 * u - w, hy - 35 * u], [hx + 3 * u + w, hy - 44 * u]), 2 * u, "rgba(255,255,255,0.75)");
  } else if (prop === "telescope") {
    const Rt = (pts: P2[]) => rotPts(pts, rad(-22), hx, hy);
    p.poly(Rt([[hx - 14 * u, hy - 5 * u], [hx + 34 * u, hy - 10 * u], [hx + 34 * u, hy + 10 * u], [hx - 14 * u, hy + 5 * u]]), "#d4a644", 2.2 * u);
    p.band(Rt([[hx + 10 * u, hy - 8 * u], [hx + 10 * u, hy + 8 * u]]), "#8a6220", 3 * u, 1 * u);
    p.ell(...Rt([[hx + 34 * u, hy]])[0], 4 * u, 10 * u, "#8fd6f2", 2 * u);
  } else if (prop === "flag") {
    p.band([[hx, hy + 18 * u], [hx + 4 * u, hy - 74 * u]], "#7a4e2d", 4.5 * u, 1.4 * u, "round");
    const wv = Math.sin(phase * Math.PI * 4) * 6 * u;
    const fcol = o.accent ?? "#d23b3b";
    p.poly([[hx + 4 * u, hy - 72 * u], [hx + 30 * u, hy - 76 * u + wv], [hx + 56 * u, hy - 68 * u - wv], [hx + 54 * u, hy - 40 * u - wv], [hx + 30 * u, hy - 46 * u + wv], [hx + 4 * u, hy - 42 * u]], fcol, 2.4 * u);
  } else if (prop === "trophy") {
    p.poly(rrect(hx - 12 * u, hy - 4 * u, hx + 12 * u, hy + 6 * u, 2 * u), "#4a3222", 2 * u);
    p.band([[hx, hy - 4 * u], [hx, hy - 18 * u]], "#e8bc4c", 6 * u, 1.5 * u);
    p.arc(hx - 16 * u, hy - 30 * u, 8 * u, 9 * u, 90, 270, 3.2 * u, "#e8bc4c");
    p.arc(hx + 16 * u, hy - 30 * u, 8 * u, 9 * u, -90, 90, 3.2 * u, "#e8bc4c");
    p.poly([[hx - 16 * u, hy - 42 * u], [hx + 16 * u, hy - 42 * u], [hx + 12 * u, hy - 18 * u], [hx - 12 * u, hy - 18 * u]], "#f2c445", 2.2 * u);
  } else if (prop === "walkie_talkie") {
    p.stroke([[hx + 6 * u, hy - 22 * u], [hx + 8 * u, hy - 48 * u]], 3 * u, INK);
    p.poly(rrect(hx - 10 * u, hy - 24 * u, hx + 12 * u, hy + 10 * u, 3 * u), "#353942", 2.2 * u);
    p.poly(rrect(hx - 6 * u, hy - 18 * u, hx + 8 * u, hy - 8 * u, 1.5 * u), "#78b88a", 1.4 * u);
    for (const dy of [-2, 3]) p.stroke([[hx - 5 * u, hy + dy * u], [hx + 7 * u, hy + dy * u]], 1.8 * u, "#8d949c");
  } else if (prop === "folder_red") {
    const Rf = (pts: P2[]) => rotPts(pts, rad(-16), hx, hy);
    p.poly(Rf(rrect(hx - 18 * u, hy - 28 * u, hx + 20 * u, hy + 12 * u, 3 * u)), "#c93535", 2.4 * u);
    p.poly(Rf([[hx - 14 * u, hy - 30 * u], [hx + 4 * u, hy - 30 * u], [hx + 8 * u, hy - 24 * u], [hx - 14 * u, hy - 24 * u]]), "#f6ecd2", 1.6 * u);
  } else if (prop === "remote") {
    p.stroke([[hx, hy - 22 * u], [hx + 2 * u, hy - 42 * u]], 2.6 * u, INK);
    p.dot(hx + 2 * u, hy - 43 * u, 3.2 * u, "#e2453c");
    p.poly(rrect(hx - 11 * u, hy - 22 * u, hx + 11 * u, hy + 10 * u, 3 * u), "#4a4f5c", 2.2 * u);
    p.ell(hx, hy - 10 * u, 6.5 * u, 6.5 * u, "#e53935", 2 * u);
  } else if (prop === "camera") {
    p.poly(rrect(hx - 18 * u, hy - 18 * u, hx + 18 * u, hy + 6 * u, 3 * u), "#2e323b", 2.2 * u);
    p.poly(rrect(hx - 8 * u, hy - 24 * u, hx + 8 * u, hy - 18 * u, 2 * u), "#4a4f5c", 1.8 * u);
    p.ell(hx, hy - 6 * u, 9 * u, 9 * u, "#8fd6f2", 2.4 * u);
    p.dot(hx - 3 * u, hy - 9 * u, 2.5 * u, WHITE);
  } else if (prop === "torch") {
    p.band([[hx, hy + 12 * u], [hx + 4 * u, hy - 34 * u]], "#6e4429", 6 * u, 1.6 * u, "round");
    const fl = Math.sin(phase * Math.PI * 8) * 3 * u;
    p.poly([[hx - 8 * u, hy - 34 * u], [hx + 16 * u, hy - 34 * u], [hx + 10 * u + fl, hy - 64 * u], [hx + 2 * u - fl, hy - 54 * u], [hx - 4 * u + fl, hy - 68 * u]], "#ff8a24", 2.2 * u);
    p.ell(hx + 4 * u, hy - 44 * u, 6 * u, 10 * u, "#ffe066", 0);
  } else if (prop === "money") {
    const Rm = (pts: P2[]) => rotPts(pts, rad(-18), hx, hy);
    p.poly(Rm(rrect(hx - 20 * u, hy - 12 * u, hx + 20 * u, hy + 8 * u, 2 * u)), "#5ea856", 2.2 * u);
    p.band(Rm([[hx, hy - 12 * u], [hx, hy + 8 * u]]), "#f2e6c8", 7 * u, 1.2 * u);
  // ---- v2.1 expanded story, comedy & everyday props ----
  } else if (prop === "phone") {
    const Rp = (pts: P2[]) => rotPts(pts, rad(-10), hx, hy);
    p.poly(Rp(rrect(hx - 10 * u, hy - 22 * u, hx + 10 * u, hy + 10 * u, 3 * u)), "#23262e", 2.2 * u);
    p.poly(Rp(rrect(hx - 7.5 * u, hy - 18 * u, hx + 7.5 * u, hy + 5 * u, 1.5 * u)), "#7fd4ff", 1.2 * u);
    p.dot(...Rp([[hx, hy + 7.5 * u]])[0], 1.5 * u, "#8d949c");
  } else if (prop === "mic") {
    const Rm = (pts: P2[]) => rotPts(pts, rad(-24), hx, hy);
    p.band(Rm([[hx, hy + 10 * u], [hx, hy - 22 * u]]), "#2e323b", 6 * u, 1.6 * u, "round");
    const [mx, my] = Rm([[hx, hy - 30 * u]])[0];
    p.ell(mx, my, 10 * u, 11 * u, "#9aa2ad", 2.2 * u);
    p.stroke(Rm([[hx - 9 * u, hy - 30 * u], [hx + 9 * u, hy - 30 * u]]), 2 * u, INK);
  } else if (prop === "umbrella") {
    const ucol = o.accent ?? "#d94a4a";
    p.band([[hx, hy + 14 * u], [hx + 4 * u, hy - 78 * u]], "#5a3b2a", 4 * u, 1.4 * u, "round");
    p.arc(hx - 4 * u, hy + 16 * u, 5 * u, 5 * u, 0, 180, 3.6 * u, "#5a3b2a");
    p.poly([[hx - 48 * u, hy - 56 * u], [hx - 32 * u, hy - 78 * u], [hx + 4 * u, hy - 86 * u], [hx + 40 * u, hy - 78 * u], [hx + 56 * u, hy - 56 * u], [hx + 28 * u, hy - 62 * u], [hx + 4 * u, hy - 56 * u], [hx - 20 * u, hy - 62 * u]], ucol, 2.4 * u);
  } else if (prop === "sword_prop") {
    const Rs = (pts: P2[]) => rotPts(pts, rad(-30), hx, hy);
    p.band(Rs([[hx, hy + 14 * u], [hx, hy - 4 * u]]), "#6e4429", 5.5 * u, 1.4 * u, "round");
    p.poly(Rs([[hx - 5 * u, hy - 6 * u], [hx - 4 * u, hy - 68 * u], [hx, hy - 82 * u], [hx + 4 * u, hy - 68 * u], [hx + 5 * u, hy - 6 * u]]), "#d4dce6", 2.2 * u);
    p.band(Rs([[hx - 15 * u, hy - 5 * u], [hx + 15 * u, hy - 5 * u]]), "#e8bc4c", 6 * u, 1.4 * u, "round");
  } else if (prop === "pan") {
    const Rp = (pts: P2[]) => rotPts(pts, rad(-35), hx, hy);
    p.band(Rp([[hx, hy + 8 * u], [hx, hy - 26 * u]]), "#353942", 6 * u, 1.6 * u, "round");
    const [px, py] = Rp([[hx, hy - 44 * u]])[0];
    p.ell(px, py, 20 * u, 18 * u, "#2a2d36", 2.6 * u);
    p.ell(px, py, 14 * u, 12 * u, "#434854", 1.4 * u);
  } else if (prop === "book") {
    p.poly([[hx - 24 * u, hy - 14 * u], [hx, hy - 8 * u], [hx + 24 * u, hy - 14 * u], [hx + 22 * u, hy + 12 * u], [hx, hy + 16 * u], [hx - 22 * u, hy + 12 * u]], o.accent ?? "#3f6fb5", 2.2 * u);
    p.poly([[hx - 20 * u, hy - 12 * u], [hx, hy - 6 * u], [hx + 20 * u, hy - 12 * u], [hx + 18 * u, hy + 8 * u], [hx, hy + 12 * u], [hx - 18 * u, hy + 8 * u]], "#f7f3e8", 1.6 * u);
    p.stroke([[hx, hy - 6 * u], [hx, hy + 12 * u]], 2 * u, INK);
  } else if (prop === "gift") {
    p.poly(rrect(hx - 18 * u, hy - 22 * u, hx + 18 * u, hy + 10 * u, 3 * u), "#f2c445", 2.2 * u);
    p.band([[hx, hy - 22 * u], [hx, hy + 10 * u]], "#d93829", 6 * u, 1.2 * u);
    p.band([[hx - 18 * u, hy - 6 * u], [hx + 18 * u, hy - 6 * u]], "#d93829", 6 * u, 1.2 * u);
    p.ell(hx - 7 * u, hy - 26 * u, 7 * u, 4.5 * u, "#d93829", 1.6 * u);
    p.ell(hx + 7 * u, hy - 26 * u, 7 * u, 4.5 * u, "#d93829", 1.6 * u);
  } else if (prop === "balloon") {
    const sw = Math.sin(phase * Math.PI * 2) * 5 * u;
    p.stroke(curve([hx, hy], [hx + sw * 0.5, hy - 34 * u], [hx + sw, hy - 64 * u]), 2.2 * u, INK);
    p.ell(hx + sw, hy - 86 * u, 22 * u, 26 * u, o.accent ?? "#e84a5f", 2.4 * u);
    p.ell(hx + sw - 7 * u, hy - 94 * u, 4 * u, 8 * u, "rgba(255,255,255,0.6)", 0);
  } else if (prop === "kite_spool") {
    const Rk = (pts: P2[]) => rotPts(pts, rad(-20), hx, hy);
    p.poly(Rk(rrect(hx - 14 * u, hy - 14 * u, hx + 14 * u, hy + 14 * u, 3 * u)), "#e8e2d5", 2.2 * u);
    for (const dy of [-8, -2, 4, 10]) p.stroke(Rk([[hx - 13 * u, hy + dy * u], [hx + 13 * u, hy + dy * u]]), 1.5 * u, "#c4b9a3");
    p.band(Rk([[hx - 16 * u, hy - 16 * u], [hx + 16 * u, hy - 16 * u]]), "#8a5a34", 5.5 * u, 1.4 * u, "round");
    p.band(Rk([[hx - 16 * u, hy + 16 * u], [hx + 16 * u, hy + 16 * u]]), "#8a5a34", 5.5 * u, 1.4 * u, "round");
    p.stroke([[hx + 14 * u, hy - 10 * u], [hx + 42 * u, hy - 56 * u]], 2 * u, "#f4f1ea");
  } else if (prop === "bowl") {
    p.poly([[hx - 20 * u, hy - 10 * u], [hx + 20 * u, hy - 10 * u], [hx + 14 * u, hy + 8 * u], [hx - 14 * u, hy + 8 * u]], "#f2ece0", 2.2 * u);
    p.ell(hx, hy - 10 * u, 19 * u, 5 * u, "#d9822b", 1.8 * u);
    const w = Math.sin(phase * Math.PI * 2) * 3 * u;
    p.stroke(curve([hx - 5 * u, hy - 17 * u], [hx - 7 * u + w, hy - 28 * u], [hx - 3 * u - w, hy - 36 * u]), 2 * u, "rgba(255,255,255,0.78)");
    p.stroke(curve([hx + 5 * u, hy - 17 * u], [hx + 7 * u - w, hy - 27 * u], [hx + 4 * u + w, hy - 36 * u]), 2 * u, "rgba(255,255,255,0.78)");
  } else if (prop === "basket") {
    // Woven wooden/rattan market basket held in front (like boy walking reference!)
    const bx = hx - 8 * u, by = hy + 6 * u;
    const body: P2[] = [[bx - 34 * u, by - 12 * u], [bx + 34 * u, by - 12 * u], [bx + 26 * u, by + 24 * u], [bx - 26 * u, by + 24 * u]];
    p.poly(body, "#7a4424", 2.8 * u);
    // Woven horizontal & vertical wicker lines
    p.clip(body, () => {
      for (const dy of [-2, 8, 17]) p.stroke([[bx - 34 * u, by + dy * u], [bx + 34 * u, by + dy * u]], 2.2 * u, "#4a2612");
      for (let k = -4; k <= 4; k++) p.stroke([[bx + k * 7.5 * u, by - 12 * u], [bx + k * 6.5 * u, by + 24 * u]], 1.8 * u, "#4a2612");
    });
    p.poly(body, null, 2.8 * u);
    // Rounded basket rim
    p.ell(bx, by - 12 * u, 35 * u, 7.5 * u, "#5a3018", 2.6 * u);
    p.ell(bx, by - 12 * u, 28 * u, 4.2 * u, "#3b1e0e", 1.4 * u);
  } else if (prop === "spatula") {
    // Street-vendor frying spatula / sodet kept neatly inside canvas bounds
    p.band([[hx - 6 * u, hy], [hx + 24 * u, hy + 2 * u]], "#2a2730", 4.2 * u, 1.4 * u, "round");
    p.poly([[hx + 22 * u, hy - 4.5 * u], [hx + 36 * u, hy - 7 * u], [hx + 38 * u, hy + 9 * u], [hx + 22 * u, hy + 6.5 * u]], "#8e96a2", 2.2 * u);
  }
  if (!o.hands || o.hands === "dot") p.dot(hx, hy, 5.5 * u);
};

export const bodyFront = (p: Pen, o: Outfit, opts: FrontOpts) => {
  const { phase = 0, expr = "neutral", mode = "march", look = 0, blink = false, lift = 60, prop = null, tilt = 0, headTilt = 0, wave,
    talk = 0, light = DEF_LIGHT, facing = 0, seed = 1, arms: gesture } = opts;
  const Bd = BUILD[o.build ?? "adult"], skin = o.skin ?? SKIN, two = Math.PI * 2, lid = lidOf(blink);
  const H = headBlob(seed, Bd.a, facing), W = 2 * H.a, HH = 2 * H.b, u = W / 100;
  const tall = (1 + Bd.torso + Bd.legs) * HH, sole = 975;
  // body bob 5 % (march/run) / 3 % (stroll/walk) of the height, lowest at contact (phase 0 and 0.5)
  const bob = mode === "march" || mode === "run" ? 0.028 * tall * Math.cos(2 * two * phase) : mode === "stroll" || mode === "walk" ? 0.018 * tall * Math.cos(2 * two * phase) : 0;
  const torsoBot = mode === "sit" ? sole - 0.2 * HH : sole - Bd.legs * HH + bob;
  const chin = torsoBot - Bd.torso * HH, hc = chin - H.b, crown = hc - H.b, hipY = torsoBot - 0.12 * HH;
  const thick = thickAngle(light), ow = 5 * u;
  const legCol = o.hands && o.hands !== "dot" ? INK : mix(o.pants, INK, 0.55);
  const armCol = o.hands && o.hands !== "dot" ? INK : mix(o.jacket, INK, 0.5);
  const footCol = o.boots;
  const legW = (o.hands && o.hands !== "dot" ? 5.2 : 5.8) * u, footW = 7.5 * u;
  const fDir = facing || 1;
  // ---- legs + feet (not rotated) ----
  p.rot = null;
  if (mode === "sit") {
    for (const side of [-1, 1]) {
      const h: P2 = [300 + side * 15 * u, hipY], k: P2 = [300 + side * 36 * u, hipY + 0.2 * HH], f: P2 = [300 + side * 44 * u, sole - 8 * u];
      p.stroke(curve(h, k, f), legW, legCol);
      drawFootwear(p, f, rad(-12), side, u, o, footCol);
    }
  } else if (mode === "fall") {
    const legs: [P2, P2, P2][] = [
      [[300 - 15 * u, hipY], [300 - 46 * u, hipY + 0.5 * HH], [300 - 70 * u, hipY + 0.72 * HH]],
      [[300 + 15 * u, hipY], [300 + 50 * u, hipY + 0.45 * HH], [300 + 76 * u, hipY + 0.22 * HH]],
    ];
    legs.forEach(([h, k, f], i) => {
      p.stroke(curve(h, k, f), legW, legCol);
      drawFootwear(p, f, rad(i ? -20 : 15), i ? 1 : -1, u, o, footCol);
    });
  } else if (o.dress) {
    const step = mode === "walk" || mode === "march" || mode === "stroll" ? Math.sin(two * phase) * 8 * u : 0;
    for (const [side, ph] of [[-1, 0], [1, 0.5]] as const) {
      const up = mode === "stand" ? 0 : Math.max(0, Math.sin(two * (phase + ph))) * 10 * u;
      const fx = 300 + side * 13 * u + step * side * 0.4, fy = sole - 6 * u - up;
      p.stroke([[fx, sole - 0.4 * HH], [fx + side * u, fy]], legW, legCol);
      drawFootwear(p, [fx, fy], up > 1 ? rad(-10) : 0, facing || side, u, o, footCol);
    }
  } else if (mode === "walk" || mode === "run") {
    // Dynamic 3/4 walking/running stride with wide open silhouette, curved knees & pitched footwear
    const isRun = mode === "run";
    const strideX = (isRun ? 60 : 46) * u;
    const liftH = (isRun ? 34 : 22) * u;
    for (const [side, ph] of [[-1, 0], [1, 0.5]] as const) {
      const s = Math.sin(two * (phase + ph));
      const c = Math.cos(two * (phase + ph));
      const hx = 300 + side * 14 * u;
      const fx = 300 + side * 10 * u + s * strideX * fDir;
      const up = Math.max(0, c) * liftH;
      const fy = sole - 7 * u - up;
      // Knee bends naturally forward along walk direction
      const kx = (hx + fx) * 0.5 + fDir * ((isRun ? 24 : 16) * u + Math.max(0, c) * 10 * u);
      const ky = (hipY + fy) * 0.5 - up * 0.18;
      p.stroke(curve([hx, hipY], [kx, ky], [fx, fy], 12), legW, legCol);
      const pitch = c > 0 ? rad(-16 * c) : rad(12 * Math.abs(s));
      drawFootwear(p, [fx, fy], pitch, fDir, u, o, footCol);
    }
  } else {
    const L = mode === "march" ? lift * 1.25 : mode === "stroll" ? lift * 0.55 : 0;
    for (const [side, ph] of [[-1, 0], [1, 0.5]] as const) {
      const up = Math.max(0, Math.sin(two * (phase + ph))) * L;
      const hx = 300 + side * 15 * u, fx = 300 + side * 22 * u, fy = sole - (o.footwear && o.footwear !== "stroke" ? 7 : 4) * u - up;
      const k: P2 = [(hx + fx) / 2 + side * (1.5 * u + up * 0.16), (hipY + fy) / 2 - up * 0.08];
      p.stroke(curve([hx, hipY], k, [fx, fy]), legW, legCol);
      drawFootwear(p, [fx, fy], up > 2 ? rad(-12) : 0, facing || side, u, o, footCol);
    }
  }
  // ---- upper body: rotates about the hips (tilt + a small weight-shift sway on every step) ----
  const sway = mode === "march" || mode === "run" ? 2.2 * Math.sin(two * phase) : mode === "stroll" || mode === "walk" ? 1.4 * Math.sin(two * phase) : 0;
  const runLean = mode === "run" ? 7 * fDir : mode === "walk" ? 2.5 * fDir : 0;
  const A = tilt + sway + runLean;
  p.rot = A ? [rad(A), 300, hipY] : null;
  const dress = !!o.dress && mode !== "sit" && mode !== "fall";
  const T: Blob = { a: ((Bd.tw / 2) * W) / 1.06, b: 0.5 * (torsoBot - (chin - 0.25 * HH)), nTop: 2.2, nBot: 2.6, egg: o.build === "stout" ? 0.17 : 0.12,
    asym: 0.04 * facing, rot: 0, noise: 0.006, seed: seed + 7 };
  const tcx = 300 + 3 * u * facing, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const sh = (side: number): P2 => [tcx + side * 0.85 * T.a, chin + 0.12 * HH];
  const hang = (side: number, fwd: number): [P2, P2, P2] => {
    const S = sh(side), ex = tcx + side * (1.12 * T.a + 4 * u);
    const hx = ex + side * 3 * u - side * 6 * u * Math.max(0, fwd) + side * 4 * u * Math.max(0, -fwd);
    return [S, [ex, S[1] + 0.48 * HH], [hx, chin + 1.04 * HH - Math.abs(fwd) * 9 * u]];
  };
  const sw = mode === "march" || mode === "stroll" || mode === "walk" || mode === "run" ? Math.sin(two * phase) : 0;
  // flowing cape behind torso & arms
  const capeCol = o.cape ?? (o.style === "cape" ? (o.accent ?? "#b52a2a") : undefined);
  if (capeCol && mode !== "sit") {
    const fl = Math.sin(two * phase) * 8 * u;
    const capePts: P2[] = [
      [tcx - 0.85 * T.a, chin + 0.06 * HH], [tcx + 0.85 * T.a, chin + 0.06 * HH],
      [tcx + 1.55 * T.a + fl, sole - 0.28 * HH], [tcx + fl * 0.5, sole - 0.2 * HH], [tcx - 1.55 * T.a + fl, sole - 0.28 * HH],
    ];
    p.shadedFill(capePts, capeCol, mul(capeCol, SH_CLOTH), light, 1.4 * T.a);
    p.inkRing(capePts, ow * 0.9, thick);
  }
  // rifle at the order: butt by the right hip, held by the hanging right hand, muzzle past the crown
  const R0: P2 = [300 + 47 * u, torsoBot + 0.12 * HH], R1: P2 = [300 + 64 * u, crown - 0.32 * HH];
  const rifle = !!o.rifle && (mode === "march" || mode === "stand" || mode === "stroll");
  type Arm = { pts: [P2, P2, P2]; front: boolean };
  const arms: Arm[] = [];
  const isFrontProp = !!prop && prop !== "shako" && prop !== "briefcase";
  if (mode === "sit") for (const side of [-1, 1]) arms.push({ pts: [sh(side), [tcx + side * (1.1 * T.a + 6 * u), sh(side)[1] + 0.4 * HH], [tcx + side * (1.2 * T.a + 10 * u), torsoBot + 0.04 * HH]], front: false });
  else if (mode === "fall") for (const side of [-1, 1]) arms.push({ pts: [sh(side), [tcx + side * (1.15 * T.a + 12 * u), sh(side)[1] - 0.25 * HH], [tcx + side * (1.3 * T.a + 24 * u), sh(side)[1] - 0.68 * HH]], front: false });
  else if (gesture) {
    const w = wave ?? 0;
    for (const side of [-1, 1]) {
      const S = sh(side), X = (k: number) => tcx + side * (1.1 * T.a + k * u);
      if (gesture === "up") arms.push({ pts: [S, [X(16), S[1] - 0.3 * HH], [X(12 + 3 * w), S[1] - 0.85 * HH]], front: false });
      else if (gesture === "cheer") arms.push({ pts: [S, [X(22), S[1] - 0.25 * HH], [X(34 + 6 * w * side), S[1] - 0.72 * HH]], front: false });
      else if (gesture === "shrug") arms.push({ pts: [S, [X(8), S[1] + 0.36 * HH], [X(30), S[1] + 0.2 * HH]], front: false });
      else if (gesture === "hold") arms.push({ pts: [S, [X(6), S[1] + 0.42 * HH], [tcx + side * 12 * u, S[1] + 0.5 * HH]], front: true });
      else if (side > 0 && gesture === "point") arms.push({ pts: [S, [X(24), S[1] + 0.04 * HH], [X(58), S[1] - 0.06 * HH]], front: false });
      else if (side > 0 && gesture === "fist") arms.push({ pts: [S, [X(14), S[1] - 0.12 * HH], [X(16 + 4 * w), S[1] - 0.62 * HH]], front: false });
      // ---- v2.1 expressive dialogue & comedy gestures ----
      else if (gesture === "cross") arms.push({ pts: [S, [X(12), S[1] + 0.44 * HH], [tcx - side * 0.55 * T.a, S[1] + 0.4 * HH]], front: true });
      else if (gesture === "hips") arms.push({ pts: [S, [X(22), S[1] + 0.34 * HH], [tcx + side * 0.88 * T.a, torsoBot - 0.2 * HH]], front: true });
      else if (gesture === "facepalm") {
        if (side > 0) arms.push({ pts: [S, [X(14), S[1] - 0.1 * HH], [tcx + 8 * u, chin - 0.48 * HH]], front: true });
        else arms.push({ pts: hang(side, 0), front: false });
      } else if (gesture === "think") {
        if (side > 0) arms.push({ pts: [S, [X(10), S[1] + 0.26 * HH], [tcx + 6 * u, chin - 0.04 * HH]], front: true });
        else arms.push({ pts: [S, [X(10), S[1] + 0.44 * HH], [tcx + 0.3 * T.a, S[1] + 0.42 * HH]], front: true });
      } else if (gesture === "pray") {
        arms.push({ pts: [S, [X(10), S[1] + 0.4 * HH], [tcx + side * 4 * u, S[1] + 0.24 * HH]], front: true });
      } else if (gesture === "wave_both") {
        const wv = Math.sin(two * phase * 2 + (side > 0 ? 0 : Math.PI)) * 14 * u + w * 10 * u;
        arms.push({ pts: [S, [X(20), S[1] - 0.22 * HH], [X(28) + wv, S[1] - 0.72 * HH]], front: false });
      } else if (gesture === "talk") {
        const wv = Math.sin(two * phase * 1.5 + (side > 0 ? 0 : 1.4)) * 9 * u + w * 6 * u;
        arms.push({ pts: [S, [X(12), S[1] + 0.32 * HH], [X(24 + (side > 0 ? 6 : 0)) + wv * 0.4, S[1] + 0.14 * HH + wv * 0.5]], front: true });
      } else if (gesture === "carry") {
        // Two-handed carry in front of waist (for basket/box/tray)
        arms.push({ pts: [S, [X(8), S[1] + 0.46 * HH], [tcx + side * 14 * u + fDir * 8 * u, S[1] + 0.62 * HH]], front: true });
      } else if (gesture === "cook") {
        // One arm extended stirring/frying to the side, other arm relaxed
        if (side > 0) arms.push({ pts: [S, [X(16), S[1] + 0.24 * HH], [X(34) + Math.sin(two * phase * 2) * 4 * u, S[1] + 0.22 * HH]], front: true });
        else arms.push({ pts: hang(side, 0), front: false });
      } else arms.push({ pts: hang(side, 0), front: false });
    }
  } else {
    const frontLeft = !!dress && o.sleeves === "long";
    arms.push({ pts: prop === "shako" ? hang(-1, 0) : hang(-1, -sw), front: frontLeft });
    if (rifle) {
      const G = lerp2(R0, R1, 0.1);
      arms.push({ pts: [sh(1), [tcx + 1.12 * T.a + 5 * u, sh(1)[1] + 0.45 * HH], G], front: false });
    } else if (wave !== undefined) {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.1 * T.a + 10 * u + 3 * u * wave, S[1] - 0.22 * HH], [tcx + 1.18 * T.a + 16 * u + 12 * u * wave, S[1] - 0.6 * HH]], front: false });
    } else if (prop === "icecream") {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.05 * T.a + 4 * u, S[1] + 0.45 * HH], [tcx + 0.5 * T.a, S[1] + 0.4 * HH]], front: true });
    } else if (Array.isArray(prop)) {
      const S = sh(1), k = clamp(prop[1], 0, 1);
      const E = lerp2([tcx + 1.1 * T.a + 10 * u, S[1] - 0.15 * HH], [tcx + 1.2 * T.a + 10 * u, S[1] + 0.3 * HH], k);
      const Hd = lerp2([tcx + 1.15 * T.a + 14 * u, S[1] - 0.55 * HH], [tcx + 1.45 * T.a + 22 * u, S[1] + 0.35 * HH], k);
      arms.push({ pts: [S, E, Hd], front: true });
    } else if (isFrontProp) {
      const S = sh(1);
      const raised = prop === "megaphone" || prop === "telescope" || prop === "torch" || prop === "trophy" || prop === "flag" || prop === "magnifying_glass" || prop === "umbrella" || prop === "sword_prop" || prop === "pan" || prop === "balloon" || prop === "mic";
      arms.push({
        pts: raised
          ? [S, [tcx + 1.12 * T.a + 10 * u, S[1] + 0.18 * HH], [tcx + 1.28 * T.a + 18 * u, S[1] - 0.08 * HH]]
          : [S, [tcx + 1.08 * T.a + 6 * u, S[1] + 0.42 * HH], [tcx + 0.78 * T.a + 10 * u, S[1] + 0.36 * HH]],
        front: true,
      });
    } else arms.push({ pts: hang(1, sw), front: false });
  }
  const drawArm = (a: Arm, idx: number) => {
    const side = idx === 0 ? -1 : 1;
    drawArticulatedArm(p, a.pts, u, o, armCol, side, light);
  };
  // behind the body: rifle, sword, arms
  if (rifle) {
    p.band([R0, R1], "#7a4b2a", 5 * u, 1.5 * u, "round");
    p.band([lerp2(R0, R1, 0.6), R1], "#8d949c", 2.4 * u, 1.2 * u, "round");
  }
  if (o.sword && mode !== "sit") {
    const s0: P2 = [tcx - 0.75 * T.a, torsoBot - 0.2 * HH];
    p.band([s0, [s0[0] - Math.sin(rad(25)) * 0.8 * HH, s0[1] + Math.cos(rad(25)) * 0.8 * HH]], "#c9ccd2", 3 * u, 1.2 * u, "round");
  }
  arms.forEach((a, i) => { if (!a.front) drawArm(a, i); });
  // torso / dress: shaded fill -> clothing clipped to it -> optional pleats & rim highlight -> thick-thin ink ring
  if (dress) {
    const D: Blob = { a: 0.5 * W * 0.98, b: 0.5 * ((sole - 0.22 * HH) - (chin - 0.14 * HH)), nTop: 2.0, nBot: 3.1, egg: 0.36, asym: 0.03 * facing, rot: 0, noise: 0.005, seed: seed + 9 };
    const dp = blobPts(300, sole - 0.22 * HH - D.b, D);
    p.gradFill(dp, o.dress!, mul(o.dress!, SH_CLOTH), light);
    if (o.pleats) {
      // Soft vertical pleated gamis / skirt folds + subtle bottom stitch & gentle lit highlights
      p.clip(dp, () => {
        const yTop = chin + 0.38 * HH, yBot = sole - 0.2 * HH;
        for (const k of [-0.62, -0.32, 0, 0.32, 0.62]) {
          const xTop = 300 + k * D.a * 0.66, xBot = 300 + k * D.a * 0.96;
          p.stroke(curve([xTop, yTop], [(xTop + xBot) * 0.5 + k * 4 * u, (yTop + yBot) * 0.5], [xBot, yBot], 8), 3.2 * u, shade(o.dress!, 0.76));
          p.stroke(curve([xTop - 4 * u, yTop + 8 * u], [(xTop + xBot) * 0.5 - 4 * u, (yTop + yBot) * 0.5], [xBot - 5 * u, yBot - 8 * u], 8), 2.2 * u, "rgba(255,255,255,0.16)");
        }
        // Dashed hem stitch along bottom skirt border
        const hemY = sole - 0.26 * HH;
        for (let sx = -0.82; sx <= 0.82; sx += 0.14) {
          p.stroke([[300 + sx * D.a, hemY], [300 + (sx + 0.07) * D.a, hemY]], 1.6 * u, "rgba(255,255,255,0.28)");
        }
      });
    }
    p.inkRing(dp, ow, thick);
    const Sw: Blob = { a: 0.37 * W, b: 0.3 * HH, nTop: 2.2, nBot: 2.4, egg: 0.1, asym: 0, rot: 0, noise: 0.006, seed: seed + 8 };
    const sp = blobPts(300, chin + 0.12 * HH, Sw);
    p.gradFill(sp, o.jacket, mul(o.jacket, SH_CLOTH), light);
    p.clip(sp, () => drawOutfitStyle(p, o, 300, chin, chin + 0.44 * HH, Sw, HH, u, facing, false));
    p.inkRing(sp, ow * 0.9, thick);
  } else {
    p.gradFill(tp, o.jacket, mul(o.jacket, SH_CLOTH), light);
    p.clip(tp, () => {
      drawOutfitStyle(p, o, tcx, chin, torsoBot, T, HH, u, facing, false);
      if (o.belt) {
        for (const s of [-1, 1]) p.band([[tcx - s * 0.75 * T.a, chin - 0.05 * HH], [tcx + s * 0.8 * T.a, torsoBot - 0.1 * HH]], o.belt!, 5.5 * u, 1.8 * u);
        const xc = tcx + 0.025 * T.a, yc = chin - 0.05 * HH + (torsoBot - 0.1 * HH - (chin - 0.05 * HH)) * (0.75 / 1.55);
        p.poly([[xc - 3.5 * u, yc - 3.5 * u], [xc + 3.5 * u, yc - 3.5 * u], [xc + 3.5 * u, yc + 3.5 * u], [xc - 3.5 * u, yc + 3.5 * u]], "#d9dde0", 1.5 * u);
      }
      if (o.sash) p.band([[tcx - 1.3 * T.a, torsoBot - 0.32 * HH], [tcx + 1.3 * T.a, torsoBot - 0.32 * HH]], o.sash, 0.13 * HH, 1.8 * u);
      if (!o.style || o.style === "cape" || o.style === "vest" || o.style === "uniform_medals") {
        for (let i = 0; i < 4; i++) {
          const y = chin + 0.12 * HH + i * 0.2 * HH;
          if (o.sash && Math.abs(y - (torsoBot - 0.32 * HH)) < 0.08 * HH) continue;
          if (o.style === "vest" && i === 0) continue;
          p.dot(tcx + 2 * u * facing, y, 2.2 * u + 0.8 * u, INK); p.dot(tcx + 2 * u * facing, y, 2.2 * u, o.buttons ?? shade(o.jacket, 0.7));
        }
      }
      // Subtle crisp rim highlight along lit torso edge (like boy/vendor references)
      if (o.rimLight) {
        p.stroke([[tcx - 0.82 * T.a, chin + 0.08 * HH], [tcx - 0.88 * T.a, torsoBot - 0.12 * HH]], 5.5 * u, "rgba(255,255,255,0.42)");
      }
    });
    if (o.sash) { const s = facing || 1; p.poly([[tcx + s * 0.55 * T.a, torsoBot - 0.3 * HH], [tcx + s * 0.75 * T.a, torsoBot + 0.05 * HH], [tcx + s * 0.45 * T.a, torsoBot + 0.02 * HH]], o.sash, 1.6 * u); }
    p.inkRing(tp, ow, thick);
  }
  // in front of the body: front arms + props
  arms.forEach((a, i) => { if (a.front) drawArm(a, i); });
  if (prop === "shako") { // carried by the left hand
    const [hx, hy] = arms[0].pts[2];
    p.poly([[hx - 14 * u, hy + 3 * u], [hx + 14 * u, hy + 3 * u], [hx + 16 * u, hy + 30 * u], [hx - 16 * u, hy + 30 * u]], "#3a3d47", 2.2 * u);
    p.ell(hx, hy + 31 * u, 3.5 * u, 3.5 * u, "#2b7a4b", 1.5 * u);
    p.dot(hx, hy, 5.5 * u);
  } else if (prop === "basket" && arms.length > 1) {
    // Centered between both hands when carrying a basket!
    const bx = (arms[0].pts[2][0] + arms[1].pts[2][0]) * 0.5 + 8 * u;
    const by = (arms[0].pts[2][1] + arms[1].pts[2][1]) * 0.5;
    drawHandProp(p, prop, bx, by, u, o, phase);
    // Re-draw cartoon hands cleanly gripping the rim of the basket
    if (o.hands && o.hands !== "dot") {
      arms.forEach((a, i) => drawCartoonHand(p, a.pts[1], a.pts[2], u, o, i === 0 ? -1 : 1));
    }
  } else if (prop && arms.length > 1) {
    const [hx, hy] = arms[1].pts[2];
    drawHandProp(p, prop, hx, hy, u, o, phase);
  }
  // ---- head: rotates with the body, plus its own tilt about the chin ----
  const Ah = A + headTilt, [cpx, cpy] = rotAbout([300, chin], rad(A), [300, hipY]);
  p.rot = Ah ? [rad(Ah), 300, chin, cpx - 300, cpy - chin] : null;
  hatBehind(p, o, H, 300, hc, light, thick, ow, false);
  const hp = blobPts(300, hc, H);
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H.a);
  if (o.rimLight) {
    p.clip(hp, () => p.arc(300, hc, H.a * 0.92, H.b * 0.92, 165, 255, 6 * u, "rgba(255,255,255,0.52)"));
  }
  p.inkRing(hp, ow, thick);
  hatOn(p, o, hp, H, 300, hc, light, seed, facing, false);
  faceFront(p, 300, hc, W, expr, facing, look, lid, hasFrontBrim(o.hat), skin, o, hp, talk);
  hatOverFace(p, o, H, 300, hc, ow, false, hp);
  p.rot = null;
};

export type SideOpts = {
  phase?: number; expr?: Expr; mode?: "march" | "stand" | "swing" | "push"; blink?: boolean | number; stomp?: number; pose?: number;
  /** step length as a multiple of 0.8 m (370 units): matches 1.6 m/s at 2 steps/s; scale by the view's foreshortening */
  stride?: number; light?: number; seed?: number;
  /** lip-sync mouth openness 0..1 */
  talk?: number;
  /** push mode: where the hands land at pose 1, in final canvas units (e.g. the swing kid's back) */
  hand?: [number, number];
};

/** two-bone leg, knee bending forward (+x) */
const ik = (hip: P2, ank: P2, l1: number, l2: number): P2 => {
  const dx = ank[0] - hip[0], dy = ank[1] - hip[1], d = clamp(Math.hypot(dx, dy), 1, l1 + l2 - 0.01);
  const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), k = Math.atan2(dy, dx) - A;
  return [hip[0] + l1 * Math.cos(k), hip[1] + l1 * Math.sin(k)];
};

/** hip height of the seated kid in `swing` mode (design units); swingKid seats the torso bottom on the plank */
const SWING_HIP = 733;

/** side view facing screen-right; march footfalls land at phase 0 (near foot) and 0.5 (far foot), like the front view.
 *  The stance foot is planted: it slides back at exactly the walking speed while the hip rises and falls over it. */
export const bodySide = (p: Pen, o: Outfit, opts: SideOpts) => {
  const { phase = 0, expr = "neutral", mode = "march", blink = false, stomp = 1, pose = 0, stride = 1, light = DEF_LIGHT, seed = 1, talk = 0 } = opts;
  const Bd = BUILD[o.build ?? "adult"], skin = o.skin ?? SKIN, two = Math.PI * 2, lid = lidOf(blink);
  const H: Blob = { ...headBlob(seed, Bd.a, 1), asym: 0.12, rot: rad(3 + 3 * (rnd(seed, 7) - 0.5)) };
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, sole = 975, ankY = sole - 4 * u;
  const thick = thickAngle(light), ow = 5 * u;
  const legLen = (Bd.legs + 0.12) * HH - 4 * u, l1 = legLen / 2, l2 = legLen / 2;
  const nearCol = mix(o.pants, INK, 0.55), farCol = mix(o.pants, INK, 0.75), footCol = o.boots;
  type LegS = { ank: P2; pitch: number; near: boolean };
  const legs: LegS[] = [];
  let hipY = ankY - legLen * 0.995, lean = 0, nearFwd = 0;
  if (mode === "march") {
    const S = 370 * stride, liftH = Math.max(22, 40 + 70 * (stomp - 1));
    const st = (ph: number) => {
      const c = (((phase + ph) % 1) + 1) % 1;
      if (c < 0.5) { const s = c / 0.5; return { x: S / 2 - S * s, h: 0, stance: true, s }; }
      const s = (c - 0.5) / 0.5;
      return { x: -S / 2 + S * s - (S / Math.PI) * Math.sin(2 * Math.PI * s), h: liftH * Math.sin(Math.PI * s), stance: false, s };
    };
    const nL = st(0), fL = st(0.5), stance = nL.stance ? nL : fL;
    const Leff = legLen * (1 - 0.035 * Math.sin(Math.PI * stance.s));
    hipY = ankY - Math.sqrt(Math.max(1, Leff * Leff - stance.x * stance.x));
    for (const [L, near] of [[fL, false], [nL, true]] as const)
      legs.push({ ank: [300 + L.x, ankY - L.h], pitch: L.stance ? 0 : rad(35 * Math.sin(Math.PI * L.s) * (1 - 1.6 * L.s)), near });
    lean = 4 + 3 * Math.cos(2 * two * phase);
    nearFwd = nL.x / (S / 2);
  } else if (mode === "push") {
    hipY = ankY - 0.87 * legLen;
    legs.push({ ank: [300 - 0.5 * legLen, ankY], pitch: rad(-8), near: false }, { ank: [300 + 0.32 * legLen, ankY], pitch: 0, near: true });
    lean = 14 * pose;
  } else if (mode === "swing") {
    hipY = SWING_HIP;
    const a = rad(60 * pose);
    for (const [dx, near] of [[-6, false], [0, true]] as const) {
      const knee: P2 = [300 + l1 * 0.98 + dx * u, hipY + 6 * u];
      legs.push({ ank: [knee[0] + l2 * Math.sin(a), knee[1] + l2 * Math.cos(a)], pitch: -a * 0.5, near });
    }
  } else {
    legs.push({ ank: [300 - 4 * u, ankY], pitch: 0, near: false }, { ank: [300 + 4 * u, ankY], pitch: 0, near: true });
  }
  const torsoBot = hipY + 0.12 * HH, chin = torsoBot - Bd.torso * HH, hc = chin - H.b, crown = hc - H.b, hip: P2 = [300, hipY];
  p.rot = null;
  for (const L of legs) {
    const knee = mode === "swing" ? ([300 + l1 * 0.98 + (L.near ? 0 : -6 * u), hipY + 6 * u] as P2) : ik(hip, L.ank, l1, l2);
    const hp0: P2 = [300 + (L.near ? 0 : -5 * u), hipY];
    p.stroke(curve(hp0, knee, L.ank, 10), (o.hands && o.hands !== "dot" ? 5.2 : 5.8) * u, L.near ? (o.hands && o.hands !== "dot" ? INK : nearCol) : farCol);
    drawFootwear(p, L.ank, L.pitch, 1, u, o, L.near ? footCol : footCol === INK ? INK : shade(footCol, 0.82));
  }
  // ---- upper body leans about the hip ----
  p.rot = lean ? [rad(lean), 300, hipY] : null;
  const T: Blob = { a: (o.build === "stout" ? 0.36 : 0.31) * W, b: 0.5 * (torsoBot - (chin - 0.25 * HH)), nTop: 2.2, nBot: 2.5, egg: 0.1, asym: 0.06,
    rot: 0, noise: 0.006, seed: seed + 7 };
  const tcx = 300 + 2 * u, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const armCol = mix(o.jacket, INK, 0.5), farArm = mix(o.jacket, INK, 0.68);
  // flowing cape trailing behind in profile
  const capeCol = o.cape ?? (o.style === "cape" ? (o.accent ?? "#b52a2a") : undefined);
  if (capeCol && mode !== "swing") {
    const fl = Math.sin(two * phase) * 10 * u;
    const cp: P2[] = [[tcx - 0.2 * T.a, chin + 0.08 * HH], [tcx - 1.9 * T.a - fl, sole - 0.28 * HH], [tcx - 1.0 * T.a - fl * 0.5, sole - 0.22 * HH], [tcx - 0.5 * T.a, torsoBot]];
    p.shadedFill(cp, capeCol, mul(capeCol, SH_CLOTH), light, 1.5 * T.a);
    p.inkRing(cp, ow * 0.9, thick);
  }
  const S: P2 = [tcx + 0.05 * T.a, chin + 0.14 * HH], aLen = 0.95 * HH;
  const swingArm = (ang: number): [P2, P2, P2] => {
    const e: P2 = [S[0] + Math.sin(ang) * aLen * 0.5, S[1] + Math.cos(ang) * aLen * 0.5], a2 = ang + rad(16) * Math.sign(ang || 1);
    return [S, e, [e[0] + Math.sin(a2) * aLen * 0.5, e[1] + Math.cos(a2) * aLen * 0.5]];
  };
  const rifle = !!o.rifle && (mode === "march" || mode === "stand");
  const B0: P2 = [tcx + 0.72 * T.a, chin + 0.58 * HH], B1: P2 = [tcx - 0.95 * T.a - 22 * u, crown - 0.4 * HH];
  let near: [P2, P2, P2], far: [P2, P2, P2] | null;
  if (mode === "swing") { near = [S, [S[0] + 12 * u, S[1] - 0.16 * HH], [300 + 6 * u, chin - 0.3 * HH]]; far = [S, [S[0] + 8 * u, S[1] - 0.18 * HH], [300 + 2 * u, chin - 0.36 * HH]]; }
  else if (mode === "push") {
    const reach = 0.55 * HH + 0.45 * HH * pose;
    let hN: P2 = [S[0] + reach, S[1] + 0.06 * HH];
    if (opts.hand) {
      const th = -rad(lean), dx = opts.hand[0] - 300, dy = opts.hand[1] - hipY;
      const tg: P2 = [300 + dx * Math.cos(th) - dy * Math.sin(th), hipY + dx * Math.sin(th) + dy * Math.cos(th)];
      hN = [hN[0] + (tg[0] - hN[0]) * pose, hN[1] + (tg[1] - hN[1]) * pose];
    }
    near = [S, [(S[0] + hN[0]) / 2, (S[1] + hN[1]) / 2 + 0.06 * HH], hN];
    far = [S, [(S[0] + hN[0]) / 2 - 4 * u, (S[1] + hN[1]) / 2 - 0.02 * HH], [hN[0] - 6 * u, hN[1] - 0.08 * HH]];
  } else if (rifle) { near = [S, [S[0] - 4 * u, S[1] + 0.42 * HH], B0]; far = mode === "march" ? swingArm(rad(30) * nearFwd) : swingArm(0); }
  else { near = swingArm(rad(-30) * nearFwd); far = mode === "march" ? swingArm(rad(30) * nearFwd) : null; }
  if (far) drawArticulatedArm(p, far, u, o, o.hands && o.hands !== "dot" ? INK : farArm, -1, light);
  p.gradFill(tp, o.jacket, mul(o.jacket, SH_CLOTH), light);
  p.clip(tp, () => {
    drawOutfitStyle(p, o, tcx, chin, torsoBot, T, HH, u, 1, true);
    if (o.belt) p.band([[tcx - 0.65 * T.a, chin - 0.05 * HH], [tcx + 0.75 * T.a, torsoBot - 0.1 * HH]], o.belt!, 5.5 * u, 1.8 * u);
    if (o.sash) p.band([[tcx - 1.3 * T.a, torsoBot - 0.32 * HH], [tcx + 1.3 * T.a, torsoBot - 0.32 * HH]], o.sash, 0.13 * HH, 1.8 * u);
    if (!o.dress && (!o.style || o.style === "cape" || o.style === "uniform_medals")) {
      for (let i = 0; i < 3; i++) { const y = chin + 0.16 * HH + i * 0.24 * HH; p.dot(tcx + 0.8 * T.a, y, 3 * u, INK); p.dot(tcx + 0.8 * T.a, y, 2.2 * u, o.buttons ?? shade(o.jacket, 0.7)); }
    }
    if (o.rimLight) p.stroke([[tcx - 0.82 * T.a, chin + 0.08 * HH], [tcx - 0.86 * T.a, torsoBot - 0.12 * HH]], 5.5 * u, "rgba(255,255,255,0.42)");
  });
  p.inkRing(tp, ow, thick);
  if (rifle) {
    p.band([B0, B1], "#7a4b2a", 5 * u, 1.5 * u, "round");
    p.band([lerp2(B0, B1, 0.6), B1], "#8d949c", 2.4 * u, 1.2 * u, "round");
  }
  drawArticulatedArm(p, near, u, o, o.hands && o.hands !== "dot" ? INK : armCol, 1, light);
  // ---- head ----
  const hx = 300 + 4 * u;
  hatBehind(p, o, H, hx, hc, light, thick, ow, true);
  const hp = blobPts(hx, hc, H);
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H.a);
  p.inkRing(hp, ow, thick);
  hatOn(p, o, hp, H, hx, hc, light, seed, 1, true);
  faceSide(p, hx, hc, W, expr, lid, hasFrontBrim(o.hat), skin, o, hp, talk);
  hatOverFace(p, o, H, hx, hc, ow, true, hp);
  p.rot = null;
};

/** rope + seat + seated kid on a 700 x 2300 canvas; the pivot is design (350, 20); kid drawn at 0.92 scale */
export const swingKid = (p: Pen, o: Outfit, kick: number, expr: Expr, light = DEF_LIGHT, blink: number = 0) => {
  const rope = 1830, k = 1.1, HH = 2 * headBlob(5, BUILD[o.build ?? "adult"].a, 1).b;
  const seat = rope + 18, x0 = 150, x1 = 550;
  p.line([[350, 20], [x0 + 16, seat + 4]], "#a07a4c", 10);
  p.poly(rrect(x0, seat, x1, seat + 36, 10), "#b5653f", 9);
  const g = p.g;
  g.save();
  g.translate(350 - 300 * k, rope + 18 - (SWING_HIP + 0.12 * HH) * k);
  g.scale(k, k);
  bodySide(new Pen(g), o, { expr, mode: "swing", pose: kick, light, seed: 5, blink });
  g.restore();
  p.line([[350, 20], [x1 - 16, seat + 4]], "#a07a4c", 10);
};

// ---------------- effects (v1 native + v2.0 high-impact spectacle & comic FX) ----------------
export const fxNote = (p: Pen, kind: number, col = "#1f2a44") => {
  p.ell(70, 200, 46, 34, col, 8, 0, 360, -20);
  p.stroke([[110, 190], [110, 40]], 14);
  if (kind === 0) p.poly([[110, 40], [170, 70], [170, 110], [110, 82]], col, 8);
  else {
    p.ell(150, 170, 40, 30, col, 8, 0, 360, -20);
    p.stroke([[186, 160], [186, 20]], 14);
    p.poly([[110, 40], [186, 20], [186, 50], [110, 70]], col, 8);
  }
};

/** spark / impact star on a 500 x 500 canvas; t in 0..1 */
export const fxBurst = (p: Pen, t: number, col = "#fff3b0", rays = 10, r0 = 40, r1 = 230) => {
  const c = 250, e = 1 - (1 - t) ** 3;
  for (let i = 0; i < rays; i++) {
    const a = rad((i * 360) / rays + 7 * (i % 2)), ra = r0 + (r1 - r0) * e * (0.75 + 0.25 * (i % 2));
    p.poly([[c + r0 * 0.5 * Math.cos(a + 0.18), c + r0 * 0.5 * Math.sin(a + 0.18)], [c + ra * Math.cos(a), c + ra * Math.sin(a)],
      [c + r0 * 0.5 * Math.cos(a - 0.18), c + r0 * 0.5 * Math.sin(a - 0.18)]], col, Math.max(3, 8 * (1 - t)));
  }
  if (t < 0.5) p.ell(c, c, r0 * (1.4 - t), r0 * (1.4 - t), WHITE, 8);
};

/** water splash crown on an 800 x 800 canvas; t in 0..1 */
export const fxSplash = (p: Pen, t: number) => {
  const c = 400, size = 800, rise = Math.sin(Math.min(1, t * 1.3) * Math.PI);
  const blue = "#bfe8ff", deep = "#6cc0f0";
  if (rise > 0.02) {
    const pts: P2[] = [];
    for (let i = 0; i < 19; i++) {
      const h = (i % 2 ? 260 : 130) * rise * (0.7 + 0.3 * Math.sin(i * 1.7));
      pts.push([c - 330 + (660 * i) / 18, size - 120 - h]);
    }
    p.poly([...pts, [c + 330, size - 90], [c - 330, size - 90]], blue, 10);
    p.ell(c, size - 100, 360, 46, deep, 10);
  }
  for (let i = 0; i < 8; i++) {
    const a = rad(200 + i * 18), d = 120 + 380 * t, y = size - 160 + d * Math.sin(a) + 520 * t * t, r = 26 * (1 - t) + 6;
    if (t > 0.08 && y < size - 40) p.ell(c + d * Math.cos(a), y, r, r * 1.25, blue, 7);
  }
};

/** dust puff on a 300 x 300 canvas; t in 0..1 */
export const fxPuff = (p: Pen, t: number) => {
  for (let i = 0; i < 5; i++) {
    const a = rad(160 + i * 55), d = 40 + 70 * t, r = (34 + 20 * (i % 2)) * (1 - 0.6 * t);
    p.ell(150 + d * Math.cos(a), 180 + d * 0.45 * Math.sin(a), r, r * 0.8, `rgba(238,225,205,${(1 - t).toFixed(3)})`, 0);
  }
};

/** circling stars on a 420 x 210 canvas */
export const fxStars = (p: Pen, t: number) => {
  for (let i = 0; i < 4; i++) {
    const a = t * Math.PI * 2 + (i * Math.PI) / 2, x = 210 + 150 * Math.cos(a), y = 110 + 40 * Math.sin(a), pts: P2[] = [];
    for (let k = 0; k < 10; k++) { const r = k % 2 ? 14 : 34, b = rad(k * 36 - 90); pts.push([x + r * Math.cos(b), y + r * Math.sin(b)]); }
    p.poly(pts, "#ffd84a", 6);
  }
};

/** three jittering strain ticks on a 300 x 300 canvas */
export const fxCreak = (p: Pen, t: number) => {
  const j = 6 * Math.sin(t * 40);
  for (const a of [-30, 0, 30]) {
    const b = rad(a - 90);
    p.stroke([[150 + 70 * Math.cos(b) + j, 230 + 70 * Math.sin(b)], [150 + 100 * Math.cos(b) + 10 + j, 230 + 100 * Math.sin(b)],
      [150 + 130 * Math.cos(b) + j, 230 + 130 * Math.sin(b)]], 10);
  }
};

/** flat water ring (drawn top-down) on a 600 x 600 canvas; t in 0..1 */
export const fxRing = (p: Pen, t: number) => {
  const g = p.g;
  for (let k = 0; k < 3; k++) {
    const u = t - k * 0.22;
    if (u <= 0 || u >= 1) continue;
    g.beginPath(); g.ellipse(300, 300, 60 + 230 * u, 60 + 230 * u, 0, 0, Math.PI * 2);
    g.strokeStyle = k === 0 ? "#f6fcff" : "#cfe8fa"; g.lineWidth = 9 * (1 - u) + 3; g.stroke();
  }
};

/** text-free sign on a 700 x 520 canvas */
export const fxSign = (p: Pen) => {
  const g = p.g, RED = "#d42f2f";
  p.poly(rrect(14, 14, 686, 506, 40), "#f6ecd2", 0);
  p.poly(rrect(14, 14, 686, 506, 40), null, 14);
  p.poly(rrect(70, 352, 630, 384, 8), "#8a5a3a", 9);
  g.beginPath(); g.moveTo(112, 470); g.quadraticCurveTo(350, 300, 588, 470);
  g.strokeStyle = INK; g.lineWidth = 16; g.lineCap = "round"; g.stroke();
  for (const x of [88, 612]) p.poly(rrect(x - 16, 384, x + 16, 470, 4), "#8a5a3a", 9);
  for (const x of [150, 278, 406, 534]) {
    p.poly(rrect(x - 30, 150, x + 30, 214, 14), "#357650", 9);
    p.stroke([[x - 8, 210], [x + 34, 262], [x + 46, 338]], 15, INK);
    p.stroke([[x + 6, 210], [x - 12, 274], [x - 36, 336]], 15, INK);
    p.poly(rrect(x + 30, 330, x + 74, 350, 9), INK, 0);
    p.poly(rrect(x - 52, 328, x - 8, 348, 9), INK, 0);
  }
  for (const [a, b] of [[[96, 70], [604, 452]], [[604, 70], [96, 452]]] as [[number, number], [number, number]][]) {
    p.stroke([a, b], 58, "#ffffff");
    p.stroke([a, b], 42, RED);
  }
};

/** soft cartoon cloud on a 600 x 300 canvas */
export const fxCloud = (p: Pen, seed: number) => {
  const blobs: [number, number, number][] = [[150, 190, 80], [250, 150, 105], [360, 160, 95], [450, 195, 70], [300, 210, 90]];
  for (const [x, y, r] of blobs) p.ell(x + ((seed * 37) % 20) - 10, y, r, r * 0.8, "#ffffff", 0);
  p.ell(300, 235, 230, 40, "#ffffff", 0);
};

/** cast shadow on a 128 x 256 canvas */
export const fxShadow = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 256);
  g.save(); g.filter = "blur(9px)";
  const lg = g.createLinearGradient(0, 205, 0, 22);
  lg.addColorStop(0, mix(col, WHITE, 0.08)); lg.addColorStop(0.55, mix(col, WHITE, 0.3)); lg.addColorStop(1, mix(col, WHITE, 0.85));
  g.fillStyle = lg;
  g.beginPath(); g.moveTo(40, 205); g.bezierCurveTo(36, 120, 46, 50, 64, 30); g.bezierCurveTo(82, 50, 92, 120, 88, 205); g.closePath(); g.fill();
  g.fillStyle = col; g.beginPath(); g.ellipse(64, 205, 30, 17, 0, 0, Math.PI * 2); g.fill();
  g.restore();
};

/** tight contact shadow right under the feet on a 128 x 128 canvas */
export const fxContact = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, k] of [[0, 0], [0.32, 0.02], [0.5, 0.22], [0.66, 0.58], [0.82, 0.88], [1, 1]] as const) gr.addColorStop(r, mix(col, WHITE, k));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
};

/** floating wooden plank, side-on, on a 320 x 110 canvas */
export const fxPlank = (p: Pen) => {
  p.poly(rrect(14, 30, 306, 78, 10), "#a8744a", 9);
  p.line([[40, 46], [150, 44], [270, 50]], "#7d5234", 4);
  p.line([[60, 62], [200, 64], [284, 60]], "#7d5234", 4);
  p.dot(36, 54, 5, INK); p.dot(284, 54, 5, INK);
};

/** floating marching drum (no text) on a 260 x 240 canvas */
export const fxDrum = (p: Pen) => {
  p.poly(rrect(40, 70, 220, 190, 16), "#f1ece0", 9);
  p.poly(rrect(32, 58, 228, 86, 12), "#c9373a", 8);
  p.poly(rrect(32, 176, 228, 204, 12), "#c9373a", 8);
  p.line([[52, 88], [82, 172], [112, 88], [142, 172], [172, 88], [202, 172]], INK, 6);
  p.ell(130, 58, 98, 18, "#f7f3ea", 8);
};

/** soft ground contact blob on a 128 x 128 canvas */
export const fxBlob = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, k] of [[0, 0], [0.5, 0.04], [0.64, 0.18], [0.76, 0.42], [0.87, 0.72], [0.95, 0.92], [1, 1]] as const) gr.addColorStop(r, mix(col, WHITE, k));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
};

// ---------------- v2.0 built-in spectacle & comic FX ----------------

/** billowing cartoon smoke cloud on a 500 x 500 canvas; t in 0..1 (use soft: true) */
export const fxSmoke = (p: Pen, t: number, rgb = "236,232,226") => {
  const a = Math.min(1, 1.5 * Math.max(0, 1 - t) ** 0.6);
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + 0.4, d = 40 + 120 * t, r = (70 + 30 * (i % 3)) * (0.6 + 0.6 * t);
    p.ell(250 + d * Math.cos(ang), 260 + d * 0.6 * Math.sin(ang) - 60 * t, r, r * 0.82, `rgba(${rgb},${a.toFixed(3)})`, 0);
  }
  p.ell(250, 260 - 60 * t, 110 * (0.7 + 0.5 * t), 90 * (0.7 + 0.5 * t), `rgba(250,248,244,${a.toFixed(3)})`, 0);
};

/** sweeping white wind curls on an 800 x 400 canvas; t in 0..1 (use soft: true) */
export const fxWind = (p: Pen, t: number) => {
  const g = p.g; g.lineCap = "round";
  for (let k = 0; k < 4; k++) {
    const y = 80 + k * 90, x0 = -200 + 1100 * t - k * 60, a = Math.sin(Math.min(1, t * 1.6) * Math.PI);
    if (a < 0.02) continue;
    g.beginPath(); g.moveTo(x0, y);
    for (let i = 1; i <= 20; i++) g.lineTo(x0 + i * 18, y + 14 * Math.sin(i * 0.5 + k));
    g.arc(x0 + 380, y - 30, 28, Math.PI * 0.5, Math.PI * 2.1, true);
    g.strokeStyle = `rgba(255,255,255,${(0.9 * a).toFixed(3)})`; g.lineWidth = 12; g.stroke();
  }
};

/** curling water jet + droplets on a 400 x 340 canvas; t in 0..1 */
export const fxPour = (p: Pen, t: number) => {
  const w = 1 + 0.1 * Math.sin(t * 40);
  p.poly([[60, 40], [340, 40], [330, 120 * w], [250, 300], [150, 300], [70, 120 * w]], "#bfe8ff", 9);
  p.poly([[110, 70], [290, 70], [260, 200], [140, 200]], "#7fd0f5", 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI + t * 10; p.ell(200 + 150 * Math.cos(a), 300 + 30 * Math.sin(a * 2), 16, 20, "#bfe8ff", 6); }
};

/** rising cartoon bubbles on a 500 x 500 canvas; t in 0..1 */
export const fxBubbles = (p: Pen, t: number) => {
  for (let i = 0; i < 9; i++) {
    const x = 60 + ((i * 97) % 380), y = 420 - ((t * 300 + i * 53) % 400), r = 10 + (i % 4) * 7;
    p.ell(x, y, r, r, "rgba(225,245,255,0.9)", 5);
    p.dot(x - r * 0.3, y - r * 0.3, Math.max(2, r * 0.22), WHITE);
  }
};

/** comic fireball explosion + smoke ring on a 600 x 600 canvas; t in 0..1 */
export const fxExplosion = (p: Pen, t: number) => {
  const c = 300, u = clamp(t, 0, 1), grow = Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.72), fade = Math.max(0, 1 - Math.max(0, u - 0.55) / 0.45);
  if (fade <= 0.02) return;
  const g = p.g; g.save(); g.globalAlpha = fade;
  // outer dark smoke puffs at later phase
  if (u > 0.2) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3, d = (95 + 135 * u) * (0.85 + 0.25 * (i % 2)), r = (48 + 20 * (i % 3)) * (0.6 + 0.6 * u);
      p.ell(c + d * Math.cos(a), c + d * Math.sin(a), r, r * 0.9, "#5a5256", 9);
    }
  }
  // jagged orange-red blast ring
  const spikes = 16, outer: P2[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2, r = (i % 2 ? 120 : 215 + 30 * (i % 3)) * Math.max(0.2, grow);
    outer.push([c + r * Math.cos(a), c + r * Math.sin(a)]);
  }
  p.poly(outer, "#e84a27", 10);
  // mid bright orange cloud
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, d = 62 * grow, r = (65 + 16 * (i % 2)) * Math.max(0.2, grow);
    p.ell(c + d * Math.cos(a), c + d * Math.sin(a), r, r, "#ff922b", 8);
  }
  // bright yellow-white core
  if (u < 0.7) {
    const cr = 95 * (1 - u * 0.6) * Math.max(0.25, grow);
    p.ell(c, c, cr, cr, "#ffe066", 7);
    if (u < 0.38) p.ell(c, c, cr * 0.55, cr * 0.55, WHITE, 0);
  }
  g.restore();
};

/** fast expanding shockwave ring on a 600 x 600 canvas; t in 0..1 (use soft: true) */
export const fxShockwave = (p: Pen, t: number, col = "#fff7d6") => {
  const u = clamp(t, 0, 1), e = 1 - (1 - u) ** 2.4, a = Math.max(0, 1 - u);
  if (a <= 0.01) return;
  const g = p.g; g.save(); g.globalAlpha = a;
  const r = 45 + 235 * e;
  p.arc(300, 300, r, r, 0, 360, Math.max(4, 26 * (1 - u)), INK);
  p.arc(300, 300, r, r, 0, 360, Math.max(2, 16 * (1 - u)), col);
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    p.stroke([[300 + (r - 18) * Math.cos(ang), 300 + (r - 18) * Math.sin(ang)], [300 + (r + 22) * Math.cos(ang), 300 + (r + 22) * Math.sin(ang)]], 5, col);
  }
  g.restore();
};

/** spinning flying debris shards (wood/stone/metal) on a 600 x 600 canvas; t in 0..1 */
export const fxDebris = (p: Pen, t: number, seed = 1, palette = ["#a8744a", "#7d848c", "#c9b393", "#6a4228"]) => {
  const u = clamp(t, 0, 1);
  for (let i = 0; i < 14; i++) {
    const ang = rad(-165 + (i / 13) * 150 + (rnd(seed, i) - 0.5) * 16);
    const spd = 190 + rnd(seed, i + 20) * 240;
    const x = 300 + Math.cos(ang) * spd * u;
    const y = 380 + Math.sin(ang) * spd * u + 360 * u * u;
    if (y > 590) continue;
    const w = 14 + rnd(seed, i + 40) * 26, h = 8 + rnd(seed, i + 60) * 14;
    const rot = u * (4 + (i % 4) * 2) * (i % 2 ? 1 : -1) + i;
    const pts = rotPts([[x - w / 2, y - h / 2], [x + w / 2, y - h * 0.4], [x + w * 0.4, y + h / 2], [x - w * 0.45, y + h * 0.35]], rot, x, y);
    p.poly(pts, palette[i % palette.length], 5);
  }
};

/** radial comic/anime speed lines around perimeter (clear center) on an 800 x 800 canvas; t in 0..1 (use soft: true) */
export const fxSpeedLines = (p: Pen, t: number, col = WHITE) => {
  const c = 400, n = 28;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.08 * Math.sin(t * 25 + i);
    const pulse = (t * 3 + rnd(i + 1, 7)) % 1;
    const r0 = 215 + 65 * Math.sin(i * 2.1 + t * 18), r1 = 410;
    const w = (i % 3 === 0 ? 11 : 6) * (0.6 + 0.4 * pulse);
    const nx = -Math.sin(a) * w, ny = Math.cos(a) * w;
    p.poly([
      [c + r0 * Math.cos(a), c + r0 * Math.sin(a)],
      [c + r1 * Math.cos(a) + nx, c + r1 * Math.sin(a) + ny],
      [c + r1 * Math.cos(a) - nx, c + r1 * Math.sin(a) - ny],
    ], col, 3);
  }
};

/** scattering paper sheets & red document on a 600 x 600 canvas; t in 0..1 */
export const fxPaperFly = (p: Pen, t: number, seed = 1) => {
  const u = clamp(t, 0, 1);
  for (let i = 0; i < 11; i++) {
    const dir = (i % 2 ? 1 : -1) * (60 + rnd(seed, i) * 200);
    const x = 300 + dir * u + Math.sin(u * 9 + i) * 28;
    const y = 460 - 380 * Math.sin(Math.min(1, u * 1.1) * Math.PI * 0.65) + 210 * u * u + (rnd(seed, i + 10) - 0.5) * 90;
    const rot = Math.sin(u * 7 + i * 1.7) * 0.9 + (i % 3 - 1) * u * 2;
    const w = 42, h = 54, isRed = i === 3;
    const pts = rotPts([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], rot, x, y);
    p.poly(pts, isRed ? "#d23b3b" : "#f7f3e8", 6);
    if (!isRed) {
      for (const dy of [-12, 0, 12]) p.stroke(rotPts([[x - 13, y + dy], [x + 13, y + dy]], rot, x, y), 3, "#8a8a94");
    }
  }
};

/** popped hat / helmet flying off in shock or wind on a 400 x 400 canvas; t in 0..1 */
export const fxHatFly = (p: Pen, t: number, col = "#3a3d47", bandCol = "#c9a24a") => {
  const u = clamp(t, 0, 1);
  const x = 180 + 70 * u, y = 290 - 210 * Math.sin(Math.min(1, u) * Math.PI * 0.78) + 80 * u * u;
  const a = u * 2.8;
  const R = (pts: P2[]) => rotPts(pts, a, x, y);
  // curved motion lines trailing under hat
  if (u < 0.75) {
    for (const dx of [-18, 0, 18]) p.stroke([[x + dx - 10, y + 36], [x + dx - 16, y + 72]], 5, INK);
  }
  p.poly(R([[x - 52, y + 12], [x - 42, y - 34], [x + 42, y - 34], [x + 52, y + 12]]), col, 8);
  p.poly(R([[x - 46, y - 4], [x + 46, y - 4], [x + 50, y + 10], [x - 50, y + 10]]), bandCol, 5);
  p.ell(x, y + 12, 78, 16, shade(col, 0.85), 8, 0, 360, (a * 180) / Math.PI);
};

/** raining green banknotes & gold coins on a 600 x 600 canvas; t in 0..1 */
export const fxMoneyRain = (p: Pen, t: number, seed = 1) => {
  const u = clamp(t, 0, 1);
  for (let i = 0; i < 12; i++) {
    const x = 60 + rnd(seed, i) * 480 + Math.sin(u * 8 + i * 1.4) * 26;
    const y = ((rnd(seed, i + 30) * 520 + u * 560) % 620) - 20;
    if (i % 3 === 0) {
      p.ell(x, y, 20, 20, "#f2c445", 6);
      p.ell(x, y, 11, 11, "#ffe58f", 3);
    } else {
      const rot = Math.sin(u * 6 + i) * 0.7;
      const pts = rotPts([[x - 32, y - 16], [x + 32, y - 16], [x + 32, y + 16], [x - 32, y + 16]], rot, x, y);
      p.poly(pts, "#5ea856", 6);
      p.ell(x, y, 10, 9, "#a7d99c", 3);
    }
  }
};

/** animated comic panic sweat drops popping near a head on a 300 x 300 canvas; t in 0..1 */
export const fxSweat = (p: Pen, t: number) => {
  const u = clamp(t, 0, 1);
  const drops: [number, number, number][] = [[110, 150, -35], [160, 110, 5], [200, 165, 38]];
  drops.forEach(([x0, y0, deg], i) => {
    const d = 18 + 58 * u, a = rad(deg - 90);
    const x = x0 + Math.cos(a) * d, y = y0 + Math.sin(a) * d + 35 * u * u;
    const sc = (0.75 + 0.25 * (i === 1 ? 1 : 0.85)) * (1 - 0.35 * u);
    const pts = rotPts([[x, y - 24 * sc], [x + 14 * sc, y + 6 * sc], [x, y + 20 * sc], [x - 14 * sc, y + 6 * sc]], rad(deg), x, y);
    p.poly(pts, "#8fd6ff", 6);
    p.dot(x - 3 * sc, y + 4 * sc, 3.5 * sc, WHITE);
  });
};

/** drifting cartoon feathers swaying downward on a 500 x 500 canvas; t in 0..1 */
export const fxFeathers = (p: Pen, t: number, seed = 1, col = "#f7f3ea") => {
  const u = clamp(t, 0, 1);
  for (let i = 0; i < 8; i++) {
    const x = 80 + rnd(seed, i) * 340 + Math.sin(u * 6 + i * 1.8) * 48;
    const y = 40 + ((rnd(seed, i + 15) * 260 + u * 420) % 440);
    const rot = Math.cos(u * 6 + i * 1.8) * 0.65;
    const pts = rotPts([[x - 34, y], [x - 10, y - 14], [x + 28, y - 8], [x + 36, y], [x + 26, y + 10], [x - 10, y + 14]], rot, x, y);
    p.poly(pts, col, 6);
    p.stroke(rotPts([[x - 36, y], [x + 24, y]], rot, x, y), 3.5, INK);
  }
};

/** festive multicolor confetti on a 600 x 600 canvas; t in 0..1 */
export const fxConfetti = (p: Pen, t: number, seed = 1) => {
  const u = clamp(t, 0, 1);
  const cols = ["#e84a5f", "#f2c445", "#3f8fd0", "#5bbf6a", "#ff8a24", "#9c6ade"];
  for (let i = 0; i < 22; i++) {
    const x = 40 + rnd(seed, i) * 520 + Math.sin(u * 9 + i) * 24;
    const y = ((rnd(seed, i + 40) * 580 + u * 520) % 620) - 10;
    const rot = u * 8 * (i % 2 ? 1 : -1) + i;
    const col = cols[i % cols.length];
    if (i % 4 === 0) p.ell(x, y, 11, 11, col, 4);
    else p.poly(rotPts([[x - 16, y - 7], [x + 16, y - 7], [x + 16, y + 7], [x - 16, y + 7]], rot, x, y), col, 4);
  }
};

/** sparkling shattered glass shards exploding outward on a 600 x 600 canvas; t in 0..1 */
export const fxGlassShatter = (p: Pen, t: number, seed = 1) => {
  const u = clamp(t, 0, 1);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rnd(seed, i) * 0.25;
    const d = 40 + (160 + rnd(seed, i + 20) * 140) * u;
    const x = 300 + Math.cos(a) * d, y = 300 + Math.sin(a) * d + 170 * u * u;
    const rot = a + u * 5 * (i % 2 ? 1 : -1), sz = 16 + rnd(seed, i + 40) * 22;
    const pts = rotPts([[x, y - sz], [x + sz * 0.7, y + sz * 0.4], [x - sz * 0.6, y + sz * 0.7]], rot, x, y);
    p.poly(pts, i % 3 === 0 ? WHITE : "#bfefff", 5);
  }
};

/** flickering cartoon flames + rising embers on a 400 x 500 canvas; t in 0..1 */
export const fxFire = (p: Pen, t: number) => {
  const w1 = Math.sin(t * 24) * 18, w2 = Math.cos(t * 31) * 14;
  p.poly([[95, 455], [72, 330], [115, 220], [148, 285], [198 + w1, 70], [250, 260], [295 + w2, 185], [328, 330], [305, 455]], "#e84a27", 10);
  p.poly([[125, 450], [118, 340], [160, 240], [198 + w2, 150], [242, 265], [282, 340], [275, 450]], "#ff9c2a", 7);
  p.poly([[158, 446], [162, 360], [200 + w1 * 0.5, 255], [238, 360], [242, 446]], "#ffe66d", 0);
  for (let i = 0; i < 5; i++) {
    const ey = 260 - ((t * 320 + i * 70) % 240), ex = 140 + i * 30 + Math.sin(t * 14 + i) * 18;
    p.ell(ex, ey, 8, 8, "#ffe066", 4);
  }
};

/** jagged electric lightning bolt + spark ticks on a 400 x 600 canvas; t in 0..1 */
export const fxLightning = (p: Pen, t: number, seed = 1) => {
  const j = (k: number) => (rnd(seed + Math.floor(t * 12), k) - 0.5) * 34;
  const pts: P2[] = [[220 + j(1), 24], [150 + j(2), 165], [242 + j(3), 185], [148 + j(4), 355], [232 + j(5), 370], [158 + j(6), 560]];
  p.stroke(pts, 38, INK);
  p.stroke(pts, 24, "#ffe04a");
  p.stroke(pts, 10, WHITE);
  for (let i = 0; i < 4; i++) {
    const a = rad(i * 90 + 35 + t * 180);
    p.stroke([[160 + 28 * Math.cos(a), 540 + 28 * Math.sin(a)], [160 + 68 * Math.cos(a), 540 + 68 * Math.sin(a)]], 7, "#ffe04a");
  }
};

/** rocket / projectile streak + smoke puff trail on a 600 x 240 canvas; t in 0..1 (use soft: true) */
export const fxTrail = (p: Pen, t: number, col = "#ffe08a") => {
  const u = clamp(t, 0, 1);
  p.poly([[20, 120], [560, 74], [560, 166]], `rgba(255,244,210,${(0.7 * (1 - 0.4 * u)).toFixed(3)})`, 0);
  p.stroke([[40, 120], [565, 120]], 20, col);
  for (let i = 0; i < 6; i++) {
    const k = ((i / 6 + u) % 1), x = 540 - k * 480, r = 18 + k * 42;
    p.ell(x, 120 + Math.sin(i * 2.3) * 14, r, r * 0.78, `rgba(245,242,236,${(0.85 * (1 - k)).toFixed(3)})`, 0);
  }
};

/** concentric pulsing radar / radio signal waves on a 500 x 500 canvas; t in 0..1 (use soft: true) */
export const fxRadarWave = (p: Pen, t: number, col = "#4fd1ff") => {
  for (let k = 0; k < 3; k++) {
    const u = (t + k / 3) % 1, a = Math.max(0, 1 - u);
    const g = p.g; g.save(); g.globalAlpha = a;
    const r = 40 + 195 * u;
    p.arc(250, 250, r, r, -55, 55, 14, INK);
    p.arc(250, 250, r, r, -55, 55, 8, col);
    p.arc(250, 250, r, r, 125, 235, 14, INK);
    p.arc(250, 250, r, r, 125, 235, 8, col);
    g.restore();
  }
  p.ell(250, 250, 18, 18, col, 6);
};

/** iconic comic "!" / "?" / "!?" pop-in reaction above a character's head on a 300 x 360 canvas; t in 0..1 */
export const fxExclaim = (p: Pen, t: number, kind: "!" | "?" | "!?" = "!", col = "#ffd84a") => {
  const s = Math.min(1.12, t < 0.25 ? (t / 0.25) * 1.15 : 1 + 0.08 * Math.sin((t - 0.25) * 12));
  const g = p.g; g.save(); g.translate(150, 190); g.scale(s, s); g.translate(-150, -190);
  const drawBang = (cx: number) => {
    p.poly([[cx - 24, 52], [cx + 24, 52], [cx + 14, 224], [cx - 14, 224]], col, 11);
    p.ell(cx, 282, 24, 24, col, 11);
  };
  const drawQuest = (cx: number) => {
    const qpts: P2[] = [[cx - 44, 116], [cx - 42, 64], [cx + 4, 48], [cx + 46, 70], [cx + 44, 126], [cx + 4, 168], [cx, 220]];
    p.stroke(qpts, 46, INK);
    p.stroke(qpts, 26, col);
    p.ell(cx, 282, 24, 24, col, 11);
  };
  if (kind === "!") drawBang(150);
  else if (kind === "?") drawQuest(150);
  else { drawBang(98); drawQuest(196); }
  g.restore();
};

/** convenience alias for fxExclaim(p, t, "!") on a 300 x 360 canvas */
export const fxExclamation = (p: Pen, t: number, col = "#ffd84a") => fxExclaim(p, t, "!", col);
/** convenience alias for fxExclaim(p, t, "?") on a 300 x 360 canvas */
export const fxQuestionMark = (p: Pen, t: number, col = "#8fd6ff") => fxExclaim(p, t, "?", col);

/** v2.1 pulsing comic anger vein pop on a 300 x 300 canvas; t in 0..1 */
export const fxAnger = (p: Pen, t: number, col = "#e53935") => {
  const s = 0.85 + 0.22 * Math.abs(Math.sin(t * Math.PI * 3));
  const g = p.g; g.save(); g.translate(150, 150); g.scale(s, s); g.translate(-150, -150);
  const drawCross = (w: number, c: string) => {
    p.arc(108, 108, 40, 40, 10, 80, w, c);
    p.arc(192, 108, 40, 40, 100, 170, w, c);
    p.arc(108, 192, 40, 40, 280, 350, w, c);
    p.arc(192, 192, 40, 40, 190, 260, w, c);
  };
  drawCross(28, INK);
  drawCross(16, col);
  g.restore();
};

/** v2.1 floating comic hearts rising upward on a 400 x 400 canvas; t in 0..1 */
export const fxHearts = (p: Pen, t: number, seed = 1) => {
  const u = clamp(t, 0, 1);
  const cols = ["#e84a5f", "#ff758f", "#f26b8a"];
  for (let i = 0; i < 6; i++) {
    const x = 90 + rnd(seed, i) * 220 + Math.sin(u * 8 + i * 1.7) * 22;
    const y = 350 - ((u * 320 + i * 55) % 330);
    const sc = 0.75 + 0.4 * (i % 3) * 0.5;
    const s = 2.2 * sc;
    const pts: P2[] = [
      [x, y + 11 * s], [x - 11 * s, y + 1 * s], [x - 12 * s, y - 6 * s],
      [x - 6 * s, y - 11 * s], [x, y - 5 * s], [x + 6 * s, y - 11 * s],
      [x + 12 * s, y - 6 * s], [x + 11 * s, y + 1 * s],
    ];
    p.poly(pts, cols[i % cols.length], 5);
  }
};

/** v3.0 floating cartoon "Zzz" sleep letters drifting gently upward on a 360 x 360 canvas; t in 0..1 */
export const fxZzz = (p: Pen, t: number, col = "#8fd6ff") => {
  const g = p.g;
  const u = ((t % 1) + 1) % 1;
  const drawZ = (cx: number, cy: number, sz: number, alpha: number, tilt: number) => {
    g.save();
    g.globalAlpha = alpha;
    g.translate(cx, cy);
    g.rotate(tilt);
    const pts: P2[] = [
      [-sz * 0.52, -sz * 0.56], [sz * 0.52, -sz * 0.56],
      [-sz * 0.52, sz * 0.56], [sz * 0.52, sz * 0.56],
    ];
    g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.lineWidth = sz * 0.42; g.strokeStyle = INK; g.stroke();
    g.lineWidth = sz * 0.22; g.strokeStyle = col; g.stroke();
    g.restore();
  };
  for (let i = 0; i < 3; i++) {
    const k = (u + i / 3) % 1;
    const x = 96 + k * 155 + Math.sin(k * Math.PI * 2 + i) * 14;
    const y = 305 - k * 235;
    const sz = 28 + k * 44;
    const alpha = Math.sin(Math.min(1, k * 1.1) * Math.PI);
    drawZ(x, y, sz, alpha, -0.14 + Math.sin(k * 6) * 0.08);
  }
};
