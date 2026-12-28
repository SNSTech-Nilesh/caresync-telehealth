import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Person, type Look } from './people';

/**
 * The clinic on its street at dusk. Units are metres. The clinic front is the plane z = 0, centred on x = 0;
 * the footpath runs to z = 4.3 at y = 0, the road lies beyond it, and the clinic floor is one step up.
 */

const ROAD = -0.15;
const FLOOR = 0.15;
const KERB = 4.3;
const DISTANCE = 21;
/** From this width the words sit beside the clinic; below it they take the top `WORDS` pixels. */
const WIDE = 1024;
const WORDS = 340;

export interface SignText {
  name: string;
  detail: string;
  font: string;
}

export interface Street {
  resize(width: number, height: number): void;
  play(): void;
  pause(): void;
  point(x: number, y: number): void;
  dispose(): void;
}

/* ---------- helpers ---------- */

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A texture that repeats every `metres`; batched shapes carry their UVs in metres. */
function tiled(size: number, metres: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const t = paint(size, size, draw);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.setScalar(1 / metres);
  return t;
}

const std = (color: string, roughness = 0.8, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const glow = (color: string, power: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });

/** Collects shapes by material and joins each set into one mesh. */
class Batch {
  private sets = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(mat: THREE.Material, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.translate(x, y, z);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const [ax, ay, az] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
      uv[i * 2] = ax > ay && ax > az ? p.getZ(i) : p.getX(i);
      uv[i * 2 + 1] = ay >= ax && ay >= az ? p.getZ(i) : p.getY(i);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.sets.set(mat, [...(this.sets.get(mat) ?? []), g]);
    return this;
  }

  /** A box given by its limits on each axis. */
  box(mat: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    return this.add(mat, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  }

  build(parent: THREE.Object3D, cast = true) {
    for (const [mat, geos] of this.sets) {
      const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
      const lit = !(mat instanceof THREE.MeshBasicMaterial) && !mat.transparent;
      mesh.castShadow = cast && lit;
      mesh.receiveShadow = lit;
      parent.add(mesh);
    }
  }
}

const tube = (points: [number, number, number][], r: number, segments = 24) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, r, 8);

/** A side outline, given as x and y pairs, pushed out to `width` along z with softened edges. */
function slab(points: [number, number][], width: number, bevel = 0.05, curved = false) {
  const shape = new THREE.Shape();
  if (curved) {
    shape.moveTo(...points[0]);
    shape.splineThru(points.slice(1).map((p) => new THREE.Vector2(...p)));
  } else points.forEach((p, i) => (i ? shape.lineTo(...p) : shape.moveTo(...p)));
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 4,
    curveSegments: 20,
  }).translate(0, 0, -width / 2 + bevel);
}

/* ---------- the scene ---------- */

export async function createStreet(host: HTMLElement, sign: SignText): Promise<Street> {
  await Promise.all([document.fonts.load(`600 100px ${sign.font}`, sign.name), document.fonts.load(`500 60px ${sign.font}`)]).catch(() => {});

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#c79a8c', 34, 130);
  const rand = seeded(11);

  addSky(scene, renderer);
  addLights(scene);
  addGround(scene, rand);
  addClinic(scene, rand);
  addSign(scene, sign);
  addNeighbours(scene, rand);
  addTeaStall(scene);
  const trees = [
    addTree(scene, rand, -7.3, -2.6, 4.3, 0.9),
    addTree(scene, rand, -15.5, -3.5, 5.6, 1.1),
    addTree(scene, rand, -10.6, -5.2, 5, 1),
    addTree(scene, rand, 6.2, 3.6, 5.2, 0.95),
  ];
  const walkers = addPeople(scene);
  const traffic = addTraffic(scene);

  const camera = new THREE.PerspectiveCamera(30, 1, 1, 260);
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.45, 1));
  composer.addPass(new OutputPass());

  let width = 1;
  let height = 1;
  let time = 0;
  let frame = 0;
  let last = 0;
  const aim = { x: 0, y: 0 };
  const eye = { x: 0, y: 0 };

  /** Shifts the lens, as an architect's photograph does, so walls stay upright and the clinic sits clear of the headline. */
  function frameView() {
    const aspect = width / height;
    const wide = width >= WIDE;
    // On small screens the words sit above the roof, so the view grows taller to leave them room.
    const span = wide ? Math.max(19.5, 12.1 * aspect) : Math.max(10.6, (12.3 * aspect) / Math.max(0.3, 1 - WORDS / height));
    const tall = span / aspect;
    const right = wide ? 6 : 5.3;
    const settle = 1 - Math.pow(1 - Math.min(1, time / 3.2), 3);
    const z = DISTANCE + (1 - settle) * 2.2;
    camera.position.set((wide ? -2.6 : -1) + eye.x * 0.9, 2.5 + eye.y * 0.3, z);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tall / 2 / z));
    const cx = right - span / 2;
    const cy = (wide ? -2.35 : -3) + tall / 2;
    camera.setViewOffset(width, height, ((cx - camera.position.x) * height) / tall, ((camera.position.y - cy) * height) / tall, width, height);
  }

  function step(dt: number) {
    time += dt;
    eye.x += (aim.x - eye.x) * Math.min(1, dt * 2.5);
    eye.y += (aim.y - eye.y) * Math.min(1, dt * 2.5);
    walkers.forEach((w) => w(dt));
    traffic.forEach((t) => t(dt));
    trees.forEach((t, i) => {
      t.rotation.z = Math.sin(time * 0.8 + i * 1.7) * 0.011;
      t.rotation.x = Math.sin(time * 0.63 + i) * 0.008;
    });
    frameView();
    composer.render(dt);
  }

  let ratio = 1;
  function applySize() {
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
  }

  // Slower machines get a softer picture rather than a jerky one.
  let slow = 0;
  let counted = 0;
  function watchSpeed(ms: number) {
    if (ms > 200) return;
    counted++;
    if (ms > 26) slow++;
    if (counted < 90) return;
    if (slow > 45 && ratio > 0.8) {
      ratio = Math.max(0.8, ratio * 0.75);
      applySize();
    }
    counted = slow = 0;
  }

  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    watchSpeed(now - last);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
  };

  return {
    resize(w, h) {
      if (!w || !h) return;
      width = w;
      height = h;
      ratio = Math.min(window.devicePixelRatio || 1, w < 700 ? 1.75 : 1.6);
      applySize();
      if (!frame) {
        // A still picture should show the settled view.
        if (!time) time = 4;
        step(0);
        if (time === 4) time = 0;
      }
    },
    play() {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(loop);
    },
    pause() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
    point(x, y) {
      aim.x = x;
      aim.y = y;
    },
    dispose() {
      cancelAnimationFrame(frame);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        for (const mat of [m.material].flat()) {
          (mat as THREE.MeshStandardMaterial).map?.dispose();
          mat.dispose();
        }
      });
      scene.environment?.dispose();
      composer.dispose();
      target.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

