// Modern 2D Vector Cartoon Character Renderer (v3.0 — 2-Pass Union Silhouette):
//   - Uses professional 2-pass union rendering (merged ink silhouette -> merged fill -> subtle creases)
//     so shoulders (torso + sleeves) and hips (waist + pant legs / shorts) fuse SEAMLESSLY with ZERO seam cuts!
//   - Full anatomical cartoon proportions: rounded head + ears + neck + shaped garments + tubular limbs
//   - Expressive 5-finger hands (open, fist, chin, relaxed) & direction-aware sneakers/shoes
//   - 10 hairstyles/headwear, 7 top styles, 4 bottom styles, 10 deterministic poses/animation cycles, lip-sync!

import { Pen, mul, shade, mix, type Expr } from "./core";
import type { Viseme } from "./viseme";

type P2 = [number, number];

export const C_INK = "#1b1822";
const C_WHITE = "#ffffff";
const C_MOUTH = "#7a2330";
const C_TONGUE = "#ee7b8b";
const SH_SKIN: [number, number, number] = [0.92, 0.83, 0.79];

export type CartoonHair =
  | "space_buns"
  | "cap_backwards"
  | "spiky_side"
  | "wavy_curly"
  | "wavy_part"
  | "cap_front"
  | "hijab"
  | "ponytail"
  | "bob"
  | "neat"
  | "helmet";

export type CartoonTop =
  | "tee"
  | "open_jacket"
  | "striped_tee"
  | "sweater"
  | "hoodie"
  | "gamis"
  | "plaid";

export type CartoonBottom = "shorts_denim" | "shorts_sport" | "pants" | "skirt";

export type CartoonPose =
  | "idle"
  | "walk"
  | "walk_wave"
  | "sprint"
  | "jump_joy"
  | "shock_talk"
  | "think"
  | "cross_grumpy"
  | "talk"
  | "wave"
  | "sit"
  | "drive"
  | "sleep";

export type CartoonOutfit = {
  skin?: string;
  hairStyle: CartoonHair;
  hairCol?: string;
  capCol?: string;
  capAccent?: string;
  topStyle: CartoonTop;
  topCol: string;
  topAccent?: string;
  shirtCol?: string;
  sleeves?: "short" | "long";
  bottomStyle: CartoonBottom;
  bottomCol: string;
  bottomAccent?: string;
  shoeCol?: string;
  lashes?: boolean;
  blush?: boolean;
  glasses?: "round" | "square";
  brooch?: string;
  build?: "adult" | "kid";
};

export type CartoonOpts = {
  pose?: CartoonPose;
  phase?: number;
  expr?: Expr | "pout" | "determined" | "joy" | "curious" | "happy_open" | "sleep" | "snore";
  facing?: -1 | 1;
  talk?: number;
  viseme?: Viseme;
  blink?: boolean | number;
  look?: number;
  headTilt?: number;
  barefoot?: boolean;
  seed?: number;
};

const rad = (d: number) => (d * Math.PI) / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp2 = (a: P2, b: P2, t: number): P2 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

function quadPts(a: P2, c: P2, b: P2, n = 14): P2[] {
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = 1 - t;
    out.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]);
  }
  return out;
}

function rotPt(pt: P2, a: number, c: P2): P2 {
  const cs = Math.cos(a), sn = Math.sin(a);
  const dx = pt[0] - c[0], dy = pt[1] - c[1];
  return [c[0] + dx * cs - dy * sn, c[1] + dx * sn + dy * cs];
}

function rotPts(pts: P2[], a: number, c: P2): P2[] {
  return pts.map((pt) => rotPt(pt, a, c));
}

/** Exact 2-bone 2D IK solver (keeps thigh & shin lengths 100% constant across every animation frame!). */
function ik2D(hip: P2, ank: P2, l1: number, l2: number, bendDir: number): P2 {
  const dx = ank[0] - hip[0], dy = ank[1] - hip[1];
  const d = Math.max(8, Math.min(l1 + l2 - 0.5, Math.hypot(dx, dy)));
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const a = Math.acos(cosA);
  const base = Math.atan2(dy, dx);
  // bendDir > 0 bends knee forward (+X); bendDir < 0 bends knee forward (-X)
  const ang = base - bendDir * a;
  return [hip[0] + l1 * Math.cos(ang), hip[1] + l1 * Math.sin(ang)];
}

function drawPath(g: CanvasRenderingContext2D, pts: P2[], close = true) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
}

function fillStroke(g: CanvasRenderingContext2D, pts: P2[], fill: string, ol = 5.8, strokeCol = C_INK) {
  drawPath(g, pts, true);
  g.fillStyle = fill;
  g.fill();
  if (ol > 0) {
    g.lineWidth = ol;
    g.strokeStyle = strokeCol;
    g.lineJoin = "round";
    g.lineCap = "round";
    g.stroke();
  }
}

/** Builds a smooth tapered ribbon polygon along quadratic curve a -> mid -> b. */
function tubePoly(a: P2, mid: P2, b: P2, wStart: number, wEnd: number, roundCap = false): { poly: P2[]; left: P2[]; right: P2[]; center: P2[] } {
  const cPts = quadPts(a, mid, b, 14);
  const left: P2[] = [];
  const right: P2[] = [];
  for (let i = 0; i < cPts.length; i++) {
    const t = i / (cPts.length - 1);
    const p0 = cPts[Math.max(0, i - 1)];
    const p1 = cPts[Math.min(cPts.length - 1, i + 1)];
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const hw = lerp(wStart, wEnd, t) * 0.5;
    left.push([cPts[i][0] + nx * hw, cPts[i][1] + ny * hw]);
    right.push([cPts[i][0] - nx * hw, cPts[i][1] - ny * hw]);
  }
  const poly: P2[] = [...left];
  if (roundCap) {
    const last = cPts[cPts.length - 1];
    const prev = cPts[cPts.length - 2];
    const ang = Math.atan2(last[1] - prev[1], last[0] - prev[0]);
    const hw = wEnd * 0.5;
    for (let k = 1; k <= 5; k++) {
      const a0 = ang + Math.PI * 0.5 - (Math.PI * k) / 6;
      poly.push([last[0] + Math.cos(a0) * hw, last[1] + Math.sin(a0) * hw]);
    }
  }
  poly.push(...[...right].reverse());
  return { poly, left, right, center: cPts };
}

/** Draws a standalone shaded skin/limb tube with clean outline. */
function drawTube(
  g: CanvasRenderingContext2D,
  a: P2,
  mid: P2,
  b: P2,
  wStart: number,
  wEnd: number,
  fill: string,
  ol = 5.8,
  shadeSide = 1
) {
  const { poly, left, right } = tubePoly(a, mid, b, wStart, wEnd, true);
  g.save();
  drawPath(g, poly, true);
  g.fillStyle = fill;
  g.fill();
  g.clip();
  g.strokeStyle = shade(fill, 0.89);
  g.lineWidth = Math.max(wStart, wEnd) * 0.34;
  g.lineCap = "round";
  drawPath(g, shadeSide > 0 ? left : right, false);
  g.stroke();
  g.restore();

  g.lineWidth = ol;
  g.strokeStyle = C_INK;
  g.lineJoin = "round";
  g.lineCap = "round";
  drawPath(g, poly, true);
  g.stroke();
}

/** Draws a 2-segment articulated limb (thigh -> knee -> ankle) via 2-Pass Union so knees bend crisply without rubber-hose sag! */
function drawJointedLimb(
  g: CanvasRenderingContext2D,
  a: P2,
  knee: P2,
  b: P2,
  wTop: number,
  wMid: number,
  wBot: number,
  fill: string,
  ol = 5.8
) {
  const seg1 = tubePoly(a, lerp2(a, knee, 0.5), knee, wTop, wMid, true).poly;
  const seg2 = tubePoly(knee, lerp2(knee, b, 0.5), b, wMid, wBot, true).poly;
  drawUnionShapes(g, [seg1, seg2], fill, ol);
}

/**
 * 2-PASS UNION SILHOUETTE HELPER:
 * Strokes ALL shapes with `2 * ol` in ink first, then fills ALL shapes seamlessly on top!
 * Completely eliminates ugly black seam cuts across shoulders, waistbands, and hips.
 */
function drawUnionShapes(
  g: CanvasRenderingContext2D,
  shapes: P2[][],
  fill: string,
  ol = 5.8,
  decorate?: () => void
) {
  // Pass 1: Unified outer ink silhouette (drawn at 2*ol behind fills so outer half = exact ol!)
  g.lineWidth = ol * 2;
  g.strokeStyle = C_INK;
  g.lineJoin = "round";
  g.lineCap = "round";
  for (const pts of shapes) {
    drawPath(g, pts, true);
    g.stroke();
  }
  // Pass 2: Seamless per-shape solid fill (immune to winding-order holes!) + optional clipped decoration
  for (const pts of shapes) {
    g.save();
    drawPath(g, pts, true);
    g.fillStyle = fill;
    g.fill();
    if (decorate) {
      g.clip();
      decorate();
    }
    g.restore();
  }
}

