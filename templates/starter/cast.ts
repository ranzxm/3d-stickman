// Starter Cast: supports BOTH rigged .glb 3D characters (when synced into public/assets/glb/)
// AND classic 2D toon/ characters with phoneme viseme lip-sync as built-in fallback!
import * as THREE from "three";
import { person, softShadowBlob, lidAt, type Stage, type CamInfo, type Who } from "../../engine/stage";
import { diverseFolk, SKINS, talkAt, talkTiltAt, type DialogueEntry, type WordTiming } from "../../engine/toon";
import { terrainNormal, type HeightFn } from "../../engine/sets/terrain";

// Optional dialogue timeline & word timings (populate from voice/dialogue_timeline.json & voice/words.json)
export const DIALOGUE_TIMELINE: DialogueEntry[] = [];
export const WORDS: WordTiming[] = [];

const HERO: Who = {
  i: 1,
  okey: "hero",
  o: {
    jacket: "#2f4f9a",
    pants: "#2d3242",
    boots: "#221d1a",
    hat: "hair_spiky",
    hair: "#2a1e18",
    style: "suit_tie",
    accent: "#e8bc4c",
    skin: SKINS[1],
  },
};

const PARTNER: Who = {
  i: 2,
  okey: "partner",
  o: {
    jacket: "#c4482c",
    pants: "#3a3f4e",
    boots: "#28201c",
    hat: "hijab",
    accent: "#f2c445",
    style: "kebaya",
    skin: SKINS[2],
  },
};

/** Produces 2D billboard characters & FX (used in toon2d mode or when no GLB character rig is mounted). */
export function stage2D(id: number, t: number, cam: CamInfo, heightFn: HeightFn): Stage {
  const out: Stage = { places: [], fx: [] };
  const hx = 13.5, px = 15.8, cz0 = 2.0;
  const n1 = terrainNormal(heightFn, hx, cz0);
  const n2 = terrainNormal(heightFn, px, cz0);

  const talk1 = talkAt(t, "HERO", DIALOGUE_TIMELINE, WORDS);
  const talk2 = talkAt(t, "PARTNER", DIALOGUE_TIMELINE, WORDS);

  out.places.push(
    person(
      cam,
      HERO,
      hx,
      heightFn(hx, cz0),
      cz0,
      { side: false, mirror: false },
      { mode: "stand", expr: id === 2 ? "shock" : "grin", talk: talk1, headTilt: talkTiltAt(t, "HERO", DIALOGUE_TIMELINE), blink: lidAt(t, 1), arms: id === 3 ? "cheer" : "talk" },
      { mode: "stand" },
      1.1
    )
  );
  softShadowBlob(out, hx, heightFn(hx, cz0), cz0, 1.1, [n1.x, n1.y, n1.z]);

  out.places.push(
    person(
      cam,
      PARTNER,
      px,
      heightFn(px, cz0),
      cz0,
      { side: false, mirror: false },
      { mode: "stand", expr: id === 3 ? "excited" : "smile", talk: talk2, headTilt: talkTiltAt(t, "PARTNER", DIALOGUE_TIMELINE), blink: lidAt(t, 2), arms: "point" },
      { mode: "stand" },
      1.05
    )
  );
  softShadowBlob(out, px, heightFn(px, cz0), cz0, 1.05, [n2.x, n2.y, n2.z]);

  // Background diverse crowd on hillside
  for (let i = 0; i < 6; i++) {
    const cx = 11.0 + i * 1.8, cz = -2.2 - (i % 2) * 1.4;
    const cy = heightFn(cx, cz);
    const nc = terrainNormal(heightFn, cx, cz);
    const who: Who = { i: 10 + i, okey: `folk_${i}`, o: diverseFolk(i + 1, "nusantara") };
    out.places.push(person(cam, who, cx, cy, cz, { side: false, mirror: false }, { mode: "stand", expr: "smile", blink: lidAt(t, 10 + i) }, { mode: "stand" }, 0.96));
    softShadowBlob(out, cx, cy, cz, 0.96, [nc.x, nc.y, nc.z]);
  }
  return out;
}