function addSky(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const map = paint(16, 1024, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#12213f');
    g.addColorStop(0.22, '#223a62');
    g.addColorStop(0.36, '#48608a');
    g.addColorStop(0.44, '#8d86a0');
    g.addColorStop(0.485, '#dc9f8b');
    g.addColorStop(0.505, '#f2b98a');
    g.addColorStop(0.52, '#5a4a48');
    g.addColorStop(1, '#2c2a2c');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 48), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false }));
  scene.add(dome);
  const copy = new THREE.Scene();
  copy.add(new THREE.Mesh(dome.geometry, dome.material));
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(copy, 0, 1, 300).texture;
  scene.environmentIntensity = 0.75;
  pmrem.dispose();
}

function addLights(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight('#8ea6dc', '#6d5240', 0.6));
  const sun = new THREE.DirectionalLight('#ffb98c', 0.8);
  sun.position.set(-17, 13, 19);
  sun.target.position.set(-3, 0, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 14, bottom: -10, near: 1, far: 60 });
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 5;
  scene.add(sun, sun.target);

  const point = (color: string, power: number, reach: number, x: number, y: number, z: number) => {
    const l = new THREE.PointLight(color, power, reach, 2);
    l.position.set(x, y, z);
    scene.add(l);
  };
  point('#ffcf8c', 13, 9, -2.3, 2.7, -2.2);
  point('#ffcf8c', 13, 9, 2, 2.7, -2.2);
  point('#ffd9a0', 9, 8, 1.4, 3, 1.5);
  point('#ffd9a0', 6, 7, -2.6, 2.8, 1.5);
  point('#ffc67d', 4, 6, -9.2, 1.75, 1);

  for (const x of [-5, 8.4]) {
    const l = new THREE.SpotLight('#ffc987', 70, 14, 0.95, 0.9, 2);
    l.position.set(x, 5.3, 3);
    l.target.position.set(x, 0, 2.8);
    scene.add(l, l.target);
  }
  // Washes down the board from the lamps fixed above it.
  for (const x of [-2.4, 2.4]) {
    const l = new THREE.SpotLight('#ffdca6', 7, 6, 1, 1, 2);
    l.position.set(x, 6.1, 2);
    l.target.position.set(x, 4.3, 0.2);
    scene.add(l, l.target);
  }
}

function addGround(scene: THREE.Scene, rand: () => number) {
  const paving = tiled(1024, 2.4, (c, w) => {
    const n = 6;
    const s = w / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const l = 60 + rand() * 9;
        c.fillStyle = `hsl(${26 + rand() * 10} 11% ${l}%)`;
        c.fillRect(i * s, j * s, s, s);
      }
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = rand() > 0.5 ? 'rgb(255 255 255 / 0.07)' : 'rgb(0 0 0 / 0.08)';
      c.fillRect(rand() * w, rand() * w, 2, 2);
    }
    c.strokeStyle = 'rgb(50 42 38 / 0.6)';
    c.lineWidth = 4;
    for (let i = 0; i <= n; i++) {
      c.strokeRect(i * s, -5, 0.01, w + 10);
      c.strokeRect(-5, i * s, w + 10, 0.01);
    }
  });
  const asphalt = tiled(1024, 5, (c, w) => {
    c.fillStyle = '#47484d';
    c.fillRect(0, 0, w, w);
    for (let i = 0; i < 42000; i++) {
      const v = 40 + rand() * 70;
      c.fillStyle = `rgb(${v} ${v} ${v + 4} / 0.45)`;
      c.fillRect(rand() * w, rand() * w, 1.6, 1.6);
    }
  });
  const pave = new THREE.MeshStandardMaterial({ map: paving, roughness: 0.72 });
  const road = new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.62 });
  const kerb = std('#c9c0b2', 0.8);
  const dark = std('#2f2d2d', 0.7);
  const line = std('#e9e2cf', 0.6);
  const b = new Batch();
  b.box(pave, -40, 40, -0.4, 0, -30, KERB - 0.18);
  b.box(road, -40, 40, -0.6, ROAD, KERB, 30);
  for (let x = -40; x < 40; x += 1) b.box(Math.round(x) % 2 ? kerb : dark, x + 0.006, x + 0.994, -0.4, 0.012, KERB - 0.18, KERB);
  for (let x = -40; x < 40; x += 3.6) b.box(line, x, x + 1.8, ROAD, ROAD + 0.006, 8.1, 8.22);
  b.build(scene, false);
}

