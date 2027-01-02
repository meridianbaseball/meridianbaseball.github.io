// Draws the moving player. One hidden 3D canvas is shared by every open picture and copied onto each one, so a long list never runs the
// phone out of memory. Loaded only when a player opens a move.
import * as THREE from 'three';
import { MOVES } from './moves3d';
import { facing, lengthOf, poseAt, poseOf, room, solve, type Body, type Limb, type Move, type Prop } from './solve';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const rad = THREE.MathUtils.degToRad;
const mat = (color: string, roughness = 0.62) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
const M = { skin: mat('#d3b49c'), arm: mat('#f7bd00', 0.5), shirt: mat('#0b3a6b'), pants: mat('#eef0f2'), dark: mat('#14202c'), steel: mat('#39434d', 0.35), cap: mat('#00274c'), wood: mat('#c08a4e', 0.45), ball: mat('#fbfaf5'), red: mat('#c0392b'), band: mat('#d1461f', 0.5), pad: mat('#33475b', 0.8), wall: mat('#b9c8d6', 0.9), leather: mat('#8b5e34', 0.8) };
const SKY = '#dfe9f2';
const shade = <T extends THREE.Object3D>(o: T): T => { o.traverse((x) => { if (x instanceof THREE.Mesh) { x.castShadow = true; x.receiveShadow = true; } }); return o; };
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => shade(new THREE.Mesh(g, m));

const AROUND = 24;
type Ring = [along: number, wide: number, deep: number, side?: number, front?: number];
/** A rounded solid through rings. */
function loft(rings: Ring[], m: THREE.Material): THREE.Mesh {
  const size = new THREE.CatmullRomCurve3(rings.map((r) => V(r[0], r[1], r[2]))); const off = new THREE.CatmullRomCurve3(rings.map((r) => V(r[3] ?? 0, r[4] ?? 0, 0)));
  const pos: number[] = [], idx: number[] = []; const S = rings.length * 5;
  for (let i = 0; i <= S; i++) { const a = size.getPoint(i / S), b = off.getPoint(i / S); for (let j = 0; j <= AROUND; j++) { const t = (j / AROUND) * 2 * Math.PI; pos.push(Math.cos(t) * Math.max(a.y, 0) + b.x, a.x, Math.sin(t) * Math.max(a.z, 0) + b.y); } }
  for (let i = 0; i < S; i++) for (let j = 0; j < AROUND; j++) { const a = i * (AROUND + 1) + j, b = a + AROUND + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return mesh(g, m);
}
const limb = (len: number, rs: number[], m: THREE.Material) => { const a = rs[0], z = rs[rs.length - 1]; return loft([[-a * 0.95, 0, 0], [-a * 0.7, a * 0.72, a * 0.72], ...rs.map((r, i): Ring => [(len * i) / (rs.length - 1), r, r]), [len + z * 0.7, z * 0.72, z * 0.72], [len + z * 0.95, 0, 0]], m); };
const along = (o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) => { o.position.copy(a); o.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); };
const ball = (r: number, m: THREE.Material, x = 1, y = 1, z = 1) => { const o = mesh(new THREE.SphereGeometry(r, 24, 18), m); o.scale.set(x, y, z); return o; };
const rod = (r: number, len: number, m: THREE.Material, axis: 'x' | 'y' | 'z' = 'y', r2 = r) => { const o = mesh(new THREE.CylinderGeometry(r2, r, len, 24), m); if (axis === 'x') o.rotation.z = -Math.PI / 2; if (axis === 'z') o.rotation.x = Math.PI / 2; return o; };
const box = (x: number, y: number, z: number, m: THREE.Material) => mesh(new THREE.BoxGeometry(x, y, z), m);

