// Starter World (v3.0 Hybrid Three.js + GLB + Terrain + Fresnel Water + Leaf-Cluster Foliage + Weather).
// Drop any .glb models into public/assets/glb/ and list them in GLB_ASSETS below to load them automatically!
import * as THREE from "three";
import { staticFile } from "remotion";
import { LIGHTS, LOOK, type LightName } from "../../engine/lights";
import { applyLightToUniforms, untone, type LocalLightDef } from "../../engine/shade";
import { NOINK } from "../../engine/ink";
import { Pool, Actor, Fx } from "../../engine/stage";
import { loadGLBKit, RiggedCharacter, type GLBKit } from "../../engine/glb";
import { buildTerrainMesh, hillsHeight, snapToTerrain, createStylizedWater, FoliageBuilder, WeatherSystem, type StylizedWaterHandle } from "../../engine/sets";
import type { WorldController } from "../../engine/FilmRoot";
import { FPS, STYLE } from "./format";
import { SHOTS, camAt } from "./story";
import { stage2D } from "./cast";

/** Map logical keys to .glb files inside public/assets/glb/ (leave empty `{}` for procedural/2D fallback). */
export const GLB_ASSETS: Record<string, string> = {
  // Example after running `bun scripts/assets.mjs sync`:
  // hero: staticFile("assets/glb/characters/robot_expressive.glb"),
  // duck: staticFile("assets/glb/props/duck.glb"),
};

export async function loadStarterAssets(): Promise<GLBKit> {
  if (!Object.keys(GLB_ASSETS).length) return {};
  return loadGLBKit(GLB_ASSETS);
}

const HEIGHT_FN = hillsHeight(6.5, true);
export const HERO_X = 14.5;
export const HERO_Z = 2.0;

export class StarterWorld implements WorldController {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private localPointLight: THREE.PointLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#b8d0ec", 40, 340);
  private water: StylizedWaterHandle;
  private weatherRain: WeatherSystem;
  private weatherLeaves: WeatherSystem;
  private weatherFireflies: WeatherSystem;
  private riggedHero: RiggedCharacter | null = null;
  private localLights: LocalLightDef[] = [{ pos: [0, 3.2, 0.5], color: [1.45, 1.05, 0.52], radius: 14 }];
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4();
  private v = new THREE.Vector3();
  private sph = new THREE.Sphere();

