import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** People built from a few shared shapes, in metres. Each faces +z and walks with bending knees. */

export interface Look {
  skin: string;
  hair: string;
  top: string;
  bottom: string;
  wear: 'shirt' | 'kurta' | 'saree' | 'coat';
  drape?: string;
  bag?: string;
  bun?: boolean;
  height?: number;
}

/** One material for everybody; the colours are stored on the shapes, so a person costs few draw calls. */
const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });

/** Joins the meshes sitting directly in `group` into one, with their colours painted onto the vertices. */
function joinMeshes(group: THREE.Object3D) {
  const meshes = group.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh);
  if (!meshes.length) return;
  const parts = meshes.map((m) => {
    m.updateMatrix();
    const g = m.geometry.toNonIndexed().applyMatrix4(m.matrix);
    g.deleteAttribute('uv');
    const { r, g: green, b } = (m.material as THREE.MeshStandardMaterial).color;
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([r, green, b], i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  });
  group.remove(...meshes);
  const mesh = new THREE.Mesh(mergeGeometries(parts), cloth);
  mesh.castShadow = true;
  group.add(mesh);
}

const THIGH = 0.43;
const SHIN = 0.41;
const FOOT = 0.07;

const mat = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
const profile = (points: [number, number][]) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 20);

const G = {
  thigh: new THREE.CapsuleGeometry(0.075, THIGH - 0.1, 4, 12).translate(0, -THIGH / 2, 0),
  shin: new THREE.CapsuleGeometry(0.056, SHIN - 0.07, 4, 12).translate(0, -SHIN / 2, 0),
  foot: new THREE.CapsuleGeometry(0.045, 0.15, 4, 10).rotateX(Math.PI / 2).scale(1, 0.8, 1).translate(0, -0.032, 0.06),
  torso: profile([[0, -0.04], [0.15, -0.03], [0.165, 0.05], [0.15, 0.2], [0.175, 0.36], [0.185, 0.45], [0.15, 0.53], [0.06, 0.575], [0, 0.58]]).scale(1.08, 1, 0.68),
  kurta: profile([[0.215, -0.42], [0.2, -0.2], [0.17, 0.04], [0.155, 0.08]]).scale(1.02, 1, 0.76),
  coat: profile([[0.225, -0.36], [0.2, -0.1], [0.185, 0.1], [0.2, 0.38], [0.2, 0.47], [0.15, 0.55], [0.07, 0.585]]).scale(1.08, 1, 0.74),
  skirt: profile([[0.3, -0.85], [0.245, -0.5], [0.185, -0.08], [0.158, 0.08]]).scale(1.02, 1, 0.8),
  neck: new THREE.CylinderGeometry(0.048, 0.055, 0.12, 12),
  head: new THREE.SphereGeometry(0.105, 24, 18).scale(0.88, 1.14, 0.98),
  hair: new THREE.SphereGeometry(0.113, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56).rotateX(-0.6).scale(0.93, 1.12, 1.02),
  bun: new THREE.SphereGeometry(0.055, 14, 10),
  nose: new THREE.SphereGeometry(0.016, 8, 6),
  upper: new THREE.CapsuleGeometry(0.045, 0.2, 4, 10).translate(0, -0.13, 0),
  fore: new THREE.CapsuleGeometry(0.036, 0.19, 4, 10).translate(0, -0.12, 0),
  hand: new THREE.SphereGeometry(0.04, 10, 8).scale(0.8, 1.25, 0.9),
  drape: new THREE.TorusGeometry(0.3, 0.035, 8, 30, Math.PI * 1.05).scale(0.62, 1, 0.7),
  bag: new THREE.BoxGeometry(0.09, 0.24, 0.28),
};

