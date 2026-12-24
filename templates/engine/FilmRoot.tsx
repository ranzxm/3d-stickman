// Dual-Style Remotion Film Root (v3.0):
//   - "stylized3d" : Blender-EEVEE stylized PBR + PMREM soft sky IBL + soft PCF shadows + HDR Bloom + ACES Filmic + DOF (NO world InkPass)
//   - "toon2d"     : Classic Vasa look (InkPass world ink + TWO_TONE + 8 local toon lights + LensBlur + Bloom + Neutral ToneMap + Grade)
// Fixes v2.1 bugs:
//   1. Syncs per-layer uniforms right inside useFrame() before composer.render() so crossfade layers NEVER corrupt each other's light!
//   2. Full WebGL resource disposal (composer, passes, world, PMREM env) on unmount.
//   3. Dynamic LensBlur pass bypass when cInf < 0.25 (zero wasted GPU work on sharp wide shots!).
//   4. Supports multi-flash FLASHES[], fadeBlack, and irisWipe transitions.
import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, getInputProps, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import {
  BlendFunction,
  BloomEffect,
  ToneMappingEffect,
  ToneMappingMode,
  EffectComposer,
  RenderPass,
  EffectPass,
  Effect,
} from "postprocessing";
import { InkPass, NOINK, noInkFallback } from "./ink";
import { LensBlur, GrainEffect } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./grade";
import type { LightName } from "./lights";
import type { VisualStyle } from "./format";
import type { V3 } from "./timeline";

export interface WorldController {
  root: THREE.Group;
  /** Poses world for (shotId, frame) and returns camera look target. */
  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene): THREE.Vector3;
  /** Optional hook invoked right before composer.render() inside useFrame to guarantee crossfade uniform isolation. */
  syncUniforms?(id: number, f: number): void;
  /** Disposes GPU resources (geometries, textures, canvas pool, GLB clones). */
  dispose?(): void;
}

export interface FilmRootProps<K = unknown> {
  style?: VisualStyle;
  width: number;
  height: number;
  background?: string;
  loadAssets?: () => Promise<K>;
  createWorld: (assets: K) => WorldController;
  lightForShot: (id: number) => LightName;
  layersAt: (f: number) => { id: number; alpha: number }[];
  dofAt: (f: number, shotId?: number) => { cInf: number; focus?: (f: number) => V3 };
  flashAlphaAt?: (f: number) => number;
  fadeBlackAlphaAt?: (f: number) => number;
  irisAt?: (f: number) => { radiusPct: number; cx: number; cy: number } | null;
}

type PostToggles = {
  comp: boolean;
  ink: boolean;
  lens: boolean;
  pre: boolean;
  bloom: boolean;
  grade: boolean;
  grain: boolean;
  fastDof: boolean;
};

const getToggles = (style: VisualStyle): PostToggles => ({
  comp: true,
  ink: style === "toon2d",
  lens: true,
  pre: true,
  bloom: true,
  grade: style === "toon2d",
  grain: false,
  fastDof: false,
  ...((getInputProps() as { post?: Partial<PostToggles> }).post ?? {}),
});

const makeBloom = (style: VisualStyle) => {
  const b = new BloomEffect({
    blendFunction: BlendFunction.ADD,
    intensity: style === "stylized3d" ? 0.85 : 0.5,
    luminanceThreshold: 1.0,
    luminanceSmoothing: style === "stylized3d" ? 0.28 : 0.2,
    mipmapBlur: true,
    levels: style === "stylized3d" ? 7 : 6,
    radius: style === "stylized3d" ? 0.74 : 0.6,
  });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => {
    const k = 1080 / Math.max(1, Math.min(w, h));
    setSize(Math.round(w * k), Math.round(h * k));
  };
  return b;
};