  constructor(kit: GLBKit) {
    const R = this.root;
    // ---- Sky Dome with procedural night/space stars ----
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() },
        uStars: { value: 0 },
      },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; uniform float uStars; varying vec3 vP;
        float hash31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        void main(){
          vec3 d = normalize(vP);
          float el = asin(clamp(d.y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          if (uStars > 0.01 && d.y > 0.05) {
            vec3 cell = floor(d * 190.0);
            if (hash31(cell) > 0.992) {
              vec3 center = normalize((cell + 0.5) / 190.0);
              c += vec3(1.6, 1.75, 2.2) * smoothstep(0.0022, 0.0005, length(d - center)) * uStars;
            }
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 20), this.skyMat);
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.sky.layers.set(NOINK);
    R.add(this.sky);

    // ---- Lights ----
    this.hemi = new THREE.HemisphereLight("#dcecff", "#6e8452", 0.9);
    this.sun = new THREE.DirectionalLight("#fff3e0", 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.localPointLight = new THREE.PointLight("#ffbe5c", 0, 16, 1.6);
    this.localPointLight.position.set(0, 3.2, 0.5);
    R.add(this.hemi, this.sun, this.sun.target, this.localPointLight);

    // ---- Terrain + Fresnel Water + Leaf-Cluster Foliage ----
    R.add(buildTerrainMesh({ sizeX: 130, sizeZ: 130, segX: 100, segZ: 100, style: STYLE, heightFn: HEIGHT_FN }));
    this.water = createStylizedWater({ width: 130, depth: 130, y: 0 });
    R.add(this.water.mesh);

    const fol = new FoliageBuilder();
    for (const [tx, tz, h] of [[-12, -10, 7.6], [13, -9, 8.2], [-18, -2, 7.0], [16, 2, 7.4]]) {
      fol.addShadeTree(tx, HEIGHT_FN(tx, tz), tz, h, Math.abs(tx * 17 + tz * 31));
    }
    for (const [bx, bz] of [[-6, -5], [6, -4], [-9, 3], [8, 4]]) {
      fol.addBush(bx, HEIGHT_FN(bx, bz), bz, 0.9, Math.abs(bx * 29 + bz * 13));
    }
    fol.build(R);

    // ---- Weather Systems ----
    this.weatherRain = new WeatherSystem({ kind: "rain" });
    this.weatherLeaves = new WeatherSystem({ kind: "leaves" });
    this.weatherFireflies = new WeatherSystem({ kind: "fireflies" });
    R.add(this.weatherRain.mesh, this.weatherLeaves.mesh, this.weatherFireflies.mesh);

    // ---- Optional Rigged GLB Character ----
    if (kit.hero) {
      this.riggedHero = new RiggedCharacter(kit.hero, { style: STYLE, height: 1.75, outline: true });
      snapToTerrain(this.riggedHero.group, HEIGHT_FN, HERO_X, HERO_Z, { yaw: -0.35 });
      R.add(this.riggedHero.group);
    }
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  syncUniforms(id: number) {
    const s = SHOTS[id - 1];
    applyLightToUniforms(LIGHTS[s.light], LOOK[s.light], s.light === "night" ? this.localLights : []);
  }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene): THREE.Vector3 {
    const t = f / FPS;
    const s = SHOTS[id - 1];
    const L = LIGHTS[s.light];
    const K = LOOK[s.light];
    const c = camAt(id, f);

    cam.position.set(...c.pos);
    cam.up.set(0, 1, 0);
    cam.lookAt(...c.look);
    cam.rotateZ(c.roll);
    cam.fov = c.fov;
    cam.near = 0.15;
    cam.far = 1500;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    cam.layers.enable(NOINK);

    const focus = new THREE.Vector3(...c.look);
    const sunDir = new THREE.Vector3(0.55, 0.7, 0.45).normalize();
    this.hemi.color.set(L.sky);
    this.hemi.groundColor.set(L.ground);
    this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol);
    this.sun.intensity = L.sunI;
    this.sun.position.copy(focus).addScaledVector(sunDir, 60);
    this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -28; sc.right = 28; sc.top = 28; sc.bottom = -28; sc.near = 5; sc.far = 160; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias;
    this.sun.shadow.normalBias = L.normalBias;
    this.localPointLight.intensity = s.light === "night" ? 28 : 0;

    this.syncUniforms(id);

    // Sky + fog
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    su.uStars.value = L.stars ?? 0;
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color);
    this.fog.near = L.fogNear;
    this.fog.far = L.fogFar;
    scene.fog = this.fog;

    // Water & Weather
    this.water.update(t, s.light, { sunDir, lampPos: this.localPointLight.position });
    this.weatherRain.mesh.visible = s.weather === "rain";
    this.weatherLeaves.mesh.visible = s.weather === "leaves";
    this.weatherFireflies.mesh.visible = s.weather === "fireflies";
    if (s.weather === "rain") this.weatherRain.update(t, c.look, HEIGHT_FN);
    if (s.weather === "leaves") this.weatherLeaves.update(t, c.look, HEIGHT_FN);
    if (s.weather === "fireflies") this.weatherFireflies.update(t, c.look, HEIGHT_FN);

    // Pose rigged GLB character if loaded, else render 2D toon cast
    if (this.riggedHero) {
      this.riggedHero.poseClip(id === 2 ? "Walking" : "Idle", t);
    } else {
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
      const fwd = new THREE.Vector3();
      cam.getWorldDirection(fwd);
      const st = stage2D(id, t, { pos: cam.position, right, fwd }, HEIGHT_FN);
      this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      let ai = 0;
      const used: Actor[] = [];
      for (const p of st.places) {
        const sc2 = p.scale ?? 1;
        if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
        const a = this.actor(ai++);
        const [w, h, k] = p.size ?? [300, 500, 0.5];
        a.r = this.pool.req(p.key, w, h, k, p.draw);
        a.mesh.visible = true;
        a.mesh.position.set(p.x, p.y, p.z);
        a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
        a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
        a.mesh.castShadow = L.actorShadow;
        used.push(a);
      }
      for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;

      let fi = 0;
      const fused: Fx[] = [];
      for (const p of st.fx) {
        const e2 = this.fx(fi++);
        e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
        e2.use(!!p.soft);
        e2.mesh.visible = true;
        e2.mesh.position.set(p.x, p.y, p.z);
        if (p.flat) {
          if (p.normal) e2.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...p.normal).normalize());
          else e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
        } else {
          e2.mesh.quaternion.copy(cam.quaternion);
          e2.mesh.rotateZ(p.rot ?? 0);
        }
        e2.mesh.scale.set(p.w, p.h, 1);
        fused.push(e2);
      }
      for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
      this.pool.flush();
      for (const a of used) a.bind();
      for (const e3 of fused) e3.bind();
    }

    return focus;
  }

  dispose() {
    this.pool.dispose();
    this.actors.forEach((a) => a.dispose());
    this.fxs.forEach((f) => f.dispose());
    this.water.dispose();
    this.weatherRain.dispose();
    this.weatherLeaves.dispose();
    this.weatherFireflies.dispose();
    this.riggedHero?.dispose();
    this.sky.geometry.dispose();
    this.skyMat.dispose();
  }
}

// Keep staticFile referenced cleanly for user convenience
export { staticFile };
export type { LightName };
