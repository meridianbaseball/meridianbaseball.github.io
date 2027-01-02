// The moving player's joints. Every picture is worked out from a pose: where his hips are, how he is turned and bent, and where each
// arm and leg points or reaches. Bone lengths never change, so he cannot stretch. No drawing here, so tests can check every frame.
import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

export type N3 = [number, number, number];
/** Arms either point (u: upper arm, f: forearm, in his chest's own directions: away from his body, toward his head, forward)
 * or reach (h: the spot his hand holds). `at` says whose directions h is in: w the room (his right, up, forward), c his chest, p his hips,
 * g the other hand. e is where the elbow points, p where the palm faces, both in chest directions. wr bends the wrist toward the palm. */
export interface Arm { u?: N3; f?: N3; h?: N3; at?: 'w' | 'c' | 'p' | 'g'; e?: N3; p?: N3; wr?: number; /** h is where his wrist goes, for a hand flat on a wall or the floor. */ wrist?: 1; /** Part way from one way of holding the arm to another. */ blend?: [Arm, Arm, number] }
/** Legs either point (t: thigh, s: shin, in his hips' directions) or stand (f: ankle in the room, k: where the knee points). toe turns the
 * foot left, lift raises the heel, both in degrees. */
export interface Leg { t?: N3; s?: N3; f?: N3; k?: N3; toe?: number; lift?: number }
/** pos: hips in the room. Turns are [left, forward, to his left side] in degrees; ch is the chest on top of the hips, head on top of that. */
export interface Pose { pos: N3; pel: N3; ch: N3; head: N3; R: Arm; L: Arm; RL: Leg; LL: Leg; shR: N3; shL: N3 }

export const UPPER = 0.28, FORE = 0.25, THIGH = 0.42, SHIN = 0.4, SPINE = 0.43;
export const room = (v: N3) => new Vector3(-v[0], v[1], v[2]);
const turn = ([y, p, r]: N3) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), MathUtils.degToRad(y))
  .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), MathUtils.degToRad(p)))
  .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -MathUtils.degToRad(r)));
/** A body direction for one side: outward is away from the middle on both. */
const sided = (v: N3, s: 1 | -1, q: Quaternion) => new Vector3(-v[0] * s, v[1], v[2]).applyQuaternion(q);

export interface Limb { a: Vector3; b: Vector3; c: Vector3 }
export interface ArmOut extends Limb { dir: Vector3; palm: Vector3; grip: Vector3; over: number }
export interface LegOut extends Limb { toe: Vector3; sole: Vector3; over: number }
export interface Body { spine: Array<{ p: Vector3; q: Quaternion }>; pelvis: Vector3; qP: Quaternion; qC: Quaternion; chest: Vector3; neck: Vector3; head: Vector3; qH: Quaternion; R: ArmOut; L: ArmOut; RL: LegOut; LL: LegOut }

function bend(a: Vector3, to: Vector3, pole: Vector3, l1: number, l2: number): { b: Vector3; c: Vector3; over: number } {
  const d = to.clone().sub(a); const far = d.length();
  const len = MathUtils.clamp(far, Math.abs(l1 - l2) + 0.06, l1 + l2 - 0.0005);
  d.normalize();
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const k = pole.clone().addScaledVector(d, -pole.dot(d));
  if (k.lengthSq() < 1e-6) k.set(0.01, 0, 1).addScaledVector(d, -d.z);
  k.normalize();
  return { b: a.clone().addScaledVector(d, x).addScaledVector(k, h), c: a.clone().addScaledVector(d, len), over: Math.max(0, far - l1 - l2) };
}
const flat = (v: Vector3, n: Vector3) => v.addScaledVector(n, -v.dot(n)).normalize();

export const GRIP_OUT = 0.076, GRIP_IN = 0.026;