/** Generates a soft procedural PMREM sky-ground environment map for stylized3d PBR ambient reflection. */
function makeSoftSkyEnv(gl: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(gl);
  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(20, 24, 12);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      varying vec3 vP;
      void main() {
        float y = vP.y;
        vec3 up = vec3(0.75, 0.88, 1.0);
        vec3 hor = vec3(0.95, 0.96, 0.98);
        vec3 bot = vec3(0.32, 0.36, 0.28);
        vec3 col = y >= 0.0 ? mix(hor, up, smoothstep(0.0, 0.65, y)) : mix(hor, bot, smoothstep(0.0, 0.5, -y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));
  const rt = pmrem.fromScene(envScene, 0.04);
  skyGeo.dispose();
  skyMat.dispose();
  pmrem.dispose();
  return rt.texture;
}

const fwd = new THREE.Vector3();
const fpt = new THREE.Vector3();

interface InnerProps<K> {
  id: number;
  assets: K;
  style: VisualStyle;
  createWorld: (assets: K) => WorldController;
  lightForShot: (id: number) => LightName;
  dofAt: (f: number, shotId?: number) => { cInf: number; focus?: (f: number) => V3 };
}

function Inner<K>({ id, assets, style, createWorld, lightForShot, dofAt }: InnerProps<K>) {
  const f = useCurrentFrame();
  const { camera, scene, gl, size } = useThree();
  const world = useMemo(() => createWorld(assets), [assets, createWorld]);
  const target = useMemo(() => new THREE.Vector3(), []);
  const on = useMemo(() => getToggles(style), [style]);
  const stateRef = useRef({ id, f });
  stateRef.current = { id, f };

  // Soft PMREM sky environment map in stylized3d mode for Blender-EEVEE soft ambient fill
  useEffect(() => {
    if (style !== "stylized3d") return;
    const envTex = makeSoftSkyEnv(gl);
    scene.environment = envTex;
    (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = 0.55;
    return () => {
      scene.environment = null;
      envTex.dispose();
    };
  }, [gl, scene, style]);

  const fx = useMemo(
    () => ({
      ink: style === "toon2d" ? new InkPass(scene, camera as THREE.PerspectiveCamera) : null,
      lens: new LensBlur({ maxCoC: style === "stylized3d" ? 16 : 24, nearScale: style === "stylized3d" ? 1.0 : 1.2, fast: on.fastDof }),
      bloom: makeBloom(style),
      tone: new ToneMappingEffect({ mode: style === "stylized3d" ? ToneMappingMode.ACES_FILMIC : ToneMappingMode.NEUTRAL }),
      grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
      grain: new GrainEffect({ amount: 0.025, cellPx: 1.5 }),
    }),
    [camera, scene, style, on.fastDof]
  );

  const passes = useMemo(() => {
    const c = new EffectComposer(gl, { multisampling: 4, frameBufferType: THREE.HalfFloatType });
    const cam = camera as THREE.PerspectiveCamera;
    cam.layers.enable(NOINK);
    c.addPass(new RenderPass(scene, cam));
    let lensPrePass: EffectPass | null = null;
    let lensMainPass: EffectPass | null = null;
    if (on.comp) {
      if (on.ink && fx.ink) c.addPass(fx.ink);
      if (on.lens && on.pre) {
        lensPrePass = new EffectPass(cam, fx.lens.pre);
        c.addPass(lensPrePass);
      }
      if (on.lens) {
        lensMainPass = new EffectPass(cam, fx.lens.main);
        c.addPass(lensMainPass);
      }
      const last: Effect[] = [];
      if (on.bloom) last.push(fx.bloom);
      last.push(fx.tone);
      if (on.grade) last.push(fx.grade);
      if (on.grain) last.push(fx.grain);
      c.addPass(new EffectPass(cam, ...last));
    }
    return { composer: c, lensPrePass, lensMainPass };
  }, [gl, scene, camera, fx, on]);

  useEffect(() => {
    passes.composer.setSize(size.width, size.height);
  }, [passes.composer, size.width, size.height]);

  // Complete GPU & memory disposal on unmount (eliminates crossfade VRAM leaks!)
  useEffect(() => {
    return () => {
      passes.composer.dispose();
      fx.ink?.dispose();
      fx.lens.dispose();
      fx.bloom.dispose();
      fx.tone.dispose();
      fx.grade.dispose();
      fx.grain.dispose();
      world.dispose?.();
    };
  }, [passes.composer, fx, world]);

  // Re-sync uniforms right before rendering this layer so concurrent crossfade layers never corrupt each other!
  useFrame(() => {
    world.syncUniforms?.(stateRef.current.id, stateRef.current.f);
    passes.composer.render();
  }, 1);

  const cam = camera as THREE.PerspectiveCamera;
  target.copy(world.update(id, f, cam, scene));
  if (style === "toon2d") noInkFallback(world.root);

  const d = dofAt(f, id);
  cam.getWorldDirection(fwd);
  if (d.focus) fpt.set(...d.focus(f));
  else fpt.copy(target);
  fx.lens.focus = Math.max(0.3, fpt.sub(cam.position).dot(fwd));
  fx.lens.cInf = d.cInf;
  // Bypass both DOF passes completely when shot is sharp (cInf < 0.25) -> big GPU speedup!
  const dofActive = d.cInf >= 0.25;
  if (passes.lensPrePass) passes.lensPrePass.enabled = dofActive;
  if (passes.lensMainPass) passes.lensMainPass.enabled = dofActive;

  gradeFor(fx.grade, lightForShot(id), style === "stylized3d" ? 0.35 : 1.0);
  fx.grain.seed = f;

  return <primitive object={world.root} dispose={null} />;
}

const dprOverride = () => (getInputProps() as { post?: { dpr?: number } }).post?.dpr;

export function FilmRoot<K = undefined>(props: FilmRootProps<K>) {
  const f = useCurrentFrame();
  const style: VisualStyle = props.style ?? "stylized3d";
  const [assets, setAssets] = useState<K | null>(props.loadAssets ? null : (undefined as unknown as K));
  const [handle] = useState(() => (props.loadAssets ? delayRender("3d-stickman assets") : null));

  useEffect(() => {
    if (!props.loadAssets || handle === null) return;
    let alive = true;
    props.loadAssets().then((res) => {
      if (!alive) return;
      setAssets(res);
      continueRender(handle);
    });
    return () => {
      alive = false;
    };
  }, [props.loadAssets, handle]);

  if (props.loadAssets && assets === null) return null;

  const flash = props.flashAlphaAt ? props.flashAlphaAt(f) : 0;
  const fadeBlack = props.fadeBlackAlphaAt ? props.fadeBlackAlphaAt(f) : 0;
  const iris = props.irisAt ? props.irisAt(f) : null;

  return (
    <AbsoluteFill style={{ background: props.background ?? "#cfe3f2" }}>
      {props.layersAt(f).map((l, i) => (
        <AbsoluteFill key={i ? "over" : "base"} style={{ opacity: l.alpha }}>
          <ThreeCanvas
            width={props.width}
            height={props.height}
            {...(dprOverride() ? { dpr: dprOverride() } : {})}
            shadows={style === "stylized3d" ? "percentage" : true}
            gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
            camera={{ fov: 40, near: 0.15, far: 1500 }}
          >
            <Inner
              id={l.id}
              assets={assets as K}
              style={style}
              createWorld={props.createWorld}
              lightForShot={props.lightForShot}
              dofAt={props.dofAt}
            />
          </ThreeCanvas>
        </AbsoluteFill>
      ))}
      {iris && (
        <AbsoluteFill
          style={{
            background: `radial-gradient(circle at ${iris.cx}% ${iris.cy}%, transparent ${iris.radiusPct}%, #06070d ${iris.radiusPct + 1.5}%)`,
          }}
        />
      )}
      {fadeBlack > 0.001 && <AbsoluteFill style={{ background: "#05060b", opacity: fadeBlack }} />}
      {flash > 0.001 && <AbsoluteFill style={{ background: "#ffffff", opacity: flash }} />}
    </AbsoluteFill>
  );
}
