// Starter Cast (v3.0): uses the Modern 2D Vector Cartoon system (`cartoonPerson` / `cartoon.ts`) by default
// with 2-Pass Union Silhouette, 5-finger hands, sneakers, and phoneme viseme lip-sync!
// Classic bean-head stickman (`person` / `core.ts`) & optional `.glb` 3D rigs remain 100% available.
import { cartoonPerson, softShadowBlob, lidAt, type Stage, type CamInfo, type CartoonWho } from "../../engine/stage";
import { visemeAt, talkAt, talkTiltAt, type CartoonOutfit, type DialogueEntry, type WordTiming } from "../../engine/toon";
import { terrainNormal, type HeightFn } from "../../engine/sets/terrain";

// Optional dialogue timeline & word timings (populate from voice/dialogue_timeline.json & voice/words.json)
export const DIALOGUE_TIMELINE: DialogueEntry[] = [];
export const WORDS: WordTiming[] = [];

const HERO: CartoonWho = {
  i: 1,
  okey: "hero",
  o: {
    skin: "#ffe1c4",
    hairStyle: "cap_backwards",
    hairCol: "#3e2c24",
    capCol: "#4f5664",
    capAccent: "#e87834",
    topStyle: "open_jacket",
    topCol: "#ee823c",
    shirtCol: "#faf8f4",
    sleeves: "short",
    bottomStyle: "pants",
    bottomCol: "#3d4452",
    shoeCol: "#353c48",
    blush: true,
  },
};

const PARTNER: CartoonWho = {
  i: 2,
  okey: "partner",
  o: {
    skin: "#ffe4cc",
    hairStyle: "space_buns",
    hairCol: "#634334",
    topStyle: "tee",
    topCol: "#f5d752",
    sleeves: "short",
    bottomStyle: "shorts_denim",
    bottomCol: "#618db8",
    shoeCol: "#705363",
    lashes: true,
    blush: true,
  },
};

const CROWD_OUTFITS: CartoonOutfit[] = [
  { skin: "#ffe2c8", hairStyle: "wavy_curly", hairCol: "#2b2932", topStyle: "striped_tee", topCol: "#5386c8", topAccent: "#f7f6f2", sleeves: "short", bottomStyle: "pants", bottomCol: "#b89f82", shoeCol: "#466898" },
  { skin: "#ffe3ca", hairStyle: "wavy_part", hairCol: "#7d543c", topStyle: "sweater", topCol: "#e87b35", sleeves: "long", bottomStyle: "pants", bottomCol: "#3a3e48", shoeCol: "#6b4d3c" },
  { skin: "#ffe2c8", hairStyle: "cap_front", hairCol: "#3d2d24", capCol: "#477ec4", topStyle: "hoodie", topCol: "#467cc2", sleeves: "long", bottomStyle: "pants", bottomCol: "#2d303a", shoeCol: "#353c48" },
  { skin: "#ffe4cc", hairStyle: "hijab", capCol: "#f2bcd6", brooch: "#f5d47a", topStyle: "gamis", topCol: "#5d78c2", sleeves: "long", bottomStyle: "skirt", bottomCol: "#3d4890", shoeCol: "#2d2a38", lashes: true },
  { skin: "#ffe1c4", hairStyle: "spiky_side", hairCol: "#6b4730", topStyle: "tee", topCol: "#48b068", sleeves: "short", bottomStyle: "shorts_sport", bottomCol: "#4270b0", shoeCol: "#4a82c4", build: "kid" },
  { skin: "#f4c9a2", hairStyle: "neat", hairCol: "#2d241e", topStyle: "plaid", topCol: "#3868c4", topAccent: "#1b346e", sleeves: "short", bottomStyle: "pants", bottomCol: "#323846", shoeCol: "#383c48", glasses: "round" },
];

/** Produces 2D Modern Vector Cartoon characters & contact shadows inside the 3D world. */
export function stage2D(id: number, t: number, cam: CamInfo, heightFn: HeightFn): Stage {
  const out: Stage = { places: [], fx: [] };
  const hx = 13.5, px = 15.8, cz0 = 2.0;
  const n1 = terrainNormal(heightFn, hx, cz0);
  const n2 = terrainNormal(heightFn, px, cz0);

  const talk1 = talkAt(t, "HERO", DIALOGUE_TIMELINE, WORDS);
  const vis1 = visemeAt(t, "HERO", DIALOGUE_TIMELINE, WORDS);
  const talk2 = talkAt(t, "PARTNER", DIALOGUE_TIMELINE, WORDS);
  const vis2 = visemeAt(t, "PARTNER", DIALOGUE_TIMELINE, WORDS);

  out.places.push(
    cartoonPerson(
      cam,
      HERO,
      hx,
      heightFn(hx, cz0),
      cz0,
      {
        pose: id === 2 ? "shock_talk" : id === 3 ? "walk_wave" : "talk",
        phase: (t * 0.85) % 1,
        expr: id === 2 ? "shock" : "happy_open",
        facing: 1,
        talk: talk1,
        viseme: vis1,
        headTilt: talkTiltAt(t, "HERO", DIALOGUE_TIMELINE),
        blink: lidAt(t, 1),
      },
      1.02
    )
  );
  softShadowBlob(out, hx, heightFn(hx, cz0), cz0, 1.02, [n1.x, n1.y, n1.z]);

  out.places.push(
    cartoonPerson(
      cam,
      PARTNER,
      px,
      heightFn(px, cz0),
      cz0,
      {
        pose: id === 3 ? "jump_joy" : id === 2 ? "think" : "wave",
        phase: (t * 0.9) % 1,
        expr: id === 3 ? "joy" : id === 2 ? "curious" : "smile",
        facing: -1,
        talk: talk2,
        viseme: vis2,
        headTilt: talkTiltAt(t, "PARTNER", DIALOGUE_TIMELINE),
        blink: lidAt(t, 2),
      },
      0.98
    )
  );
  softShadowBlob(out, px, heightFn(px, cz0), cz0, 0.98, [n2.x, n2.y, n2.z]);

  // Background diverse crowd on hillside
  for (let i = 0; i < CROWD_OUTFITS.length; i++) {
    const cx = 11.0 + i * 1.8, cz = -2.2 - (i % 2) * 1.4;
    const cy = heightFn(cx, cz);
    const nc = terrainNormal(heightFn, cx, cz);
    const who: CartoonWho = { i: 10 + i, okey: `folk_${i}`, o: CROWD_OUTFITS[i] };
    out.places.push(
      cartoonPerson(
        cam,
        who,
        cx,
        cy,
        cz,
        { pose: i % 3 === 0 ? "idle" : i % 3 === 1 ? "think" : "wave", phase: (t * 0.6 + i * 0.17) % 1, expr: "smile", facing: i % 2 ? -1 : 1, blink: lidAt(t, 10 + i) },
        0.92
      )
    );
    softShadowBlob(out, cx, cy, cz, 0.92, [nc.x, nc.y, nc.z]);
  }
  return out;
}