export function solve(p: Pose): Body {
  const qP = turn(p.pel); const qC = qP.clone().multiply(turn(p.ch)); const pelvis = room(p.pos);
  const spine: Body['spine'] = []; const at = pelvis.clone(); const N = 12;
  for (let i = 0; i <= N; i++) {
    const t = MathUtils.smoothstep((i / N) * SPINE, 0.03, 0.36);
    const q = qP.clone().slerp(qC, t);
    if (i) at.addScaledVector(new Vector3(0, 1, 0).applyQuaternion(q), SPINE / N);
    spine.push({ p: at.clone(), q });
  }
  const chest = at.clone();
  const qH = qC.clone().multiply(turn(p.head));
  const neck = chest.clone().add(new Vector3(0, 0.1, -0.005).applyQuaternion(qC));
  const head = neck.clone().add(new Vector3(0, 0.215, 0.03).applyQuaternion(qH));

  const arm = (a: Arm, s: 1 | -1, off: N3, other?: ArmOut): ArmOut => {
    if (a.blend) {
      const [x, y, t] = a.blend; const m = arm(x, s, off, other), n = arm(y, s, off, other); const way = (p: Limb, q: Limb, i: 'a' | 'b', j: 'b' | 'c') => p[j].clone().sub(p[i]).normalize().lerp(q[j].clone().sub(q[i]).normalize(), t).normalize();
      const A = m.a.clone().lerp(n.a, t), b = A.clone().addScaledVector(way(m, n, 'a', 'b'), UPPER), c = b.clone().addScaledVector(way(m, n, 'b', 'c'), FORE);
      const dir = m.dir.clone().lerp(n.dir, t).normalize(), palm = flat(m.palm.clone().lerp(n.palm, t), dir);
      return { a: A, b, c, dir, palm, grip: c.clone().addScaledVector(dir, GRIP_OUT).addScaledVector(palm, GRIP_IN), over: 0 };
    }
    const sh = chest.clone().add(sided([0.188 + off[0], off[1], off[2]], s, qC));
    // A raised arm lifts the shoulder with it.
    const lift = (v: Vector3) => { const up = Math.max(0, v.clone().normalize().dot(new Vector3(0, 1, 0).applyQuaternion(qC))); return sh.clone().addScaledVector(new Vector3(0, 1, 0).applyQuaternion(qC), up * 0.045); };
    let A: Vector3, b: Vector3, c: Vector3, over = 0; let dir: Vector3; const palm = new Vector3();
    const face = (d: Vector3) => { palm.copy(sided(a.p ?? [-1, 0, 0], s, qC)); if (Math.abs(palm.clone().normalize().dot(d)) > 0.995) palm.add(sided([-0.3, 0, 0.3], s, qC)); return flat(palm, d); };
    if (a.h) {
      const spot = a.at === 'c' ? chest.clone().add(sided(a.h, s, qC)) : a.at === 'p' ? pelvis.clone().add(sided(a.h, s, qP)) : a.at === 'g' ? other!.c.clone().add(sided(a.h, s, qC)) : room(a.h);
      const pole = sided(a.e ?? [0.5, -1, -0.2], s, qC);
      A = lift(spot.clone().sub(sh));
      let w = spot.clone(); let r = bend(A, w, pole, UPPER, FORE);
      for (let i = 0; i < (a.wrist ? 0 : 4); i++) { dir = r.c.clone().sub(r.b).normalize(); face(dir); w = spot.clone().addScaledVector(dir, -GRIP_OUT).addScaledVector(palm, -GRIP_IN); r = bend(A, w, pole, UPPER, FORE); }
      b = r.b; c = r.c; over = r.over; dir = c.clone().sub(b).normalize();
    } else {
      const u = sided(a.u!, s, qC).normalize(); dir = sided(a.f!, s, qC).normalize();
      A = lift(u); b = A.clone().addScaledVector(u, UPPER); c = b.clone().addScaledVector(dir, FORE);
    }
    face(dir);
    let hd = dir; let pm = palm.clone();
    if (a.wr) { const th = dir.clone().cross(palm).normalize(); const q = new Quaternion().setFromAxisAngle(th, MathUtils.degToRad(a.wr)); hd = dir.clone().applyQuaternion(q); pm = pm.applyQuaternion(q); if (hd.dot(palm) * a.wr < 0) { const r = q.invert(); hd = dir.clone().applyQuaternion(r); pm = palm.clone().applyQuaternion(r); } }
    return { a: A, b, c, dir: hd, palm: pm, grip: c.clone().addScaledVector(hd, GRIP_OUT).addScaledVector(pm, GRIP_IN), over };
  };
  const leg = (l: Leg, s: 1 | -1): LegOut => {
    const hip = pelvis.clone().add(sided([0.09, -0.03, 0], s, qP)); const fwd = new Vector3(0, 0, 1).applyQuaternion(qP);
    let b: Vector3, c: Vector3, over = 0, toe: Vector3;
    if (l.f) {
      const r = bend(hip, room(l.f), sided(l.k ?? [0.15, 0, 1], s, qP), THIGH, SHIN); ({ b, c, over } = r);
      const y = l.toe === undefined ? Math.atan2(fwd.x, fwd.z) : MathUtils.degToRad(l.toe); const up = MathUtils.degToRad(l.lift ?? 0);
      toe = new Vector3(Math.sin(y) * Math.cos(up), -Math.sin(up), Math.cos(y) * Math.cos(up));
    } else {
      const t = sided(l.t!, s, qP).normalize(), sh = sided(l.s!, s, qP).normalize();
      b = hip.clone().addScaledVector(t, THIGH); c = b.clone().addScaledVector(sh, SHIN);
      const f = t.clone().addScaledVector(sh, -t.dot(sh)); toe = (f.lengthSq() > 0.02 ? f.normalize() : flat(fwd.clone(), sh)).addScaledVector(sh, Math.tan(MathUtils.degToRad(l.lift ?? 20))).normalize();
    }
    const shin = c.clone().sub(b).normalize(); let sole = flat(shin.clone(), toe);
    if (l.f) { const side = new Vector3(0, 1, 0).cross(toe); sole = toe.clone().cross(side).negate().normalize(); if (sole.y > 0) sole.negate(); }
    return { a: hip, b, c, toe, sole, over };
  };
  // Whichever hand is held by the other waits for it.
  const first = p.R.at === 'g' ? 'L' : 'R';
  const one = first === 'R' ? arm(p.R, 1, p.shR) : arm(p.L, -1, p.shL);
  const two = first === 'R' ? arm(p.L, -1, p.shL, one) : arm(p.R, 1, p.shR, one);
  return { spine, pelvis, qP, qC, chest, neck, head, qH, R: first === 'R' ? one : two, L: first === 'R' ? two : one, RL: leg(p.RL, 1), LL: leg(p.LL, -1) };
}
export const facing = (x: Vector3, y: Vector3, z: Vector3) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));