export class Person {
  readonly root = new THREE.Group();
  private hips = new THREE.Group();
  private chest = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group; ankle: THREE.Group }[] = [];
  private arms: { shoulder: THREE.Group; elbow: THREE.Group }[] = [];
  private phase: number;
  private scale: number;
  private swing: number;

  constructor(look: Look, phase = 0) {
    this.phase = phase;
    this.scale = (look.height ?? 1.7) / 1.7;
    // A saree keeps the steps short.
    this.swing = look.wear === 'saree' ? 0.5 : 1;
    this.root.scale.setScalar(this.scale);
    const skin = mat(look.skin, 0.65);
    const top = mat(look.top);
    const bottom = mat(look.bottom);
    const hair = mat(look.hair, 0.55);
    const shoe = mat('#2a211c', 0.5);
    const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    this.root.add(this.hips);
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.085, 0, 0);
      const knee = new THREE.Group();
      knee.position.y = -THIGH;
      const ankle = new THREE.Group();
      ankle.position.y = -SHIN;
      add(hip, G.thigh, bottom);
      add(knee, G.shin, bottom);
      add(ankle, G.foot, shoe);
      knee.add(ankle);
      hip.add(knee);
      this.hips.add(hip);
      this.legs.push({ hip, knee, ankle });
    }

    this.hips.add(this.chest);
    add(this.chest, G.torso, look.wear === 'coat' ? mat('#8fb3c4') : top);
    if (look.wear === 'kurta') add(this.chest, G.kurta, top);
    if (look.wear === 'saree') add(this.chest, G.skirt, bottom);
    if (look.wear === 'coat') add(this.chest, G.coat, top);
    if (look.drape) add(this.chest, G.drape, mat(look.drape), 0.02, 0.26, 0).rotation.set(0.1, 0.1, -0.9);
    add(this.chest, G.neck, skin, 0, 0.61, 0);
    add(this.chest, G.head, skin, 0, 0.755, 0.012);
    add(this.chest, G.nose, skin, 0, 0.745, 0.118);
    add(this.chest, G.hair, hair, 0, 0.768, 0.002);
    if (look.bun) add(this.chest, G.bun, hair, 0, 0.77, -0.13);
    if (look.bag) add(this.chest, G.bag, mat(look.bag, 0.6), 0.25, -0.06, -0.02);

    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.205, 0.49, 0);
      shoulder.rotation.z = side * 0.09;
      const elbow = new THREE.Group();
      elbow.position.y = -0.27;
      add(shoulder, G.upper, top);
      add(elbow, G.fore, look.wear === 'coat' || look.wear === 'kurta' ? top : skin);
      add(elbow, G.hand, skin, 0, -0.27, 0);
      shoulder.add(elbow);
      this.chest.add(shoulder);
      this.arms.push({ shoulder, elbow });
    }
    const groups: THREE.Object3D[] = [];
    this.root.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) groups.push(o);
    });
    groups.forEach(joinMeshes);
    this.stand();
  }

  /** Moves the legs for `distance` metres of walking. */
  walk(distance: number) {
    this.phase += ((distance / this.scale) * Math.PI * 2) / (1.42 * (this.swing < 1 ? 0.62 : 1));
    let reach = 0;
    this.legs.forEach((leg, i) => {
      const p = this.phase + i * Math.PI;
      const h = this.swing * 0.44 * Math.sin(p) + 0.04;
      const k = 0.08 + this.swing * 0.95 * Math.max(0, Math.cos(p - 0.25)) ** 1.5;
      leg.hip.rotation.x = -h;
      leg.knee.rotation.x = k;
      leg.ankle.rotation.x = (h - k) * 0.72;
      reach = Math.max(reach, THIGH * Math.cos(h) + SHIN * Math.cos(h - k));
      const s = Math.sin(p);
      this.arms[i].shoulder.rotation.x = this.swing * 0.42 * s;
      this.arms[i].elbow.rotation.x = -0.28 - 0.22 * Math.max(0, -s);
    });
    this.hips.position.y = reach + FOOT;
    this.chest.rotation.y = 0.07 * Math.sin(this.phase);
    this.chest.rotation.x = 0.035;
  }

  stand() {
    this.legs.forEach((l) => {
      l.hip.rotation.x = l.knee.rotation.x = l.ankle.rotation.x = 0;
    });
    this.arms.forEach((a) => {
      a.shoulder.rotation.x = 0.03;
      a.elbow.rotation.x = -0.18;
    });
    this.hips.position.y = THIGH + SHIN + FOOT;
    this.chest.rotation.set(0, 0, 0);
  }

  sit(seat = 0.46) {
    this.legs.forEach((l) => {
      l.hip.rotation.x = -1.5;
      l.knee.rotation.x = 1.5;
      l.ankle.rotation.x = 0;
    });
    this.arms.forEach((a) => {
      a.shoulder.rotation.x = -0.5;
      a.elbow.rotation.x = -0.9;
    });
    this.hips.position.y = seat / this.scale + 0.08;
  }

  /** Arms forward, as when typing or holding handlebars. */
  reach(shoulder = -0.75, elbow = -0.75) {
    this.arms.forEach((a) => {
      a.shoulder.rotation.x = shoulder;
      a.elbow.rotation.x = elbow;
    });
  }
}
