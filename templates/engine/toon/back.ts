// v3.0 Extended 2D Character Views & Dynamic Action Poses:
//   - bodyBack(): clean back view for over-the-shoulder dialogue & walking-away shots!
//   - bodyAction(): sprint ("run"), jump ("jump" + squash/stretch), kneel ("kneel"), lie ("lie").
import { Pen, INK, bodyFront, type Outfit, type FrontOpts } from "./core";

export interface BackOpts {
  phase?: number; // 0..1 walk cycle
  tilt?: number;
  arms?: "rest" | "up" | "hips" | "point";
}

/** Draws a clean back view of a stickman (ideal for over-the-shoulder dialogue & walking into a sunset!). */
export function bodyBack(p: Pen, o: Outfit, opts: BackOpts = {}) {
  const g = p.g;
  const ph = opts.phase ?? 0;
  const sw = Math.sin(ph * Math.PI * 2);
  const stout = o.build === "stout";
  const kid = o.build === "kid";
  const sc = kid ? 0.78 : 1.0;

  g.save();
  g.translate(300, 975);
  if (opts.tilt) g.rotate((opts.tilt * Math.PI) / 180);
  g.scale(sc, sc);
  g.translate(-300, -975);

  // Legs
  g.strokeStyle = INK; g.lineWidth = 22; g.lineCap = "round";
  g.beginPath();
  g.moveTo(260, 725); g.lineTo(252, 955 - Math.max(0, sw) * 42);
  g.moveTo(340, 725); g.lineTo(348, 955 - Math.max(0, -sw) * 42);
  g.stroke();

  // Arms behind torso
  const arms = opts.arms ?? "rest";
  g.lineWidth = 20;
  g.beginPath();
  if (arms === "up") {
    g.moveTo(222, 520); g.lineTo(145, 340);
    g.moveTo(378, 520); g.lineTo(455, 340);
  } else if (arms === "hips") {
    g.moveTo(222, 520); g.lineTo(145, 595); g.lineTo(215, 655);
    g.moveTo(378, 520); g.lineTo(455, 595); g.lineTo(385, 655);
  } else {
    g.moveTo(222, 520); g.lineTo(185, 680 + sw * 35);
    g.moveTo(378, 520); g.lineTo(415, 680 - sw * 35);
  }
  g.stroke();

  // Back of torso (or flowing cape covering back!)
  const rx = stout ? 112 : 90;
  if (o.dress) {
    p.poly([[300 - rx * 0.75, 455], [300 + rx * 0.75, 455], [300 + rx * 1.35, 795], [300 - rx * 1.35, 795]], o.dress, 18);
  } else {
    p.ell(300, 595, rx, 152, o.jacket, 18);
  }
  if (o.cape) {
    p.poly([[230, 458], [370, 458], [435, 810 + sw * 14], [165, 810 - sw * 14]], o.cape, 18);
  }

  // Back of head (no face features — shows back hair/hijab/hat cleanly!)
  const hairCol = o.hair ?? "#34241c";
  p.ell(300, 315, 118, 110, o.hat === "hijab" ? (o.accent ?? o.jacket) : hairCol, 18);
  if (o.hat === "cap" || o.hat === "fedora" || o.hat === "tophat" || o.hat === "peci" || o.hat === "blangkon" || o.hat === "caping") {
    const hc = o.hatCol ?? o.cap ?? "#2c2836";
    if (o.hat === "caping") {
      p.poly([[140, 275], [300, 140], [460, 275]], "#d9b562", 16);
    } else if (o.hat === "tophat") {
      p.poly([[215, 250], [385, 250], [375, 115], [225, 115]], hc, 16);
      p.ell(300, 255, 138, 24, hc, 14);
    } else {
      p.ell(300, 245, 120, 62, hc, 16);
    }
  }
  g.restore();
}

export type ActionMode = "run" | "jump" | "kneel" | "lie";

/** Dynamic 2D action poses with squash-and-stretch built on top of bodyFront! */
export function bodyAction(p: Pen, o: Outfit, action: ActionMode, opts: FrontOpts & { progress?: number } = {}) {
  const g = p.g;
  const u = opts.progress ?? 0.5;
  g.save();
  if (action === "jump") {
    // Parabolic leap with squash at takeoff/landing & vertical stretch at apex!
    const arc = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
    const sy = 0.88 + arc * 0.24;
    const sx = 1 / Math.sqrt(sy);
    g.translate(300, 975 - arc * 220);
    g.scale(sx, sy);
    g.translate(-300, -975);
    bodyFront(p, o, { ...opts, mode: "stand", arms: opts.arms ?? "cheer" });
  } else if (action === "run") {
    g.translate(300, 975);
    g.rotate(0.16);
    g.translate(-300, -975);
    bodyFront(p, o, { ...opts, mode: "march", phase: opts.phase ?? u });
  } else if (action === "kneel") {
    g.translate(300, 975);
    g.scale(1.04, 0.78);
    g.translate(-300, -975);
    bodyFront(p, o, { ...opts, mode: "sit" });
  } else {
    // "lie" (fainted / sleeping flat on the ground)
    g.translate(300, 895);
    g.rotate(Math.PI * 0.48);
    g.translate(-300, -640);
    bodyFront(p, o, { ...opts, mode: "fall", expr: opts.expr ?? "dazed" });
  }
  g.restore();
}