/** One step of a move: seconds to get there, the words on the picture, what changes from the base pose, and how it speeds up. */
export type Ease = 'smooth' | 'in' | 'out' | 'even';
export type Key = [number, string, Partial<Pose>, Ease?];
export type Prop =
  | { k: 'dumbbell' | 'kettlebell'; hand: 'R' | 'L' } | { k: 'bat' }
  | { k: 'band'; from: N3; hands: Array<'R' | 'L'> }
  /** Leaves his hand when key number `from` ends and flies `to` a spot in the room. */
  | { k: 'ball' | 'medball'; to?: N3; from?: number; size?: number }
  | { k: 'bar'; on: 'back' | 'hands' } | { k: 'hexbar' } | { k: 'bench'; from: number; to: number; y: number; x?: number; w?: number } | { k: 'wall'; f: number } | { k: 'box'; h: number; f?: number } | { k: 'pullup'; h: number };
export interface Move {
  /** Read aloud in place of the picture. */
  say: string;
  /** Where we look from: degrees around him (0 in front, minus his right), degrees up, and arm only for a close look. */
  cam: [number, number, 'arm'?];
  base: Partial<Pose>; keys: Key[]; props?: Prop[];
  /** Keep moving through every key with no stops: running. */
  flow?: boolean;
  /** The ground slides by: right and forward, meters a second. */
  ground?: [number, number];
  /** The frame used for the still picture, in seconds. */
  still: number;
  open?: boolean;
}
const HANG: Arm = { u: [0.13, -1, 0.02], f: [0.06, -1, 0.16], p: [-1, 0, 0] };
export const STAND: Pose = { pos: [0, 0.912, 0], pel: [0, 0, 0], ch: [0, 0, 0], head: [0, 0, 0], R: HANG, L: HANG, RL: { f: [0.12, 0.08, 0] }, LL: { f: [-0.12, 0.08, 0] }, shR: [0, 0, 0], shL: [0, 0, 0] };