function addClinic(scene: THREE.Scene, rand: () => number) {
  const plaster = tiled(512, 3, (c, w) => {
    c.fillStyle = '#ece1cb';
    c.fillRect(0, 0, w, w);
    for (let i = 0; i < 14000; i++) {
      c.fillStyle = rand() > 0.5 ? 'rgb(255 255 255 / 0.10)' : 'rgb(120 95 65 / 0.07)';
      c.fillRect(rand() * w, rand() * w, 2.5, 2.5);
    }
  });
  const tiles = tiled(512, 0.6, (c, w) => {
    const n = 4;
    const s = w / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n * 2; j++) {
        c.fillStyle = `hsl(${158 + rand() * 7} 52% ${19 + rand() * 7}%)`;
        c.fillRect(i * s + 2, (j * s) / 2 + 2, s - 4, s / 2 - 4);
      }
  });
  const terrazzo = tiled(512, 1.2, (c, w) => {
    c.fillStyle = '#d9cdb9';
    c.fillRect(0, 0, w, w);
    for (let i = 0; i < 1500; i++) {
      c.fillStyle = ['#a9927a', '#f3ebdc', '#7f8f82', '#b9684c'][Math.floor(rand() * 4)];
      c.beginPath();
      c.ellipse(rand() * w, rand() * w, 2 + rand() * 5, 2 + rand() * 3, rand() * 3, 0, 7);
      c.fill();
    }
  });
  const wall = new THREE.MeshStandardMaterial({ map: plaster, roughness: 0.9 });
  const trim = std('#f5eddc', 0.75);
  const tile = new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.22 });
  const stone = new THREE.MeshStandardMaterial({ map: terrazzo, roughness: 0.35 });
  const frame = std('#2c2723', 0.4, 0.5);
  const inner = std('#f8e3bd', 0.9);
  const innerGreen = std('#8fb8a2', 0.85);
  const wood = std('#8d5a34', 0.55);
  const steel = std('#aeb4b3', 0.3, 0.85);
  const panel = glow('#ffe9c4', 2.1);
  const leaf = std('#3f7a4c', 0.6);
  const pot = std('#b0583a', 0.8);
  const b = new Batch();

  // Ground floor: two piers and the wall behind the board. The opening between them is the shopfront.
  for (const s of [-1, 1]) {
    const [a, z] = s < 0 ? [-4.7, -4.1] : [4.1, 4.7];
    b.box(wall, a, z, 1.2, 3.4, -0.4, 0);
    b.box(tile, a - 0.02, z + 0.02, 0, 1.2, -0.42, 0.04);
    b.box(trim, a - 0.04, z + 0.04, 1.2, 1.27, -0.42, 0.07);
  }
  b.box(wall, -4.7, 4.7, 3.4, 5.72, -0.4, 0);
  b.box(wall, -4.7, -4.45, 0, 8.4, -7, -0.4);
  b.box(wall, 4.45, 4.7, 0, 8.4, -7, -0.4);
  b.box(wall, -4.7, 4.7, 8.2, 8.4, -7, -0.4);

  // Upper floor, three windows with sunshades.
  const windows = [-3, 0, 3];
  const [y0, y1, half] = [6.1, 7.5, 0.85];
  b.box(wall, -4.7, 4.7, 5.72, y0, -0.4, 0);
  b.box(wall, -4.7, 4.7, y1, 8.4, -0.4, 0);
  [-4.7, ...windows.flatMap((x) => [x - half, x + half]), 4.7].forEach((x, i, all) => {
    if (i % 2 === 0) b.box(wall, x, all[i + 1], y0, y1, -0.4, 0);
  });
  const curtain = paint(256, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#ffe2a6');
    g.addColorStop(1, '#d99a55');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 15; i++) {
      for (const x of [i * 6, w - i * 6]) {
        c.fillStyle = i % 2 ? 'rgb(120 62 22 / 0.28)' : 'rgb(255 236 200 / 0.3)';
        c.fillRect(x - 3, 0, 6, h);
      }
    }
  });
  for (const x of windows) {
    const lit = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, y1 - y0), new THREE.MeshBasicMaterial({ map: curtain, color: new THREE.Color(x ? 1.05 : 0.8, x ? 1.05 : 0.8, x ? 1.05 : 0.8) }));
    lit.position.set(x, (y0 + y1) / 2, -0.27);
    scene.add(lit);
    for (const [l, r] of [[-half, -half + 0.07], [-0.035, 0.035], [half - 0.07, half]]) b.box(frame, x + l, x + r, y0, y1, -0.24, -0.16);
    for (const [l, u] of [[y0, y0 + 0.07], [y1 - 0.42, y1 - 0.37], [y1 - 0.07, y1]]) b.box(frame, x - half, x + half, l, u, -0.24, -0.16);
    b.box(trim, x - half - 0.12, x + half + 0.12, y0 - 0.1, y0, -0.2, 0.12);
    b.box(trim, x - half - 0.2, x + half + 0.2, y1 + 0.06, y1 + 0.15, -0.1, 0.55);
    for (let i = 0; i < 9; i++) b.add(frame, new THREE.CylinderGeometry(0.011, 0.011, y1 - y0, 6), x - half + 0.17 + i * 0.17, (y0 + y1) / 2, -0.07);
  }
  // Bands and parapet.
  b.box(trim, -4.82, 4.82, 5.66, 5.8, -0.4, 0.14);
  b.box(trim, -4.86, 4.86, 8.18, 8.3, -7, 0.18);
  b.box(trim, -4.94, 4.94, 8.3, 8.42, -7, 0.26);
  b.box(wall, -4.7, 4.7, 8.42, 8.95, -0.3, -0.08);
  b.box(trim, -4.78, 4.78, 8.95, 9.03, -0.38, 0);

  // Shopfront frame. The door leaves stand open between x = 0.7 and 2.4.
  for (const x of [-4.1, -2.5, -0.9, 0.64, 2.4, 4.04]) b.box(frame, x, x + 0.06, FLOOR, 3.4, -0.2, -0.1);
  b.box(frame, -4.1, 4.1, 2.62, 2.7, -0.2, -0.1);
  b.box(frame, -4.1, 4.1, 3.32, 3.4, -0.2, -0.1);
  b.box(frame, -4.1, 0.7, FLOOR, FLOOR + 0.09, -0.2, -0.1);
  b.box(frame, 2.4, 4.1, FLOOR, FLOOR + 0.09, -0.2, -0.1);
  b.box(stone, -4.45, 4.45, 0, FLOOR, -7, -0.05);
  b.box(stone, 0.2, 2.9, 0, FLOOR, -0.05, 0.75);
  b.box(tile, -4.1, 0.2, 0, FLOOR, -0.05, 0.02);
  b.box(tile, 2.9, 4.1, 0, FLOOR, -0.05, 0.02);

  // Waiting room.
  b.box(inner, -4.45, 0.95, FLOOR, 3.4, -5.2, -5);
  b.box(inner, 2.25, 4.45, FLOOR, 3.4, -5.2, -5);
  b.box(inner, 0.95, 2.25, 2.45, 3.4, -5.2, -5);
  b.box(inner, -4.45, 4.45, 3.38, 3.42, -7, -0.4);
  b.box(inner, -4.45, 4.45, FLOOR, 3.4, -7, -6.9);
  b.box(innerGreen, -4.45, 0.9, FLOOR, 1.25, -5.02, -4.97);
  b.box(innerGreen, 2.3, 4.45, FLOOR, 1.25, -5.02, -4.97);
  b.box(wood, -4.45, 0.9, 1.25, 1.31, -5.02, -4.95);
  b.box(wood, 2.3, 4.45, 1.25, 1.31, -5.02, -4.95);
  for (const x of [-3, -0.6, 2.9]) b.box(panel, x - 0.55, x + 0.55, 3.34, 3.37, -3.2, -2);
  // Reception desk with a monitor.
  b.box(wood, -1.9, 0.3, FLOOR, 1.12, -3.5, -2.95);
  b.box(trim, -2, 0.4, 1.12, 1.18, -3.58, -2.85);
  b.box(tile, -1.75, 0.15, 0.4, 0.95, -2.95, -2.92);
  b.box(frame, -1.6, -1, 1.32, 1.7, -3.4, -3.36);
  b.box(frame, -1.33, -1.27, 1.18, 1.35, -3.4, -3.36);
  // Shelf with files, and a wall clock.
  b.box(wood, -2, 0.2, 2.1, 2.14, -5, -4.7);
  for (let i = 0; i < 17; i++) b.box([tile, pot, trim, wood][i % 4], -1.9 + i * 0.12, -1.81 + i * 0.12, 2.14, 2.42 + (i % 3) * 0.04, -4.98, -4.75);
  b.add(trim, new THREE.CylinderGeometry(0.2, 0.2, 0.04, 28).rotateX(Math.PI / 2), 0.55, 2.62, -4.96);
  // Waiting chairs.
  for (const x of [-3.75, -3.1, 3.2, 3.8]) {
    const z = x < 0 ? -2.4 : -3.6;
    b.box(tile, x - 0.23, x + 0.23, FLOOR + 0.42, FLOOR + 0.47, z - 0.22, z + 0.24);
    b.box(tile, x - 0.23, x + 0.23, FLOOR + 0.55, FLOOR + 0.95, z - 0.27, z - 0.23);
    for (const s of [-0.2, 0.2]) b.box(steel, x + s - 0.015, x + s + 0.015, FLOOR, FLOOR + 0.6, z - 0.25, z - 0.22).box(steel, x + s - 0.015, x + s + 0.015, FLOOR, FLOOR + 0.42, z + 0.18, z + 0.21);
  }

  // Lamps over the board.
  for (const x of [-3, -1, 1, 3]) {
    b.add(frame, tube([[x, 5.62, 0.1], [x, 5.86, 0.45], [x, 5.9, 0.85], [x, 5.74, 1.02]], 0.02), 0, 0, 0);
    b.add(frame, new THREE.CylinderGeometry(0.05, 0.15, 0.17, 20, 1, false), x, 5.66, 1.04);
    b.add(panel, new THREE.SphereGeometry(0.065, 14, 10), x, 5.57, 1.04);
  }

  // Planters by the piers, with snake plants.
  for (const x of [-4.4, 3.5, 4.4]) {
    b.add(pot, new THREE.LatheGeometry([[0, 0], [0.19, 0], [0.27, 0.44], [0.3, 0.44], [0.3, 0.5], [0.24, 0.5], [0.22, 0.42], [0, 0.42]].map(([r, y]) => new THREE.Vector2(r, y)), 24), x, 0, 0.5);
    for (let i = 0; i < 15; i++) {
      const h = 0.45 + rand() * 0.5;
      const g = new THREE.ConeGeometry(0.05, h, 5).scale(1, 1, 0.35).translate(0, h / 2, 0).rotateY(rand() * 3).rotateX((rand() - 0.5) * 0.5).rotateZ((rand() - 0.5) * 0.5);
      b.add(leaf, g, x + (rand() - 0.5) * 0.24, 0.42, 0.5 + (rand() - 0.5) * 0.24);
    }
  }

  // Bench under the window.
  for (let i = 0; i < 4; i++) b.box(wood, -3.6, -1.7, 0.43, 0.47, 0.42 + i * 0.12, 0.52 + i * 0.12);
  for (let i = 0; i < 3; i++) b.box(wood, -3.6, -1.7, 0.6 + i * 0.13, 0.7 + i * 0.13, 0.32, 0.36);
  for (const x of [-3.4, -1.9]) b.box(frame, x - 0.03, x + 0.03, 0, 0.95, 0.27, 0.32).box(frame, x - 0.03, x + 0.03, 0, 0.43, 0.82, 0.87).box(frame, x - 0.03, x + 0.03, 0.39, 0.43, 0.3, 0.87);

  // Lit cross on the parapet.
  const cross = glow('#25d07c', 1.35);
  b.box(cross, -0.075, 0.075, 8.47, 8.91, -0.06, 0.02);
  b.box(cross, -0.22, 0.22, 8.615, 8.765, -0.06, 0.02);
  b.build(scene);

  const glass = new THREE.MeshBasicMaterial({ color: '#b9d6de', transparent: true, opacity: 0.07, depthWrite: false });
  const g = new Batch();
  g.box(glass, -4.05, 0.64, 0.24, 3.32, -0.155, -0.145);
  g.box(glass, 2.46, 4.05, 0.24, 3.32, -0.155, -0.145);
  g.box(glass, 0.7, 2.4, 2.7, 3.32, -0.155, -0.145);
  g.build(scene);
}