/** A right hand: y along the forearm, z out of the palm, x toward the thumb. */
function hand(m: THREE.Material, open: boolean): THREE.Group {
  const g = new THREE.Group(); const p = ball(0.046, m, 0.92, 1.05, 0.5); p.position.set(0, 0.05, -0.006); g.add(p);
  if (open) {
    for (let i = 0; i < 4; i++) { const f = limb(0.07 - Math.abs(i - 1.6) * 0.007, [0.0115, 0.011, 0.009], m); f.position.set(-0.032 + i * 0.0215, 0.088, -0.002); f.rotation.x = 0.16; f.rotation.z = (1.5 - i) * 0.05; g.add(f); }
    const t = limb(0.05, [0.014, 0.0125, 0.01], m); t.position.set(0.036, 0.04, 0.004); t.rotation.set(0.25, 0, -0.6); g.add(t);
  } else {
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0105, 10, 20, rad(235)), m); f.rotation.y = Math.PI / 2; f.scale.x = -1; const w = new THREE.Group(); w.add(f); w.position.set(-0.032 + i * 0.0215, 0.078, 0.024); w.rotation.x = rad(-10); g.add(w); }
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.012, 10, 16, rad(170)), m); t.rotation.set(0, Math.PI / 2, rad(150)); t.position.set(0.04, 0.055, 0.024); g.add(t);
  }
  return shade(g);
}

// The shirt and hips bend with his back: each ring follows its place on the spine.
const TORSO: Ring[] = [[0.02, 0, 0], [0.022, 0.15, 0.108], [0.07, 0.157, 0.112], [0.14, 0.15, 0.106], [0.21, 0.143, 0.1], [0.28, 0.155, 0.11], [0.35, 0.175, 0.119], [0.43, 0.19, 0.118], [0.5, 0.18, 0.095], [0.545, 0.1, 0.07], [0.57, 0.055, 0.05], [0.575, 0, 0]];

