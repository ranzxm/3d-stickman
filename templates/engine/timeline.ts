// Reusable camera choreography, shot timeline, kicks, transitions, and DOF helpers for 3D Stickman v3.0.
import type { LightName } from "./lights";

export type V3 = [number, number, number];
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
export type CamKey = { f: number; dur?: number; cut?: boolean; s: (f: number) => Cam };
export type Kick = { f: number; amp?: number; dur?: number };
export type DofRule = { a: number; b: number; cInf: number; focus?: (f: number) => V3 };

export type FadeBlack = { a: number; mid: number; b: number };
export type IrisWipe = { a: number; b: number; cx?: number; cy?: number; reverse?: boolean };

export interface ShotDefBase {
  id: number;
  a: number;
  b: number;
  light: LightName;
  name?: string;
}

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Smoothly pushes camera forward along its view axis during holds so no shot is ever dead-static. */
export const pushK = (pos: V3, look: V3, rate: number, fov: number, roll = 0) => (f: number): Cam => {
  const dx = look[0] - pos[0], dy = look[1] - pos[1], dz = look[2] - pos[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const d = f * rate;
  return { pos: [pos[0] + (dx / len) * d, pos[1] + (dy / len) * d, pos[2] + (dz / len) * d], look, fov, roll };
};

/** Smooth dolly from posA -> posB while looking at lookA -> lookB over frames [f0, f1]. */
export const dolly = (
  posA: V3, posB: V3, lookA: V3, lookB: V3, f0: number, f1: number, fov = 42, rollA = 0, rollB = 0
) => (f: number): Cam => {
  const u = smooth((f - f0) / Math.max(1, f1 - f0));
  return { pos: lerp3(posA, posB, u), look: lerp3(lookA, lookB, u), fov, roll: lerp(rollA, rollB, u) };
};

/** Smooth zoom/crane from posA -> posB while changing FOV. */
export const zoom = (
  posA: V3, posB: V3, look: V3, f0: number, f1: number, fovA: number, fovB: number, roll = 0
) => (f: number): Cam => {
  const u = smooth((f - f0) / Math.max(1, f1 - f0));
  return { pos: lerp3(posA, posB, u), look, fov: lerp(fovA, fovB, u), roll };
};

/** Evaluates a shot's CamKey track (supports cuts and smooth glides of `dur` frames). */
export function runCamKeys(keys: CamKey[], f: number): Cam {
  if (!keys.length) return { pos: [0, 3, 10], look: [0, 1, 0], fov: 42, roll: 0 };
  let i = 0;
  while (i + 1 < keys.length && f >= keys[i + 1].f) i++;
  const cur = keys[i];
  const c = cur.s(f - cur.f);
  if (i === 0 || cur.cut) return c;
  const dur = cur.dur ?? 18;
  const u = (f - cur.f) / Math.max(1, dur);
  if (u >= 1) return c;
  const prev = keys[i - 1].s(f - keys[i - 1].f);
  const t = smooth(u);
  return {
    pos: lerp3(prev.pos, c.pos, t),
    look: lerp3(prev.look, c.look, t),
    fov: lerp(prev.fov, c.fov, t),
    roll: lerp(prev.roll, c.roll, t),
  };
}

/** Deterministic damped impact camera kick offset [dx, dy, dRoll]. */
export function kickAt(f: number, kicks: Kick[]): [number, number, number] {
  let dx = 0, dy = 0, dr = 0;
  for (const k of kicks) {
    const dt = f - k.f;
    const dur = k.dur ?? 8;
    if (dt < 0 || dt >= dur) continue;
    const amp = k.amp ?? 1;
    const env = Math.exp(-dt * 0.48) * amp;
    dx += Math.sin(dt * 2.9 + k.f) * 0.12 * env;
    dy += Math.cos(dt * 3.7 + k.f) * 0.14 * env;
    dr += Math.sin(dt * 2.3) * 0.022 * env;
  }
  return [dx, dy, dr];
}

/** Builds standard layersAt / dofAt / flashAlpha / fadeBlackAlpha / irisRadius helpers for any story timeline. */
export function makeTimelineHelpers<S extends ShotDefBase>(cfg: {
  shots: S[];
  xfade?: Record<number, number>; // boundary frame -> fade width in frames
  flashes?: number[];             // frames that trigger 4-frame white flash
  fadeBlacks?: FadeBlack[];
  irisWipes?: IrisWipe[];
  dof?: DofRule[];
  cams: Record<number, CamKey[]>;
  kicks?: Kick[];
}) {
  const xfade = cfg.xfade ?? {};
  const flashes = cfg.flashes ?? [];
  const fadeBlacks = cfg.fadeBlacks ?? [];
  const irisWipes = cfg.irisWipes ?? [];
  const dof = cfg.dof ?? [];
  const kicks = cfg.kicks ?? [];

  const shotAt = (f: number): S => {
    for (const s of cfg.shots) if (f >= s.a && f < s.b) return s;
    return cfg.shots[cfg.shots.length - 1];
  };

  const layersAt = (f: number): { id: number; alpha: number }[] => {
    const cur = shotAt(f);
    for (const [bfStr, w] of Object.entries(xfade)) {
      const bf = Number(bfStr);
      const half = w * 0.5;
      if (f >= bf - half && f < bf + half) {
        const prev = cfg.shots.find((s) => s.b === bf);
        const next = cfg.shots.find((s) => s.a === bf);
        if (prev && next) {
          const u = smooth((f - (bf - half)) / Math.max(1, w));
          return [{ id: prev.id, alpha: 1 }, { id: next.id, alpha: u }];
        }
      }
    }
    return [{ id: cur.id, alpha: 1 }];
  };

  const camAt = (id: number, f: number): Cam => {
    const base = runCamKeys(cfg.cams[id] ?? [], f);
    if (!kicks.length) return base;
    const [dx, dy, dr] = kickAt(f, kicks);
    if (dx === 0 && dy === 0 && dr === 0) return base;
    return {
      pos: [base.pos[0] + dx, base.pos[1] + dy, base.pos[2]],
      look: [base.look[0] + dx * 0.5, base.look[1] + dy * 0.5, base.look[2]],
      fov: base.fov,
      roll: base.roll + dr,
    };
  };

  /** Shot-aware DOF lookup so crossfading layers each keep their own correct focus! */
  const dofAt = (f: number, shotId?: number): { cInf: number; focus?: (f: number) => V3 } => {
    const clampedF = shotId
      ? (() => {
          const s = cfg.shots.find((x) => x.id === shotId);
          return s ? Math.max(s.a, Math.min(s.b - 1, f)) : f;
        })()
      : f;
    for (const r of dof) if (clampedF >= r.a && clampedF < r.b) return { cInf: r.cInf, focus: r.focus };
    return { cInf: 0 };
  };

  const flashAlphaAt = (f: number): number => {
    let a = 0;
    for (const fa of flashes) {
      if (f >= fa && f < fa + 4) a = Math.max(a, [1, 0.75, 0.45, 0.2][f - fa]);
    }
    return a;
  };

  const fadeBlackAlphaAt = (f: number): number => {
    let a = 0;
    for (const fb of fadeBlacks) {
      if (f >= fb.a && f <= fb.b) {
        if (f <= fb.mid) a = Math.max(a, smooth((f - fb.a) / Math.max(1, fb.mid - fb.a)));
        else a = Math.max(a, 1 - smooth((f - fb.mid) / Math.max(1, fb.b - fb.mid)));
      }
    }
    return a;
  };

  const irisAt = (f: number): { radiusPct: number; cx: number; cy: number } | null => {
    for (const iw of irisWipes) {
      if (f >= iw.a && f <= iw.b) {
        const u = smooth((f - iw.a) / Math.max(1, iw.b - iw.a));
        const radiusPct = (iw.reverse ? u : 1 - u) * 145;
        return { radiusPct, cx: iw.cx ?? 50, cy: iw.cy ?? 50 };
      }
    }
    return null;
  };

  /** Exports structured metadata for scripts/export_shots.mjs -> out/shots.json (used by qa.py & audio mixer.py). */
  const exportShotsMeta = () => {
    const cuts = new Set<number>();
    for (const s of cfg.shots) if (s.a > 0 && !(s.a in xfade)) cuts.add(s.a);
    for (const list of Object.values(cfg.cams)) for (const k of list) if (k.cut && k.f > 0) cuts.add(k.f);
    return {
      total: cfg.shots.length ? cfg.shots[cfg.shots.length - 1].b : 0,
      shots: cfg.shots.map((s) => s.a),
      shotDefs: cfg.shots.map((s) => ({ id: s.id, a: s.a, b: s.b, light: s.light, name: s.name ?? `Shot ${s.id}` })),
      cuts: Array.from(cuts).sort((a, b) => a - b),
      xfade,
      flash: flashes,
      kicks: kicks.map((k) => k.f),
    };
  };

  return { shotAt, layersAt, camAt, dofAt, flashAlphaAt, fadeBlackAlphaAt, irisAt, exportShotsMeta };
}