/** Draws a crisp cartoon sneaker (or cozy sock when barefoot=true for bed/sleep scenes!). */
function drawSneaker(
  g: CanvasRenderingContext2D,
  ank: P2,
  pitch: number,
  dir: number,
  col: string,
  ol = 5.4,
  barefoot = false
) {
  const R = (pts: P2[]) => rotPts(pts.map(([x, y]) => [ank[0] + x * dir, ank[1] + y] as P2), pitch * dir, ank);
  if (barefoot) {
    const sock = R([
      [-13, -10], [8, -10], [22, -2], [32, 3], [32, 12], [20, 15], [-13, 14],
    ]);
    fillStroke(g, sock, "#f5f1e8", ol * 0.9);
    const toe = R([[18, -1], [31, 3], [31, 12], [18, 14]]);
    fillStroke(g, toe, mix(col, "#ffffff", 0.55), ol * 0.65);
    return;
  }
  const upper = R([
    [-14, -10], [8, -10], [20, -2], [35, 4], [37, 12], [-15, 12],
  ]);
  fillStroke(g, upper, col, ol);
  const sole = R([
    [-16, 10], [38, 10], [38, 17], [-16, 17],
  ]);
  fillStroke(g, sole, "#f7f6f2", ol * 0.9);
  const toe = R([[24, 2], [35, 5], [36, 10], [23, 10]]);
  fillStroke(g, toe, "#f7f6f2", ol * 0.7);
  g.strokeStyle = "#f7f6f2";
  g.lineWidth = 3.0;
  g.lineCap = "round";
  for (const [x0, y0, x1, y1] of [[11, -5, 16, -2], [16, -1, 21, 2]]) {
    drawPath(g, R([[x0, y0], [x1, y1]]), false);
    g.stroke();
  }
}

type HandKind = "open" | "fist" | "relaxed" | "chin";

/** Draws an expressive 5-finger cartoon hand oriented along forearm direction. */
function drawHand(
  g: CanvasRenderingContext2D,
  elbow: P2,
  wrist: P2,
  skin: string,
  kind: HandKind,
  side: number,
  ol = 4.8
) {
  const ang = Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]);
  const R = (pts: P2[]) => rotPts(pts.map(([x, y]) => [wrist[0] + x, wrist[1] + y * side] as P2), ang, wrist);

  if (kind === "fist") {
    const fist = R([
      [-4, -12], [14, -14], [22, -6], [22, 8], [13, 14], [-3, 12], [-7, 4],
    ]);
    fillStroke(g, fist, skin, ol);
    g.strokeStyle = C_INK; g.lineWidth = 3.0; g.lineCap = "round";
    for (const y of [-4, 3]) { drawPath(g, R([[10, y], [18, y]]), false); g.stroke(); }
    const thumb = R([[2, -10], [14, -8], [15, -1], [3, -2]]);
    fillStroke(g, thumb, skin, ol * 0.8);
    return;
  }
  if (kind === "chin") {
    const palm = R([
      [-5, -10], [8, -11], [24, -14], [27, -8], [14, -3],
      [20, 2], [17, 9], [10, 12], [-4, 10],
    ]);
    fillStroke(g, palm, skin, ol);
    return;
  }
  if (kind === "open") {
    const hand = R([
      [-4, -9], [4, -13], [11, -24], [17, -21], [11, -9],
      [28, -16], [31, -10], [16, -3],
      [34, -4], [34, 3], [17, 3],
      [30, 10], [26, 16], [13, 8],
      [20, 18], [14, 21], [3, 11], [-6, 8],
    ]);
    fillStroke(g, hand, skin, ol * 0.88);
    return;
  }
  const hand = R([
    [-4, -9], [6, -12], [15, -14], [17, -9], [11, -6],
    [25, -7], [26, -1], [15, 0],
    [25, 3], [24, 9], [13, 6],
    [18, 12], [12, 15], [2, 10], [-5, 7],
  ]);
  fillStroke(g, hand, skin, ol * 0.9);
}