type V = number | string | undefined | V[] | { [k: string]: V };
function mix(a: V, b: V, t: number): V {
  if (typeof a === 'number' || typeof b === 'number') return ((a as number) ?? 0) + (((b as number) ?? 0) - ((a as number) ?? 0)) * t;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((x, i) => mix(x, b[i], t));
  if (a && b && typeof a === 'object' && typeof b === 'object') { const o: { [k: string]: V } = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = (a as never)[k] as V, y = (b as never)[k] as V; o[k] = x === undefined || y === undefined ? x ?? y : mix(x, y, t); } return o; }
  return t < 0.5 ? a : b;
}
/** Smooth path through four poses, for running. */
function through(a: V, b: V, c: V, d: V, t: number): V {
  if (typeof b === 'number' && typeof c === 'number') { const A = (a as number) ?? b, D = (d as number) ?? c; return 0.5 * (2 * b + (c - A) * t + (2 * A - 5 * b + 4 * c - D) * t * t + (3 * b - A - 3 * c + D) * t * t * t); }
  if (Array.isArray(b) && Array.isArray(c)) return b.map((x, i) => through((a as V[])?.[i], x, (c as V[])[i], (d as V[])?.[i], t));
  if (b && c && typeof b === 'object' && typeof c === 'object') { const o: { [k: string]: V } = {}; for (const k of Object.keys(b)) o[k] = through((a as never)?.[k], (b as never)[k], (c as never)[k], (d as never)?.[k], t); return o; }
  return b;
}
const EASE: Record<Ease, (t: number) => number> = { smooth: (t) => t * t * (3 - 2 * t), in: (t) => t * t, out: (t) => t * (2 - t), even: (t) => t };

export const lengthOf = (m: Move) => m.keys.reduce((n, k) => n + k[0], 0);
export const poseOf = (m: Move, i: number): Pose => { const n = m.keys.length; return { ...STAND, ...m.base, ...m.keys[((i % n) + n) % n][2] } as Pose; };
const kind = (a: Arm) => (a.h ? a.at ?? 'w' : 'point');
const arms = (out: Pose, a: Pose, b: Pose, t: number): Pose => { for (const k of ['R', 'L'] as const) if (kind(a[k]) !== kind(b[k])) out[k] = { blend: [a[k], b[k], t] }; return out; };
export function poseAt(m: Move, time: number): { pose: Pose; cue: string; key: number; x: number } {
  let t = time % lengthOf(m), i = 0;
  while (i < m.keys.length - 1 && t >= m.keys[i][0]) t -= m.keys[i++][0];
  const [secs, cue, , ease = 'smooth'] = m.keys[i]; const x = Math.min(1, t / secs);
  const a = poseOf(m, i - 1), b = poseOf(m, i);
  const pose = m.flow ? through(poseOf(m, i - 2) as never, a as never, b as never, poseOf(m, i + 1) as never, x) as unknown as Pose : arms(mix(a as never, b as never, EASE[ease](x)) as unknown as Pose, a, b, EASE[ease](x));
  return { pose, cue, key: i, x };
}
