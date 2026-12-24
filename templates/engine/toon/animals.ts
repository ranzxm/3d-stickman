// 2D Purple-Ink Cartoon Animals & Creatures (v3.0) matching the classic toon2d visual language!
// Supports: "cat" | "dog" | "horse" | "bird" | "fish" | "cow" | "robot"
import { Pen, INK } from "./core";

export type AnimalKind = "cat" | "dog" | "horse" | "bird" | "fish" | "cow" | "robot";

export interface AnimalOpts {
  color?: string;
  accent?: string;
  phase?: number; // 0..1 walk/flap/swim cycle
  expr?: "happy" | "shock" | "angry" | "sleepy";
  facing?: 1 | -1;
}

export function drawAnimal(p: Pen, kind: AnimalKind, opts: AnimalOpts = {}) {
  const col =
    opts.color ??
    (kind === "cat" ? "#e89844" : kind === "dog" ? "#c98b4e" : kind === "horse" ? "#7d4b2d" : kind === "bird" ? "#3f8fd0" : kind === "fish" ? "#f06a38" : kind === "cow" ? "#f4f1ea" : "#8b9cb5");
  const acc = opts.accent ?? (kind === "cow" ? "#26242c" : kind === "robot" ? "#6ee7ff" : "#f7ecd8");
  const ph = opts.phase ?? 0;
  const sw = Math.sin(ph * Math.PI * 2);
  const g = p.g;

  g.save();
  if (opts.facing === -1) {
    g.translate(600, 0);
    g.scale(-1, 1);
  }

  const drawEye = (ex: number, ey: number) => {
    g.fillStyle = INK;
    if (opts.expr === "sleepy") {
      g.strokeStyle = INK; g.lineWidth = 9; g.lineCap = "round";
      g.beginPath(); g.moveTo(ex - 14, ey); g.lineTo(ex + 14, ey); g.stroke();
    } else if (opts.expr === "shock") {
      g.fillStyle = "#ffffff"; g.strokeStyle = INK; g.lineWidth = 8;
      g.beginPath(); g.arc(ex, ey, 18, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(ex, ey, 7, 0, Math.PI * 2); g.fill();
    } else {
      g.beginPath(); g.arc(ex, ey, 11, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffffff"; g.beginPath(); g.arc(ex - 3, ey - 3, 3.5, 0, Math.PI * 2); g.fill();
    }
  };

  if (kind === "bird") {
    const bob = sw * 28;
    // Wings flapping
    p.poly([[250, 560 + bob], [120, 440 - sw * 130 + bob], [290, 510 + bob]], col, 14);
    p.ell(300, 560 + bob, 110, 74, col, 14);
    p.poly([[390, 540 + bob], [465, 565 + bob], [390, 590 + bob]], "#f2b632", 12);
    p.poly([[195, 560 + bob], [115, 520 + bob], [130, 600 + bob]], acc, 12);
    drawEye(350, 536 + bob);
  } else if (kind === "fish") {
    const wag = sw * 24;
    p.poly([[185, 560], [90, 470 + wag], [115, 560], [90, 650 + wag]], acc, 14);
    p.ell(315, 560, 140, 86, col, 14);
    p.poly([[295, 480], [340, 420], [365, 485]], acc, 12);
    drawEye(395, 535);
  } else if (kind === "robot") {
    // Boxy cute 2D toon robot with glowing visor & antenna
    g.strokeStyle = INK; g.lineWidth = 16; g.lineCap = "round";
    g.beginPath();
    g.moveTo(255, 760); g.lineTo(255 - sw * 35, 965);
    g.moveTo(345, 760); g.lineTo(345 + sw * 35, 965);
    g.moveTo(205, 560); g.lineTo(135, 655 + sw * 30);
    g.moveTo(395, 560); g.lineTo(465, 655 - sw * 30);
    g.stroke();
    p.poly([[205, 510], [395, 510], [395, 765], [205, 765]], col, 16);
    p.poly([[225, 290], [375, 290], [375, 475], [225, 475]], col, 16);
    // Glowing cyan visor
    p.poly([[248, 345], [352, 345], [352, 410], [248, 410]], acc, 10);
    drawEye(278, 378); drawEye(322, 378);
    // Antenna
    g.beginPath(); g.moveTo(300, 290); g.lineTo(300, 225); g.stroke();
    p.ell(300, 215, 22, 22, "#f05848", 12);
  } else {
    // Quadruped (cat, dog, horse, cow) standing cleanly with feet at y = 975!
    const tall = kind === "horse" || kind === "cow";
    const bodyY = tall ? 660 : 740;
    const legTop = bodyY + 60;
    g.strokeStyle = INK; g.lineWidth = tall ? 20 : 16; g.lineCap = "round";
    g.beginPath();
    g.moveTo(210, legTop); g.lineTo(195 - sw * 45, 965);
    g.moveTo(255, legTop); g.lineTo(255 + sw * 45, 965);
    g.moveTo(355, legTop); g.lineTo(355 - sw * 45, 965);
    g.moveTo(395, legTop); g.lineTo(410 + sw * 45, 965);
    // Tail
    g.moveTo(165, bodyY - 10);
    g.quadraticCurveTo(95, bodyY - (kind === "cat" ? 130 : 30) + sw * 20, 115, bodyY - (kind === "cat" ? 165 : -20));
    g.stroke();

    // Torso
    p.ell(295, bodyY, tall ? 148 : 118, tall ? 88 : 72, col, 16);
    if (kind === "cow") {
      p.ell(255, bodyY - 15, 42, 32, acc, 0);
      p.ell(335, bodyY + 18, 36, 26, acc, 0);
    }

    // Neck + Head
    const hx = tall ? 430 : 410;
    const hy = tall ? 510 : 615;
    if (tall) p.poly([[365, bodyY - 25], [420, hy + 20], [455, hy + 25], [415, bodyY + 15]], col, 14);
    p.ell(hx, hy, tall ? 78 : 74, tall ? 68 : 66, col, 16);

    // Ears / Horns
    if (kind === "cat") {
      p.poly([[hx - 52, hy - 35], [hx - 62, hy - 105], [hx - 12, hy - 55]], col, 14);
      p.poly([[hx + 12, hy - 55], [hx + 56, hy - 105], [hx + 52, hy - 35]], col, 14);
    } else if (kind === "dog") {
      p.ell(hx - 66, hy + 6, 26, 48, acc, 14);
      p.ell(hx + 58, hy + 6, 26, 48, acc, 14);
    } else if (kind === "cow") {
      p.poly([[hx - 48, hy - 44], [hx - 76, hy - 90], [hx - 24, hy - 56]], "#e6d8b5", 12);
      p.poly([[hx + 24, hy - 56], [hx + 76, hy - 90], [hx + 48, hy - 44]], "#e6d8b5", 12);
    } else {
      p.poly([[hx - 32, hy - 52], [hx - 20, hy - 105], [hx + 2, hy - 56]], col, 12);
    }
    drawEye(hx + 22, hy - 10);
    // Cute snout / smile
    p.ell(hx + 44, hy + 18, 28, 20, acc, 10);
  }
  g.restore();
}