/** The board over the door: dark enamel, a lit edge, and raised letters that throw a halo behind them. */
function addSign(scene: THREE.Scene, { name, detail, font }: SignText) {
  const [w, h] = [8.5, 1.72];
  const [pw, ph] = [2560, 518];
  const group = new THREE.Group();
  group.position.set(0, 4.52, 0.12);

  const fit = (c: CanvasRenderingContext2D, text: string, weight: number, size: number, max: number) => {
    do c.font = `${weight} ${size}px ${font}`;
    while (c.measureText(text).width > max && (size -= 4) > 20);
  };
  const letters = (c: CanvasRenderingContext2D) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#fff';
    fit(c, name, 600, 262, pw - 260);
    c.fillText(name, pw / 2, detail ? 208 : ph / 2);
    if (!detail) return;
    fit(c, detail, 500, 92, pw - 300);
    c.fillText(detail, pw / 2, 402);
  };

  const b = new Batch();
  const enamel = std('#0d4634', 0.32, 0.1);
  const brass = std('#c89b55', 0.32, 0.85);
  b.add(enamel, new RoundedBoxGeometry(w, h, 0.2, 4, 0.05), 0, 0, 0.1);
  for (const s of [-1, 1]) {
    b.box(brass, -w / 2 - 0.05, w / 2 + 0.05, (s * h) / 2 - 0.04, (s * h) / 2 + 0.04, 0, 0.27);
    b.box(brass, (s * w) / 2 - 0.05, (s * w) / 2 + 0.05, -h / 2, h / 2, 0, 0.27);
  }
  const strip = glow('#ffcb74', 1.35);
  for (const s of [-1, 1]) {
    b.box(strip, -w / 2 + 0.14, w / 2 - 0.14, s * (h / 2 - 0.13) - 0.011, s * (h / 2 - 0.13) + 0.011, 0.2, 0.225);
    b.box(strip, s * (w / 2 - 0.13) - 0.011, s * (w / 2 - 0.13) + 0.011, -h / 2 + 0.13, h / 2 - 0.13, 0.2, 0.225);
  }
  b.build(group);

  const plane = new THREE.PlaneGeometry(w, h);
  const halo = new THREE.Mesh(
    plane,
    new THREE.MeshBasicMaterial({
      map: paint(pw / 2, ph / 2, (c) => {
        c.scale(0.5, 0.5);
        c.filter = 'blur(16px)';
        letters(c);
        letters(c);
      }),
      color: '#ffab45',
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.position.z = 0.206;
  group.add(halo);

  // The same lettering stacked a centimetre apart gives solid letters in any script the page font can draw.
  const face = paint(pw, ph, letters);
  const side = new THREE.MeshStandardMaterial({ map: face, alphaTest: 0.5, color: '#b98439', roughness: 0.4, metalness: 0.4 });
  const layers = 18;
  for (let i = 0; i < layers; i++) {
    const top = i === layers - 1;
    const m = new THREE.Mesh(plane, top ? new THREE.MeshBasicMaterial({ map: face, transparent: true, color: new THREE.Color('#fff0cb').multiplyScalar(1.32) }) : side);
    m.position.z = 0.215 + i * 0.011;
    if (top) m.renderOrder = 2;
    group.add(m);
  }
  scene.add(group);
}

function addNeighbours(scene: THREE.Scene, rand: () => number) {
  const b = new Batch();
  const ochre = std('#c98f62', 0.9);
  const rose = std('#b98378', 0.9);
  const pale = std('#d8cbb6', 0.9);
  const trim = std('#e8dcc6', 0.8);
  const metal = std('#5b6a70', 0.5, 0.5);
  const dark = std('#2b2725', 0.6);
  const lit = glow('#ffc878', 1.05);

  // Right: a taller building with a closed shutter and balconies.
  b.box(ochre, 5, 16, 0, 11, -9, -0.5);
  b.box(trim, 4.95, 16, 3.5, 3.7, -0.6, -0.3);
  for (let i = 0; i < 22; i++) b.box(metal, 5.7, 9.4, 0.05 + i * 0.13, 0.15 + i * 0.13, -0.52, -0.44);
  for (const y of [4.4, 7.7])
    for (const x of [6.1, 9.3, 12.5]) {
      b.box(lit, x - 0.6, x + 0.6, y, y + 1.9, -0.51, -0.49);
      b.box(dark, x - 0.03, x + 0.03, y, y + 1.9, -0.5, -0.46);
      b.box(trim, x - 1.1, x + 1.1, y - 0.2, y - 0.05, -0.5, 0.35);
      for (let i = 0; i <= 14; i++) b.box(dark, x - 1.05 + i * 0.15, x - 1.03 + i * 0.15, y - 0.05, y + 0.85, 0.28, 0.3);
      b.box(dark, x - 1.1, x + 1.1, y + 0.85, y + 0.9, 0.26, 0.32);
    }

  // Left: a garden wall with a gate, and a low house set back behind it.
  b.box(pale, -40, -5.1, 0, 1.55, -0.6, -0.36);
  b.box(trim, -40, -5.05, 1.55, 1.65, -0.68, -0.28);
  for (let x = -8; x > -40; x -= 3.2) b.box(trim, x - 0.17, x + 0.17, 0, 1.85, -0.72, -0.24);
  b.box(rose, -19, -6.2, 0, 3.7, -14, -8);
  b.box(trim, -19.3, -5.9, 3.7, 3.9, -14.2, -7.6);
  for (const x of [-8, -11.2, -14.4, -17.4]) {
    b.box(lit, x - 0.6, x + 0.6, 1.7, 3, -8.01, -7.98);
    b.box(dark, x - 0.03, x + 0.03, 1.7, 3, -7.99, -7.95);
    b.box(dark, x - 0.6, x + 0.6, 2.4, 2.45, -7.99, -7.95);
  }

  // Street lamps.
  const pole = std('#34393b', 0.45, 0.6);
  const bulb = glow('#ffe1ab', 2.6);
  for (const x of [-5, 8.4]) {
    b.add(pole, new THREE.CylinderGeometry(0.05, 0.085, 5.4, 16), x, 2.7, 3.85);
    b.add(pole, new THREE.CylinderGeometry(0.13, 0.17, 0.5, 16), x, 0.25, 3.85);
    b.add(pole, tube([[x, 5.3, 3.85], [x, 5.75, 3.7], [x, 5.82, 3.3], [x, 5.62, 3]], 0.035), 0, 0, 0);
    b.add(pole, new THREE.CylinderGeometry(0.06, 0.24, 0.2, 24), x, 5.54, 3);
    b.add(bulb, new THREE.SphereGeometry(0.11, 18, 12), x, 5.42, 3);
  }
  b.build(scene);

  // The town in the distance, fading into the evening.
  const windows = paint(256, 512, (c, w, h) => {
    c.fillStyle = '#4c4d63';
    c.fillRect(0, 0, w, h);
    for (let y = 14; y < h; y += 26)
      for (let x = 12; x < w; x += 24) {
        c.fillStyle = rand() > 0.62 ? '#ffc983' : '#3d3e54';
        c.fillRect(x, y, 11, 14);
      }
  });
  const far = new THREE.MeshBasicMaterial({ map: windows });
  const plain = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 26; i++) {
    const h = 5 + rand() * 9;
    const m = new THREE.Mesh(plain, far);
    m.scale.set(4 + rand() * 6, h, 5);
    m.position.set(-72 + i * 5.4 + rand() * 3, h / 2, -52 - rand() * 26);
    scene.add(m);
  }
}

function addTeaStall(scene: THREE.Scene) {
  const b = new Batch();
  const blue = std('#27647a', 0.6);
  const wood = std('#7b4d2c', 0.7);
  const steel = std('#c4c7c4', 0.25, 0.9);
  const cloth = std('#c2492f', 0.85, 0, { side: THREE.DoubleSide });
  const cream = std('#efe3c8', 0.85, 0, { side: THREE.DoubleSide });
  const [x, z] = [-9.3, 0.75];
  b.box(blue, x - 0.95, x + 0.95, 0.38, 0.95, z - 0.4, z + 0.4);
  b.box(wood, x - 1.05, x + 1.05, 0.95, 1, z - 0.5, z + 0.5);
  for (const s of [-0.6, 0.6]) {
    b.add(wood, new THREE.TorusGeometry(0.3, 0.035, 8, 30), x + s, 0.34, z + 0.45);
    for (let i = 0; i < 4; i++) b.add(wood, new THREE.CylinderGeometry(0.014, 0.014, 0.58, 6).rotateZ((i * Math.PI) / 4), x + s, 0.34, z + 0.45);
  }
  for (const sx of [-1, 1]) for (const sz of [-0.45, 0.45]) b.box(wood, x + sx - 0.025, x + sx + 0.025, 1, 2.15, z + sz - 0.025, z + sz + 0.025);
  for (let i = 0; i < 10; i++) {
    const g = new THREE.BoxGeometry(0.24, 0.03, 1.5).rotateX(0.16);
    b.add(i % 2 ? cream : cloth, g, x - 1.08 + i * 0.24, 2.24, z + 0.05);
    b.box(i % 2 ? cream : cloth, x - 1.2 + i * 0.24, x - 0.96 + i * 0.24, 1.98, 2.13, z + 0.78, z + 0.8);
  }
  b.add(steel, new THREE.SphereGeometry(0.17, 24, 16).scale(1, 0.85, 1), x - 0.4, 1.15, z);
  b.add(steel, new THREE.CylinderGeometry(0.02, 0.03, 0.2, 10).rotateZ(-0.9), x - 0.2, 1.2, z);
  b.add(steel, new THREE.CylinderGeometry(0.15, 0.13, 0.26, 24), x + 0.12, 1.13, z);
  for (let i = 0; i < 5; i++) b.add(cream, new THREE.CylinderGeometry(0.035, 0.026, 0.09, 12), x + 0.45 + (i % 3) * 0.13, 1.045, z + 0.2 - Math.floor(i / 3) * 0.14);
  b.add(glow('#ffe0a0', 1.8), new THREE.SphereGeometry(0.055, 14, 10), x + 0.1, 1.92, z);
  b.build(scene);
}

function addTree(scene: THREE.Scene, rand: () => number, x: number, z: number, h: number, size: number) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  const bark = std('#4f3b2c', 0.95);
  const b = new Batch();
  b.add(bark, tube([[0, -0.1, 0], [0.06, h * 0.25, 0.03], [-0.05, h * 0.5, 0], [0.04, h * 0.8, 0]], 0.085 * size));
  const heads: THREE.Vector3[] = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const r = i ? (0.55 + rand() * 0.75) * size : 0;
    const p = new THREE.Vector3(Math.cos(a) * r, h * 0.82 + (rand() - 0.25) * 1.3 * size, Math.sin(a) * r * 0.8);
    heads.push(p);
    b.add(bark, tube([[0, h * 0.5, 0], [p.x * 0.4, h * 0.66, p.z * 0.4], [p.x, p.y, p.z]], 0.028 * size, 10));
  }
  b.build(tree);
  const count = Math.round(2600 * size);
  const leaves = new THREE.InstancedMesh(new THREE.CircleGeometry(0.1, 5).scale(0.6, 1.2, 1), std('#ffffff', 0.75, 0, { side: THREE.DoubleSide }), count);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const head = heads[i % heads.length];
    const dir = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
    const r = Math.cbrt(rand()) * 0.78 * size;
    o.position.copy(head).addScaledVector(dir, r);
    o.position.y -= 0.12 * r;
    o.rotation.set(rand() * 6, rand() * 6, rand() * 6);
    o.scale.setScalar(0.7 + rand() * 0.7);
    o.updateMatrix();
    leaves.setMatrixAt(i, o.matrix);
    leaves.setColorAt(i, c.setHSL(0.27 + rand() * 0.08, 0.36 + rand() * 0.15, 0.17 + rand() * 0.15 + dir.y * 0.05));
  }
  leaves.castShadow = true;
  leaves.receiveShadow = true;
  tree.add(leaves);
  scene.add(tree);
  return tree;
}

