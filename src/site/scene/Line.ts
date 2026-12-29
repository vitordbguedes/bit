import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { blankCard, cardFace, grain, label, sheetFace, stripes, wordFace } from './textures';

/** What the scene needs to know about one answer. Everything comes from the engine's own trace. */
export interface Work {
  words: { text: string; weight: number }[];
  /** How many records the base has. */
  records: number;
  /** The best ranked records: position in the base, passage and score. */
  ranked: { at: number; text: string; score: number }[];
  confidence: number;
  threshold: number;
  /** The gate opens: there was enough proof and no rule against answering. */
  passes: boolean;
  sheet: { title: string; passages: { text: string; cited: boolean }[] };
  percent: (n: number) => string;
}

const STATION = [0, 11, 22, 32] as const;
const VIEW = [
  { eye: [1.1, 2.3, 8.2], look: [0, 0.8, 0] },
  { eye: [3.9, 4.9, 8.9], look: [0.1, 1.15, -0.2] },
  { eye: [-2.2, 3.1, 11.2], look: [-0.75, 1.75, 0] },
  { eye: [1.9, 3, 9.2], look: [0, 2.15, 0] },
] as const;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A production line for one answer: words come in, proof is found, checked at the gate and handed over. */
export class Line {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
  private readonly key = new THREE.SpotLight('#fff6df', 260, 40, 0.62, 0.7, 2);
  private readonly rim = new THREE.PointLight('#ffd90f', 40, 16, 2);
  private readonly graphite: THREE.MeshStandardMaterial;
  private readonly metal: THREE.MeshStandardMaterial;
  private readonly yellow: THREE.MeshStandardMaterial;
  private readonly paperBump = grain(256, 1, 150, 255, 3);
  private work: THREE.Group | undefined;
  private animate: (p: number) => void = () => undefined;
  private at = 0;
  private target = 0;
  private frame = 0;
  private visible = false;
  private narrow = false;

