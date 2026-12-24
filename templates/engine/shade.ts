// Stylised two-tone world shading (toon2d mode) + v3.0 8 local toon point lights + cached untone().
// Also provides createToneUniforms() so crossfade layers never corrupt each other's lighting!
import * as THREE from "three";
import type { LightPreset, WorldLook } from "./lights";

export const MAX_LOCAL_LIGHTS = 8;

export type LocalLightDef = {
  pos: [number, number, number];
  color: [number, number, number];
  radius: number;
};

export function createToneUniforms() {
  return {
    uLitCol: { value: new THREE.Vector3(1.5, 1.44, 1.32) },
    uShadeCol: { value: new THREE.Vector3(0.6, 0.58, 0.86) },
    uShadeLift: { value: new THREE.Vector3() },
    uLambert: { value: 0.35 },
    uSideK: { value: 0.84 },
    uTerm: { value: 0.2 },
    uBounce: { value: new THREE.Vector3() },
    uSat: { value: 1 },
    uLocCount: { value: 0 },
    uLocPos: { value: Array.from({ length: MAX_LOCAL_LIGHTS }, () => new THREE.Vector3()) },
    uLocCol: { value: Array.from({ length: MAX_LOCAL_LIGHTS }, () => new THREE.Vector3()) },
    uLocRad: { value: new Array(MAX_LOCAL_LIGHTS).fill(1) },
  };
}

export function createCharUniforms() {
  return {
    uCharTint: { value: new THREE.Vector3(1, 0.94, 0.92) },
    uCharShade: { value: 0.86 },
    uGrad: { value: 0.07 },
    uBodyGrad: { value: 0.2 },
    uSideTint: { value: new THREE.Vector3(0.92, 0.9, 0.96) },
  };
}

export type ToneUniforms = ReturnType<typeof createToneUniforms>;
export type CharUniforms = ReturnType<typeof createCharUniforms>;

// Default shared uniforms (backward-compatible) — FilmRoot applies per-layer state right before composer.render()
export const TONE: ToneUniforms = createToneUniforms();
export const CHAR: CharUniforms = createCharUniforms();

export function applyLightToUniforms(
  L: LightPreset,
  K: WorldLook,
  localLights: LocalLightDef[] = [],
  tone: ToneUniforms = TONE,
  char: CharUniforms = CHAR
) {
  tone.uLitCol.value.set(...L.lit);
  tone.uShadeCol.value.set(...L.shade);
  tone.uShadeLift.value.set(...L.lift);
  tone.uLambert.value = L.lambert;
  tone.uSideK.value = L.sideK;
  tone.uTerm.value = L.term;
  tone.uBounce.value.set(...K.bounce);
  tone.uSat.value = K.sat;
  setLocalLights(localLights, tone);

  char.uCharTint.value.set(...L.charTint);
  char.uCharShade.value = L.charShade;
  char.uGrad.value = L.charGrad;
  char.uBodyGrad.value = L.bodyGrad;
  char.uSideTint.value.set(...L.sideTint);
}

export function setLocalLights(lights: LocalLightDef[], tone: ToneUniforms = TONE) {
  const n = Math.min(MAX_LOCAL_LIGHTS, lights.length);
  tone.uLocCount.value = n;
  for (let i = 0; i < n; i++) {
    tone.uLocPos.value[i].set(...lights[i].pos);
    tone.uLocCol.value[i].set(...lights[i].color);
    tone.uLocRad.value[i] = lights[i].radius;
  }
}

export const LFB = THREE.ShaderChunk.lights_fragment_begin
  .replace(
    "directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]",
    "sunVis = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]"
  )
  .replace(
    "vDirectionalShadowCoord[ i ] ) : 1.0;",
    "vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\tdirectLight.color *= sunVis;"
  );
if (!LFB.includes("directLight.color *= sunVis")) {
  throw new Error("shade.ts: three lights_fragment_begin changed");
}