function makeBody(openHands: boolean) {
  const g = new THREE.Group(); const add = <T extends THREE.Object3D>(o: T) => { g.add(o); return o; };
  const torso = add(loft(TORSO, M.shirt)); const rest = (torso.geometry.getAttribute('position').array as Float32Array).slice();
  const hips = add(loft([[-0.05, 0, 0], [-0.045, 0.1, 0.07], [-0.02, 0.145, 0.1], [0.005, 0.158, 0.112], [0.03, 0.158, 0.114], [0.035, 0, 0]], M.pants));
  const belt = add(loft([[0.012, 0, 0], [0.014, 0.16, 0.117], [0.03, 0.161, 0.118], [0.046, 0.16, 0.117], [0.048, 0, 0]], M.dark));
  const neck = add(limb(0.14, [0.052, 0.05, 0.05], M.skin));
  const head = add(new THREE.Group());
  head.add(loft([[-0.135, 0, 0], [-0.128, 0.035, 0.035, 0, 0.045], [-0.09, 0.062, 0.072, 0, 0.022], [-0.02, 0.077, 0.095], [0.05, 0.08, 0.1], [0.1, 0.062, 0.078], [0.125, 0.03, 0.04], [0.13, 0, 0]], M.skin));
  const nose = ball(0.014, M.skin, 0.8, 1.5, 1.1); nose.position.set(0, -0.03, 0.098); head.add(nose);
  for (const s of [-1, 1]) { const e = ball(0.02, M.skin, 0.45, 1.2, 0.8); e.position.set(s * 0.078, -0.02, -0.005); const y = ball(0.0085, M.dark, 1, 1, 0.5); y.position.set(s * 0.03, -0.002, 0.0905); head.add(e, y); }
  const cap = mesh(new THREE.SphereGeometry(1, 32, 16, 0, 2 * Math.PI, 0, Math.PI / 2), M.cap); cap.scale.set(0.089, 0.108, 0.108); cap.position.y = 0.028;
  const brim = rod(0.075, 0.008, M.arm); brim.position.set(0, 0.034, 0.095); brim.rotation.x = rad(10); head.add(cap, brim);
  const arm = (m: THREE.Material) => ({ u: add(limb(0.28, [0.06, 0.061, 0.053, 0.046, 0.041], m)), f: add(limb(0.25, [0.041, 0.048, 0.044, 0.034, 0.027], m)), s: add(limb(0.13, [0.069, 0.07, 0.063], M.shirt)), h: add(hand(m, openHands)) });
  const leg = () => ({ t: add(limb(0.42, [0.094, 0.093, 0.08, 0.066, 0.056], M.pants)), s: add(limb(0.4, [0.056, 0.06, 0.058, 0.047, 0.04], M.pants)), f: add(loft([[-0.07, 0, 0], [-0.06, 0.034, 0.034], [0, 0.043, 0.044], [0.08, 0.044, 0.034, 0, 0.006], [0.15, 0.036, 0.024, 0, 0.012], [0.18, 0, 0, 0, 0.012]], M.dark)) });
  const R = arm(M.arm), L = arm(M.skin), RL = leg(), LL = leg();
  const put = (b: Body) => {
    const p = torso.geometry.getAttribute('position') as THREE.BufferAttribute; const v = V(); const n = b.spine.length - 1; const q = new THREE.Quaternion();
    for (let i = 0; i < p.count; i++) {
      const y = rest[i * 3 + 1]; const k = THREE.MathUtils.clamp((y / 0.43) * n, 0, n); const a = Math.min(n - 1, Math.floor(k)), t = k - a;
      q.copy(b.spine[a].q).slerp(b.spine[a + 1].q, t);
      v.set(rest[i * 3], y > 0.43 ? y - 0.43 : 0, rest[i * 3 + 2]).applyQuaternion(q).add(b.spine[a].p).addScaledVector(b.spine[a + 1].p.clone().sub(b.spine[a].p), t);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    p.needsUpdate = true; torso.geometry.computeVertexNormals();
    for (const o of [hips, belt]) { o.position.copy(b.pelvis); o.quaternion.copy(b.qP); }
    along(neck, b.neck.clone().lerp(b.chest, 0.3), b.head); head.position.copy(b.head); head.quaternion.copy(b.qH);
    for (const [o, x, s] of [[R, b.R, 1], [L, b.L, -1]] as const) {
      along(o.u, x.a, x.b); along(o.s, x.a, x.b); along(o.f, x.b, x.c); o.h.position.copy(x.c);
      o.h.quaternion.copy(facing(x.dir.clone().cross(x.palm), x.dir, x.palm)); o.h.scale.x = s;
    }
    for (const [o, x] of [[RL, b.RL], [LL, b.LL]] as const) { along(o.t, x.a, x.b); along(o.s, x.b, x.c); o.f.position.copy(x.c).addScaledVector(x.sole, 0.035); const z = x.sole.clone().negate(); o.f.quaternion.copy(facing(x.toe.clone().cross(z), x.toe, z)); }
  };
  return { g, put };
}

type Put = (b: Body, key: number, x: number) => void;
/** Puts a thing in a hand: its own x runs toward the thumb. */
const held = (o: THREE.Object3D, side: 'R' | 'L', out = 0): Put => (b) => { const h = b[side]; o.position.copy(h.grip).addScaledVector(h.dir, out); const s = side === 'R' ? 1 : -1; o.quaternion.copy(facing(h.dir.clone().cross(h.palm).multiplyScalar(s), h.dir.clone().multiplyScalar(s), h.palm)); };
const plates = (half: number, r: number): THREE.Object3D[] => [-1, 1].flatMap((s) => [[0, r, 0.045], [0.05, r * 0.8, 0.035]].map(([d, rr, w]) => { const p = rod(rr, w, M.steel, 'x'); p.position.x = s * (half + d); return p; }));

function makeProp(m: Move, p: Prop, id: string): { o: THREE.Object3D; put?: Put } {
  const g = new THREE.Group();
  switch (p.k) {
    case 'dumbbell': {
      const end = id === 'dumbbellTurns'; g.add(rod(0.013, 0.17, M.steel, 'x'));
      for (const s of [-1, 1]) for (const [r, w, d] of [[0.043, 0.05, 0.085], [0.034, 0.064, 0.087]]) { const c = rod(r, w, M.steel, 'x'); c.position.x = s * d; g.add(c); }
      if (end) { const w = new THREE.Group(); g.position.x = 0.06; w.add(g); return { o: w, put: held(w, p.hand) }; }
      return { o: g, put: held(g, p.hand, id === 'fingertipHold' ? 0.018 : 0) };
    }
    case 'kettlebell': {
      const body = ball(0.085, M.steel, 1, 0.95, 1); body.position.y = 0.15; const t = mesh(new THREE.TorusGeometry(0.055, 0.013, 12, 28), M.steel); t.scale.set(1.05, 1.1, 1); t.position.y = 0.055; g.add(body, t);
      return { o: g, put: (b) => { const h = b[p.hand]; g.position.copy(h.grip); const x = h.dir.clone().cross(h.palm); x.y = 0; x.normalize(); const y = V(0, -1, 0); g.quaternion.copy(facing(x, y, x.clone().cross(y))); } };
    }
    case 'bat': {
      const b = loft([[-0.36, 0, 0], [-0.355, 0.024, 0.024], [-0.34, 0.025, 0.025], [-0.325, 0.0135, 0.0135], [-0.1, 0.0125, 0.0125], [0.1, 0.0165, 0.0165], [0.26, 0.029, 0.029], [0.42, 0.033, 0.033], [0.47, 0.031, 0.031], [0.485, 0, 0]], M.wood); b.rotation.z = -Math.PI / 2; g.add(b);
      return { o: g, put: held(g, 'R') };
    }
    case 'band': {
      const from = room(p.from); const post = rod(0.03, 1.9, M.pad); post.position.set(from.x, 0.95, from.z); g.add(post); const knot = ball(0.035, M.band); knot.position.copy(from); g.add(knot);
      const lines = p.hands.map(() => { const r = rod(0.009, 1, M.band); const cuff = mesh(new THREE.TorusGeometry(0.034, 0.011, 10, 24), M.band); g.add(r, cuff); return { r, cuff }; });
      return { o: g, put: (b) => p.hands.forEach((h, i) => { const to = b[h].c.clone(); const { r, cuff } = lines[i]; along(r, from, to); r.position.copy(from).add(to).multiplyScalar(0.5); r.scale.y = from.distanceTo(to); cuff.position.copy(to); cuff.quaternion.setFromUnitVectors(V(0, 0, 1), b[h].c.clone().sub(b[h].b).normalize()); }) };
    }
    case 'ball': case 'medball': {
      const med = p.k === 'medball'; const r = med ? 0.1 : p.size ?? 0.037; const o = ball(r, med ? M.leather : p.size ? M.red : M.ball);
      const stitch = mesh(new THREE.TorusGeometry(r * 0.99, med ? 0.006 : 0.003, 8, 40), med ? M.dark : M.red); if (!p.size) o.add(stitch); g.add(o);
      const at = (b: Body) => med ? b.R.grip.clone().add(b.L.grip).multiplyScalar(0.5) : b.R.c.clone().addScaledVector(b.R.dir, 0.098).addScaledVector(b.R.palm, r * 0.85);
      const from = p.from ?? 1e9; const start = p.to ? at(solve(poseOf(m, from))) : V(); const to = p.to ? room(p.to) : V();
      return { o: g, put: (b, key, x) => {
        o.visible = true;
        if (key <= from) { o.position.copy(at(b)); return; }
        if (key === from + 1) { const fast = Math.min(1, x * (med ? 1.6 : 1.9)); o.position.copy(start).lerp(to, fast); if (fast === 1 && !med) o.visible = false; return; }
        if (!med) { o.visible = false; return; }
        // Off the wall and down.
        const t = Math.min(1, (key - from - 2 + x) * 1.4); o.position.set(to.x, Math.max(r, to.y * (1 - t * t)), to.z - t * 0.35);
      } };
    }
    case 'bar': {
      g.add(rod(0.014, p.on === 'back' ? 1.7 : 1.5, M.steel, 'x'), ...plates(p.on === 'back' ? 0.66 : 0.6, 0.19));
      return { o: g, put: (b) => { if (p.on === 'hands') g.position.copy(b.R.grip).add(b.L.grip).multiplyScalar(0.5); else { g.position.copy(b.chest).add(V(0, 0.055, -0.125).applyQuaternion(b.qC)); g.quaternion.copy(b.qC); } } };
    }
    case 'hexbar': {
      const pts = [[-0.3, 0.2], [0.3, 0.2], [0.44, 0], [0.3, -0.2], [-0.3, -0.2], [-0.44, 0]].map(([x, z]) => V(x, 0, z));
      pts.forEach((a, i) => { const b = pts[(i + 1) % 6]; const r = rod(0.014, a.distanceTo(b), M.steel); along(r, a, b); r.position.copy(a).add(b).multiplyScalar(0.5); g.add(r); });
      for (const s of [-1, 1]) { const h = rod(0.014, 0.4, M.steel, 'z'); h.position.set(s * 0.3, 0, 0); const e = rod(0.014, 0.3, M.steel, 'x'); e.position.set(s * 0.58, 0, 0); g.add(h, e); }
      g.add(...plates(0.56, 0.2));
      return { o: g, put: (b) => { g.position.copy(b.R.grip).add(b.L.grip).multiplyScalar(0.5); } };
    }
    case 'bench': { const w = p.w ?? 0.3, len = p.to - p.from, mid = (p.to + p.from) / 2; const top = box(w, 0.07, len, M.pad); top.position.set(0, p.y - 0.035, mid); g.add(top); for (const z of [p.from + 0.07, p.to - 0.07]) { const l = box(w * 0.7, p.y - 0.07, 0.05, M.steel); l.position.set(0, (p.y - 0.07) / 2, z); g.add(l); } return { o: g }; }
    case 'wall': { const w = box(1.5, 1.6, 0.08, M.wall); w.position.set(0, 0.8, p.f + Math.sign(p.f) * 0.06); return { o: w }; }
    case 'box': { const b = box(0.55, p.h, 0.45, M.wood); b.position.set(0, p.h / 2, p.f ?? 0.05); return { o: b }; }
    case 'pullup': { const r = rod(0.016, 1.3, M.steel, 'x'); r.position.y = p.h; g.add(r); for (const s of [-1, 1]) { const l = rod(0.03, p.h + 0.05, M.pad); l.position.set(s * 0.65, (p.h + 0.05) / 2, 0); g.add(l); } return { o: g }; }
  }
}

let shared: THREE.WebGLRenderer | null = null;
function gl(): THREE.WebGLRenderer {
  if (!shared) {
    shared = new THREE.WebGLRenderer({ antialias: true }); shared.shadowMap.enabled = true; shared.shadowMap.type = THREE.PCFSoftShadowMap;
    // The phone took the picture back while the app was in the background: start fresh next time.
    shared.domElement.addEventListener('webglcontextlost', () => { shared = null; });
  }
  return shared;
}

export interface Player { draw: (t: number, turn: number, w: number, h: number, tight?: boolean) => string; length: number; free: () => void }
export const has = (id: string) => !!MOVES[id];

/** One move on one canvas. draw() paints the moment t and returns the words for it. */
export function makePlayer(id: string, canvas: HTMLCanvasElement): Player {
  const m = MOVES[id]; const sc = new THREE.Scene(); sc.background = new THREE.Color(SKY);
  sc.add(new THREE.HemisphereLight('#ffffff', '#8ea6bd', 2.3));
  const sun = new THREE.DirectionalLight('#fff4e0', 2.5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.2, bottom: -2 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.015; sc.add(sun, sun.target);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 40), new THREE.ShadowMaterial({ color: '#00274c', opacity: 0.26 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
  // Lines on the ground, so a run reads as moving.
  const marks = new THREE.Group(); const gap = 0.9;
  if (m.ground) { const white = new THREE.MeshBasicMaterial({ color: '#ffffff' }); const side = Math.abs(m.ground[0]) > Math.abs(m.ground[1]); for (let i = -6; i <= 6; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(side ? 0.07 : 0.9, side ? 0.9 : 0.07), white); s.rotation.x = -Math.PI / 2; s.position.set(side ? i * gap : 0, 0.004, side ? 0 : i * gap); marks.add(s); } sc.add(marks); }
  const body = makeBody(!!m.open || (m.props ?? []).every((p) => p.k === 'band' || p.k === 'wall') ); sc.add(body.g);
  const props = (m.props ?? []).map((p) => makeProp(m, p, id)); for (const p of props) sc.add(p.o);
  // Everywhere his joints go, so the camera always fits the whole move.
  const total = lengthOf(m); const points: THREE.Vector3[] = []; const close = m.cam[2] === 'arm'; const N = Math.max(12, Math.ceil(total * 4));
  for (let i = 0; i < N; i++) {
    const b = solve(poseAt(m, (i / N) * total).pose); const tip = (l: Limb & { grip?: THREE.Vector3 }) => l.grip ?? l.c; const top = b.head.clone().add(V(0, 0.15, 0).applyQuaternion(b.qH));
    points.push(...(close ? [top, b.R.a, b.R.b, tip(b.R), b.L.a, b.pelvis] : [top, b.head, b.R.b, tip(b.R), b.L.b, tip(b.L), b.pelvis, b.RL.b, b.LL.b, ...[b.RL, b.LL].map((l) => l.c.clone().addScaledVector(l.toe, 0.15))]));
  }
  for (const p of m.props ?? []) { if (p.k === 'wall') points.push(V(0, 0.1, p.f), V(0, 1.4, p.f)); if (p.k === 'band') points.push(room(p.from)); if (p.k === 'bar') points.push(...points.slice(0, 1).flatMap((q) => [V(0.7, q.y - 0.3, q.z), V(-0.7, q.y - 0.3, q.z)])); if (p.k === 'bat') points.push(V(-0.15, 1.05, 0.5), V(0.3, 0.6, 0.5), V(-0.6, 0.6, 0.5)); }
  // The small still is framed on that one moment, so he fills it.
  const moment = (b: Body) => [b.head.clone().add(V(0, 0.15, 0).applyQuaternion(b.qH)), b.R.b, b.R.grip, b.L.b, b.L.grip, b.pelvis, ...(close ? [] : [b.RL.b, b.LL.b, b.RL.c.clone().addScaledVector(b.RL.toe, 0.15), b.LL.c.clone().addScaledVector(b.LL.toe, 0.15)])];
  const mid = points.reduce((a, p) => a.add(p), V()).divideScalar(points.length);
  sun.position.copy(mid).add(V(m.cam[0] < 0 ? -1.5 : 1.4, 3.2, 2.4)); sun.target.position.copy(mid);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 40); const ctx = canvas.getContext('2d')!; const edge = 1.2;
  const aim = (az: number, aspect: number, fit = points) => {
    const a = rad(az), t = rad(m.cam[1]); const back = V(Math.sin(a) * Math.cos(t), Math.sin(t), Math.cos(a) * Math.cos(t)); const right = UP.clone().cross(back).normalize(), up = back.clone().cross(right);
    // Middle of what we see, then far enough back to fit it both ways.
    let [x0, x1, y0, y1] = [9, -9, 9, -9]; for (const p of fit) { const d = p.clone().sub(mid); const x = d.dot(right), y = d.dot(up); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const c = mid.clone().addScaledVector(right, (x0 + x1) / 2).addScaledVector(up, (y0 + y1) / 2); const k = Math.tan(rad(14)); let dist = 1;
    for (const p of fit) { const d = p.clone().sub(c); dist = Math.max(dist, d.dot(back) + Math.max((Math.abs(d.dot(up)) + 0.06) / k, (Math.abs(d.dot(right)) + 0.06) / (k * aspect)) * edge ** 0.5); }
    cam.aspect = aspect; cam.position.copy(c).addScaledVector(back, dist); cam.lookAt(c); cam.updateProjectionMatrix();
  };
  return {
    length: total,
    draw(time, az, w, h, tight) {
      const { pose, cue, key, x } = poseAt(m, time); const b = solve(pose); body.put(b); for (const p of props) p.put?.(b, key, x);
      if (m.ground) { const side = Math.abs(m.ground[0]) > Math.abs(m.ground[1]); const d = ((side ? m.ground[0] : -m.ground[1]) * time) % gap; if (side) marks.position.x = d; else marks.position.z = d; }
      aim(m.cam[0] + az, w / h, tight ? moment(b) : points);
      const r = gl(); r.setPixelRatio(1); r.setSize(w, h, false); r.render(sc, cam);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.drawImage(r.domElement, 0, 0);
      return cue;
    },
    free() { sc.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); sun.shadow.map?.dispose(); },
  };
}
export const stillOf = (id: string) => MOVES[id].still;
