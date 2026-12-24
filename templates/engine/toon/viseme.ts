// Phoneme-to-Viseme Lip-Sync Engine (v3.0) + Shared 2D Face Renderer for GLB 3D Characters & 2D Cards!
// Reads voice/dialogue_timeline.json + voice/words.json to drive natural mouth shapes (M/B/P, O/U, E/I, A).

export type Viseme = "closed" | "narrow" | "wide" | "round" | "open";
export type DialogueEntry = { speaker: string; startSec: number; endSec: number; text?: string; voiceName?: string };
export type WordTiming = { word?: string; w?: string; start: number; end: number };

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Maps an Indonesian / English character in a word to a mouth viseme shape. */
function charToViseme(ch: string): Viseme {
  const c = ch.toLowerCase();
  if (c === "m" || c === "b" || c === "p") return "closed";
  if (c === "o" || c === "u" || c === "w") return "round";
  if (c === "e" || c === "i" || c === "y") return "wide";
  if (c === "a") return "open";
  if (c === "f" || c === "v" || c === "s" || c === "z" || c === "c") return "narrow";
  return "narrow";
}

/** Returns UPPERCASE active speaker at time `t` seconds (with 2-frame lead anticipation). */
export function speakerAt(t: number, timeline: DialogueEntry[], leadSec = 2 / 30): string | null {
  for (const e of timeline) {
    if (t >= e.startSec - leadSec && t <= e.endSec) return e.speaker.trim().toUpperCase();
  }
  return null;
}

/**
 * Deterministic phoneme viseme for a speaking character at time `t` seconds.
 * Uses exact character positions inside `words.json` when available, falling back to an organic syllable cadence.
 */
export function visemeAt(
  t: number,
  speaker: string,
  timeline: DialogueEntry[],
  words?: WordTiming[]
): Viseme {
  const spk = speaker.trim().toUpperCase();
  const active = timeline.find((e) => e.speaker.trim().toUpperCase() === spk && t >= e.startSec && t <= e.endSec);
  if (!active) return "closed";

  if (words && words.length > 0) {
    const w = words.find((x) => t >= x.start - 0.015 && t <= x.end + 0.015);
    if (!w) return "closed";
    const text = (w.word ?? w.w ?? "").replace(/[^a-zA-Z]/g, "");
    if (!text.length) return "narrow";
    const dur = Math.max(0.06, w.end - w.start);
    const u = clamp01((t - w.start) / dur);
    const idx = Math.min(text.length - 1, Math.floor(u * text.length));
    return charToViseme(text[idx]);
  }

  const u = t - active.startSec;
  const phase = Math.floor(u * 9.5) % 6;
  const seq: Viseme[] = ["open", "narrow", "wide", "round", "open", "closed"];
  return seq[phase];
}

/** Converts a Viseme into the 4-level cache-friendly openness (0 | 0.25 | 0.6 | 0.95) for toon.ts `talk`. */
export function visemeToTalk(v: Viseme): number {
  if (v === "closed") return 0;
  if (v === "narrow") return 0.25;
  if (v === "wide" || v === "round") return 0.6;
  return 0.95;
}

/** Drop-in upgrade for v2.1 talkAt(): uses phoneme viseme precision when words.json is provided! */
export function talkAt(
  t: number,
  speaker: string,
  timeline: DialogueEntry[],
  words?: WordTiming[],
  energy = 0.9
): number {
  const v = visemeAt(t, speaker, timeline, words);
  const raw = visemeToTalk(v) * energy;
  return raw < 0.14 ? 0 : raw < 0.4 ? 0.25 : raw < 0.72 ? 0.6 : 0.95;
}

/** Subtle conversational head nod/tilt (degrees) while `speaker` is talking. */
export function talkTiltAt(t: number, speaker: string, timeline: DialogueEntry[], amp = 4.0): number {
  const spk = speaker.trim().toUpperCase();
  const active = timeline.find((e) => e.speaker.trim().toUpperCase() === spk && t >= e.startSec && t <= e.endSec);
  if (!active) return 0;
  return Math.round(Math.sin((t - active.startSec) * 6.5) * amp * 10) / 10;
}

/**
 * Shared 2D stylized face renderer for 3D GLB character `mountFaceDecal()`!
 * Draws crisp eyes with specular highlights, brows, rosy blush, moustache, and viseme mouth shapes.
 */