const TWO_TONE = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  vec3 sunV = directionalLights[ 0 ].direction;
  vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  float ndl = max( dot( geometryNormal, sunV ), 0.0 );
  float sunTerm = sunVis * smoothstep( 0.0, uTerm, ndl );
  float skyK = mix( uSideK, 1.0, 0.5 + 0.5 * dot( geometryNormal, upV ) );
  vec3 lit = uLitCol * mix( 1.0, ndl, uLambert );
  float facing = max( dot( geometryNormal, geometryViewDir ), 0.0 );
  vec3 alb = max( mix( vec3( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ), diffuseColor.rgb, uSat ), 0.0 );

  // v3.0 local toon point lights (streetlamps, lanterns, campfires, neon)
  vec3 localLight = vec3( 0.0 );
  for ( int li = 0; li < ${MAX_LOCAL_LIGHTS}; li++ ) {
    if ( li >= uLocCount ) break;
    vec3 toL = uLocPos[ li ] - vToneWP;
    float distL = length( toL );
    float radL = max( uLocRad[ li ], 0.001 );
    if ( distL < radL ) {
      float att = smoothstep( radL, radL * 0.12, distL );
      float band = mix( 0.52, 1.15, smoothstep( 0.22, 0.58, att ) );
      localLight += uLocCol[ li ] * att * band;
    }
  }

  reflectedLight.directDiffuse = alb * ( mix( uShadeCol, lit, sunTerm ) * skyK
    + uBounce * facing * clamp( 1.0 - dot( geometryNormal, upV ), 0.0, 1.0 ) * ( 1.0 - sunTerm )
    + localLight )
    + uShadeLift * LIFT_K * ( 1.0 - sunTerm );
  reflectedLight.indirectDiffuse = vec3( 0.0 );
}
#endif
`;

const VDECL = "#include <common>\nvarying vec3 vToneWP;";
const FDECL = `#include <common>
varying vec3 vToneWP;
uniform vec3 uLitCol; uniform vec3 uShadeCol; uniform vec3 uShadeLift;
uniform float uLambert; uniform float uSideK; uniform float uTerm;
uniform vec3 uBounce; uniform float uSat;
uniform int uLocCount;
uniform vec3 uLocPos[${MAX_LOCAL_LIGHTS}];
uniform vec3 uLocCol[${MAX_LOCAL_LIGHTS}];
uniform float uLocRad[${MAX_LOCAL_LIGHTS}];`;

export function twoTone<T extends THREE.MeshLambertMaterial | THREE.MeshPhongMaterial>(
  m: T,
  liftK = 1,
  tone: ToneUniforms = TONE
): T {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, tone);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", VDECL)
      .replace("#include <project_vertex>", "#include <project_vertex>\nvToneWP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", FDECL + `\n#define LIFT_K ${liftK.toFixed(3)}`)
      .replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n" + TWO_TONE);
  };
  m.customProgramCacheKey = () => "twoToneV3_" + liftK.toFixed(3);
  return m;
}

const neutral = (c: number[]) => {
  const x = Math.min(c[0], c[1], c[2]), off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  const v = c.map((k) => k - off), peak = Math.max(v[0], v[1], v[2]), S = 0.76;
  if (peak < S) return v;
  const d = 1 - S, np = 1 - (d * d) / (peak + d - S), g = 1 - 1 / (0.15 * (peak - np) + 1);
  return v.map((k) => (k * np) / peak * (1 - g) + np * g);
};

const UNTONE_CACHE = new Map<string, THREE.Color>();
export const untone = (target: THREE.ColorRepresentation, out = new THREE.Color()) => {
  const key = typeof target === "string" ? target : String(target);
  const cached = UNTONE_CACHE.get(key);
  if (cached) return out.copy(cached);
  const t = new THREE.Color(target);
  const tt = [t.r, t.g, t.b].map((k) => Math.min(k, 0.985));
  let c = tt.slice();
  for (let i = 0; i < 60; i++) {
    const y = neutral(c);
    c = c.map((k, j) => Math.max(0, k + (tt[j] - y[j])));
  }
  const res = new THREE.Color().setRGB(c[0], c[1], c[2]);
  UNTONE_CACHE.set(key, res);
  return out.copy(res);
};
