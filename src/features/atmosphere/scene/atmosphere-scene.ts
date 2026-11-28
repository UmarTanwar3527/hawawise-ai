import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from "three";

import type { ParticleForm } from "../model";

/**
 * The atmosphere scene: one THREE.Points draw call for every pollutant
 * layer. Positions are uploaded once; all motion happens in the vertex
 * shader, so the CPU does no per-particle work per frame.
 *
 * This module is imported dynamically by AtmosphereCanvas, so three.js
 * never blocks the landing page's first paint.
 */

export type SceneLayer = {
  form: ParticleForm;
  /** CPCB category colour of the layer's sub-index, as #rrggbb. */
  hex: string;
  count: number;
};

export type SceneOptions = {
  layers: SceneLayer[];
  /** Device pixel ratio cap (lower on phones). */
  maxPixelRatio: number;
  reducedMotion: boolean;
};

export type SceneHandle = {
  /** Highlights one layer (index into `layers`), or all when null. */
  setSelected(index: number | null): void;
  /** Pointer in normalised device coordinates, or null when it left. */
  setPointer(ndc: { x: number; y: number } | null): void;
  /** 0 at the top of the hero, 1 when it has scrolled away. */
  setScroll(progress: number): void;
  setVisible(visible: boolean): void;
  resize(width: number, height: number): void;
  dispose(): void;
};

/** Half-extents of the particle volume, in world units. */
const BOX = { x: 12, y: 7, z: 6 };
const CAMERA_Z = 13;
const FORM_CODE: Record<ParticleForm, number> = { coarse: 0, fine: 1, gas: 2 };

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec2 uPointer;
  uniform float uLens;
  uniform float uSelected;
  uniform float uAspect;
  uniform vec3 uBox;

  attribute vec4 aSeed;
  attribute float aLayer;
  attribute float aForm;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vForm;

  void main() {
    vec3 p = position;
    float coarse = 1.0 - step(0.5, aForm);
    float gas = step(1.5, aForm);
    float fine = 1.0 - coarse - gas;

    // Per-form motion: coarse particles drift slowly and settle, fine
    // particles wander, gas molecules jitter faster with less travel.
    float speed = coarse * 0.35 + fine * 0.7 + gas * 1.4;
    float amp = coarse * 0.4 + fine * 0.3 + gas * 0.14;
    vec3 phase = aSeed.xyz * 6.2831853;
    float t = uTime * speed;
    p += amp * vec3(
      sin(t * 0.9 + phase.x + position.y * 0.5),
      sin(t * 0.7 + phase.y + position.z * 0.45),
      sin(t * 0.8 + phase.z + position.x * 0.35)
    );

    // Slow illustrative drift (not wind data), wrapped inside the volume.
    float drift = uTime * (0.06 + 0.05 * aSeed.w) * (1.0 - 0.4 * coarse);
    p.x = mod(p.x + drift + uBox.x, 2.0 * uBox.x) - uBox.x;
    p.y = mod(p.y - uTime * 0.025 * coarse * (0.5 + aSeed.w) + uBox.y, 2.0 * uBox.y) - uBox.y;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vec4 clip = projectionMatrix * mv;
    gl_Position = clip;

    // The "lens": particles near the pointer are revealed.
    vec2 ndc = clip.xy / clip.w;
    vec2 d = (ndc - uPointer) * vec2(uAspect, 1.0);
    float lens = uLens * smoothstep(0.42, 0.0, length(d));

    float anySelected = step(-0.5, uSelected);
    float isSelected = 1.0 - step(0.1, abs(aLayer - uSelected));
    float focus = mix(1.0, mix(0.07, 1.35, isSelected), anySelected);

    float baseSize = coarse * 14.0 + fine * 5.2 + gas * 3.6;
    float size = baseSize * (0.55 + 0.9 * aSeed.w) * (1.0 + 1.1 * lens) * (1.0 + 0.3 * anySelected * isSelected);
    float depth = -mv.z;
    gl_PointSize = size * uPixelRatio * (10.0 / depth);

    // Fade particles that come too close to the lens of the camera, and
    // let distant ones sink into the haze.
    float nearFade = smoothstep(1.2, 4.0, depth);
    float farFade = 1.0 - smoothstep(14.0, 24.0, depth) * 0.75;
    float baseAlpha = coarse * 0.3 + fine * 0.5 + gas * 0.55;

    vAlpha = (baseAlpha + 0.55 * lens) * focus * nearFade * farFade;
    vColor = aColor;
    vForm = aForm;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vForm;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;

    float core = smoothstep(0.2, 0.0, r);
    float shape;
    if (vForm < 0.5) {
      // Coarse: a soft, diffuse mote.
      shape = pow(smoothstep(0.5, 0.0, r), 1.6);
    } else if (vForm < 1.5) {
      // Fine: a crisp grain.
      shape = smoothstep(0.5, 0.28, r);
    } else {
      // Gas: a small ring around a bright centre, read as a molecule.
      float ring = smoothstep(0.5, 0.4, r) * smoothstep(0.24, 0.36, r);
      shape = max(ring * 0.85, core);
    }
    // A light core keeps dark category colours (Severe maroon) visible on
    // the night background without changing their hue.
    vec3 colour = mix(vColor, vec3(1.0), core * 0.4);
    gl_FragColor = vec4(colour, shape * vAlpha);
  }
