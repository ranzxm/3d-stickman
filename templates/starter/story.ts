// Starter story timeline (clean, zero Vasa hardcoding).
// Replace SHOTS, CAMS, KICKS, DOF, and transitions from your SCRIPT.md + voice/words.json!
import { makeTimelineHelpers, pushK, dolly, type ShotDefBase, type CamKey, type Kick, type DofRule } from "../../engine/timeline";

export interface ShotDef extends ShotDefBase {
  crowd: "intro" | "action" | "finale";
  weather?: "none" | "rain" | "snow" | "leaves" | "fireflies";
}

export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 90, light: "day", crowd: "intro", weather: "none", name: "Hook — Establishing" },
  { id: 2, a: 90, b: 180, light: "golden", crowd: "action", weather: "leaves", name: "Konflik — Senja" },
  { id: 3, a: 180, b: 270, light: "night", crowd: "finale", weather: "fireflies", name: "Klimaks — Malam Berlampu" },
];

export const TOTAL = SHOTS[SHOTS.length - 1].b;
export const XFADE: Record<number, number> = { 90: 10, 180: 10 };
export const FLASHES: number[] = [88];
export const KICKS: Kick[] = [{ f: 120, amp: 1.0 }, { f: 210, amp: 1.2 }];
export const DOF: DofRule[] = [
  { a: 0, b: 90, cInf: 4 },
  { a: 90, b: 180, cInf: 7 },
  { a: 180, b: 270, cInf: 6 },
];

export const CAMS: Record<number, CamKey[]> = {
  1: [{ f: 0, s: dolly([12.5, 4.4, 11.5], [13.5, 3.8, 9.2], [14.0, 2.6, 1.8], [14.2, 2.5, 1.8], 0, 90, 44) }],
  2: [{ f: 90, s: pushK([9.2, 3.6, 7.6], [14.5, 2.6, 2.0], 0.014, 42, -0.02) }],
  3: [{ f: 180, s: dolly([17.5, 3.8, 8.8], [12.8, 5.4, 12.2], [14.2, 2.6, 2.0], [14.0, 2.7, 1.8], 180, 270, 44) }],
};

export const TIMELINE = makeTimelineHelpers({
  shots: SHOTS,
  xfade: XFADE,
  flashes: FLASHES,
  dof: DOF,
  cams: CAMS,
  kicks: KICKS,
});

export const { shotAt, layersAt, camAt, dofAt, flashAlphaAt, fadeBlackAlphaAt, irisAt, exportShotsMeta } = TIMELINE;