/** Draws expressive modern cartoon face (oval eyes, shock eyes, happy crescents, brows, blush, mouth/viseme). */
function drawCartoonFace(
  g: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  dir: number,
  o: CartoonOutfit,
  opts: CartoonOpts
) {
  const expr = opts.expr ?? (opts.pose === "sleep" ? "sleep" : "smile");
  const talk = opts.talk ?? 0;
  const viseme = opts.viseme;
  const blink = opts.blink === true ? 1 : Number(opts.blink) || 0;
  const fx = hx + dir * 10;
  const ey = hy + 2;
  const sep = 30;
  const lookX = (opts.look ?? 0) * 5;

  if (o.blush !== false) {
    g.fillStyle = "rgba(245, 140, 152, 0.44)";
    for (const s of [-1, 1]) {
      g.beginPath(); g.ellipse(fx + s * 46, ey + 24, 15, 9, 0, 0, Math.PI * 2); g.fill();
    }
  }

  for (const s of [-1, 1]) {
    const ex = fx + s * sep;
    if (expr === "sleep" || expr === "snore") {
      // Peaceful downward-curved closed sleeping eyelids (◡ ◡)
      g.strokeStyle = C_INK; g.lineWidth = 5.2; g.lineCap = "round";
      g.beginPath(); g.moveTo(ex - 13, ey - 1); g.quadraticCurveTo(ex, ey + 11, ex + 13, ey - 1); g.stroke();
      if (o.lashes) {
        const ox = ex + s * 13;
        g.lineWidth = 3.6;
        g.beginPath(); g.moveTo(ox, ey + 1); g.lineTo(ox + s * 6, ey + 6); g.stroke();
      }
    } else if (blink > 0.6) {
      g.strokeStyle = C_INK; g.lineWidth = 5; g.lineCap = "round";
      g.beginPath(); g.moveTo(ex - 12, ey); g.quadraticCurveTo(ex, ey + 7, ex + 12, ey); g.stroke();
    } else if (expr === "joy" || expr === "grin" || expr === "laugh" || expr === "relief") {
      g.strokeStyle = C_INK; g.lineWidth = 5.4; g.lineCap = "round";
      g.beginPath(); g.moveTo(ex - 13, ey + 5); g.quadraticCurveTo(ex, ey - 12, ex + 13, ey + 5); g.stroke();
      if (o.lashes) {
        const ox = ex + s * 13;
        g.lineWidth = 3.8;
        g.beginPath(); g.moveTo(ox, ey + 2); g.lineTo(ox + s * 7, ey - 4); g.stroke();
      }
    } else if (expr === "shock" || expr === "nervous") {
      g.fillStyle = C_WHITE; g.strokeStyle = C_INK; g.lineWidth = 4.6;
      g.beginPath(); g.ellipse(ex, ey, 14, 17, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = C_INK;
      g.beginPath(); g.arc(ex + lookX * 0.6, ey + 2, 4.8, 0, Math.PI * 2); g.fill();
    } else if (expr === "pout" || expr === "angry" || expr === "furious" || expr === "stern") {
      g.fillStyle = C_INK;
      g.beginPath(); g.ellipse(ex + lookX * 0.4, ey + 2, 6.5, 7.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = C_WHITE;
      g.beginPath(); g.arc(ex + lookX * 0.4 - 2, ey - 1, 2.2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = C_INK; g.lineWidth = 4.5; g.lineCap = "round";
      g.beginPath(); g.moveTo(ex - 12, ey - 5); g.lineTo(ex + 12, ey - 5); g.stroke();
    } else {
      g.fillStyle = C_INK;
      g.beginPath(); g.ellipse(ex + lookX * 0.5, ey, 6.8, 10.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = C_WHITE;
      g.beginPath(); g.arc(ex + lookX * 0.5 - 2, ey - 4, 2.6, 0, Math.PI * 2); g.fill();
      if (o.lashes) {
        const ox = ex + s * 7;
        g.strokeStyle = C_INK; g.lineWidth = 3.6; g.lineCap = "round";
        g.beginPath(); g.moveTo(ox, ey - 5); g.lineTo(ox + s * 7, ey - 9); g.stroke();
      }
    }
  }

  g.strokeStyle = C_INK; g.lineWidth = 5.2; g.lineCap = "round";
  for (const s of [-1, 1]) {
    const ex = fx + s * sep;
    let yIn = ey - 24, yOut = ey - 26;
    if (expr === "determined" || expr === "angry" || expr === "furious" || expr === "pout") {
      yIn = ey - 16; yOut = ey - 28;
    } else if (expr === "shock" || expr === "curious") {
      yIn = ey - 31; yOut = ey - 26;
      if (expr === "curious" && s === 1) { yIn = ey - 24; yOut = ey - 32; }
    } else if (expr === "sad" || expr === "nervous") {
      yIn = ey - 29; yOut = ey - 20;
    } else if (expr === "joy" || expr === "grin") {
      yIn = ey - 26; yOut = ey - 22;
    }
    const xIn = ex - s * 13, xOut = ex + s * 13;
    g.beginPath(); g.moveTo(xIn, yIn); g.quadraticCurveTo(ex, (yIn + yOut) * 0.5 - 4, xOut, yOut); g.stroke();
  }

  if (o.glasses === "round" || o.glasses === "square") {
    g.strokeStyle = C_INK; g.lineWidth = 4.2; g.fillStyle = "rgba(210, 240, 255, 0.24)";
    for (const s of [-1, 1]) {
      const ex = fx + s * sep;
      g.beginPath();
      if (o.glasses === "round") g.arc(ex, ey, 18, 0, Math.PI * 2);
      else g.roundRect(ex - 18, ey - 14, 36, 28, 6);
      g.fill(); g.stroke();
    }
    g.beginPath(); g.moveTo(fx - sep + 18, ey - 2); g.lineTo(fx + sep - 18, ey - 2); g.stroke();
  }

  const my = ey + 30;
  g.strokeStyle = C_INK; g.lineWidth = 4.8; g.lineCap = "round"; g.lineJoin = "round";

  const drawOpenD = (rx: number, ry: number, teeth = true) => {
    g.save();
    g.beginPath();
    g.moveTo(fx - rx, my - 4);
    g.quadraticCurveTo(fx, my - 7, fx + rx, my - 4);
    g.quadraticCurveTo(fx + rx * 0.92, my + ry, fx, my + ry);
    g.quadraticCurveTo(fx - rx * 0.92, my + ry, fx - rx, my - 4);
    g.closePath();
    g.fillStyle = C_MOUTH; g.fill();
    g.clip();
    if (teeth) { g.fillStyle = C_WHITE; g.fillRect(fx - rx, my - 9, rx * 2, 11); }
    g.fillStyle = C_TONGUE;
    g.beginPath(); g.ellipse(fx, my + ry * 0.85, rx * 0.62, ry * 0.45, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    g.beginPath();
    g.moveTo(fx - rx, my - 4);
    g.quadraticCurveTo(fx, my - 7, fx + rx, my - 4);
    g.quadraticCurveTo(fx + rx * 0.92, my + ry, fx, my + ry);
    g.quadraticCurveTo(fx - rx * 0.92, my + ry, fx - rx, my - 4);
    g.closePath();
    g.stroke();
  };

  if (viseme === "open" || talk > 0.72) drawOpenD(23, 24, true);
  else if (viseme === "round" || expr === "shock") {
    g.fillStyle = C_MOUTH;
    g.beginPath(); g.ellipse(fx, my + 6, 11, 14, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (viseme === "wide" || (talk > 0.35 && talk <= 0.72)) drawOpenD(20, 14, true);
  else if (viseme === "narrow" || (talk > 0.08 && talk <= 0.35)) {
    g.fillStyle = C_MOUTH;
    g.beginPath(); g.ellipse(fx, my + 4, 12, 7, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (expr === "joy" || expr === "laugh" || expr === "grin" || expr === "determined" || expr === "happy_open") {
    drawOpenD(expr === "determined" ? 20 : 25, expr === "determined" ? 19 : 24, true);
  } else if (expr === "pout" || expr === "angry" || expr === "stern") {
    g.beginPath(); g.moveTo(fx - 13, my + 8); g.quadraticCurveTo(fx, my - 3, fx + 13, my + 8); g.stroke();
  } else if (expr === "snore") {
    const snorePulse = Math.sin((opts.phase ?? 0) * Math.PI * 2) * 2.5;
    g.fillStyle = C_MOUTH;
    g.beginPath(); g.ellipse(fx, my + 6, 9 + snorePulse * 0.4, 11 + snorePulse * 0.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (expr === "sleep") {
    g.beginPath(); g.moveTo(fx - 12, my + 2); g.quadraticCurveTo(fx, my + 11, fx + 12, my + 2); g.stroke();
  } else if (expr === "curious" || expr === "neutral") {
    g.beginPath(); g.moveTo(fx - 10, my + 4); g.quadraticCurveTo(fx, my + 1, fx + 10, my + 3); g.stroke();
  } else {
    g.beginPath(); g.moveTo(fx - 16, my - 1); g.quadraticCurveTo(fx, my + 14, fx + 16, my - 1); g.stroke();
  }
}

/** Draws back hair layer. */
function drawHairBack(g: CanvasRenderingContext2D, hx: number, hy: number, rx: number, ry: number, dir: number, o: CartoonOutfit, ol = 5.8) {
  const hcol = o.hairCol ?? "#4b3326";
  const shCol = shade(hcol, 0.8);
  if (o.hairStyle === "space_buns") {
    for (const s of [-1, 1]) {
      const bx = hx + s * (rx * 0.86), by = hy - ry * 0.74;
      g.save();
      g.beginPath(); g.arc(bx, by, 38, 0, Math.PI * 2); g.fillStyle = hcol; g.fill(); g.clip();
      g.beginPath(); g.arc(bx + 10, by + 10, 38, 0, Math.PI * 2); g.fillStyle = shCol; g.fill();
      g.restore();
      g.beginPath(); g.arc(bx, by, 38, 0, Math.PI * 2); g.lineWidth = ol; g.strokeStyle = C_INK; g.stroke();
    }
  } else if (o.hairStyle === "ponytail") {
    const tail: P2[] = [
      [hx - dir * rx * 0.7, hy - 18], [hx - dir * (rx + 46), hy - 8],
      [hx - dir * (rx + 56), hy + 48], [hx - dir * (rx + 18), hy + 68], [hx - dir * (rx * 0.7), hy + 18],
    ];
    fillStroke(g, tail, hcol, ol);
  } else if (o.hairStyle === "bob") {
    g.beginPath(); g.ellipse(hx, hy + 12, rx * 1.18, ry * 1.12, 0, 0, Math.PI * 2);
    g.fillStyle = hcol; g.fill(); g.lineWidth = ol; g.strokeStyle = C_INK; g.stroke();
  } else if (o.hairStyle === "hijab") {
    const col = o.capCol ?? "#f2bcd6";
    g.beginPath(); g.ellipse(hx, hy + 8, rx * 1.28, ry * 1.24, 0, 0, Math.PI * 2);
    g.fillStyle = col; g.fill(); g.lineWidth = ol; g.strokeStyle = C_INK; g.stroke();
    const drape: P2[] = [
      [hx - rx * 1.18, hy + 36], [hx - rx * 1.05, hy + ry + 64],
      [hx, hy + ry + 86], [hx + rx * 1.05, hy + ry + 64], [hx + rx * 1.18, hy + 36],
    ];
    fillStroke(g, drape, col, ol);
  }
}

/** Draws front hair & caps cleanly hugging the top of the head. */
function drawHairFront(g: CanvasRenderingContext2D, hx: number, hy: number, rx: number, ry: number, dir: number, o: CartoonOutfit, ol = 5.8) {
  const hcol = o.hairCol ?? "#4b3326";
  const ccol = o.capCol ?? "#3d6fb8";
  const cacc = o.capAccent ?? "#e87834";

  if (o.hairStyle === "space_buns") {
    const bangs: P2[] = [
      [hx - rx * 1.02, hy - 2], [hx - rx * 0.96, hy - ry * 0.72], [hx - rx * 0.48, hy - ry * 1.04],
      [hx, hy - ry * 1.08], [hx + rx * 0.48, hy - ry * 1.04], [hx + rx * 0.96, hy - ry * 0.72],
      [hx + rx * 1.02, hy - 2], [hx + rx * 0.78, hy - 26], [hx + rx * 0.34, hy - 48],
      [hx, hy - 68], [hx - rx * 0.34, hy - 48], [hx - rx * 0.78, hy - 26],
    ];
    fillStroke(g, bangs, hcol, ol);
    g.strokeStyle = mix(hcol, C_WHITE, 0.38); g.lineWidth = 4; g.lineCap = "round";
    g.beginPath(); g.arc(hx - 24, hy - ry * 0.72, 22, rad(200), rad(260)); g.stroke();
  } else if (o.hairStyle === "cap_backwards") {
    const bSide = -dir;
    const brim: P2[] = [
      [hx + bSide * rx * 0.62, hy - 24], [hx + bSide * (rx + 46), hy - 2],
      [hx + bSide * (rx + 40), hy + 16], [hx + bSide * rx * 0.56, hy - 4],
    ];
    fillStroke(g, brim, "#3d4554", ol);
    for (const s of [-1, 1]) {
      const tuft: P2[] = [
        [hx + s * rx * 0.92, hy - 28], [hx + s * rx * 0.98, hy + 8], [hx + s * rx * 0.76, hy + 6], [hx + s * rx * 0.76, hy - 22],
      ];
      fillStroke(g, tuft, hcol, ol * 0.85);
    }
    const dome: P2[] = [
      [hx - rx * 1.02, hy - 24], [hx - rx * 0.96, hy - ry * 0.82], [hx - rx * 0.46, hy - ry * 1.15],
      [hx + rx * 0.46, hy - ry * 1.15], [hx + rx * 0.96, hy - ry * 0.82], [hx + rx * 1.02, hy - 24],
      [hx + rx * 0.5, hy - 34], [hx - rx * 0.5, hy - 34],
    ];
    fillStroke(g, dome, ccol, ol);
    const stripe: P2[] = [
      [hx + bSide * rx * 0.86, hy - 28], [hx + bSide * rx * 0.72, hy - ry * 0.96],
      [hx + bSide * rx * 0.46, hy - ry * 1.10], [hx + bSide * rx * 0.56, hy - 32],
    ];
    fillStroke(g, stripe, cacc, ol * 0.75);
    g.fillStyle = o.skin ?? "#ffe0c4"; g.strokeStyle = C_INK; g.lineWidth = 4.6;
    g.beginPath(); g.arc(hx + dir * 8, hy - 34, 30, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = cacc; g.fillRect(hx + dir * 8 - 26, hy - 44, 52, 11); g.strokeRect(hx + dir * 8 - 26, hy - 44, 52, 11);
  } else if (o.hairStyle === "spiky_side") {
    const s = dir;
    const pts: P2[] = [
      [hx - s * rx * 0.98, hy + 8], [hx - s * rx * 1.04, hy - 32], [hx - s * rx * 1.12, hy - 68],
      [hx - s * rx * 0.72, hy - ry * 0.92], [hx - s * rx * 0.56, hy - ry * 1.18],
      [hx - s * rx * 0.16, hy - ry * 1.04], [hx + s * rx * 0.44, hy - ry * 1.26],
      [hx + s * rx * 0.96, hy - ry * 1.18], [hx + s * rx * 0.72, hy - ry * 0.74],
      [hx + s * rx * 1.04, hy - ry * 0.78], [hx + s * rx * 0.88, hy - 22],
      [hx + s * rx * 0.62, hy - 42], [hx + s * rx * 0.18, hy - 54],
      [hx - s * rx * 0.24, hy - 44], [hx - s * rx * 0.64, hy - 32], [hx - s * rx * 0.74, hy + 8],
    ];
    fillStroke(g, pts, hcol, ol);
    g.strokeStyle = mix(hcol, C_WHITE, 0.36); g.lineWidth = 4.5; g.lineCap = "round";
    drawPath(g, [[hx - s * 10, hy - ry * 0.88], [hx + s * 42, hy - ry * 1.02]], false); g.stroke();
  } else if (o.hairStyle === "wavy_curly") {
    const lobes: [number, number, number][] = [
      [-74, -44, 30], [-48, -80, 36], [-4, -92, 40], [44, -80, 36], [74, -44, 30], [72, -16, 20], [-72, -16, 20],
    ];
    g.fillStyle = C_INK;
    for (const [dx, dy, r] of lobes) { g.beginPath(); g.arc(hx + dx, hy + dy, r + ol * 0.55, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = hcol;
    for (const [dx, dy, r] of lobes) { g.beginPath(); g.arc(hx + dx, hy + dy, r, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = mix(hcol, C_WHITE, 0.24); g.lineWidth = 3.8; g.lineCap = "round";
    g.beginPath(); g.arc(hx - 24, hy - 78, 18, rad(190), rad(310)); g.stroke();
    g.beginPath(); g.arc(hx + 28, hy - 72, 16, rad(200), rad(320)); g.stroke();
  } else if (o.hairStyle === "wavy_part") {
    const lobes: [number, number, number][] = [
      [-74, -22, 26], [-56, -64, 34], [-14, -84, 38], [32, -78, 36], [68, -50, 32], [76, -14, 24],
    ];
    g.fillStyle = C_INK;
    for (const [dx, dy, r] of lobes) { g.beginPath(); g.arc(hx + dx, hy + dy, r + ol * 0.55, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = hcol;
    for (const [dx, dy, r] of lobes) { g.beginPath(); g.arc(hx + dx, hy + dy, r, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = C_INK; g.lineWidth = 4.2; g.lineCap = "round";
    g.beginPath(); g.moveTo(hx - 48, hy - 44); g.quadraticCurveTo(hx - 6, hy - 66, hx + 42, hy - 46); g.stroke();
  } else if (o.hairStyle === "cap_front") {
    const bangs: P2[] = [
      [hx - rx * 0.96, hy - 22], [hx - rx * 0.88, hy + 8], [hx - rx * 0.72, hy - 14],
      [hx - rx * 0.32, hy - 20], [hx - rx * 0.1, hy - 34], [hx + rx * 0.28, hy - 20],
      [hx + rx * 0.74, hy - 16], [hx + rx * 0.88, hy + 8], [hx + rx * 0.96, hy - 22],
      [hx + rx * 0.8, hy - 54], [hx - rx * 0.8, hy - 54],
    ];
    fillStroke(g, bangs, hcol, ol * 0.9);
    // Smooth rounded baseball cap dome (true smooth ellipse arc, not boxy polygon!)
    g.save();
    g.beginPath();
    g.ellipse(hx, hy - 26, rx * 1.01, ry * 0.86, 0, Math.PI, 0);
    g.quadraticCurveTo(hx, hy - 18, hx - rx * 1.01, hy - 26);
    g.closePath();
    g.fillStyle = ccol; g.fill();
    g.clip();
    g.fillStyle = shade(ccol, 0.88);
    g.fillRect(hx + (-dir > 0 ? 18 : -rx * 1.1), hy - ry * 1.2, rx * 0.9, ry * 1.2);
    g.restore();
    g.beginPath();
    g.ellipse(hx, hy - 26, rx * 1.01, ry * 0.86, 0, Math.PI, 0);
    g.quadraticCurveTo(hx, hy - 18, hx - rx * 1.01, hy - 26);
    g.closePath();
    g.lineWidth = ol; g.strokeStyle = C_INK; g.stroke();
    // Smooth curved visor brim
    const brim: P2[] = [
      [hx - dir * rx * 0.65, hy - 28],
      ...quadPts([hx - dir * rx * 0.65, hy - 28], [hx + dir * rx * 0.45, hy - 36], [hx + dir * (rx + 42), hy - 16], 10),
      ...quadPts([hx + dir * (rx + 42), hy - 16], [hx + dir * rx * 0.65, hy - 4], [hx - dir * rx * 0.52, hy - 16], 10),
    ];
    fillStroke(g, brim, shade(ccol, 0.84), ol);
  } else if (o.hairStyle === "hijab") {
    g.save();
    g.beginPath(); g.ellipse(hx, hy, rx, ry, 0, 0, Math.PI * 2); g.clip();
    g.beginPath(); g.ellipse(hx, hy - ry * 0.92, rx * 0.95, ry * 0.42, 0, 0, Math.PI * 2);
    g.fillStyle = "#3e2f38"; g.fill(); g.lineWidth = 4; g.strokeStyle = C_INK; g.stroke();
    g.restore();
    if (o.brooch) {
      g.beginPath(); g.arc(hx + dir * 24, hy + ry + 34, 10, 0, Math.PI * 2);
      g.fillStyle = o.brooch; g.fill(); g.lineWidth = 4; g.strokeStyle = C_INK; g.stroke();
    }
  } else if (o.hairStyle === "helmet") {
    // Sleek open-face scooter/motorcycle helmet with racing stripe & tinted upper visor (leaves eyes & expression 100% clear!)
    const col = o.capCol ?? "#d94a3c";
    const acc = o.capAccent ?? "#f7f6f2";
    const shellPath = () => {
      g.beginPath();
      g.ellipse(hx, hy - 8, rx * 1.15, ry * 1.12, 0, Math.PI * 0.84, Math.PI * 2.16);
      // Right cheek guard curving cleanly up around temple -> high brow arch -> left temple -> left cheek guard
      g.lineTo(hx + rx * 0.84, hy + 30);
      g.quadraticCurveTo(hx + rx * 0.88, hy - 38, hx, hy - 50);
      g.quadraticCurveTo(hx - rx * 0.88, hy - 38, hx - rx * 0.84, hy + 30);
      g.closePath();
    };
    g.save();
    shellPath();
    g.fillStyle = col; g.fill();
    g.clip();
    // Center racing stripe + subtle shell shadow on far side
    g.fillStyle = shade(col, 0.84);
    g.fillRect(hx + (-dir > 0 ? 22 : -rx * 1.25), hy - ry * 1.3, rx * 1.1, ry * 1.9);
    g.fillStyle = acc;
    g.fillRect(hx + dir * 4 - 13, hy - ry * 1.3, 26, ry * 1.1);
    g.restore();
    shellPath();
    g.lineWidth = ol; g.strokeStyle = C_INK; g.stroke();
    // Flip-up translucent sky-tinted glass visor above the brow
    const visor: P2[] = [
      [hx - rx * 0.72, hy - 56],
      ...quadPts([hx - rx * 0.72, hy - 56], [hx + dir * rx * 0.25, hy - 68], [hx + dir * rx * 1.14, hy - 44], 8),
      [hx + dir * rx * 1.10, hy - 22],
      ...quadPts([hx + dir * rx * 1.10, hy - 22], [hx + dir * rx * 0.22, hy - 42], [hx - rx * 0.64, hy - 34], 8),
    ];
    fillStroke(g, visor, "rgba(170, 228, 255, 0.42)", ol * 0.82);
    // Glossy visor highlight streak & helmet pivot rivet
    g.strokeStyle = "rgba(255,255,255,0.82)"; g.lineWidth = 4.2; g.lineCap = "round";
    drawPath(g, [[hx + dir * 18, hy - 48], [hx + dir * 58, hy - 40]], false); g.stroke();
    g.beginPath(); g.arc(hx - dir * rx * 0.72, hy - 42, 7.5, 0, Math.PI * 2);
    g.fillStyle = "#3a404c"; g.fill(); g.lineWidth = 3.2; g.strokeStyle = C_INK; g.stroke();
  } else {
    const bangs: P2[] = [
      [hx - rx * 1.02, hy - 6], [hx - rx * 0.94, hy - ry * 0.82], [hx - rx * 0.4, hy - ry * 1.08],
      [hx + rx * 0.4, hy - ry * 1.08], [hx + rx * 0.94, hy - ry * 0.82], [hx + rx * 1.02, hy - 6],
      [hx + rx * 0.74, hy - 32], [hx + rx * 0.16, hy - 48], [hx - rx * 0.24, hy - 38], [hx - rx * 0.76, hy - 28],
    ];
    fillStroke(g, bangs, hcol, ol);
  }
}

/**
 * Main v3.0 Modern 2D Vector Cartoon Character renderer (600x1000 design space, soles at y=958).
 * Uses 2-Pass Union Silhouette so shoulders, sleeves, hips, shorts, and pants join seamlessly!
 */
export function drawCartoonBody(p: Pen, o: CartoonOutfit, opts: CartoonOpts = {}) {
  const g = p.g;
  const pose = opts.pose ?? "idle";
  const ph = opts.phase ?? 0;
  const two = Math.PI * 2;
  const dir = opts.facing ?? 1;
  const skin = o.skin ?? "#ffdfc4";
  const shoeCol = o.shoeCol ?? "#3a4558";
  const scale = o.build === "kid" ? 0.88 : 1.0;
  const ol = 5.6;

  g.save();
  if (scale !== 1) {
    g.translate(300, 965);
    g.scale(scale, scale);
    g.translate(-300, -965);
  }

  // ---- Compute 2D Skeletal Rig Coordinates per Pose ----
  const sole = 948;
  let hipY = 632;
  let torsoLean = 0;
  let headTilt = opts.headTilt ?? 0;

  let hipL: P2 = [270, hipY], kneeL: P2 = [268, 792], ankL: P2 = [268, sole], pitchL = 0, dirL: number = dir;
  let hipR: P2 = [330, hipY], kneeR: P2 = [332, 792], ankR: P2 = [332, sole], pitchR = 0, dirR: number = dir;

  let shL: P2 = [248, 464], elL: P2 = [218, 554], wrL: P2 = [212, 642], handL: HandKind = "relaxed";
  let shR: P2 = [352, 464], elR: P2 = [382, 554], wrR: P2 = [388, 642], handR: HandKind = "relaxed";
  let armLFront = false, armRFront = false;

  const L1 = 158, L2 = 158; // Constant thigh & shin lengths for crisp 2-bone IK

  if (pose === "jump_joy") {
    // True playful jump cycle: brief crouch anticipation -> spring up with tucked knees -> land!
    const u = ((ph % 1) + 1) % 1;
    const air = Math.max(0, Math.sin(u * Math.PI));
    const lift = Math.pow(air, 0.85) * 68;
    const crouch = u < 0.14 ? Math.sin((u / 0.14) * Math.PI) * 28 : 0;
    hipY = 632 - lift + crouch;
    torsoLean = -3 * Math.sin(two * u);
    hipL = [272, hipY]; hipR = [328, hipY];
    if (lift > 12) {
      const k = Math.min(1, lift / 56);
      ankL = [268 - 76 * k, sole - lift * 1.45 - 32 * k]; pitchL = rad(28 * k); dirL = -1;
      ankR = [332 + 76 * k, sole - lift * 1.45 - 32 * k]; pitchR = rad(28 * k); dirR = 1;
      kneeL = ik2D(hipL, ankL, L1, L2, -1);
      kneeR = ik2D(hipR, ankR, L1, L2, 1);
    } else {
      ankL = [268, sole]; ankR = [332, sole];
      kneeL = ik2D(hipL, ankL, L1, L2, -1);
      kneeR = ik2D(hipR, ankR, L1, L2, 1);
    }
    const armUp = 0.55 + 0.45 * air;
    shL = [248, hipY - 166]; elL = [lerp(212, 174, armUp), lerp(hipY - 96, hipY - 216, armUp)]; wrL = [lerp(186, 114, armUp), lerp(hipY - 40, hipY - 284, armUp)]; handL = "open";
    shR = [352, hipY - 166]; elR = [lerp(388, 426, armUp), lerp(hipY - 96, hipY - 216, armUp)]; wrR = [lerp(414, 486, armUp), lerp(hipY - 40, hipY - 284, armUp)]; handR = "open";
  } else if (pose === "walk" || pose === "walk_wave") {
    // True 2-bone IK walk cycle: planted foot glides backward on ground, swing foot lifts & steps forward!
    const walkLeg = (u0: number): { ank: P2; pitch: number } => {
      const u = ((u0 % 1) + 1) % 1;
      const stride = 152;
      if (u < 0.5) {
        const s = u / 0.5; // Ground stance: +stride/2 -> -stride/2
        const x = 300 + dir * (stride * 0.5 - stride * s);
        const pitch = s > 0.78 ? rad(((s - 0.78) / 0.22) * 22) : 0;
        return { ank: [x, sole], pitch };
      }
      const s = (u - 0.5) / 0.5; // Swing arc forward
      const x = 300 + dir * (-stride * 0.5 + stride * (s - Math.sin(two * s) / (two * 2.4)));
      const y = sole - Math.sin(Math.PI * s) * 34;
      const pitch = rad(18 * Math.sin(Math.PI * s) * (1 - 1.6 * s));
      return { ank: [x, y], pitch };
    };
    const lLeg = walkLeg(ph);
    const rLeg = walkLeg(ph + 0.5);
    const bob = Math.abs(Math.sin(two * ph)) * 12;
    hipY = 636 - bob;
    torsoLean = (3.5 + Math.cos(two * ph * 2) * 1.2) * dir;
    hipL = [282, hipY]; hipR = [318, hipY];
    ankL = lLeg.ank; pitchL = lLeg.pitch;
    ankR = rLeg.ank; pitchR = rLeg.pitch;
    kneeL = ik2D(hipL, ankL, L1, L2, dir);
    kneeR = ik2D(hipR, ankR, L1, L2, dir);

    const sw = Math.sin(two * ph);
    shL = [248, hipY - 170]; shR = [352, hipY - 170];
    if (pose === "walk_wave") {
      elL = [200 - sw * 18 * dir, hipY - 82]; wrL = [184 - sw * 34 * dir, hipY + 10]; handL = "relaxed";
      const wv = Math.sin(two * ph * 2) * 16;
      elR = [424, hipY - 176]; wrR = [472 + wv, hipY - 278]; handR = "open";
    } else {
      elL = [226 + sw * 28 * dir, hipY - 82]; wrL = [218 + sw * 52 * dir, hipY + 8 - Math.max(0, sw) * 18]; handL = "relaxed";
      elR = [374 - sw * 28 * dir, hipY - 82]; wrR = [382 - sw * 52 * dir, hipY + 8 - Math.max(0, -sw) * 18]; handR = "relaxed";
    }
  } else if (pose === "sprint") {
    // True full-body 2-bone IK animated RUN CYCLE (both legs & arms alternate cleanly 180 deg with flight bounce!)
    const runLeg = (u0: number): { ank: P2; pitch: number } => {
      const u = ((u0 % 1) + 1) % 1;
      const S = 232; // wide athletic running stride
      if (u < 0.36) {
        // Stance & powerful push-off on ground
        const s = u / 0.36;
        const x = 300 + dir * (S * 0.44 - S * 0.94 * s);
        const y = sole - (s > 0.72 ? Math.pow((s - 0.72) / 0.28, 1.5) * 18 : 0);
        const pitch = s < 0.2 ? rad(-14 * (1 - s / 0.2)) : s > 0.65 ? rad(((s - 0.65) / 0.35) * 38) : 0;
        return { ank: [x, y], pitch };
      }
      // Airborne recovery: heel kicks up behind -> high knee drive forward -> foot reaches for landing
      const s = (u - 0.36) / 0.64;
      const x = 300 + dir * (-S * 0.50 + S * 0.94 * (0.5 - 0.5 * Math.cos(Math.PI * s)));
      // Double-peaked arc: high kick behind (s~0.25) & tucked knee sweep (s~0.65)
      const kickArc = Math.sin(Math.PI * s) * 98 + Math.sin(Math.PI * Math.min(1, s * 1.45)) * 28;
      const y = sole - kickArc;
      const pitch = rad(52 * (1 - s) - 22 * s);
      return { ank: [x, y], pitch };
    };
    const lLeg = runLeg(ph);
    const rLeg = runLeg(ph + 0.5);
    // Double-frequency vertical flight bounce (highest mid-flight, lowest at foot contact!)
    const flight = Math.abs(Math.sin(two * (ph - 0.18)));
    hipY = 654 - flight * 34;
    torsoLean = (13 + Math.sin(two * ph * 2) * 2.5) * dir;
    hipL = [284, hipY]; hipR = [316, hipY];
    ankL = lLeg.ank; pitchL = lLeg.pitch; dirL = dir;
    ankR = rLeg.ank; pitchR = rLeg.pitch; dirR = dir;
    kneeL = ik2D(hipL, ankL, L1, L2, dir);
    kneeR = ik2D(hipR, ankR, L1, L2, dir);

    // Opposite-phase athletic pumping arms (near arm always in front, far arm always behind -> zero layer-popping!)
    const armPump = (sh: P2, swing: number): { el: P2; wr: P2 } => {
      // swing in [-1 (back) .. +1 (front)]
      const upperAng = rad(swing * 48 - 6) * dir;
      const aL = 74, fL = 66;
      const el: P2 = [sh[0] + Math.sin(upperAng) * aL, sh[1] + Math.cos(upperAng) * aL];
      const foreAng = upperAng + rad(68 + Math.max(0, swing) * 22) * dir;
      const wr: P2 = [el[0] + Math.sin(foreAng) * fL, el[1] + Math.cos(foreAng) * fL];
      return { el, wr };
    };
    const sw = Math.cos(two * ph); // alternates smoothly opposite to legs
    shL = [258, hipY - 162];
    shR = [342, hipY - 160];
    const pL = armPump(shL, -sw);
    const pR = armPump(shR, sw);
    elL = pL.el; wrL = pL.wr; handL = "fist";
    elR = pR.el; wrR = pR.wr; handR = "fist";
    // Consistent 3/4 depth: near arm stays cleanly in front of torso, far arm behind torso!
    armRFront = dir > 0;
    armLFront = dir < 0;
  } else if (pose === "shock_talk") {
    hipY = 646;
    torsoLean = -6 * dir;
    // Surprised recoil knees bent visibly to the side!
    hipL = [274, hipY]; kneeL = [248, 792]; ankL = [264, sole];
    hipR = [326, hipY]; kneeR = [304, 792]; ankR = [334, sole];
    shL = [248, hipY - 166]; shR = [352, hipY - 166];
    elL = [188, hipY - 96]; wrL = [142, hipY - 140]; handL = "open"; armLFront = true;
    elR = [408, hipY - 102]; wrR = [346, hipY - 114]; handR = "open"; armRFront = true;
  } else if (pose === "think") {
    hipY = 632;
    torsoLean = -2;
    headTilt = (opts.headTilt ?? 0) + 5;
    hipL = [272, hipY]; kneeL = [270, 792]; ankL = [270, sole];
    hipR = [328, hipY]; kneeR = [330, 792]; ankR = [330, sole];
    shL = [248, hipY - 170]; shR = [352, hipY - 170];
    elR = [388, hipY - 82]; wrR = [274, hipY - 76]; handR = "relaxed"; armRFront = true;
    elL = [194, hipY - 84]; wrL = [272, hipY - 182]; handL = "chin"; armLFront = true;
  } else if (pose === "cross_grumpy") {
    hipY = 634;
    torsoLean = 0;
    hipL = [272, hipY]; kneeL = [270, 792]; ankL = [270, sole];
    hipR = [328, hipY]; kneeR = [330, 792]; ankR = [330, sole];
    shL = [248, hipY - 170]; shR = [352, hipY - 170];
    elL = [210, hipY - 96]; wrL = [342, hipY - 112]; handL = "fist"; armLFront = true;
    elR = [390, hipY - 96]; wrR = [258, hipY - 98]; handR = "fist"; armRFront = true;
  } else if (pose === "talk") {
    const g1 = Math.sin(two * ph * 2);
    hipY = 632;
    shL = [248, hipY - 170]; shR = [352, hipY - 170];
    elL = [206, hipY - 92]; wrL = [168, hipY - 120 + g1 * 18]; handL = "open"; armLFront = true;
    elR = [394, hipY - 92]; wrR = [432, hipY - 114 - g1 * 18]; handR = "open"; armRFront = true;
  } else if (pose === "wave") {
    const wv = Math.sin(two * ph * 2) * 16;
    hipY = 632;
    shL = [248, hipY - 170]; shR = [352, hipY - 170];
    elL = [218, hipY - 82]; wrL = [212, hipY + 6]; handL = "relaxed";
    elR = [416, hipY - 180]; wrR = [464 + wv, hipY - 270]; handR = "open";
  } else if (pose === "sit") {
    // Natural seated pose on bench/chair: pelvis lowered, thighs angled forward, knees bent ~90 deg, feet planted on ground!
    const talking = (opts.talk ?? 0) > 0.08;
    const talkWave = talking ? Math.sin(two * ph * 2) * 14 : 0;
    hipY = 742;
    torsoLean = -2 * dir;
    hipL = [278, hipY]; hipR = [318, hipY];
    // Stagger knees cleanly in 3/4 view so both thighs & shins read distinctly!
    kneeL = [278 + dir * (dir > 0 ? 94 : 102), hipY + (dir > 0 ? 32 : 24)];
    ankL = [278 + dir * (dir > 0 ? 104 : 114), sole - 4];
    kneeR = [318 + dir * (dir > 0 ? 102 : 94), hipY + (dir > 0 ? 24 : 32)];
    ankR = [318 + dir * (dir > 0 ? 114 : 104), sole - 4];
    pitchL = 0; pitchR = 0;
    shL = [254, hipY - 168]; shR = [346, hipY - 168];
    if (dir > 0) {
      // Near arm (L) rests casually on lap; far arm (R) rests near front knee or gestures gently if talking
      elL = [238, hipY - 76]; wrL = [316, hipY - 12]; handL = "relaxed"; armLFront = true;
      elR = [386, hipY - 80]; wrR = talking ? [424, hipY - 102 + talkWave] : [376, hipY - 14];
      handR = talking ? "open" : "relaxed"; armRFront = false;
    } else {
      // Mirror: near arm (R) rests on lap; far arm (L) rests near front knee or gestures if talking
      elR = [362, hipY - 76]; wrR = [284, hipY - 12]; handR = "relaxed"; armRFront = true;
      elL = [214, hipY - 80]; wrL = talking ? [176, hipY - 102 + talkWave] : [224, hipY - 14];
      handL = talking ? "open" : "relaxed"; armLFront = false;
    }
  } else if (pose === "drive") {
    // Driving / riding pose (scooter, motorcycle, or car): alert forward lean, near arm across chest + far arm forward gripping handlebars/steering wheel!
    const vib = Math.sin(two * ph * 6) * 3.0;
    const steerBob = Math.sin(two * ph * 2) * 5;
    hipY = 724 + vib;
    torsoLean = 9 * dir;
    hipL = [282, hipY]; hipR = [314, hipY];
    kneeL = [282 + dir * (dir > 0 ? 106 : 116), hipY + (dir > 0 ? 28 : 20)];
    ankL = [282 + dir * (dir > 0 ? 128 : 140), sole - 36];
    kneeR = [314 + dir * (dir > 0 ? 116 : 106), hipY + (dir > 0 ? 20 : 28)];
    ankR = [314 + dir * (dir > 0 ? 140 : 128), sole - 36];
    pitchL = rad(-14); pitchR = rad(-14);
    shL = [258, hipY - 166]; shR = [342, hipY - 166];
    if (dir > 0) {
      // Near arm (L, back-side shoulder) reaches smoothly down-forward to near grip; far arm (R) reaches ahead to far grip!
      elL = [318, hipY - 78]; wrL = [416, hipY - 108 + steerBob]; handL = "fist"; armLFront = true;
      elR = [398, hipY - 92]; wrR = [462, hipY - 120 - steerBob]; handR = "fist"; armRFront = false;
    } else {
      // Mirror facing left (-1): near arm (R) in front, far arm (L) behind!
      elR = [282, hipY - 78]; wrR = [184, hipY - 108 + steerBob]; handR = "fist"; armRFront = true;
      elL = [202, hipY - 92]; wrL = [138, hipY - 120 - steerBob]; handL = "fist"; armLFront = false;
    }
  } else if (pose === "sleep") {
    // Cozy lying-down sleep pose (auto-rotated horizontal at 1:1 full scale by cartoonPerson() in stage.ts!):
    //   - Mattress/pillow side is -dir (bottom after +-90 deg roll); belly/knees face +dir (UP toward ceiling!)
    const breath = Math.sin(two * ph) * 4.5;
    hipY = 636;
    torsoLean = -3 * dir;
    headTilt = (opts.headTilt ?? 0) + 10 * dir;
    hipL = [278, hipY]; hipR = [322, hipY];
    // Staggered cozy bent knees pointing gently up (+dir) while lying down!
    if (dir > 0) {
      ankL = [282, sole - 10]; // bottom leg softly extended on mattress
      ankR = [308, sole - 34]; // top leg gently bent in a relaxed sleep curve
    } else {
      ankR = [318, sole - 10];
      ankL = [292, sole - 34];
    }
    kneeL = ik2D(hipL, ankL, L1, L2, dir);
    kneeR = ik2D(hipR, ankR, L1, L2, dir);
    pitchL = rad(16); pitchR = rad(20);
    shL = [252, hipY - 166]; shR = [348, hipY - 166];
    if (dir > 0) {
      // Bottom/pillow-side arm (L) tucked softly under cheek/pillow; top arm (R) draped gently over belly!
      elL = [198, hipY - 208]; wrL = [234, hipY - 250]; handL = "relaxed"; armLFront = false;
      elR = [374, hipY - 94 + breath]; wrR = [308, hipY - 46 + breath]; handR = "relaxed"; armRFront = true;
    } else {
      // Mirror: bottom/pillow-side arm (R) tucked under cheek/pillow; top arm (L) draped gently over belly!
      elR = [402, hipY - 208]; wrR = [366, hipY - 250]; handR = "relaxed"; armRFront = false;
      elL = [226, hipY - 94 + breath]; wrL = [292, hipY - 46 + breath]; handL = "relaxed"; armLFront = true;
    }
  }

  // ---- 1. Draw Lower Body (Seamless 2-Pass Union Pants / Shorts + Skin Legs + Sneakers!) ----
  const isPants = o.bottomStyle === "pants";
  const isShorts = o.bottomStyle === "shorts_denim" || o.bottomStyle === "shorts_sport";
  const cxHip = (hipL[0] + hipR[0]) * 0.5;
  const hy = (hipL[1] + hipR[1]) * 0.5;

  if (isPants) {
    // 2-Pass UNION of Waistband + Crisp 2-Segment Articulated Pant Legs = ZERO hip/knee seam lines!
    const waistPoly: P2[] = [
      [hipL[0] - 20, hy - 14], [hipR[0] + 20, hy - 14],
      [hipR[0] + 20, hy + 28], [cxHip, hy + 34], [hipL[0] - 20, hy + 28],
    ];
    const l1 = tubePoly(hipL, lerp2(hipL, kneeL, 0.5), kneeL, 42, 36, true).poly;
    const l2 = tubePoly(kneeL, lerp2(kneeL, ankL, 0.5), ankL, 36, 30, false).poly;
    const r1 = tubePoly(hipR, lerp2(hipR, kneeR, 0.5), kneeR, 42, 36, true).poly;
    const r2 = tubePoly(kneeR, lerp2(kneeR, ankR, 0.5), ankR, 36, 30, false).poly;
    drawUnionShapes(g, [waistPoly, l1, l2, r1, r2], o.bottomCol, ol, () => {
      g.fillStyle = shade(o.bottomCol, 0.86);
      g.fillRect(dir > 0 ? 120 : cxHip + 22, hy - 20, 160, sole - hy + 40);
    });
    g.strokeStyle = C_INK; g.lineWidth = ol * 0.78; g.lineCap = "round";
    drawPath(g, [[cxHip, hy + 32], [cxHip, hy + 16]], false); g.stroke();
    drawSneaker(g, ankL, pitchL, dirL, shoeCol, ol * 0.92, !!opts.barefoot);
    drawSneaker(g, ankR, pitchR, dirR, shoeCol, ol * 0.92, !!opts.barefoot);
  } else {
    // Crisp 2-segment articulated skin legs (far leg first, near leg second) + sneakers + shorts attached cleanly to hips!
    const farFirst: Array<[P2, P2, P2, number, number]> =
      dir > 0
        ? [[hipL, kneeL, ankL, pitchL, dirL], [hipR, kneeR, ankR, pitchR, dirR]]
        : [[hipR, kneeR, ankR, pitchR, dirR], [hipL, kneeL, ankL, pitchL, dirL]];
    for (const [h, k, a, pt, d] of farFirst) {
      drawJointedLimb(g, h, k, a, 28, 24, 20, skin, ol);
      drawSneaker(g, a, pt, d, shoeCol, ol * 0.92, !!opts.barefoot);
    }
    // Shorts stay locked to hip/thigh coordinates BEFORE torsoLean so shorts NEVER detach from thighs while sprinting or sitting!
    if (isShorts) {
      const seatFrac = pose === "sit" || pose === "drive" ? 0.58 : 0.48;
      const waistPoly: P2[] = [
        [hipL[0] - 20, hy - 14], [hipR[0] + 20, hy - 14],
        [hipR[0] + 22, hy + 30], [cxHip, hy + 36], [hipL[0] - 22, hy + 30],
      ];
      const midL = lerp2(hipL, kneeL, seatFrac);
      const midR = lerp2(hipR, kneeR, seatFrac);
      const thighL = tubePoly(hipL, lerp2(hipL, midL, 0.5), midL, 48, 42, true).poly;
      const thighR = tubePoly(hipR, lerp2(hipR, midR, 0.5), midR, 48, 42, true).poly;
      drawUnionShapes(g, [waistPoly, thighL, thighR], o.bottomCol, ol, () => {
        if (o.bottomStyle === "shorts_sport") {
          g.strokeStyle = o.bottomAccent ?? "#f6f5f0";
          g.lineWidth = 5.2;
          drawPath(g, [hipL, midL], false); g.stroke();
          drawPath(g, [hipR, midR], false); g.stroke();
        } else {
          g.strokeStyle = shade(o.bottomCol, 0.72);
          g.lineWidth = 3.2;
          drawPath(g, [[cxHip, hy - 4], [cxHip, hy + 22]], false); g.stroke();
        }
      });
      g.strokeStyle = C_INK; g.lineWidth = ol * 0.75; g.lineCap = "round";
      drawPath(g, [[cxHip, hy + 36], [cxHip, hy + 20]], false); g.stroke();
    }
  }

  // ---- 2. Upper Body Transform (lean around pelvis) ----
  const pivot: P2 = [300, hipY];
  g.save();
  if (torsoLean) {
    g.translate(pivot[0], pivot[1]);
    g.rotate(rad(torsoLean));
    g.translate(-pivot[0], -pivot[1]);
  }

  if (o.bottomStyle === "skirt") {
    // Skirt drapes gracefully forward over lap & knees when seated/driving (symmetric for facing +1 and -1)!
    let skirt: P2[];
    if (pose === "sit" || pose === "drive") {
      if (dir > 0) {
        skirt = [
          [hipL[0] - 18, hy - 14],
          [hipR[0] + 18, hy - 14],
          [kneeR[0] + 24, kneeR[1] - 4],
          [kneeR[0] + 32, kneeR[1] + 94],
          [kneeL[0] + 6, kneeL[1] + 96],
          [hipL[0] - 24, hy + 84],
        ];
      } else {
        skirt = [
          [hipR[0] + 18, hy - 14],
          [hipL[0] - 18, hy - 14],
          [kneeL[0] - 24, kneeL[1] - 4],
          [kneeL[0] - 32, kneeL[1] + 94],
          [kneeR[0] - 6, kneeR[1] + 96],
          [hipR[0] + 24, hy + 84],
        ];
      }
    } else {
      skirt = [
        [hipL[0] - 16, hy - 12], [hipR[0] + 16, hy - 12],
        [hipR[0] + 58, hy + 195], [cxHip, hy + 206], [hipL[0] - 58, hy + 195],
      ];
    }
    fillStroke(g, skirt, o.bottomCol, ol);
  }

  // ---- 3. Arms + Torso with Seamless 2-Pass Union Shoulders! ----
  const isLongSleeve = o.sleeves === "long" || o.topStyle === "sweater" || o.topStyle === "hoodie" || o.topStyle === "gamis";
  const cxT = (shL[0] + shR[0]) * 0.5;
  const topY = (shL[1] + shR[1]) * 0.5 - 12;
  const botY = (hipL[1] + hipR[1]) * 0.5 + 16;
  const padTop = 14, padBot = o.topStyle === "hoodie" || o.topStyle === "sweater" ? 18 : 14;

  // Smoothly curved torso contour (soft curved bottom hem that covers waistband cleanly!)
  const torsoPoly: P2[] = [
    [shL[0] - padTop, shL[1] - 6],
    [cxT, topY],
    [shR[0] + padTop, shR[1] - 6],
    [hipR[0] + padBot, botY - 4],
    ...quadPts([hipR[0] + padBot, botY - 4], [cxT, botY + 12], [hipL[0] - padBot, botY - 4], 8),
  ];

  // Build sleeve polygons that overlap cleanly inside the torso shoulder so 2-Pass Union fuses them 100%!
  // For foreground long-sleeved arms (think / cross), merge the UPPER arm (shoulder -> elbow) into the torso union
  // so outer shoulder outlines stay 100% continuous, then draw only the bent forearm on top!
  const upperSleevePoly = (sh: P2, el: P2, side: number): P2[] => {
    const anchor: P2 = [sh[0] - side * 12, sh[1] + 2];
    return tubePoly(anchor, lerp2(anchor, el, 0.5), el, 36, 30, true).poly;
  };
  const sleevePolyFor = (sh: P2, el: P2, wr: P2, side: number, isFront: boolean): P2[] => {
    const anchor: P2 = [sh[0] - side * 12, sh[1] + 2];
    if (isLongSleeve) {
      return isFront ? upperSleevePoly(sh, el, side) : tubePoly(anchor, el, wr, 36, 25, false).poly;
    }
    const end = lerp2(sh, el, 0.64);
    return tubePoly(anchor, lerp2(anchor, end, 0.5), end, 40, 35, false).poly;
  };

  // Draw ALL back exposed skin arms BEFORE the unified garment so short sleeves cover their upper halves cleanly!
  if (!isLongSleeve) {
    if (!armLFront) {
      drawJointedLimb(g, shL, elL, wrL, 24, 21, 18, skin, ol * 0.92);
      drawHand(g, elL, wrL, skin, handL, -1, ol * 0.88);
    }
    if (!armRFront) {
      drawJointedLimb(g, shR, elR, wrR, 24, 21, 18, skin, ol * 0.92);
      drawHand(g, elR, wrR, skin, handR, 1, ol * 0.88);
    }
  }

  // Merge torso + BOTH upper sleeves into ONE continuous 2-Pass Union silhouette!
  const mergeShapes: P2[][] = [torsoPoly];
  if (o.topStyle !== "open_jacket") {
    mergeShapes.push(sleevePolyFor(shL, elL, wrL, -1, armLFront));
    mergeShapes.push(sleevePolyFor(shR, elR, wrR, 1, armRFront));
  }

  const baseFill = o.topStyle === "open_jacket" ? (o.shirtCol ?? "#f7f6f2") : o.topCol;

  if (o.topStyle === "open_jacket") {
    fillStroke(g, torsoPoly, baseFill, ol);
    const gap = 24, fx = cxT + dir * 8;
    const panelL: P2[] = [
      [shL[0] - padTop, shL[1] - 6], [fx - gap, topY + 2], [fx - gap * 0.88, botY + 8], [hipL[0] - padBot, botY - 2],
    ];
    const panelR: P2[] = [
      [fx + gap, topY + 2], [shR[0] + padTop, shR[1] - 6], [hipR[0] + padBot, botY - 2], [fx + gap * 0.88, botY + 8],
    ];
    drawUnionShapes(g, [panelL, sleevePolyFor(shL, elL, wrL, -1, armLFront)], o.topCol, ol);
    drawUnionShapes(g, [panelR, sleevePolyFor(shR, elR, wrR, 1, armRFront)], o.topCol, ol);
  } else {
    drawUnionShapes(g, mergeShapes, baseFill, ol, () => {
      const shSide = -dir;
      g.fillStyle = shade(baseFill, 0.87);
      g.fillRect(shSide < 0 ? cxT - 180 : cxT + 34, topY - 40, 145, botY - topY + 120);

      if (o.topStyle === "striped_tee") {
        g.fillStyle = o.topAccent ?? "#ffffff";
        for (let y = topY + 18; y < botY + 16; y += 32) {
          g.fillRect(cxT - 200, y, 400, 15);
        }
      } else if (o.topStyle === "plaid") {
        g.strokeStyle = o.topAccent ?? shade(o.topCol, 0.58);
        g.lineWidth = 8;
        for (let x = cxT - 120; x <= cxT + 120; x += 28) { drawPath(g, [[x, topY - 20], [x, botY + 20]], false); g.stroke(); }
        for (let y = topY + 18; y <= botY + 10; y += 28) { drawPath(g, [[cxT - 180, y], [cxT + 180, y]], false); g.stroke(); }
      } else if (o.topStyle === "hoodie") {
        const fx = cxT + dir * 6;
        g.strokeStyle = C_INK; g.lineWidth = 4.0;
        drawPath(g, [[fx, topY + 10], [fx, botY + 14]], false); g.stroke();
        fillStroke(g, [[fx - 52, botY - 48], [fx - 8, botY - 48], [fx - 8, botY - 12], [fx - 56, botY - 12]], shade(o.topCol, 0.92), 3.8);
        fillStroke(g, [[fx + 8, botY - 48], [fx + 52, botY - 48], [fx + 56, botY - 12], [fx + 8, botY - 12]], shade(o.topCol, 0.92), 3.8);
        g.strokeStyle = "#f4f2ec"; g.lineWidth = 4.0; g.lineCap = "round";
        for (const s of [-1, 1]) { drawPath(g, [[fx + s * 14, topY + 16], [fx + s * 16, topY + 62]], false); g.stroke(); }
        g.fillStyle = shade(o.topCol, 0.88);
        g.fillRect(cxT - 120, botY - 12, 240, 28);
        g.strokeStyle = C_INK; g.lineWidth = 3.6;
        drawPath(g, [[cxT - 120, botY - 12], [cxT + 120, botY - 12]], false); g.stroke();
      } else if (o.topStyle === "sweater") {
        g.fillStyle = shade(o.topCol, 0.9);
        g.fillRect(cxT - 120, botY - 12, 240, 28);
        g.strokeStyle = C_INK; g.lineWidth = 3.6;
        drawPath(g, [[cxT - 120, botY - 12], [cxT + 120, botY - 12]], false); g.stroke();
      }
    });
  }

  // Clean crew neckline arc (no floating armpit ticks!)
  g.strokeStyle = C_INK; g.lineWidth = 4.4;
  g.beginPath(); g.arc(cxT, topY + 6, 26, rad(15), rad(165)); g.stroke();

  // Hands for back long-sleeved arms
  if (isLongSleeve) {
    if (!armLFront) drawHand(g, elL, wrL, skin, handL, -1, ol * 0.88);
    if (!armRFront) drawHand(g, elR, wrR, skin, handR, 1, ol * 0.88);
  }

  // Front forearms (emerge cleanly from already-merged upper sleeves — ZERO broken shoulder outlines!)
  const tucked = pose === "cross_grumpy";
  const drawFrontForearm = (sh: P2, el: P2, wr: P2, hk: HandKind, side: number) => {
    if (isLongSleeve) {
      // Forearm bends smoothly from the merged upper-arm elbow across the chest!
      drawTube(g, el, lerp2(el, wr, 0.5), wr, 30, 24, o.topCol, ol, side);
      // Soft elbow fill dot (strictly inside elbow radius, never breaks outer outline)
      g.fillStyle = o.topCol;
      g.beginPath(); g.arc(el[0], el[1], 11, 0, Math.PI * 2); g.fill();
      if (!tucked) drawHand(g, el, wr, skin, hk, side, ol * 0.88);
    } else {
      // Skin forearm starts cleanly at short sleeve cuff + crisp sleeve cuff rim line drawn over seam!
      const sleeveEnd = lerp2(sh, el, 0.64);
      drawJointedLimb(g, sleeveEnd, el, wr, 22, 20, 18, skin, ol * 0.92);
      // Re-draw clean short-sleeve cuff edge on top so arm emerges INSIDE the sleeve!
      const dx = el[0] - sh[0], dy = el[1] - sh[1], l = Math.hypot(dx, dy) || 1;
      const nx = (-dy / l) * 18, ny = (dx / l) * 18;
      const cuffBack = lerp2(sh, el, 0.54);
      const cuffPoly: P2[] = [
        [cuffBack[0] + nx, cuffBack[1] + ny], [sleeveEnd[0] + nx, sleeveEnd[1] + ny],
        [sleeveEnd[0] - nx, sleeveEnd[1] - ny], [cuffBack[0] - nx, cuffBack[1] - ny],
      ];
      g.fillStyle = o.topCol;
      drawPath(g, cuffPoly, true); g.fill();
      g.strokeStyle = C_INK; g.lineWidth = ol; g.lineCap = "round";
      drawPath(g, [[sleeveEnd[0] + nx, sleeveEnd[1] + ny], [sleeveEnd[0] - nx, sleeveEnd[1] - ny]], false); g.stroke();
      drawHand(g, el, wr, skin, hk, side, ol * 0.88);
    }
  };
  if (armRFront && pose === "think") {
    drawFrontForearm(shR, elR, wrR, handR, 1);
    drawFrontForearm(shL, elL, wrL, handL, -1);
  } else {
    if (armLFront) drawFrontForearm(shL, elL, wrL, handL, -1);
    if (armRFront) drawFrontForearm(shR, elR, wrR, handR, 1);
  }

  // ---- 4. Neck & Head ----
  const neckX = cxT;
  const neckY = topY;
  fillStroke(g, [[neckX - 15, neckY - 30], [neckX + 15, neckY - 30], [neckX + 17, neckY + 8], [neckX - 17, neckY + 8]], skin, ol * 0.85);
  g.fillStyle = mul(skin, SH_SKIN);
  g.fillRect(neckX - 12, neckY - 26, 24, 14);

  const hx = neckX + dir * 4;
  const headY = neckY - 102;
  const rx = 92, ry = 88;
  g.save();
  if (headTilt) {
    g.translate(neckX, neckY - 18);
    g.rotate(rad(headTilt));
    g.translate(-neckX, -(neckY - 18));
  }

  drawHairBack(g, hx, headY, rx, ry, dir, o, ol);

  if (o.hairStyle !== "hijab") {
    for (const s of [-1, 1]) {
      g.beginPath(); g.ellipse(hx + s * (rx - 2), headY + 10, 14, 18, 0, 0, Math.PI * 2);
      g.fillStyle = skin; g.fill(); g.lineWidth = ol * 0.9; g.strokeStyle = C_INK; g.stroke();
      g.beginPath(); g.arc(hx + s * (rx - 1), headY + 10, 6, s > 0 ? rad(-50) : rad(130), s > 0 ? rad(60) : rad(240));
      g.lineWidth = 3.2; g.stroke();
    }
  }

  g.save();
  g.beginPath(); g.ellipse(hx, headY, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = skin; g.fill(); g.clip();
  g.fillStyle = mul(skin, SH_SKIN);
  g.beginPath(); g.arc(hx + dir * 24, headY + 26, rx * 1.1, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(hx - dir * 10, headY - 12, rx * 0.95, ry * 0.94, 0, 0, Math.PI * 2);
  g.fillStyle = skin; g.fill();
  g.restore();

  g.beginPath(); g.ellipse(hx, headY, rx, ry, 0, 0, Math.PI * 2);
  g.lineWidth = ol; g.strokeStyle = C_INK; g.stroke();

  drawCartoonFace(g, hx, headY, dir, o, opts);
  drawHairFront(g, hx, headY, rx, ry, dir, o, ol);

  g.restore();
  g.restore();
  g.restore();
}