type Point = [number, number, number];

/** Sends a person along a path, facing the way they go. Starts again once they have been out of sight for `rest` metres. */
function follow(scene: THREE.Scene, look: Look, points: Point[], speed: number, start: number, rest = 0) {
  const person = new Person(look, start * 5);
  scene.add(person.root);
  const path = new THREE.CurvePath<THREE.Vector3>();
  const v = points.map((p) => new THREE.Vector3(...p));
  // Corners are rounded so nobody turns on the spot.
  let from = v[0];
  for (let i = 1; i < v.length; i++) {
    if (i === v.length - 1) {
      path.add(new THREE.LineCurve3(from, v[i]));
      break;
    }
    const r = Math.min(0.7, v[i].distanceTo(from) / 2, v[i].distanceTo(v[i + 1]) / 2);
    const into = v[i].clone().add(from.clone().sub(v[i]).setLength(r));
    const out = v[i].clone().add(v[i + 1].clone().sub(v[i]).setLength(r));
    path.add(new THREE.LineCurve3(from, into));
    path.add(new THREE.QuadraticBezierCurve3(into, v[i], out));
    from = out;
  }
  const length = path.getLength();
  let at = start * (length + rest);
  return (dt: number) => {
    at = (at + dt * speed) % (length + rest);
    person.root.visible = at < length;
    if (at >= length) return;
    // The curve has no value exactly at its ends.
    const u = THREE.MathUtils.clamp(at / length, 0.001, 0.999);
    path.getPointAt(u, person.root.position);
    const t = path.getTangentAt(u);
    person.root.rotation.y = Math.atan2(t.x, t.z);
    person.walk(dt * speed);
  };
}