  constructor(
    private readonly host: HTMLElement,
    private readonly still: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    host.append(this.renderer.domElement);

    this.scene.background = new THREE.Color('#0c0d0a');
    this.scene.fog = new THREE.Fog('#0c0d0a', 11, 27);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.32;
    pmrem.dispose();

    const fine = grain(512, 1, 90, 255);
    const brushed = grain(512, 90, 70, 255, 19);
    this.graphite = new THREE.MeshStandardMaterial({ color: '#2a2b23', roughness: 0.72, metalness: 0.35, bumpMap: fine, bumpScale: 0.6, roughnessMap: fine });
    this.metal = new THREE.MeshStandardMaterial({ color: '#a9aa9e', roughness: 0.5, metalness: 0.95, bumpMap: brushed, bumpScale: 0.35, roughnessMap: brushed });
    this.yellow = new THREE.MeshStandardMaterial({ color: '#ffd81f', roughness: 0.55, metalness: 0.05, bumpMap: fine, bumpScale: 0.4 });

    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.03;
    this.key.shadow.radius = 5;
    this.scene.add(this.key, this.key.target, this.rim, new THREE.HemisphereLight('#c9cdb8', '#14150f', 0.35));
    this.buildFloor();
  }

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0): THREE.Mesh {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    return m;
  }

  /** The belt and rails that run through the four stations. */
  private buildFloor() {
    const ground = grain(512, 1, 40, 200, 31);
    ground.repeat.set(24, 10);
    const floor = this.mesh(new THREE.PlaneGeometry(90, 36), new THREE.MeshStandardMaterial({ color: '#23241c', roughness: 0.95, metalness: 0.1, bumpMap: ground, bumpScale: 1.4, map: ground }), 16, -0.42, 0);
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);
    const slat = new RoundedBoxGeometry(0.46, 0.12, 2.7, 2, 0.03);
    const belt = new THREE.InstancedMesh(slat, this.graphite, 116);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 116; i++) belt.setMatrixAt(i, m.makeTranslation(-11 + i * 0.5, -0.07, 0));
    belt.receiveShadow = belt.castShadow = true;
    this.scene.add(belt);
    for (const z of [-1.5, 1.5]) {
      this.scene.add(this.mesh(new RoundedBoxGeometry(58, 0.16, 0.14, 2, 0.05), this.metal, 18, -0.02, z));
      this.scene.add(this.mesh(new THREE.BoxGeometry(58, 0.34, 0.08), this.graphite, 18, -0.25, z));
    }
    const bolt = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 12), this.metal, 58);
    for (let i = 0; i < 58; i++) bolt.setMatrixAt(i, m.makeTranslation(-10.5 + i, 0.08, 1.5));
    this.scene.add(bolt);
  }

  private face(map: THREE.Texture, plain = false): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ map, roughness: plain ? 0.6 : 0.85, bumpMap: this.paperBump, bumpScale: 0.25 });
  }

  show(work: Work) {
    if (this.work) this.clear(this.work);
    const group = new THREE.Group();
    this.work = group;
    this.scene.add(group);
    const moves = [this.words(group, work), this.drawer(group, work), this.gate(group, work), this.sheet(group, work), this.traveller(group, work)];
    this.animate = (p) => moves.forEach((move) => move(p));
    this.animate(this.at);
    this.render();
  }

  private words(group: THREE.Group, work: Work) {
    const slabs = work.words.slice(0, 11).map((w) => ({ ...w, ...wordFace(w.text, w.weight >= 0.5) }));
    const scale = Math.min(1, 4.7 / slabs.reduce((s, w) => s + 0.52 * w.ratio + 0.12, 0));
    const sizes = slabs.map((w) => ({ w: 0.52 * w.ratio * scale, h: Math.max(0.6 * scale, (0.6 + w.weight * 1.35) * Math.max(0.75, scale)) }));
    let x = STATION[0] - sizes.reduce((s, b) => s + b.w + 0.12 * scale, 0) / 2;
    const items = slabs.map((slab, i) => {
      const { w, h } = sizes[i]!;
      const heavy = slab.weight >= 0.5;
      const body = this.mesh(new RoundedBoxGeometry(w, h, 0.62, 3, 0.045), heavy ? this.yellow : this.graphite, x + w / 2, h / 2, 0);
      const plate = this.mesh(new THREE.PlaneGeometry(w * 0.96, (w * 0.96) / slab.ratio), this.face(slab.map, true), 0, h / 2 - (w * 0.48) / slab.ratio - 0.03, 0.312);
      plate.castShadow = false;
      body.add(plate);
      if (heavy) for (let k = 1; k < Math.floor((h - 0.55) / 0.12); k++) body.add(this.mesh(new THREE.BoxGeometry(w * 0.86, 0.022, 0.02), this.graphite, 0, -h / 2 + k * 0.12, 0.312));
      x += w + 0.12 * scale;
      group.add(body);
      return { body, h };
    });
    return (p: number) =>
      items.forEach(({ body, h }, i) => {
        const t = ease((p + 0.55) * 2.4 - i * 0.08);
        body.scale.y = Math.max(0.02, t);
        body.position.y = (h * body.scale.y) / 2;
      });
  }

  private drawer(group: THREE.Group, work: Work) {
    const X = STATION[1];
    const D = 5.4;
    const box = new THREE.Group();
    box.position.set(X, 0, 0);
    box.add(this.mesh(new RoundedBoxGeometry(3.5, 0.14, D + 0.4, 2, 0.03), this.graphite, 0, 0.09, 0));
    for (const s of [-1, 1]) {
      box.add(this.mesh(new RoundedBoxGeometry(0.12, 1.15, D + 0.4, 2, 0.03), this.graphite, s * 1.72, 0.6, 0));
      box.add(this.mesh(new RoundedBoxGeometry(0.17, 0.07, D + 0.44, 2, 0.03), this.metal, s * 1.72, 1.2, 0));
    }
    box.add(this.mesh(new RoundedBoxGeometry(3.56, 1.05, 0.14, 2, 0.04), this.graphite, 0, 0.55, D / 2 + 0.2));
    box.add(this.mesh(new RoundedBoxGeometry(3.56, 1.3, 0.14, 2, 0.04), this.graphite, 0, 0.68, -D / 2 - 0.2));
    box.add(this.mesh(new RoundedBoxGeometry(0.9, 0.1, 0.18, 3, 0.05), this.metal, 0, 0.42, D / 2 + 0.34));
    const tag = label(String(work.records), '#f4f3ea');
    const plate = this.mesh(new THREE.PlaneGeometry(0.32 * tag.ratio, 0.32), new THREE.MeshBasicMaterial({ map: tag.map, transparent: true }), 0, 0.76, D / 2 + 0.275);
    plate.castShadow = false;
    box.add(plate);
    group.add(box);

    const count = Math.max(work.records, 1);
    const slot = (i: number) => D / 2 - 0.12 - ((i + 0.5) / count) * (D - 0.24);
    const raised = new Set(work.ranked.map((r) => r.at));
    const thick = Math.min(0.05, (D / count) * 0.5);
    const blank = this.face(blankCard());
    const stack = new THREE.InstancedMesh(new THREE.BoxGeometry(3.15, 1.12, thick), blank, count);
    const m = new THREE.Matrix4();
    const lean = new THREE.Matrix4().makeRotationX(-0.1);
    for (let i = 0; i < count; i++) stack.setMatrixAt(i, raised.has(i) ? m.makeScale(0, 0, 0) : m.makeTranslation(0, 0.72 + ((i * 37) % 7) * 0.006, slot(i)).multiply(lean));
    stack.castShadow = stack.receiveShadow = true;
    box.add(stack);
    const edge = new THREE.MeshStandardMaterial({ color: '#dcdccf', roughness: 0.9 });
    const cards = work.ranked.map((r, i) => {
      const face = this.face(cardFace(r.text, work.percent(r.score), i === 0, i));
      const card = this.mesh(new THREE.BoxGeometry(3.15, 2.05, 0.035), [edge, edge, edge, edge, face, blank], 0, 0.3, slot(r.at));
      card.rotation.x = -0.1;
      box.add(card);
      return { card, rise: r.score, first: i === 0, delay: i * 0.05 };
    });
    return (p: number) =>
      cards.forEach(({ card, rise, first, delay }) => {
        const up = ease((p - 0.35) * 1.9 - delay);
        card.position.y = 0.26 + up * (0.12 + rise * (first ? 1.75 : 1.35));
        // The best card leaves the drawer: from here on it is the one that travels.
        card.visible = !(first && p > 1.12);
      });
  }

  private gate(group: THREE.Group, work: Work) {
    const X = STATION[2];
    const g = new THREE.Group();
    g.position.set(X, 0, 0);
    // Certainty gauge: a slotted column filled up to the confidence, with a collar at the minimum.
    const tall = 3;
    const column = new THREE.Group();
    column.position.set(0.05, 0, -2.1);
    column.add(this.mesh(new RoundedBoxGeometry(1.1, 0.3, 1.1, 3, 0.05), this.graphite, 0, 0.15, 0));
    column.add(this.mesh(new RoundedBoxGeometry(0.8, tall + 0.2, 0.16, 3, 0.05), this.graphite, 0, tall / 2 + 0.3, -0.22));
    for (const s of [-1, 1]) column.add(this.mesh(new RoundedBoxGeometry(0.1, tall + 0.2, 0.5, 3, 0.04), this.metal, s * 0.42, tall / 2 + 0.3, 0));
    for (let i = 0; i <= 10; i++) column.add(this.mesh(new THREE.BoxGeometry(i % 5 ? 0.1 : 0.2, 0.018, 0.02), this.metal, 0.58, 0.3 + (i / 10) * tall, 0.22));
    const fill = this.mesh(new RoundedBoxGeometry(0.66, 1, 0.36, 2, 0.02), work.passes ? this.yellow : new THREE.MeshStandardMaterial({ color: '#8c8d80', roughness: 0.7 }), 0, 0.5, 0);
    column.add(fill);
    const collar = this.mesh(new RoundedBoxGeometry(1.2, 0.07, 0.66, 2, 0.03), this.metal, 0, 0.3 + work.threshold * tall, 0.02);
    column.add(collar);
    const least = label(work.percent(work.threshold), '#c9cabb');
    const leastTag = this.mesh(new THREE.PlaneGeometry(0.34 * least.ratio, 0.34), new THREE.MeshBasicMaterial({ map: least.map, transparent: true }), 0.75 + 0.17 * least.ratio, 0.3 + work.threshold * tall, 0.1);
    const sure = label(work.percent(work.confidence), work.passes ? '#ffe433' : '#f4f3ea');
    const sureTag = this.mesh(new THREE.PlaneGeometry(0.52 * sure.ratio, 0.52), new THREE.MeshBasicMaterial({ map: sure.map, transparent: true }), 0, 3.95, 0.1);
    leastTag.castShadow = sureTag.castShadow = false;
    column.add(leastTag, sureTag);
    g.add(column);

    const post = this.mesh(new RoundedBoxGeometry(0.55, 1.75, 0.55, 3, 0.06), this.graphite, 1.7, 0.6, 1.95);
    post.add(this.mesh(new RoundedBoxGeometry(0.62, 0.12, 0.62, 3, 0.04), this.metal, 0, 0.9, 0));
    const lamp = new THREE.MeshStandardMaterial({ color: '#33342a', emissive: work.passes ? '#ffd90f' : '#d9d9cc', emissiveIntensity: 0 });
    post.add(this.mesh(new THREE.SphereGeometry(0.14, 24, 16), lamp, 0, 1.06, 0));
    g.add(post);
    const pivot = new THREE.Group();
    pivot.position.set(1.7, 1.15, 1.95);
    const skin = stripes();
    skin.wrapS = THREE.RepeatWrapping;
    skin.repeat.set(1.6, 1);
    const arm = this.mesh(new RoundedBoxGeometry(4.3, 0.2, 0.16, 3, 0.05), new THREE.MeshStandardMaterial({ map: skin, roughness: 0.5 }), 1.9, 0, 0);
    pivot.add(arm, this.mesh(new RoundedBoxGeometry(0.62, 0.42, 0.34, 3, 0.05), this.graphite, -0.4, 0, 0));
    pivot.rotation.y = Math.PI / 2;
    g.add(pivot);
    group.add(g);
    return (p: number) => {
      const level = Math.max(0.01, work.confidence * ease((p - 1.35) * 1.9)) * tall;
      fill.scale.y = level;
      fill.position.y = 0.3 + level / 2;
      const decided = ease((p - 1.85) * 5);
      lamp.emissiveIntensity = decided * 3;
      pivot.rotation.z = work.passes ? decided * 1.25 : 0;
      sureTag.visible = p > 1.5;
    };
  }

  /** The best card goes from the drawer to the gate, and past it only if the gate opens. */
  private traveller(group: THREE.Group, work: Work) {
    const best = work.ranked[0];
    if (!best) return () => undefined;
    const edge = new THREE.MeshStandardMaterial({ color: '#dcdccf', roughness: 0.9 });
    const card = this.mesh(new THREE.BoxGeometry(3.15, 2.05, 0.035), [edge, edge, edge, edge, this.face(cardFace(best.text, work.percent(best.score), true, 0)), this.face(blankCard())]);
    group.add(card);
    const stop = STATION[2] - 2.35;
    return (p: number) => {
      const go = ease((p - 1.12) * 1.5);
      const on = work.passes ? ease((p - 2.1) * 1.5) : 0;
      card.visible = p > 1.12 && !(work.passes && p > 2.75);
      card.position.set(mix(mix(STATION[1], stop, go), STATION[3], on), 1.12 + Math.sin(go * Math.PI) * 1.3 + 0.4 * (1 - go) + on * 0.7, mix(mix(0.4, 0, go), 0.3, on));
      card.rotation.set(-0.1 + on * 0.02, mix(0, -0.3, Math.sin(Math.min(1, go) * Math.PI * 0.5) * (1 - on)), 0);
    };
  }

  private sheet(group: THREE.Group, work: Work) {
    const X = STATION[3];
    const g = new THREE.Group();
    g.position.set(X, 0, 0);
    const { map, strips } = sheetFace(work.sheet.title, work.sheet.passages);
    const W = 3.1;
    const H = (W * 1360) / 1024;
    const easel = new THREE.Group();
    easel.position.set(0, 0.24, 0);
    easel.rotation.x = -0.2;
    const edge = new THREE.MeshStandardMaterial({ color: '#dcdccf', roughness: 0.9 });
    const blank = this.face(blankCard());
    easel.add(this.mesh(new RoundedBoxGeometry(W + 0.5, H + 0.4, 0.12, 3, 0.05), this.graphite, 0, H / 2 + 0.05, -0.14));
    for (let i = 3; i > 0; i--) {
      const under = this.mesh(new THREE.BoxGeometry(W, H, 0.012), blank, i * 0.035, H / 2 - i * 0.02, -0.02 - i * 0.016);
      under.rotation.z = i * -0.012;
      easel.add(under);
    }
    const page = this.mesh(new THREE.BoxGeometry(W, H, 0.02), [edge, edge, edge, edge, this.face(map), blank], 0, H / 2, 0);
    easel.add(page);
    easel.add(this.mesh(new RoundedBoxGeometry(1.1, 0.2, 0.16, 3, 0.05), this.metal, 0, H + 0.02, 0.02));
    easel.add(this.mesh(new RoundedBoxGeometry(W + 0.7, 0.16, 0.5, 3, 0.05), this.metal, 0, -0.06, 0.06));
    // Marker ink multiplies what is under it, so the text stays readable.
    const ink = new THREE.MeshBasicMaterial({ color: '#ffe433', blending: THREE.MultiplyBlending, transparent: true, premultipliedAlpha: true, depthWrite: false });
    const marks = strips.map((s) => {
      const mark = new THREE.Mesh(new THREE.PlaneGeometry(1, s.h * H * 0.98), ink);
      mark.position.y = H - (s.y + s.h / 2) * H;
      mark.position.z = 0.014;
      easel.add(mark);
      return { mark, left: (s.x - 0.5) * W, w: s.w * W };
    });
    g.add(easel);
    group.add(g);
    return (p: number) =>
      marks.forEach(({ mark, left, w }, i) => {
        const t = Math.max(0.001, ease((p - 2.55) * 2.8 - i * 0.12));
        mark.scale.x = w * t;
        mark.position.x = left + (w * t) / 2;
      });
  }

  /** 0 to 3: the stage being explained. Fractions are the way between two of them. */
  goTo(p: number) {
    this.target = clamp(p, 0, 3);
    if (this.still) this.at = Math.round(this.target);
    this.wake();
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    if (visible) this.wake();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.narrow = w / h < 1.05;
    this.camera.updateProjectionMatrix();
    this.render();
  }

  private wake() {
    if (!this.frame && this.visible) this.frame = requestAnimationFrame(this.step);
  }

  private readonly step = () => {
    this.frame = 0;
    const gap = this.target - this.at;
    this.at = this.still || Math.abs(gap) < 0.0006 ? (this.still ? this.at : this.target) : this.at + gap * 0.085;
    this.animate(this.at);
    this.render();
    if (this.at !== this.target && !this.still) this.wake();
  };

  private render() {
    const i = Math.min(2, Math.floor(this.at));
    const t = ease(this.at - i);
    const a = VIEW[i]!;
    const b = VIEW[i + 1]!;
    const x = mix(STATION[i]!, STATION[i + 1]!, t);
    // On a narrow frame the camera steps back until the widest object fits.
    const back = this.narrow ? clamp(1.12 / this.camera.aspect, 1, 1.9) : 1;
    this.camera.position.set(x + mix(a.eye[0], b.eye[0], t), mix(a.eye[1], b.eye[1], t) + Math.sin(t * Math.PI) * 0.7, mix(a.eye[2], b.eye[2], t) * back);
    this.camera.lookAt(x + mix(a.look[0], b.look[0], t), mix(a.look[1], b.look[1], t), mix(a.look[2], b.look[2], t));
    this.key.position.set(x - 3.5, 8.5, 6);
    this.key.target.position.set(x, 0.6, 0);
    this.rim.position.set(x + 3.6, 2.6, -3.4);
    this.renderer.render(this.scene, this.camera);
  }

  private clear(group: THREE.Object3D) {
    const shared = new Set<THREE.Material>([this.graphite, this.metal, this.yellow]);
    group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as THREE.Material[]) {
        if (shared.has(m)) continue;
        if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial) m.map?.dispose();
        m.dispose();
      }
    });
    group.removeFromParent();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    if (this.work) this.clear(this.work);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
