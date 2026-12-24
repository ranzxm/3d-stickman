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
    sweat?: boolean;
    ink?: string;
  } = {}
) {
  const cx = w * 0.5 + (opts.lookX ?? 0) * w * 0.06;
  const cy = h * 0.52 + (opts.lookY ?? 0) * h * 0.05;
  const ink = opts.ink ?? "#181524";
  const expr = opts.expr ?? "neutral";
  const viseme = opts.viseme ?? "closed";
  const s = (w / 512) * 1.32;

  // Soft rosy cheek blush
  if (opts.blush !== false) {
    for (const dx of [-114 * s, 114 * s]) {
      const gr = g.createRadialGradient(cx + dx, cy + 32 * s, 4 * s, cx + dx, cy + 32 * s, 44 * s);
      gr.addColorStop(0, "rgba(244, 118, 136, 0.44)");
      gr.addColorStop(1, "rgba(244, 118, 136, 0)");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(cx + dx, cy + 32 * s, 44 * s, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Sweat drop for shock / worried
  if (opts.sweat || expr === "worried") {
    const sx = cx + 132 * s;
    const sy = cy - 68 * s;
    g.fillStyle = "#8fd8ff";
    g.strokeStyle = ink;
    g.lineWidth = 4.5 * s;
    g.beginPath();
    g.moveTo(sx, sy - 24 * s);
    g.quadraticCurveTo(sx + 18 * s, sy + 8 * s, sx, sy + 20 * s);
    g.quadraticCurveTo(sx - 18 * s, sy + 8 * s, sx, sy - 24 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(sx - 4 * s, sy + 4 * s, 4 * s, 0, Math.PI * 2);
    g.fill();
  }

  // Eyes
  const sep = 68 * s;
  const ey = cy - 16 * s;
  const blink = opts.blink ?? 0;
  for (const side of [-1, 1]) {
    const ex = cx + side * sep;
    if (blink > 0.65) {
      g.strokeStyle = ink; g.lineWidth = 9 * s; g.lineCap = "round";
      g.beginPath(); g.moveTo(ex - 22 * s, ey); g.quadraticCurveTo(ex, ey + 10 * s, ex + 22 * s, ey); g.stroke();
    } else if (expr === "excited") {
      // Happy crescent eyes ^ ^
      g.strokeStyle = ink; g.lineWidth = 10 * s; g.lineCap = "round";
      g.beginPath(); g.moveTo(ex - 22 * s, ey + 6 * s); g.quadraticCurveTo(ex, ey - 22 * s, ex + 22 * s, ey + 6 * s); g.stroke();
    } else if (expr === "worried" || expr === "shock") {
      g.fillStyle = "#ffffff"; g.strokeStyle = ink; g.lineWidth = 6 * s;
      g.beginPath(); g.ellipse(ex, ey, 26 * s, 30 * s, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = ink; g.beginPath(); g.arc(ex, ey + 2 * s, 10 * s, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffffff"; g.beginPath(); g.arc(ex + 3 * s, ey - 3 * s, 3.5 * s, 0, Math.PI * 2); g.fill();
    } else {
      // Stylized expressive cartoon eye with white sclera rim & dual highlight
      g.fillStyle = "#ffffff"; g.strokeStyle = ink; g.lineWidth = 5 * s;
      g.beginPath(); g.ellipse(ex, ey, 22 * s, 25 * s, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = ink; g.beginPath(); g.ellipse(ex, ey + 1 * s, 15 * s, 18 * s, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffffff"; g.beginPath(); g.arc(ex - 5 * s, ey - 6 * s, 6 * s, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ex + 5 * s, ey + 6 * s, 2.8 * s, 0, Math.PI * 2); g.fill();
      if (expr === "smug") {
        // Half-lidded smug upper eyelid
        g.fillStyle = ink;
        g.fillRect(ex - 24 * s, ey - 26 * s, 48 * s, 12 * s);
      }
    }
  }

  // Eyebrows
  g.strokeStyle = ink; g.lineWidth = 10 * s; g.lineCap = "round";
  for (const side of [-1, 1]) {
    const ex = cx + side * sep;
    const tilt = expr === "angry" ? -16 * side * s : expr === "sad" || expr === "worried" ? 13 * side * s : 0;
    const lift = expr === "smug" && side === 1 ? -16 * s : expr === "shock" || expr === "excited" ? -16 * s : 0;
    g.beginPath();
    g.moveTo(ex - 26 * s, ey - 46 * s + lift - tilt * 0.5);
    g.quadraticCurveTo(ex, ey - 54 * s + lift, ex + 26 * s, ey - 46 * s + lift + tilt * 0.5);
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
  const my = cy + (opts.moustache ? 68 : 56) * s;
  g.strokeStyle = ink; g.lineWidth = 7 * s; g.lineCap = "round"; g.lineJoin = "round";
  if (viseme === "open" || (viseme === "closed" && (expr === "grin" || expr === "excited"))) {
    // Open D-shaped joyful/speaking mouth with upper teeth & pink tongue
    g.save();
    g.beginPath();
    g.moveTo(cx - 46 * s, my - 6 * s);
    g.quadraticCurveTo(cx, my - 12 * s, cx + 46 * s, my - 6 * s);
    g.quadraticCurveTo(cx + 42 * s, my + 44 * s, cx, my + 44 * s);
    g.quadraticCurveTo(cx - 42 * s, my + 44 * s, cx - 46 * s, my - 6 * s);
    g.closePath();
    g.fillStyle = "#6e1c28";
    g.fill();
    g.clip();
    // Upper teeth
    g.fillStyle = "#ffffff";
    g.fillRect(cx - 48 * s, my - 14 * s, 96 * s, 16 * s);
    // Tongue
    g.fillStyle = "#eb6e82";
    g.beginPath(); g.ellipse(cx, my + 38 * s, 30 * s, 18 * s, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    // Re-stroke crisp outline
    g.beginPath();
    g.moveTo(cx - 46 * s, my - 6 * s);
    g.quadraticCurveTo(cx, my - 12 * s, cx + 46 * s, my - 6 * s);
    g.quadraticCurveTo(cx + 42 * s, my + 44 * s, cx, my + 44 * s);
    g.quadraticCurveTo(cx - 42 * s, my + 44 * s, cx - 46 * s, my - 6 * s);
    g.closePath();
    g.stroke();
  } else if (viseme === "round" || expr === "shock") {
    g.fillStyle = "#6e1c28";
    g.beginPath(); g.ellipse(cx, my + 12 * s, 22 * s, 28 * s, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = "#eb6e82";
    g.beginPath(); g.ellipse(cx, my + 28 * s, 14 * s, 9 * s, 0, 0, Math.PI * 2); g.fill();
  } else if (viseme === "wide") {
    g.fillStyle = "#ffffff";
    g.beginPath(); g.ellipse(cx, my + 8 * s, 46 * s, 15 * s, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (viseme === "narrow") {
    g.fillStyle = "#6e1c28";
    g.beginPath(); g.ellipse(cx, my + 8 * s, 26 * s, 11 * s, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (expr === "angry") {
    // Gritted angry frown
    g.beginPath();
    g.moveTo(cx - 34 * s, my + 18 * s);
    g.quadraticCurveTo(cx, my - 6 * s, cx + 34 * s, my + 18 * s);
    g.stroke();
  } else if (expr === "smug") {
    // Asymmetric smirk
    g.beginPath();
    g.moveTo(cx - 28 * s, my + 10 * s);
    g.quadraticCurveTo(cx + 8 * s, my + 16 * s, cx + 36 * s, my - 8 * s);
    g.stroke();
  } else {
    const curve = expr === "sad" || expr === "worried" ? -18 * s : 24 * s;
    g.beginPath();
    g.moveTo(cx - 34 * s, my + 6 * s);
    g.quadraticCurveTo(cx, my + 6 * s + curve, cx + 34 * s, my + 6 * s);
    g.stroke();
  }
}