function addPeople(scene: THREE.Scene) {
  const S = ['#8a5a3c', '#a56f4b', '#c08a62', '#6f452d'];
  const black = '#1d1715';
  const along = (z: number, right: boolean): Point[] => (right ? [[-19, 0, z], [11, 0, z]] : [[11, 0, z], [-19, 0, z]]);
  const inside: Point[] = [[1.5, FLOOR, -0.2], [1.6, FLOOR, -4.4], [1.6, FLOOR, -6.4], [-3, FLOOR, -6.4]];

  const walkers = [
    follow(scene, { skin: S[1], hair: black, top: '#a32c4d', bottom: '#a32c4d', wear: 'saree', drape: '#e0a83c', bun: true, bag: '#5a3722', height: 1.6 }, along(2.35, true), 1.12, 0.44),
    follow(scene, { skin: S[0], hair: black, top: '#5f86ad', bottom: '#2c3140', wear: 'shirt', bag: '#3b2a20', height: 1.76 }, along(3.0, false), 1.34, 0.36),
    follow(scene, { skin: S[2], hair: '#d9d5cc', top: '#efe6d3', bottom: '#efe6d3', wear: 'kurta', height: 1.68 }, along(1.85, false), 0.86, 0.72),
    follow(scene, { skin: S[1], hair: black, top: '#2f7f74', bottom: '#e6d9bf', wear: 'kurta', drape: '#e8b04e', bun: true, height: 1.62 }, along(2.7, true), 1.2, 0.12),
    follow(scene, { skin: S[3], hair: black, top: '#d6782f', bottom: '#3a4a63', wear: 'shirt', height: 1.72 }, along(3.3, true), 1.42, 0.8),
    // A patient going in, and one coming out.
    follow(scene, { skin: S[1], hair: black, top: '#7b5aa0', bottom: '#2f2c3a', wear: 'kurta', bag: '#a4522f', height: 1.64 }, [[-19, 0, 2.15], [1.5, 0, 2.15], [1.5, 0, 0.85], [1.5, FLOOR, 0.6], ...inside], 1.1, 0.5, 3),
    follow(scene, { skin: S[0], hair: black, top: '#c9d2c4', bottom: '#4a3a30', wear: 'shirt', height: 1.74 }, [...inside.toReversed(), [1.5, FLOOR, 0.6], [1.5, 0, 0.85], [1.5, 0, 2.55], [11, 0, 2.55]], 1.2, 0.42, 6),
  ];

  const place = (look: Look, x: number, y: number, z: number, turn: number, pose: (p: Person) => void) => {
    const p = new Person(look);
    p.root.position.set(x, y, z);
    p.root.rotation.y = turn;
    pose(p);
    scene.add(p.root);
  };
  // Reception, the doctor, and people waiting.
  place({ skin: S[2], hair: black, top: '#2f7f74', bottom: '#2c3140', wear: 'shirt', bun: true, height: 1.64 }, -0.9, FLOOR, -4, 0.1, (p) => p.reach());
  place({ skin: S[1], hair: black, top: '#fbfaf5', bottom: '#30343c', wear: 'coat', height: 1.78 }, 0.62, FLOOR, -2.3, 0.35, (p) => p.reach(-0.35, -1.5));
  place({ skin: S[0], hair: black, top: '#b9582f', bottom: '#39414c', wear: 'shirt' }, -3.75, FLOOR, -2.4, 0.15, (p) => p.sit());
  place({ skin: S[1], hair: '#c9c4ba', top: '#6b86a8', bottom: '#d8ccb4', wear: 'shirt', height: 1.62 }, 3.8, FLOOR, -3.6, -0.3, (p) => p.sit());
  place({ skin: S[2], hair: '#cfcac0', top: '#e9dfc8', bottom: '#8a7a66', wear: 'shirt', height: 1.66 }, -3.1, 0, 0.6, 0.2, (p) => p.sit());
  // The tea seller and a customer.
  place({ skin: S[3], hair: black, top: '#d8c9a4', bottom: '#4b4038', wear: 'shirt', height: 1.7 }, -9.4, 0, 0.06, 0.1, (p) => p.reach(-0.7, -0.6));
  place({ skin: S[1], hair: black, top: '#38608a', bottom: '#2a2d33', wear: 'shirt', height: 1.75 }, -7.95, 0, 0.95, -1.4, (p) => p.reach(-0.3, -1.7));
  return walkers;
}

