// Anisotropic Multi-Wave Fresnel Stylized Water Shader (v3.0):
// Crisp horizontal wind ripples, Fresnel sky reflection, sunlit sparkles in day/golden,
// and glossy twilight + local lamp specular reflection in night/space!
import * as THREE from "three";
import type { LightName } from "../lights";

export interface StylizedWaterOptions {
  width?: number;
  depth?: number;
  deepColor?: string;
  shallowColor?: string;
  y?: number;
}

export interface StylizedWaterHandle {
  mesh: THREE.Mesh;
  uniforms: Record<string, THREE.IUniform>;
  update(t: number, light: LightName, opts?: { lampPos?: THREE.Vector3; lampColor?: string; sunDir?: THREE.Vector3 }): void;
  dispose(): void;
}

export function createStylizedWater(opts: StylizedWaterOptions = {}): StylizedWaterHandle {
  const uniforms: Record<string, THREE.IUniform> = {
    uDeep: { value: new THREE.Color(opts.deepColor ?? "#154b94") },
    uShallow: { value: new THREE.Color(opts.shallowColor ?? "#3283d4") },
    uSkyTop: { value: new THREE.Color("#69acef") },
    uSkyHor: { value: new THREE.Color("#eef7ff") },
    uSunDir: { value: new THREE.Vector3(0.5, 0.72, 0.48).normalize() },
    uSunColor: { value: new THREE.Color("#fff6dc") },
    uSunGlint: { value: 1.15 },
    uDusk: { value: 0.0 },
    uLampPos: { value: new THREE.Vector3(0, 3, 0) },
    uLampColor: { value: new THREE.Color("#ffba5c") },
    uTime: { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWP;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWP = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDeep, uShallow, uSkyTop, uSkyHor, uSunDir, uSunColor, uLampPos, uLampColor;
      uniform float uSunGlint, uDusk, uTime;
      varying vec3 vWP;
      varying vec2 vUv;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }

      float waveH(vec2 p) {
        float h = 0.0;
        h += sin(p.x * 1.4 + p.y * 3.8 + uTime * 1.1) * 0.030;
        h += sin(p.x * -2.1 + p.y * 5.2 - uTime * 0.9) * 0.022;
        h += (vnoise(vec2(p.x * 2.2 + uTime * 0.3, p.y * 6.8 + uTime * 0.45)) - 0.5) * 0.075;
        h += (vnoise(vec2(p.x * 4.5 - uTime * 0.4, p.y * 12.5 - uTime * 0.35)) - 0.5) * 0.036;
        h += (vnoise(vec2(p.x * 9.0, p.y * 21.0 + uTime * 0.6)) - 0.5) * 0.014;
        return h;
      }

      void main() {
        vec2 p = vWP.xz;
        float e = 0.045;
        float h0 = waveH(p);
        float hx = waveH(p + vec2(e, 0.0));
        float hz = waveH(p + vec2(0.0, e));

        float bumpScale = mix(1.0, 0.45, uDusk);
        vec3 N = normalize(vec3((h0 - hx) / e * bumpScale, 1.0, (h0 - hz) / e * bumpScale));
        vec3 V = normalize(cameraPosition - vWP);
        vec3 R = reflect(-V, N);

        float ndv = max(dot(N, V), 0.0);
        float fresnel = 0.08 + 0.82 * pow(1.0 - ndv, 3.2);

        float skyT = smoothstep(0.0, 0.55, max(0.0, R.y));
        vec3 skyRefl = mix(uSkyHor, uSkyTop, skyT);
        float reflCloud = smoothstep(0.46, 0.66, vnoise(R.xz * 2.4 + vec2(0.6, 1.2)));
        skyRefl = mix(skyRefl, uSkyHor * 1.18, reflCloud * 0.55 * (1.0 - uDusk * 0.7));

        float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float bankAO = smoothstep(0.0, 0.14, edge);
        vec3 waterBody = mix(uDeep, uShallow, smoothstep(-0.04, 0.05, h0) * 0.55 + 0.25 * bankAO);

        vec3 duskBody = mix(vec3(0.03, 0.09, 0.28), vec3(0.08, 0.22, 0.55), bankAO);
        waterBody = mix(waterBody, duskBody, uDusk * 0.78);

        vec3 col = mix(waterBody, skyRefl, clamp(fresnel * mix(1.05, 0.72, uDusk), 0.0, 0.92));

        vec3 H = normalize(uSunDir + V);
        float specSharp = pow(max(dot(N, H), 0.0), 56.0);
        float specBroad = pow(max(dot(N, H), 0.0), 12.0);
        col += uSunColor * (specSharp * 1.45 + specBroad * 0.28) * uSunGlint;

        if (uDusk > 0.01) {
          vec3 toL = uLampPos - vWP;
          float dL = length(toL);
          vec3 Ldir = toL / max(dL, 0.001);
          vec3 HL = normalize(Ldir + V);
          float lSpec = pow(max(dot(N, HL), 0.0), 28.0) * exp(-dL * 0.14);
          float lGlow = exp(-dL * 0.24) * 0.22;
          col += uLampColor * (lSpec * 1.35 + lGlow) * uDusk;
        }

        col *= mix(0.58, 1.0, smoothstep(0.0, 0.08, edge));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const geo = new THREE.PlaneGeometry(opts.width ?? 120, opts.depth ?? 120);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = opts.y ?? 0;
  mesh.receiveShadow = true;

  return {
    mesh,
    uniforms,
    update(t, light, uOpts) {
      uniforms.uTime.value = t;
      if (uOpts?.sunDir) uniforms.uSunDir.value.copy(uOpts.sunDir).normalize();
      if (uOpts?.lampPos) uniforms.uLampPos.value.copy(uOpts.lampPos);
      if (uOpts?.lampColor) uniforms.uLampColor.value.set(uOpts.lampColor);

      if (light === "night" || light === "space") {
        uniforms.uDusk.value = 1.0;
        uniforms.uSunGlint.value = 0.0;
        uniforms.uSkyTop.value.set(light === "space" ? "#0b1428" : "#1c2e60");
        uniforms.uSkyHor.value.set(light === "space" ? "#263c6e" : "#4e72b0");
      } else if (light === "golden") {
        uniforms.uDusk.value = 0.2;
        uniforms.uSunGlint.value = 1.35;
        uniforms.uSkyTop.value.set("#a27b9e");
        uniforms.uSkyHor.value.set("#ffd494");
        uniforms.uSunColor.value.set("#ffd088");
      } else if (light === "overcast") {
        uniforms.uDusk.value = 0.0;
        uniforms.uSunGlint.value = 0.35;
        uniforms.uSkyTop.value.set("#7a8da8");
        uniforms.uSkyHor.value.set("#ccd6e2");
        uniforms.uSunColor.value.set("#e8f0f8");
      } else {
        uniforms.uDusk.value = 0.0;
        uniforms.uSunGlint.value = 1.15;
        uniforms.uSkyTop.value.set("#69acef");
        uniforms.uSkyHor.value.set("#eef7ff");
        uniforms.uSunColor.value.set("#fff6dc");
      }
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