export function drawFaceOverlay(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: {
    viseme?: Viseme;
    expr?: "neutral" | "smile" | "grin" | "angry" | "sad" | "shock" | "worried" | "excited" | "smug";
    blink?: number;
    lookX?: number;
    lookY?: number;
    blush?: boolean;
    moustache?: boolean;
    ink?: string;
  } = {}
) {
  const cx = w * 0.5 + (opts.lookX ?? 0) * w * 0.05;
  const cy = h * 0.5 + (opts.lookY ?? 0) * h * 0.04;
  const ink = opts.ink ?? "#181524";
  const expr = opts.expr ?? "neutral";
  const viseme = opts.viseme ?? "closed";
  const s = w / 512;

  if (opts.blush !== false) {
    for (const dx of [-102 * s, 102 * s]) {
      const gr = g.createRadialGradient(cx + dx, cy + 28 * s, 4 * s, cx + dx, cy + 28 * s, 44 * s);
      gr.addColorStop(0, "rgba(244, 148, 160, 0.44)");
      gr.addColorStop(1, "rgba(244, 148, 160, 0)");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(cx + dx, cy + 28 * s, 44 * s, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Eyes
  const sep = 62 * s;
  const ey = cy - 16 * s;
  const blink = opts.blink ?? 0;
  for (const side of [-1, 1]) {
    const ex = cx + side * sep;
    if (blink > 0.65) {
      g.strokeStyle = ink; g.lineWidth = 8 * s; g.lineCap = "round";
      g.beginPath(); g.moveTo(ex - 20 * s, ey); g.quadraticCurveTo(ex, ey + 8 * s, ex + 20 * s, ey); g.stroke();
    } else if (expr === "worried" || expr === "shock") {
      g.fillStyle = "#ffffff"; g.strokeStyle = ink; g.lineWidth = 6 * s;
      g.beginPath(); g.ellipse(ex, ey, 22 * s, 26 * s, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = ink; g.beginPath(); g.arc(ex, ey + 2 * s, 9 * s, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffffff"; g.beginPath(); g.arc(ex + 3 * s, ey - 2 * s, 3 * s, 0, Math.PI * 2); g.fill();
    } else {
      g.fillStyle = ink; g.beginPath(); g.arc(ex, ey, 20 * s, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffffff"; g.beginPath(); g.arc(ex - 6 * s, ey - 6 * s, 6 * s, 0, Math.PI * 2); g.fill();
    }
  }

  // Eyebrows
  g.strokeStyle = ink; g.lineWidth = 9 * s; g.lineCap = "round";
  for (const side of [-1, 1]) {
    const ex = cx + side * sep;
    const tilt = expr === "angry" ? -12 * side * s : expr === "sad" || expr === "worried" ? 10 * side * s : 0;
    const lift = expr === "smug" && side === 1 ? -14 * s : expr === "shock" ? -16 * s : 0;
    g.beginPath();
    g.moveTo(ex - 24 * s, ey - 42 * s + lift - tilt * 0.5);
    g.quadraticCurveTo(ex, ey - 50 * s + lift, ex + 24 * s, ey - 42 * s + lift + tilt * 0.5);
    g.stroke();
  }

  // Moustache
  if (opts.moustache) {
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(cx - 66 * s, cy + 36 * s);
    g.quadraticCurveTo(cx - 32 * s, cy + 16 * s, cx, cy + 24 * s);
    g.quadraticCurveTo(cx + 32 * s, cy + 16 * s, cx + 66 * s, cy + 36 * s);
    g.quadraticCurveTo(cx + 30 * s, cy + 40 * s, cx, cy + 34 * s);
    g.quadraticCurveTo(cx - 30 * s, cy + 40 * s, cx - 66 * s, cy + 36 * s);
    g.closePath();
    g.fill();
  }

  // Viseme Mouth
  const my = (opts.moustache ? cy + 62 : cy + 50) * s;
  g.strokeStyle = ink; g.lineWidth = 7 * s; g.lineCap = "round";
  if (viseme === "open" || (viseme === "closed" && (expr === "grin" || expr === "excited"))) {
    g.fillStyle = "#7a202c";
    g.beginPath();
    g.ellipse(cx, my + 8 * s, 44 * s, 28 * s, 0, 0, Math.PI * 2);
    g.fill(); g.stroke();
    g.fillStyle = "#e87082";
    g.beginPath(); g.ellipse(cx, my + 22 * s, 26 * s, 12 * s, 0, 0, Math.PI * 2); g.fill();
  } else if (viseme === "round" || expr === "shock") {
    g.fillStyle = "#7a202c";
    g.beginPath(); g.ellipse(cx, my + 6 * s, 22 * s, 26 * s, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (viseme === "wide") {
    g.fillStyle = "#ffffff";
    g.beginPath(); g.ellipse(cx, my + 4 * s, 46 * s, 14 * s, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (viseme === "narrow") {
    g.fillStyle = "#7a202c";
    g.beginPath(); g.ellipse(cx, my + 4 * s, 26 * s, 10 * s, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  } else {
    const curve = expr === "sad" || expr === "worried" || expr === "angry" ? -16 * s : 20 * s;
    g.beginPath();
    g.moveTo(cx - 34 * s, my);
    g.quadraticCurveTo(cx, my + curve, cx + 34 * s, my);
    g.stroke();
  }
}