`;

function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  if (!Number.isFinite(value)) return [1, 1, 1];
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

/** Deterministic PRNG so the layout is stable between renders. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildGeometry(layers: SceneLayer[]): BufferGeometry {
  const total = layers.reduce((sum, layer) => sum + layer.count, 0);
  // Interleave layers in a shuffled order, so drawing any prefix of the
  // buffer (adaptive quality) keeps each layer's share in proportion.
  const order = new Uint16Array(total);
  let cursor = 0;
  layers.forEach((layer, index) => {
    order.fill(index, cursor, cursor + layer.count);
    cursor += layer.count;
  });
  const random = mulberry32(0x4a41_4950);
  for (let i = total - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = order[i] ?? 0;
    order[i] = order[j] ?? 0;
    order[j] = swap;
  }

  const positions = new Float32Array(total * 3);
  const seeds = new Float32Array(total * 4);
  const layerIds = new Float32Array(total);
  const forms = new Float32Array(total);
  const colours = new Float32Array(total * 3);
  const rgb = layers.map((layer) => hexToRgb(layer.hex));

  for (let i = 0; i < total; i += 1) {
    const layerIndex = order[i] ?? 0;
    const layer = layers[layerIndex];
    const colour = rgb[layerIndex];
    if (!layer || !colour) continue;
    // Particulate matter is denser near the ground; gases fill the volume.
    const heightBias = layer.form === "gas" ? random() : Math.pow(random(), 1.35);
    positions[i * 3] = (random() * 2 - 1) * BOX.x;
    positions[i * 3 + 1] = heightBias * 2 * BOX.y - BOX.y;
    positions[i * 3 + 2] = (random() * 2 - 1) * BOX.z;
    seeds[i * 4] = random();
    seeds[i * 4 + 1] = random();
    seeds[i * 4 + 2] = random();
    seeds[i * 4 + 3] = random();
    layerIds[i] = layerIndex;
    forms[i] = FORM_CODE[layer.form];
    colours.set(colour, i * 3);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("aSeed", new BufferAttribute(seeds, 4));
  geometry.setAttribute("aLayer", new BufferAttribute(layerIds, 1));
  geometry.setAttribute("aForm", new BufferAttribute(forms, 1));
  geometry.setAttribute("aColor", new BufferAttribute(colours, 3));
  return geometry;
}

const damp = (current: number, target: number, rate: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-rate * dt));

/** Creates the scene, or throws if WebGL is unavailable. */
export function createAtmosphereScene(canvas: HTMLCanvasElement, options: SceneOptions): SceneHandle {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: true,
    powerPreference: "high-performance",
  });
  const pixelRatio = Math.min(window.devicePixelRatio || 1, options.maxPixelRatio);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(55, 1, 0.1, 60);
  camera.position.set(0, 0, CAMERA_Z);

  const geometry = buildGeometry(options.layers);
  const total = geometry.getAttribute("position").count;
  const uniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: pixelRatio },
    uPointer: { value: [10, 10] },
    uLens: { value: 0 },
    uSelected: { value: -1 },
    uAspect: { value: 1 },
    uBox: { value: [BOX.x, BOX.y, BOX.z] },
  };
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  const state = {
    pointer: null as { x: number; y: number } | null,
    lensX: 10,
    lensY: 10,
    lens: 0,
    camX: 0,
    camY: 0,
    scroll: 0,
    scrollSmooth: 0,
    visible: true,
    frame: 0,
    raf: 0,
    last: 0,
    time: 0,
    slowFrames: 0,
    sampled: 0,
    degraded: false,
  };

  function render() {
    renderer.render(scene, camera);
  }

  function step(dt: number) {
    state.time += dt;
    uniforms.uTime.value = state.time;

    const target = state.pointer;
    if (target) {
      state.lensX = state.lens < 0.02 ? target.x : damp(state.lensX, target.x, 10, dt);
      state.lensY = state.lens < 0.02 ? target.y : damp(state.lensY, target.y, 10, dt);
    }
    state.lens = damp(state.lens, target ? 1 : 0, 4, dt);
    uniforms.uPointer.value = [state.lensX, state.lensY];
    uniforms.uLens.value = state.lens;

    // Gentle parallax towards the pointer plus a slow idle sway.
    const idleX = Math.sin(state.time * 0.07) * 0.6;
    const idleY = Math.sin(state.time * 0.05) * 0.3;
    state.camX = damp(state.camX, (target?.x ?? 0) * 1.1 + idleX, 1.5, dt);
    state.camY = damp(state.camY, (target?.y ?? 0) * 0.6 + idleY, 1.5, dt);
    state.scrollSmooth = damp(state.scrollSmooth, state.scroll, 6, dt);
    // Scrolling down moves the camera into the air.
    camera.position.set(state.camX, state.camY, CAMERA_Z - state.scrollSmooth * 8);
    camera.lookAt(0, 0, -4);
  }

  /** Halves the work once if the device cannot hold ~40 fps. */
  function adapt(dt: number) {
    if (state.degraded || state.frame < 20 || state.sampled >= 90) return;
    state.sampled += 1;
    if (dt > 1 / 40) state.slowFrames += 1;
    if (state.sampled === 90 && state.slowFrames > 45) {
      state.degraded = true;
      // setPixelRatio also resizes the drawing buffer.
      renderer.setPixelRatio(1);
      uniforms.uPixelRatio.value = 1;
      geometry.setDrawRange(0, Math.floor(total * 0.55));
    }
  }

  function loop(now: number) {
    state.raf = requestAnimationFrame(loop);
    const dt = state.last ? Math.min((now - state.last) / 1000, 0.1) : 1 / 60;
    state.last = now;
    state.frame += 1;
    step(dt);
    adapt(dt);
    render();
  }

  function start() {
    if (state.raf || options.reducedMotion || !state.visible || document.hidden) return;
    state.last = 0;
    state.raf = requestAnimationFrame(loop);
  }

  function stop() {
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = 0;
  }

  /** Reduced motion: a still frame, redrawn only when something changes. */
  function renderStill() {
    if (!options.reducedMotion) return;
    state.time = 12;
    uniforms.uTime.value = state.time;
    uniforms.uLens.value = 0;
    camera.position.set(0, 0, CAMERA_Z);
    camera.lookAt(0, 0, -4);
    render();
  }

  const onVisibility = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVisibility);

  return {
    setSelected(index) {
      uniforms.uSelected.value = index ?? -1;
      renderStill();
    },
    setPointer(ndc) {
      if (options.reducedMotion) return;
      state.pointer = ndc;
    },
    setScroll(progress) {
      state.scroll = Math.min(1, Math.max(0, progress));
    },
    setVisible(visible) {
      state.visible = visible;
      if (visible) start();
      else stop();
    },
    resize(width, height) {
      if (width === 0 || height === 0) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // Keep the volume filling narrow (portrait) screens.
      camera.fov = width / height < 1 ? 70 : 55;
      camera.updateProjectionMatrix();
      // Stretch the volume sideways on wide, short canvases (dashboard band)
      // so particles reach the edges instead of bunching in the middle.
      const visibleWidth = 2 * CAMERA_Z * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
      points.scale.x = Math.max(1, (visibleWidth / (2 * BOX.x)) * 1.08);
      uniforms.uAspect.value = width / height;
      if (options.reducedMotion) renderStill();
      else start();
    },
    dispose() {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