function addTraffic(scene: THREE.Scene) {
  const tyre = std('#17181a', 0.85);
  const hub = std('#c9cccb', 0.3, 0.8);
  const glass = std('#182027', 0.08, 0.6);
  const chrome = std('#c9cccb', 0.25, 0.9);
  const seat = std('#241f1d', 0.8);
  const head = glow('#fff0cf', 3);
  const tail = glow('#ff3524', 1.8);

  const wheelSet = (parent: THREE.Object3D, r: number, w: number, spots: [number, number][]) =>
    spots.map(([x, z]) => {
      const g = new THREE.Group();
      g.position.set(x, r, z);
      const b = new Batch();
      b.add(tyre, new THREE.CylinderGeometry(r, r, w, 28).rotateX(Math.PI / 2));
      b.add(hub, new THREE.CylinderGeometry(r * 0.6, r * 0.6, w + 0.015, 24).rotateX(Math.PI / 2));
      for (let i = 0; i < 5; i++) b.add(tyre, new THREE.BoxGeometry(r * 0.13, r * 0.42, w + 0.02).translate(0, r * 0.34, 0).rotateZ((i * Math.PI * 2) / 5));
      b.build(g);
      parent.add(g);
      return { g, r };
    });

  // All vehicles are drawn facing +x.
  const car = (color: string) => {
    const v = new THREE.Group();
    const body = std(color, 0.28, 0.35);
    const b = new Batch();
    b.add(body, slab([[-1.96, 0.36], [-2.06, 0.6], [-1.98, 0.86], [-1.7, 0.95], [-0.8, 0.97], [0.3, 0.97], [1, 0.92], [1.6, 0.82], [1.96, 0.66], [2.03, 0.46], [1.94, 0.31], [1.5, 0.26], [0, 0.25], [-1.5, 0.26]], 1.68, 0.09, true));
    b.add(glass, slab([[-1.62, 0.9], [-1.34, 1.24], [-0.95, 1.42], [-0.4, 1.47], [0.1, 1.44], [0.5, 1.3], [1.05, 0.9], [0, 0.84]], 1.42, 0.07, true));
    b.add(body, slab([[-1.16, 1.37], [-0.8, 1.48], [-0.4, 1.52], [0.05, 1.49], [0.38, 1.38], [0, 1.43], [-0.4, 1.46], [-0.8, 1.42]], 1.3, 0.03, true));
    for (const x of [-0.95, -0.22, 0.62]) b.add(body, new THREE.BoxGeometry(0.05, 0.5, 1.43).rotateZ(x > 0 ? 0.55 : x < -0.5 ? -0.5 : 0), x, 1.17, 0);
    for (const x of [-1.25, 1.27]) b.add(tyre, new THREE.CylinderGeometry(0.35, 0.35, 1.7, 30).rotateX(Math.PI / 2), x, 0.39, 0);
    for (const x of [-0.98, -0.2, 0.72]) b.box(tyre, x - 0.006, x + 0.006, 0.42, 0.9, -0.845, 0.845);
    for (const x of [-0.5, 0.28]) b.box(chrome, x - 0.09, x + 0.09, 0.79, 0.815, -0.86, 0.86);
    for (const z of [-0.6, 0.6]) {
      b.add(head, new THREE.SphereGeometry(0.1, 14, 10).scale(0.5, 0.8, 1.5), 1.95, 0.68, z);
      b.add(tail, new THREE.BoxGeometry(0.06, 0.14, 0.3), -2.06, 0.78, z);
    }
    b.box(chrome, 1.98, 2.06, 0.42, 0.52, -0.5, 0.5);
    b.build(v);
    return { v, wheels: wheelSet(v, 0.31, 0.2, [[-1.25, 0.76], [1.27, 0.76], [-1.25, -0.76], [1.27, -0.76]]), length: 4.1 };
  };

  const auto = () => {
    const v = new THREE.Group();
    const green = std('#1f7a45', 0.4, 0.1);
    const yellow = std('#f0b81f', 0.5);
    const b = new Batch();
    b.add(green, slab([[-1.25, 0.32], [-1.3, 0.9], [-0.35, 0.92], [-0.28, 0.42], [0.42, 0.42], [0.62, 0.98], [0.98, 0.94], [1.2, 0.6], [1.12, 0.34], [0.3, 0.26]], 1.24, 0.05));
    b.add(yellow, slab([[-1.32, 0.95], [-1.3, 1.5], [-1.1, 1.74], [0.3, 1.76], [0.62, 1.62], [0.58, 1.54], [0.3, 1.63], [-0.45, 1.62], [-0.52, 0.95]], 1.26, 0.05));
    b.add(glass, new THREE.BoxGeometry(0.03, 0.62, 1.06).rotateZ(0.2), 0.68, 1.28, 0);
    b.add(seat, new THREE.BoxGeometry(0.5, 0.16, 1.05), -0.6, 0.72, 0);
    b.add(seat, new THREE.BoxGeometry(0.36, 0.3, 0.5), 0.12, 0.55, 0);
    for (const z of [-0.56, 0.56]) b.add(chrome, tube([[0.64, 0.95, z], [0.56, 1.6, z]], 0.02, 4));
    b.add(head, new THREE.SphereGeometry(0.1, 16, 12).scale(0.6, 1, 1), 1.12, 0.74, 0);
    for (const z of [-0.5, 0.5]) b.add(tail, new THREE.BoxGeometry(0.04, 0.12, 0.12), -1.32, 0.6, z);
    b.build(v);
    const driver = new Person({ skin: '#7a4d33', hair: '#1d1715', top: '#b79a62', bottom: '#5b503f', wear: 'shirt', height: 1.6 });
    driver.root.position.set(0.1, 0.22, 0);
    driver.root.rotation.y = Math.PI / 2;
    driver.sit(0.42);
    v.add(driver.root);
    return { v, wheels: wheelSet(v, 0.21, 0.1, [[-0.85, 0.56], [-0.85, -0.56], [0.9, 0]]), length: 2.6 };
  };

  const scooter = (color: string, rider: boolean) => {
    const v = new THREE.Group();
    const body = std(color, 0.3, 0.2);
    const b = new Batch();
    b.add(body, slab([[-0.78, 0.48], [-0.72, 0.72], [-0.1, 0.72], [0, 0.4], [0.3, 0.34], [0.42, 0.9], [0.5, 0.9], [0.52, 0.3], [0.1, 0.22], [-0.45, 0.28]], 0.3, 0.05));
    b.add(seat, new RoundedBoxGeometry(0.68, 0.1, 0.27, 3, 0.04), -0.38, 0.79, 0);
    b.add(chrome, tube([[0.6, 0.25, 0], [0.42, 1.0, 0]], 0.025, 4));
    b.add(seat, new THREE.CylinderGeometry(0.02, 0.02, 0.62, 10).rotateX(Math.PI / 2), 0.4, 1.01, 0);
    b.add(rider ? head : chrome, new THREE.SphereGeometry(0.075, 14, 10).scale(0.6, 1, 1), 0.5, 0.95, 0);
    b.add(rider ? tail : seat, new THREE.BoxGeometry(0.04, 0.07, 0.15), -0.81, 0.66, 0);
    b.build(v);
    if (rider) {
      const p = new Person({ skin: '#a56f4b', hair: '#b0382a', top: '#3e6f8f', bottom: '#2b2d33', wear: 'shirt' });
      p.root.position.set(-0.28, 0.35, 0);
      p.root.rotation.y = Math.PI / 2;
      p.sit(0.46);
      p.reach(-1.05, -0.35);
      v.add(p.root);
    }
    return { v, wheels: wheelSet(v, 0.23, 0.09, [[-0.55, 0], [0.62, 0]]), length: 1.6 };
  };

  // Parked at the kerb.
  for (const [x, color] of [[4.1, '#b5342b'], [5.2, '#e7e2d6']] as const) {
    const { v } = scooter(color, false);
    v.position.set(x, 0, 3.45);
    v.rotation.set(-0.1, 1.15, 0);
    scene.add(v);
  }

  const shade = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    map: paint(128, 64, (c, w, h) => {
      c.scale(w, h);
      const g = c.createRadialGradient(0.5, 0.5, 0.1, 0.5, 0.5, 0.5);
      g.addColorStop(0, 'rgb(6 6 12 / 0.75)');
      g.addColorStop(1, 'rgb(6 6 12 / 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 1, 1);
    }),
  });

  const run = ({ v, wheels, length }: ReturnType<typeof car>, z: number, dir: 1 | -1, speed: number, start: number, loop: number) => {
    v.rotation.y = dir > 0 ? 0 : Math.PI;
    v.position.set(0, ROAD, z);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(length * 1.25, length > 2 ? 2.5 : 1).rotateX(-Math.PI / 2), shade);
    under.position.y = 0.015;
    v.add(under);
    scene.add(v);
    let at = start * loop;
    return (dt: number) => {
      at = (at + dt * speed) % loop;
      v.position.x = dir * (at - 26);
      v.visible = at < 48;
      wheels.forEach(({ g, r }) => (g.rotation.z -= (dt * speed) / r));
    };
  };
  // India drives on the left, so the lane beside the clinic runs from left to right as seen from across the road.
  return [
    run(auto(), 6, 1, 4.6, 0.24, 92),
    run(car('#8c2f2a'), 6.1, 1, 6.6, 0.75, 132),
    run(scooter('#2f6f8f', true), 9.5, -1, 6.2, 0.2, 124),
  ];
}
