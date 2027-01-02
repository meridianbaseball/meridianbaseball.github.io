// What the moving player does for each exercise. Built from the written steps in plans.ts. One entry per exercise id.
// Distances are in meters, turns in degrees. See solve.ts for how a pose is written.
import type { Arm, Key, Leg, Move, N3, Pose } from './solve';

const P = (p: Partial<Pose>) => p;
const DOWN: Arm = { u: [0.13, -1, 0.02], f: [0.06, -1, 0.16], p: [-1, 0, 0] };
const both = (a: Arm) => ({ R: a, L: a });
/** Hands on a med ball held at a spot in front of his chest (right, up, forward). */
const hold = (r: number, u: number, f: number, e: N3 = [0.7, -0.8, -0.2], w = 0.1): Partial<Pose> => ({ R: { h: [r + w, u, f], at: 'c', e, p: [-1, 0, 0.15] }, L: { h: [w - r, u, f], at: 'c', e, p: [-1, 0, 0.15] } });
const feet = (r: Leg, l: Leg) => ({ RL: r, LL: l });
/** The other way around, left for right. */
const flip = (p: Partial<Pose>): Partial<Pose> => {
  const o: Partial<Pose> = Object.assign({}, p); const x = (v: N3): N3 => [-v[0], v[1], v[2]]; const t = (v: N3): N3 => [-v[0], v[1], -v[2]];
  if (p.pos) o.pos = x(p.pos); for (const k of ['pel', 'ch', 'head'] as const) if (p[k]) o[k] = t(p[k]!);
  const a = (q?: Arm) => q && (q.at === 'w' && q.h ? { ...q, h: x(q.h) } : q); const g = (q?: Leg) => q && ({ ...q, ...(q.f && { f: x(q.f) }), ...(q.toe !== undefined && { toe: -q.toe }) });
  delete o.R; delete o.L; delete o.RL; delete o.LL;
  if (p.L) o.R = a(p.L); if (p.R) o.L = a(p.R); if (p.LL) o.RL = g(p.LL); if (p.RL) o.LL = g(p.RL);
  return o;
};

/** Running or walking on the spot while the ground slides by. size: how long the stride is, high: how high the heel comes up. */
function stride(size: number, high: number, secs: number, cue: string, opts: { knee?: number; lean?: number; walk?: boolean; arms?: Arm } = {}): Key[] {
  const { knee = 0, lean = 6, walk, arms } = opts;
  const path: Array<[number, number, number]> = [[size * 0.55, 0.09, -8], [0, 0.08, 0], [-size * 0.75, 0.15, 42], [-size * 0.7, 0.16 + high, 65], [size * 0.1, 0.16 + high * 0.75 + knee, 25], [size * 0.6, 0.14 + high * 0.25 + knee * 0.5, 0]];
  const leg = (i: number, r: number): Leg => { const q = path[i % 6]; return { f: [r, q[1], q[0]], lift: q[2] }; };
  const arm = (s: number): Arm => arms ?? (walk ? { u: [0.12, -1, s * 0.35], f: [0.05, -1, 0.25 + s * 0.45] } : { u: [0.22, -1, s * 0.75], f: [-0.25, 0.1 + Math.max(0, s) * 0.45, 1] });
  return path.map((_, i): Key => { const s = Math.cos((i / 6) * 2 * Math.PI); const up = walk ? 0.005 : 0.03;
    return [secs / 6, cue, P({ pos: [0, (walk ? 0.9 : 0.87) + up * Math.sin((i / 3) * 2 * Math.PI - 1.2), 0], pel: [s * 6, lean * 0.4, 0], ch: [-s * 12, lean * 0.6, 0], head: [s * 6, 0, 0], R: arm(-s), L: arm(s), RL: leg(i, 0.09), LL: leg(i + 3, -0.09) })]; });
}

const SEAT: Partial<Pose> = { pos: [0, 0.56, 0], pel: [0, 8, 0], ch: [0, 10, 0], head: [0, 12, 0], RL: { f: [0.17, 0.08, 0.42], k: [0.1, 1, 0.3] }, LL: { f: [-0.17, 0.08, 0.42], k: [0.1, 1, 0.3] }, L: { h: [-0.17, 0.6, 0.33], at: 'w', e: [1, -0.4, -0.4], p: [0, -1, 0] } };
const onLeg = (p: N3, wr = 0): Arm => ({ h: [0.15, 0.645, 0.545], at: 'w', e: [0.35, -0.8, -0.6], p, wr });
const STOOL = { k: 'bench', from: -0.2, to: 0.2, y: 0.46, w: 0.6 } as const;

// Sideways to the target, glove side first. The target is straight ahead in the room.
const SET: Partial<Pose> = { pos: [0, 0.88, 0], pel: [-88, 0, 0], head: [75, 0, 0], ...feet({ f: [0, 0.08, -0.2], toe: -90 }, { f: [0, 0.08, 0.2], toe: -80 }), ...hold(0, -0.2, 0.2, undefined, 0.05) };
const COCK: Partial<Pose> = { pos: [0, 0.76, 0.2], pel: [-50, 4, 0], ch: [-28, -4, 0], head: [70, 2, 0], R: { u: [1, 0.05, -0.25], f: [0.1, 1, -0.12], p: [0.1, 0, -1] }, L: { u: [0.95, 0.05, 0.3], f: [0.1, -0.1, 1], p: [0, -1, 0] }, ...feet({ f: [0.02, 0.1, -0.35], toe: -80, lift: 15 }, { f: [0, 0.08, 0.56], toe: -12 }) };
const LAY: Partial<Pose> = { pos: [0, 0.77, 0.34], pel: [-4, 6, 0], ch: [-6, -6, 4], head: [8, 4, 0], R: { u: [1, 0.08, 0.05], f: [0.25, 0.55, -0.82], p: [0, 0.85, 0.5] }, L: { u: [0.5, -0.5, 0.4], f: [-0.4, 0.4, 0.8], p: [-0.3, 0, -1] }, ...feet({ f: [0.03, 0.17, -0.25], toe: -45, lift: 50 }, { f: [0, 0.08, 0.56], toe: -5 }) };
const LET: Partial<Pose> = { pos: [0, 0.79, 0.42], pel: [10, 14, 0], ch: [8, 22, 10], head: [-10, -10, 0], R: { u: [0.9, 0.16, 0.5], f: [0.28, 0.5, 0.85], p: [0, -0.7, 0.7] }, L: { u: [0.35, -0.85, 0.05], f: [-0.45, 0.35, 0.8], p: [-0.3, 0, -1] }, ...feet({ f: [0.05, 0.24, -0.14], toe: -25, lift: 65 }, { f: [0, 0.08, 0.56], toe: 0 }) };
const THRU: Partial<Pose> = { pos: [-0.02, 0.76, 0.5], pel: [34, 26, 0], ch: [22, 32, 6], head: [-30, -40, 0], R: { u: [-0.35, -0.55, 0.75], f: [-0.7, -0.7, 0.15], p: [0, -0.4, -1] }, L: { u: [0.3, -0.8, -0.35], f: [-0.4, 0.2, 0.8], p: [-0.3, 0, -1] }, ...feet({ f: [0.2, 0.28, 0.12], toe: 10, lift: 55 }, { f: [0, 0.08, 0.56], toe: 0 }) };
const AWAY: N3 = [0, 1.3, 4];
const throwIt = (n: number): Key[] => [[0.18, 'Throw', LAY, 'in'], [0.1, 'Throw', LET, 'even'], [0.45, 'Finish', THRU, 'out'], [0.7, 'Finish', THRU], [n, '', SET]];

const LIE: Partial<Pose> = { pos: [0, 0.19, 0], pel: [0, 0, 90], head: [0, 0, 3], shL: [-0.07, 0.01, 0.03], RL: { t: [0.05, -0.7, 0.75], s: [-0.1, -1, -0.5] }, LL: { t: [0.12, -0.6, 0.85], s: [0.08, -1, -0.5] }, L: { h: [-0.9, 0.06, -0.02], at: 'w', e: [0.2, 0.4, 1], p: [-1, 0, 0] } };
const BACK: Partial<Pose> = { pos: [0, 0.13, 0], pel: [0, -90, 0], head: [0, 8, 0], ...both({ u: [0.3, -1, -0.1], f: [0.2, -1, -0.05], p: [0, 0, -1] }) };
const LUNGE: Partial<Pose> = { ...feet({ f: [0.13, 0.1, -0.28], lift: 25 }, { f: [-0.11, 0.08, 0.26] }), pos: [0, 0.84, 0.02] };
const Y: Arm = { u: [0.52, 0.85, -0.03], f: [0.52, 0.85, -0.03], p: [-0.85, 0.52, 0] };
const T: Arm = { u: [1, 0.02, -0.06], f: [1, 0.02, -0.06], p: [0, 1, 0] };
const I: Arm = { u: [0.06, 1, 0], f: [0.02, 1, 0.02], p: [-1, 0, 0] };
const FRONT: Arm = { u: [0.02, -0.12, 1], f: [0, -0.1, 1], p: [-1, 0, 0] };
const HINGE: Partial<Pose> = { pos: [0, 0.83, -0.16], pel: [0, 58, 0], ch: [0, 12, 0], head: [0, -18, 0], ...feet({ f: [0.13, 0.08, 0] }, { f: [-0.13, 0.08, 0] }) };
const HINGED: Arm = { u: [0.05, -0.34, 1], f: [0.02, -0.34, 1], p: [-1, 0, 0] };
const bridgeUp: Partial<Pose> = { pos: [0, 0.34, 0.05], pel: [0, -117, 0], ch: [0, 8, 0], head: [0, 30, 0], ...both({ u: [0.3, -1, -0.55], f: [0.2, -1, -0.4], p: [0, 0, -1] }) };

/** A push-up that ends with a reach. high is how far his shoulders are off the floor. */
function pushUp(knees: boolean): Move {
  const at = (high: number, sh: number, e: N3): Partial<Pose> => {
    const [low, len, back] = knees ? [0.07, 0.45, -0.72] : [0.14, 0.85, -1.12]; const a = Math.asin((high - low) / (len + 0.43)); const arm = { at: 'w', wrist: 1, wr: -85, e, p: [0, -1, 0] as N3 } as const;
    const leg = (r: number): Leg => (knees ? { t: [0.03, -1, 0.02], s: [0, -0.75, -0.66], lift: 60 } : { f: [r, 0.14, back], k: [0, 0, 1], toe: 0, lift: 78 });
    return { pos: [0, low + Math.sin(a) * len, back + Math.cos(a) * len], pel: [0, 90 - (a * 180) / Math.PI, 0], head: [0, -14, 0], shR: [-0.01, 0, sh], shL: [-0.01, 0, sh], R: { ...arm, h: [0.25, 0.05, 0.1] }, L: { ...arm, h: [-0.25, 0.05, 0.1] }, RL: leg(0.09), LL: leg(-0.09) };
  };
  const top = at(0.585, 0, [0.6, -0.6, 0]), reach = at(0.65, 0.06, [0.6, -0.6, 0]);
  return { say: `A push-up${knees ? ' on the knees' : ''}, then at the top the elbows stay straight and he pushes the floor away a little more`, cam: [-64, 12], open: true, base: top, still: 2.6, keys: [[1.6, 'Lower slowly', at(0.2, -0.02, [0.7, -0.8, 0])], [1, 'Push up', top], [0.7, 'Push the floor away', reach], [1, 'Hold 1 second', reach], [0.6, 'Back to the top', {}]] };
}

export const MOVES: Record<string, Move> = {
  // Warm up
  jog: { say: 'A player jogs easily', cam: [-62, 8], flow: true, ground: [0, 2.4], base: {}, keys: stride(0.5, 0.26, 0.78, 'Easy jog'), still: 0.3 },
  highKnees: { say: 'A player jogs in place, knees coming up', cam: [-50, 8], flow: true, base: {}, keys: stride(0.1, 0.2, 0.72, 'Jog in place', { knee: 0.16, lean: 2 }), still: 0.5 },
  quickFeet: { say: 'A player runs in place, slow at first and then fast', cam: [-50, 8], flow: true, base: {}, still: 1,
    keys: [...stride(0.06, 0.12, 0.9, 'Start easy', { knee: 0.14, lean: 4 }), ...stride(0.06, 0.12, 0.72, 'Faster', { knee: 0.22, lean: 5 }), ...stride(0.06, 0.12, 0.5, 'Fast', { knee: 0.28, lean: 6 }), ...stride(0.06, 0.12, 0.44, 'Fast', { knee: 0.3, lean: 6 }), ...stride(0.06, 0.12, 0.44, 'Fast', { knee: 0.3, lean: 6 })] },
  buildUps: { say: 'A player starts at an easy run and gets faster', cam: [-62, 8], flow: true, ground: [0, 5], base: {}, still: 2.6,
    keys: [...stride(0.5, 0.26, 0.8, 'Start easy', { lean: 8 }), ...stride(0.62, 0.34, 0.68, 'Get faster', { knee: 0.06, lean: 12 }), ...stride(0.68, 0.42, 0.56, 'Get faster', { knee: 0.12, lean: 14 }), ...stride(0.68, 0.46, 0.5, 'Finish fast', { knee: 0.18, lean: 14 }), ...stride(0.68, 0.46, 0.5, 'Finish fast', { knee: 0.18, lean: 14 }), ...stride(0.5, 0.26, 0.8, 'Slow down', { lean: 2 })] },
  easyCardio: { say: 'A player walks briskly', cam: [-62, 8], flow: true, ground: [0, 1.6], base: {}, keys: stride(0.46, 0.06, 1.05, 'Brisk walk', { walk: true, lean: 3 }), still: 0.2 },
  swoops: (() => {
    const step: Partial<Pose> = { pos: [0.03, 0.9, 0.06], RL: { f: [0.1, 0.1, 0.36], lift: -28 }, LL: { f: [-0.11, 0.08, 0] }, ...both({ u: [0.25, -1, -0.35], f: [0.15, -1, -0.1] }) };
    const low: Partial<Pose> = { ...step, pos: [0.0, 0.8, -0.14], pel: [0, 62, 0], ch: [0, 14, 0], head: [0, -5, 0], R: { h: [0.2, 0.33, 0.3], at: 'w', e: [1, 0, -0.3] }, L: { h: [-0.04, 0.33, 0.3], at: 'w', e: [1, 0, -0.3] } };
    const past: Partial<Pose> = { ...low, R: { h: [0.2, 0.33, 0.42], at: 'w', e: [1, 0, -0.3] }, L: { h: [-0.04, 0.33, 0.42], at: 'w', e: [1, 0, -0.3] }, pel: [0, 64, 0] };
    const back: Partial<Pose> = { ...low, R: { h: [0.22, 0.48, 0], at: 'w', e: [1, 0, -0.3] }, L: { h: [-0.08, 0.48, 0], at: 'w', e: [1, 0, -0.3] }, pel: [0, 50, 0] };
    const tall: Partial<Pose> = { ...step, pos: [0.03, 0.9, 0.06], ...both({ u: [0.1, -0.3, 1], f: [0.05, 0.1, 1] }) };
    const one: Array<[number, string, Partial<Pose>]> = [[0.6, 'Heel out, toes up', step], [0.9, 'Hips back', back], [0.5, 'Swoop past your toes', low], [0.5, 'Swoop past your toes', past], [0.8, 'Stand tall', tall]];
    return { say: 'Heel out with toes up, hips back, both hands swoop down past the toes, then stand and switch legs', cam: [-66, 8], base: {}, still: 2.3, keys: [...one.map(([s, c, p]): Key => [s, c, p]), ...one.map(([s, c, p]): Key => [s, c, flip(p)])] };
  })(),
  karaoke: (() => {
    const arms = both({ u: [1, -0.15, 0.15], f: [1, -0.05, 0.3], p: [0, -1, 0] });
    const k = (x: number, yaw: number, r: N3, l: N3): Key => [0.24, 'Chest still, hips turn', P({ ...arms, pos: [x, 0.86, 0], pel: [yaw, 3, 0], ch: [-yaw, 3, 0], RL: { f: r, toe: yaw }, LL: { f: l, toe: yaw } })];
    return { say: 'Moving sideways, one leg crosses in front, then behind, while the chest stays facing forward', cam: [8, 10], flow: true, ground: [-1.5, 0], base: {}, still: 0.5,
      keys: [k(0, 0, [0.28, 0.1, 0], [-0.28, 0.08, 0]), k(0.02, 20, [0.02, 0.24, 0.24], [-0.1, 0.08, 0]), k(0, 36, [-0.27, 0.08, 0.2], [0.1, 0.1, -0.02]), k(0, 14, [0.02, 0.08, 0.1], [-0.05, 0.2, -0.08]), k(0, 0, [0.26, 0.1, 0], [-0.28, 0.08, 0]), k(0.02, -18, [0.02, 0.22, -0.24], [-0.1, 0.08, 0]), k(0, -32, [-0.27, 0.1, -0.2], [0.08, 0.1, 0.03]), k(0, -12, [0.02, 0.08, -0.1], [-0.05, 0.2, 0.06])] };
  })(),
  skaters: (() => {
    const land: Partial<Pose> = { pos: [0.4, 0.7, -0.06], pel: [0, 24, 0], ch: [14, 16, 0], head: [-10, -24, 0], RL: { f: [0.46, 0.08, 0], toe: 0 }, LL: { f: [0.12, 0.26, -0.34], toe: 0, lift: 40, k: [0, -0.3, 1] }, R: { u: [0.35, -0.7, -0.6], f: [0.1, -0.5, 0.9] }, L: { u: [-0.15, -0.7, 0.8], f: [-0.6, -0.2, 0.8] } };
    const air: Partial<Pose> = { pos: [0, 0.94, 0], pel: [0, 10, 0], ch: [0, 8, 0], head: [0, -8, 0], RL: { f: [0.3, 0.2, -0.05], lift: 35 }, LL: { f: [-0.3, 0.2, 0], lift: 15 }, ...both({ u: [0.5, -0.8, 0], f: [0.2, -0.5, 0.8] }) };
    return { say: 'Push off one leg sideways, land softly on the other with the knee bent, and hold', cam: [0, 9], base: {}, still: 0.35, keys: [[0.35, 'Land soft', land, 'out'], [1, 'Hold it', { ...land, pos: [0.4, 0.68, -0.07] }], [0.35, 'Push off', air, 'in'], [0.35, 'Land soft', flip(land), 'out'], [1, 'Hold it', flip({ ...land, pos: [0.4, 0.68, -0.07] })], [0.35, 'Push off', air, 'in']] };
  })(),
  hipTurns: (() => {
    const legs: Partial<Pose> = { pos: [0, 0.13, 0], RL: { f: [0.46, 0.07, -0.2], k: [0.5, 0.1, 1], toe: -120, lift: 20 }, LL: { f: [0.12, 0.07, 0.4], k: [1, 0.1, 0.3], toe: -60, lift: 20 } };
    return { say: 'Seated with both knees bent, the chest turns over the front leg, then opens up the other way', cam: [-14, 22], base: legs, still: 4.2, keys: [
      [1.2, 'Chest over your front leg', P({ pel: [18, 14, 0], ch: [22, 26, 0], head: [0, -6, 0], R: { h: [-0.2, 0.08, 0.52], at: 'w', e: [1, 0, 0], p: [0, -0.7, -0.7] }, L: { h: [-0.5, 0.06, 0.34], at: 'w', e: [1, 0, 0], p: [0, -0.7, -0.7] } })],
      [0.5, 'Chest over your front leg', P({ pel: [18, 14, 0], ch: [24, 30, 0], head: [0, -6, 0], R: { h: [-0.2, 0.08, 0.52], at: 'w', e: [1, 0, 0], p: [0, -0.7, -0.7] }, L: { h: [-0.5, 0.06, 0.34], at: 'w', e: [1, 0, 0], p: [0, -0.7, -0.7] } })],
      [1.6, 'Open up, eyes follow your hand', P({ pel: [4, 0, 0], ch: [-48, 2, 0], head: [-34, -8, 0], R: { h: [0.62, 0.95, 0.08], at: 'w', e: [0, -1, -0.3], p: [0, 0, 1] }, L: { h: [-0.42, 0.06, 0.16], at: 'w', e: [1, 0, -0.5], p: [0, -1, 0] } })],
      [0.6, 'Open up, eyes follow your hand', P({ pel: [4, 0, 0], ch: [-54, 0, 0], head: [-36, -10, 0], R: { h: [0.6, 1.0, 0.0], at: 'w', e: [0, -1, -0.3], p: [0, 0, 1] }, L: { h: [-0.42, 0.06, 0.16], at: 'w', e: [1, 0, -0.5], p: [0, -1, 0] } })]], open: true };
  })(),
  firmFrontLeg: (() => {
    const g: Partial<Pose> = { ...SET, ...hold(0.12, 0.0, 0.24) };
    return { say: 'Sideways to a wall with a med ball at the throwing shoulder: load, stride, land bent, firm up the front leg and turn the ball into the wall with both hands', cam: [-80, 9], base: g, still: 1.85, open: true,
      props: [{ k: 'medball', to: [0, 1.15, 1.6], from: 4 }, { k: 'wall', f: 1.7 }], keys: [
        [0.5, 'Ball at your shoulder', g], [0.8, 'Load your back leg', { ...g, pos: [0, 0.84, -0.14], pel: [-96, 0, 0], LL: { f: [0.12, 0.5, 0.02], toe: -90, lift: 20, k: [0, 0.3, 1] }, RL: { f: [0, 0.08, -0.2], toe: -90 } }],
        [0.55, 'Land with a bent knee', { ...g, pos: [0, 0.73, 0.16], pel: [-62, 2, 0], ch: [-28, 0, 0], head: [75, 0, 0], ...feet({ f: [0.02, 0.1, -0.33], toe: -80, lift: 15 }, { f: [0, 0.08, 0.5], toe: -12 }) }],
        [0.2, 'Firm up, turn and throw', { pos: [0, 0.79, 0.26], pel: [-14, 4, 0], ch: [-16, 4, 0], head: [24, 0, 0], ...hold(0.06, -0.04, 0.34), ...feet({ f: [0.03, 0.16, -0.25], toe: -50, lift: 45 }, { f: [0, 0.08, 0.5], toe: -5 }) }, 'in'],
        [0.12, 'Firm up, turn and throw', { pos: [0, 0.84, 0.32], pel: [6, 10, 0], ch: [6, 8, 0], head: [-8, -10, 0], ...hold(0, -0.03, 0.5), ...feet({ f: [0.04, 0.22, -0.16], toe: -30, lift: 60 }, { f: [0, 0.08, 0.5], toe: 0 }) }, 'even'],
        [0.35, 'Back leg comes through', { pos: [0, 0.84, 0.4], pel: [14, 16, 0], ch: [10, 12, 0], head: [-14, -16, 0], ...hold(0, -0.1, 0.48, undefined, 0.16), ...feet({ f: [0.16, 0.12, 0.3], toe: 0, lift: 20 }, { f: [0, 0.08, 0.5], toe: 0 }) }, 'out'],
        [0.8, 'Back leg comes through', { pos: [0, 0.84, 0.4], pel: [14, 14, 0], ch: [8, 8, 0], head: [-14, -12, 0], ...hold(0, -0.14, 0.42, undefined, 0.16), ...feet({ f: [0.16, 0.08, 0.34], toe: 0 }, { f: [0, 0.08, 0.5], toe: 0 }) }],
        [0.8, '', g]] };
  })(),
  squeezeCarry: { say: 'A player walks tall with a weight squeezed in each hand', cam: [-40, 8], flow: true, ground: [0, 1.1], base: {}, still: 0.2, props: [{ k: 'kettlebell', hand: 'R' }, { k: 'kettlebell', hand: 'L' }], keys: stride(0.34, 0.05, 1.2, 'Squeeze hard, walk tall', { walk: true, lean: 0, arms: { u: [0.17, -1, 0], f: [0.1, -1, 0.06], p: [-1, 0, 0] } }) },
  ballSqueeze: { say: 'Standing with a baseball in the hand, two fingers on top, squeeze hard and let go', cam: [-28, 10, 'arm'], base: { R: { u: [0.15, -1, 0.1], f: [-0.15, 0.25, 1], p: [-1, 0, 0] } }, props: [{ k: 'ball' }], still: 1, keys: [[0.5, 'Squeeze 5 seconds', { R: { u: [0.15, -1, 0.12], f: [-0.15, 0.32, 1], p: [-1, 0, 0] } }], [5, 'Squeeze 5 seconds', { R: { u: [0.15, -1, 0.12], f: [-0.15, 0.32, 1], p: [-1, 0, 0] } }], [1.2, 'Let go', {}]] },
  bandITY: { say: 'Facing the fence with a band on each wrist, arms go straight overhead, then out to a Y, then straight out to the sides', cam: [-38, 9], base: both(FRONT), props: [{ k: 'band', from: [0, 1.15, 1.35], hands: ['R', 'L'] }], still: 1.2, keys: [[1, 'I: straight overhead', both(I)], [0.4, 'I: straight overhead', both(I)], [2, 'Slow on the way back', {}], [1, 'T: straight out', both({ ...T, p: [0, 0.3, 1] })], [0.4, 'T: straight out', both({ ...T, p: [0, 0.3, 1] })], [2, 'Slow on the way back', {}], [1, 'Y: in between', both(Y)], [0.4, 'Y: in between', both(Y)], [2, 'Slow on the way back', {}]] },
  bentITY: { say: 'Bent over at the hips with a flat back, empty hands rise into an I, a T and a Y', cam: [-48, 12], base: { ...HINGE, ...both(HINGED) }, still: 1.2, keys: [[1, 'I: past your ears', both(I)], [0.5, 'I: past your ears', both(I)], [1.8, 'Slow down', {}], [1, 'T: straight out', both(T)], [0.5, 'T: straight out', both(T)], [1.8, 'Slow down', {}], [1, 'Y: in between', both(Y)], [0.5, 'Y: in between', both(Y)], [1.8, 'Slow down', {}]] },
  bandChestFly: { say: 'Back to the fence with a band on each wrist, both hands come together in front, then go back slowly', cam: [-26, 14], base: { ...LUNGE, ...both({ u: [1, -0.12, 0.05], f: [0.9, -0.08, 0.35], p: [-0.35, 0, 0.9] }) }, props: [{ k: 'band', from: [0, 1.2, -1.3], hands: ['R', 'L'] }], still: 0.7, keys: [[1, 'Hands together', both({ u: [0.1, -0.18, 1], f: [-0.48, -0.05, 1], p: [-1, 0, -0.45] })], [0.5, 'Reach a little farther', { ...both({ u: [-0.02, -0.16, 1], f: [-0.32, -0.02, 1], p: [-1, 0, -0.3] }), shR: [-0.02, 0, 0.05], shL: [-0.02, 0, 0.05] }], [2.2, 'Go back slowly', {}], [0.3, 'Stop even with your chest', {}]] },
  wallPushReach: (() => {
    const lean = (pitch: number, e: N3, sh: number): Partial<Pose> => { const a = (pitch * Math.PI) / 180; return { pos: [0, 0.08 + 0.832 * Math.cos(a), 0.832 * Math.sin(a) - 0.72], pel: [0, pitch, 0], head: [0, -pitch * 0.5, 0], shR: [-0.01, 0, sh], shL: [-0.01, 0, sh], R: { h: [0.24, 1.16, 0.24], at: 'w', wrist: 1, wr: -80, e, p: [0, -1, 0] }, L: { h: [-0.24, 1.16, 0.24], at: 'w', wrist: 1, wr: -80, e, p: [0, -1, 0] } }; };
    return { say: 'Hands on a wall, lower the chest toward it, push away, then reach a little farther', cam: [-106, 10], open: true, base: { ...feet({ f: [0.12, 0.1, -0.72], lift: 10 }, { f: [-0.12, 0.1, -0.72], lift: 10 }), ...lean(20, [0.6, -1, -0.3], 0) }, props: [{ k: 'wall', f: 0.3 }], still: 1.2, keys: [[1.4, 'Chest to the wall', lean(33, [0.7, -1, -0.3], -0.02)], [1, 'Push away', lean(21, [0.6, -1, -0.3], 0)], [0.6, 'Reach a little farther', lean(18, [0.5, -1, -0.2], 0.05)], [0.6, 'Reach a little farther', lean(18, [0.5, -1, -0.2], 0.05)]] };
  })(),
  reverseThrow: { say: 'Facing the band, the arm goes from the follow-through back up to the throwing position, then lowers slowly', cam: [-62, 9], props: [{ k: 'band', from: [-0.1, 0.7, 1.5], hands: ['R'] }], still: 1.2, base: { ...LUNGE, pel: [14, 14, 0], ch: [14, 22, 0], head: [-20, -22, 0], R: { u: [-0.15, -0.6, 0.8], f: [-0.5, -0.8, 0.4], p: [-0.5, -0.2, -1] }, L: { u: [0.2, -1, 0], f: [-0.2, 0, 1] } }, keys: [[0.5, 'Back up to your throwing position', { pel: [4, 6, 0], ch: [0, 10, 0], head: [-4, -12, 0], R: { u: [0.5, -0.25, 0.75], f: [0.1, 0.15, 1], p: [-0.6, -0.8, 0] }, L: { u: [0.2, -1, 0], f: [-0.2, 0, 1] }, pos: [0, 0.84, -0.01] }, 'in'], [0.6, 'Back up to your throwing position', { pel: [-20, 0, 0], ch: [-20, -3, 0], head: [34, 0, 0], R: { u: [1, 0.04, -0.15], f: [0.1, 1, -0.1], p: [0, 0, 1] }, L: { u: [0.3, -0.8, 0.5], f: [-0.2, 0.1, 1] }, pos: [0, 0.84, -0.05] }, 'out'], [0.4, 'Back up to your throwing position', { pel: [-20, 0, 0], ch: [-20, -3, 0], head: [34, 0, 0], R: { u: [1, 0.04, -0.15], f: [0.1, 1, -0.1], p: [0, 0, 1] }, L: { u: [0.3, -0.8, 0.5], f: [-0.2, 0.1, 1] }, pos: [0, 0.84, -0.05] }], [1.5, '3 seconds down', { pel: [4, 6, 0], ch: [0, 10, 0], head: [-4, -12, 0], R: { u: [0.5, -0.25, 0.75], f: [0.1, 0.15, 1], p: [-0.6, -0.8, 0] }, L: { u: [0.2, -1, 0], f: [-0.2, 0, 1] }, pos: [0, 0.84, -0.01] }, 'even'], [1.5, '3 seconds down', {}, 'even'], [0.3, '3 seconds down', {}]] },
  reverseThrowBall: (() => {
    const kneel: Partial<Pose> = { pos: [0, 0.5, 0], RL: { f: [0.12, 0.1, -0.38], k: [0, -0.6, 1], lift: 75 }, LL: { f: [-0.13, 0.08, 0.4], k: [0.1, 0.6, 1] } };
    const start: Partial<Pose> = { ...kneel, pel: [8, 4, 0], ch: [38, 16, 0], head: [-10, 0, 0], R: { u: [-0.35, -0.65, 0.7], f: [-0.8, -0.5, 0.4], p: [-0.4, -0.2, -1] }, L: { u: [0.25, -1, -0.1], f: [-0.2, -0.1, 1] } };
    const turned: Partial<Pose> = { ...kneel, pel: [0, 0, 0], ch: [-10, 2, 0], head: [-20, 0, 0], R: { u: [0.5, -0.1, 0.8], f: [0.35, 0.3, 0.9], p: [-0.8, 0, 0.6] }, L: { u: [0.25, -1, 0], f: [-0.2, -0.1, 1] } };
    return { say: 'Kneeling with the back to a wall, the chest turns and the ball is tossed behind, thumb up, above the throwing shoulder', cam: [-52, 9], open: true, base: start, still: 1.05, props: [{ k: 'ball', size: 0.05, to: [0.35, 1.5, -1.45], from: 2 }, { k: 'wall', f: -1.55 }], keys: [[0.5, 'Ball by your front hip', start], [0.3, 'Turn your chest', turned, 'in'], [0.22, 'Let it go above your shoulder', { ...kneel, pel: [-10, 0, 0], ch: [-46, -4, 0], head: [-26, 0, 0], R: { u: [0.9, 0.35, 0.1], f: [0.75, 0.75, -0.3], p: [-0.3, 0.3, 1] }, L: { u: [0.3, -1, 0.2], f: [-0.2, 0, 1] } }, 'even'], [0.3, 'Easy', { ...kneel, pel: [-12, 0, 0], ch: [-54, -6, 0], head: [-26, 0, 0], R: { u: [1, 0.4, -0.2], f: [0.9, 0.6, -0.5], p: [-0.3, 0.3, 1] }, L: { u: [0.3, -1, 0.2], f: [-0.2, 0, 1] } }, 'out'], [0.8, 'Easy', { ...kneel, pel: [-12, 0, 0], ch: [-52, -6, 0], head: [-26, 0, 0], R: { u: [1, 0.3, -0.2], f: [0.9, 0.6, -0.4], p: [-0.3, 0.3, 1] }, L: { u: [0.3, -1, 0.2], f: [-0.2, 0, 1] } }], [0.5, '', turned, 'in'], [0.5, '', start, 'out']] };
  })(),
  forwardThrow: { say: 'Back to the band, a slow loose throwing motion all the way to the follow-through', cam: [-58, 9], props: [{ k: 'band', from: [0.15, 1.25, -1.5], hands: ['R'] }], still: 1.5, base: { ...COCK, pos: [0, 0.84, 0.02], ...feet({ f: [0.06, 0.1, -0.28], toe: -60, lift: 18 }, { f: [-0.06, 0.08, 0.26], toe: -5 }), pel: [-34, 2, 0], ch: [-26, -2, 0], head: [54, 0, 0] }, keys: [[0.8, 'Loose and easy', { pel: [-6, 4, 0], ch: [-6, 2, 0], head: [10, 0, 0], pos: [0, 0.84, 0.06], R: { u: [1, 0.1, 0.1], f: [0.2, 0.8, -0.5], p: [0, 0.6, 0.8] }, L: LAY.L }, 'in'], [0.4, 'Loose and easy', { pel: [8, 8, 0], ch: [8, 18, 8], head: [-10, -10, 0], pos: [0, 0.83, 0.1], R: LET.R, L: LET.L }, 'even'], [0.7, 'All the way through', { pel: [22, 14, 0], ch: [20, 28, 6], head: [-24, -24, 0], pos: [0, 0.82, 0.12], R: THRU.R, L: THRU.L }, 'out'], [0.4, 'All the way through', { pel: [22, 14, 0], ch: [20, 28, 6], head: [-24, -24, 0], pos: [0, 0.82, 0.12], R: THRU.R, L: THRU.L }], [0.9, 'Back to the start', { pel: [-8, 6, 0], ch: [0, 8, 0], head: [8, -6, 0], pos: [0, 0.84, 0.06], R: { u: [0.5, -0.6, 0.5], f: [0.1, -0.2, 1], p: [-0.3, -1, 0] }, L: LAY.L }, 'in'], [0.7, 'Back to the start', {}, 'out']] },
  armCircles: (() => {
    const ring = (size: number, secs: number, cue: string): Key[] => Array.from({ length: 8 }, (_, i): Key => { const a = (i / 8) * 2 * Math.PI; const d: N3 = [1, 0.05 + Math.cos(a) * size, Math.sin(a) * size]; return [secs / 8, cue, both({ u: d, f: d, p: [0, -1, 0] })]; });
    return { say: 'Arms straight out to the sides, circles start small and get bigger', cam: [-30, 10], flow: true, base: {}, still: 4, keys: [...ring(0.12, 1, 'Small circles'), ...ring(0.16, 1, 'Small circles'), ...ring(0.35, 1.2, 'Bigger'), ...ring(0.6, 1.4, 'As big as is easy'), ...ring(0.6, 1.4, 'As big as is easy')] };
  })(),

  // After you throw
  sideLyingEr: (() => {
    const at = (d: number): Partial<Pose> => { const a = (d * Math.PI) / 180; return { R: { u: [0.09, -1, 0.05], f: [Math.sin(a), 0, Math.cos(a)], p: [-Math.cos(a), 0, Math.sin(a)] } }; };
    return { say: 'On his side with the elbow tucked, the hand turns up to the ceiling with a dumbbell, then lowers slowly', cam: [14, 18], base: { ...LIE, ...at(-38) }, still: 1.5, props: [{ k: 'dumbbell', hand: 'R' }], keys: [[1.3, 'Hand up to the ceiling', at(66)], [0.5, 'Hold', at(66)], [3, '3 seconds down', {}], [0.4, '3 seconds down', {}]] };
  })(),
  pushUpPlus: pushUp(false),
  kneePushUpPlus: pushUp(true),
  bandEr: (() => {
    const at = (d: number): Partial<Pose> => { const a = (d * Math.PI) / 180; return { R: { u: [0.1, -1, 0.04], f: [Math.sin(a), 0, Math.cos(a)], p: [-Math.cos(a), 0, Math.sin(a)] } }; };
    return { say: 'Standing with the elbow tucked, the hand turns out against a band, then comes back slowly', cam: [-16, 14], base: at(-55), still: 1.4, props: [{ k: 'band', from: [-1.15, 1.02, 0.2], hands: ['R'] }], keys: [[1.2, 'Turn your hand out', at(48)], [0.5, 'Hold', at(48)], [3, '3 seconds back', {}], [0.4, '3 seconds back', {}]] };
  })(),
  proneYT: { say: 'Face down on a bench, the arms lift into a Y and then a T, thumbs up', cam: [-52, 20], base: { pos: [0, 0.57, -0.25], pel: [0, 90, 0], head: [0, -6, 0], RL: { t: [0.05, -1, 0], s: [0.03, -1, 0.02], lift: 70 }, LL: { t: [0.05, -1, 0], s: [0.03, -1, 0.02], lift: 70 }, ...both({ u: [0.1, 0, 1], f: [0.05, 0, 1], p: [-1, 0, 0] }) }, props: [{ k: 'bench', from: -1.2, to: 0.28, y: 0.46, w: 0.32 }], still: 1.2, keys: [[1, 'Y, thumbs up', both(Y)], [0.5, 'Y, thumbs up', both(Y)], [3, '3 seconds down', {}], [1, 'T, thumbs up', both(T)], [0.5, 'T, thumbs up', both(T)], [3, '3 seconds down', {}]] },
  bentYT: { say: 'Bent over at the hips with a flat back, the arms lift into a Y and then a T, thumbs up', cam: [-48, 12], base: { ...HINGE, ...both(HINGED) }, still: 1.2, keys: [[1, 'Y, thumbs up', both(Y)], [0.5, 'Y, thumbs up', both(Y)], [3, '3 seconds down', {}], [1, 'T, thumbs up', both(T)], [0.5, 'T, thumbs up', both(T)], [3, '3 seconds down', {}]] },
  hammerTurns: { say: 'Seated with the forearm on the leg, a bat turns slowly palm down, then palm up', cam: [-26, 20, 'arm'], base: { ...SEAT, R: onLeg([-1, 0, 0]) }, props: [{ k: 'bat' }, STOOL], still: 1.5, keys: [[1.5, 'Slowly, palm down', { R: onLeg([0, -1, 0.25]) }], [0.4, 'Palm down', { R: onLeg([0, -1, 0.25]) }], [1.3, 'Slowly back', {}], [1.5, 'Slowly, palm up', { R: onLeg([0, 1, -0.25]) }], [0.4, 'Palm up', { R: onLeg([0, 1, -0.25]) }], [1.3, 'Slowly back', {}]] },
  dumbbellTurns: { say: 'Seated with the forearm on the leg, a dumbbell held by one end turns slowly palm down, then palm up', cam: [-26, 20, 'arm'], base: { ...SEAT, R: onLeg([-1, 0, 0]) }, props: [{ k: 'dumbbell', hand: 'R' }, STOOL], still: 1.5, keys: [[1.5, 'Slowly, palm down', { R: onLeg([0, -1, 0.25]) }], [0.4, 'Palm down', { R: onLeg([0, -1, 0.25]) }], [1.3, 'Slowly back', {}], [1.5, 'Slowly, palm up', { R: onLeg([0, 1, -0.25]) }], [0.4, 'Palm up', { R: onLeg([0, 1, -0.25]) }], [1.3, 'Slowly back', {}]] },
  turnOverCurls: (() => {
    const at = (d: number, p: N3): Partial<Pose> => { const a = (d * Math.PI) / 180; return { R: { u: [0.1, -1, 0], f: [0.03, -Math.cos(a), Math.sin(a)], p } }; };
    return { say: 'Curl a dumbbell palm up, turn the palm down at the top, then lower it slowly', cam: [-38, 8, 'arm'], base: at(14, [0, 0.24, 1]), props: [{ k: 'dumbbell', hand: 'R' }], still: 1.3, keys: [[0.7, 'Palm up, curl', at(72, [0, 1, 0.3]), 'in'], [0.7, 'Palm up, curl', at(128, [0, 0.8, -0.6]), 'out'], [0.45, 'Turn your palm down', at(128, [-1, 0, 0]), 'in'], [0.45, 'Turn your palm down', at(128, [0, -0.8, 0.6]), 'out'], [2, '4 seconds down', at(72, [0, -1, -0.3]), 'in'], [2, '4 seconds down', at(14, [0, -0.24, -1]), 'out'], [0.45, 'Turn your palm up', at(14, [-1, 0, 0]), 'in'], [0.45, 'Turn your palm up', {}, 'out']] };
  })(),
  wristCurls: { say: 'Seated, palm up, a dumbbell rolls down to the fingertips, the hand closes and the wrist curls up', cam: [-40, 16, 'arm'], base: { ...SEAT, R: onLeg([0, 1, 0], -50) }, props: [{ k: 'dumbbell', hand: 'R' }, STOOL], still: 1.2, keys: [[1.2, 'Close your hand and curl up', { R: onLeg([0, 1, 0], 45) }], [0.3, 'Close your hand and curl up', { R: onLeg([0, 1, 0], 45) }], [3, '3 seconds down', {}], [0.4, 'Roll to your fingertips', {}]] },
  fingertipHold: (() => {
    const up: Partial<Pose> = { R: { u: [0.17, -1, 0], f: [0.12, -1, 0.05], p: [-1, 0, 0] } };
    return { say: 'Standing tall with the arm straight, a weight hangs from the ends of four fingers', cam: [-36, 9, 'arm'], base: up, props: [{ k: 'dumbbell', hand: 'R' }], still: 1, keys: [[6, 'Hold 15 seconds, no thumb', up], [0.3, 'Hold 15 seconds, no thumb', up]] };
  })(),
  barHang: (() => {
    const g = (y: number, back: number): Partial<Pose> => ({ pos: [0, y, back], R: { h: [0.24, 2.2, 0], at: 'w', e: [0.6, -0.4, 0.5], p: [0, 0, 1] }, L: { h: [-0.24, 2.2, 0], at: 'w', e: [0.6, -0.4, 0.5], p: [0, 0, 1] } });
    return { say: 'Fingertips hooked over a pull-up bar with both feet on a box, the knees bend until the fingers take some weight', cam: [-42, 4], base: { ...feet({ f: [0.11, 0.42, 0.02] }, { f: [-0.11, 0.42, 0.02] }), ...g(1.22, 0) }, props: [{ k: 'pullup', h: 2.2 }, { k: 'box', h: 0.34 }], still: 1.4, keys: [[1.2, 'Bend your knees', { ...g(1.1, -0.06) }], [5, 'Hold 15 seconds, feet on the box', { ...g(1.09, -0.06) }], [1, 'Stand back up', {}], [0.6, 'Hook your fingertips', {}]] };
  })(),
  sleeperStretch: (() => {
    const g = (d: number): Partial<Pose> => { const a = (d * Math.PI) / 180; return { R: { u: [0, -0.02, 1], f: [-Math.cos(a), -Math.sin(a), 0], p: [0, -1, 0] }, L: { h: [0.045, 0.03, 0], at: 'g', e: [1, 0.3, 0.1], p: [-0.6, -1, 0] } }; };
    return { say: 'Lying on the throwing side with the elbow in front, the other hand eases the forearm toward the floor', cam: [22, 28], base: { pos: [0, 0.19, 0], pel: [0, 0, -84], head: [0, 0, -2], shR: [-0.09, 0.01, 0.05], RL: { t: [0.02, -0.6, 0.85], s: [0, -1, -0.5] }, LL: { t: [0.02, -0.7, 0.75], s: [-0.1, -1, -0.5] }, ...g(5) }, still: 2, keys: [[2.4, 'Ease it toward the floor', g(48)], [5, 'Hold 1 minute, gentle', g(50)], [1.6, 'Let it back up', {}]] };
  })(),
  shoulderStretch: (() => {
    const g = (d: number): Partial<Pose> => ({ R: { u: [-0.5 - d, -0.08, 0.85 - d], f: [-0.95, 0.06, 0.25], p: [0, -0.3, -1] }, L: { h: [0.02 + d * 0.3, -0.03, 0.37 - d * 0.28], at: 'c', e: [0.4, -1, 0.3], p: [-0.3, 0, -1] } });
    return { say: 'The other arm pulls the throwing arm across the chest', cam: [-14, 8, 'arm'], base: g(0), still: 2, keys: [[1.6, 'Pull it across', g(0.2)], [5, 'Hold 30 seconds, gentle', g(0.22)], [1.4, 'Ease off', {}]] };
  })(),

  // Loosen up and sore days
  openBooks: (() => {
    const low: Arm = { h: [-0.5, 0.05, 0.5], at: 'w', e: [-1, 0, -0.2], p: [-1, 0, 0] };
    const half: Partial<Pose> = { ch: [-22, 0, 0], head: [-10, 0, 3], R: { u: [0.75, 0.05, 0.65], f: [0.8, 0.05, 0.6], p: [-0.6, 0, 0.8] } };
    const wide: Partial<Pose> = { ch: [-64, 0, 0], head: [-26, 0, 3], R: { u: [0.9, 0.08, -0.38], f: [0.9, 0.08, -0.42], p: [0.4, 0, 0.9] } };
    return { say: 'Lying on one side with knees bent, the top arm opens all the way over and the chest turns with it', cam: [22, 42], open: true, base: { ...LIE, L: low, R: { u: [-0.16, 0, 1], f: [-0.12, 0, 1], p: [-1, 0, 0] } }, still: 1.9, keys: [[0.9, 'Open your top arm', half, 'in'], [1, 'Open your top arm', wide, 'out'], [0.8, 'Breathe out', wide], [0.9, 'Close it', half, 'in'], [0.9, 'Close it', {}, 'out']] };
  })(),
  hip9090: (() => {
    const arms: Partial<Pose> = { R: { h: [0.27, 0.05, -0.34], at: 'w', e: [0.5, 0, -1], p: [0, -1, 0] }, L: { h: [-0.27, 0.05, -0.34], at: 'w', e: [0.5, 0, -1], p: [0, -1, 0] } };
    const mid: Partial<Pose> = { pos: [0, 0.13, 0], pel: [0, -16, 0], ch: [0, 8, 0], head: [0, 8, 0], ...arms, RL: { f: [0.34, 0.08, 0.5], k: [0.1, 1, 0.4], toe: -15 }, LL: { f: [-0.34, 0.08, 0.5], k: [0.1, 1, 0.4], toe: 15 } };
    const left: Partial<Pose> = { ...mid, pel: [16, -14, 0], ch: [8, 8, 0], RL: { f: [0.34, 0.07, 0.42], k: [-1, 0.06, 0.5], toe: -60, lift: 10 }, LL: { f: [-0.3, 0.07, 0.46], k: [1, 0.06, -0.3], toe: -10, lift: 10 } };
    return { say: 'Seated with both knees bent, the knees rotate to one side and then the other', cam: [0, 24], base: mid, still: 1, keys: [[1, 'Both knees to one side', left], [0.4, 'Both knees to one side', left], [0.8, 'Up and over', mid], [1, 'Now the other side', flip(left)], [0.4, 'Now the other side', flip(left)], [0.8, 'Up and over', mid]] };
  })(),
  balanceReach: (() => {
    const reach = (f: N3, pos: N3, pel: N3): Partial<Pose> => ({ pos, pel, ch: [0, 10, 0], head: [0, -pel[1] * 0.6, 0], LL: { f: [-0.06, 0.08, 0] }, RL: { f, lift: 12 }, ...both({ u: [0.5, -0.6, 0.7], f: [0.15, -0.1, 1], p: [0, -1, 0] }) });
    return { say: 'Balanced on one leg, the other foot reaches out in front, to the side and behind', cam: [-34, 9], base: { pos: [-0.05, 0.9, 0], LL: { f: [-0.06, 0.08, 0] }, RL: { f: [0.09, 0.14, 0.02] } }, still: 1, keys: [[1, 'Reach in front', reach([0.06, 0.11, 0.46], [-0.05, 0.79, -0.1], [0, 20, 0])], [0.4, 'Reach in front', reach([0.06, 0.11, 0.46], [-0.05, 0.79, -0.1], [0, 20, 0])], [0.8, 'Stand tall', {}], [1, 'Reach behind', reach([0.1, 0.13, -0.58], [-0.05, 0.79, 0.04], [0, 34, 0])], [0.4, 'Reach behind', reach([0.1, 0.13, -0.58], [-0.05, 0.79, 0.04], [0, 34, 0])], [0.8, 'Stand tall', {}]] };
  })(),
  singleLegBridge: { say: 'On his back with one foot down and the other knee pulled in, the hips lift and hold', cam: [-72, 12], base: { ...BACK, LL: { f: [-0.1, 0.08, 0.44], k: [0, 0, 1], toe: 0 }, RL: { t: [0.02, 0.35, 1], s: [0, -1, 0.05] } }, still: 1.4, keys: [[1, 'Drive through your heel', { ...bridgeUp, LL: { f: [-0.1, 0.08, 0.44], k: [0, 0, 1], toe: 0 }, RL: { t: [0.02, 0.35, 1], s: [0, -1, 0.05] } }], [2, 'Hold, hips level', { ...bridgeUp, LL: { f: [-0.1, 0.08, 0.44], k: [0, 0, 1], toe: 0 }, RL: { t: [0.02, 0.35, 1], s: [0, -1, 0.05] } }], [1.2, 'Lower slowly', {}], [0.3, 'Lower slowly', {}]] },
  twoLegBridge: { say: 'On his back with both feet down, the hips lift and hold', cam: [-72, 12], base: { ...BACK, LL: { f: [-0.12, 0.08, 0.44], k: [0, 0, 1], toe: 0 }, RL: { f: [0.12, 0.08, 0.44], k: [0, 0, 1], toe: 0 } }, still: 1.4, keys: [[1, 'Drive through your heels', bridgeUp], [2, 'Hold, hips level', bridgeUp], [1.2, 'Lower slowly', {}], [0.3, 'Lower slowly', {}]] },
  bodySplitSquat: (() => {
    const hips = both({ h: [0.17, 0.05, 0.05], at: 'p', e: [1, 0, -0.5], p: [-1, -0.2, 0] }); const fe = feet({ f: [0.12, 0.17, -0.42], lift: 50 }, { f: [-0.1, 0.08, 0.34] });
    return { say: 'One foot forward and one back, hands on hips, lower until the back knee is just off the floor, then stand', cam: [-62, 8], base: { ...hips, ...fe, pos: [0, 0.8, -0.02] }, still: 1.4, keys: [[1.4, 'Straight down', { pos: [0, 0.52, -0.04], ch: [0, 5, 0] }], [0.4, 'Back knee just off the floor', { pos: [0, 0.515, -0.04], ch: [0, 5, 0] }], [1, 'Stand up tall', {}], [0.3, 'Stand up tall', {}]] };
  })(),
  medballRotation: (() => {
    const fe = feet({ f: [0, 0.08, -0.28], toe: -88 }, { f: [0, 0.08, 0.28], toe: -70 });
    const g: Partial<Pose> = { pos: [0, 0.84, 0], pel: [-88, 6, 0], ch: [0, 6, 0], head: [70, 0, 0], ...fe, ...hold(0.05, -0.36, 0.3) };
    return { say: 'Sideways to a wall, the ball swings from the back hip into the wall with both hands', cam: [-80, 10], open: true, base: g, still: 0.9, props: [{ k: 'medball', to: [0, 1.05, 1.5], from: 2 }, { k: 'wall', f: 1.6 }], keys: [[0.9, 'Ball to your back hip', { ...g, pos: [0, 0.8, -0.1], pel: [-102, 8, 0], ch: [-34, 8, 0], head: [95, 0, 0], ...hold(0.12, -0.38, 0.28) }], [0.22, 'Turn your hips', { ...g, pos: [0, 0.8, 0.06], pel: [-45, 6, 0], ch: [-20, 6, 0], head: [50, 0, 0], ...hold(0.1, -0.34, 0.34), RL: { f: [0.02, 0.12, -0.27], toe: -50, lift: 25 } }, 'in'], [0.14, 'Throw it hard', { ...g, pos: [0, 0.81, 0.1], pel: [-8, 6, 0], ch: [6, 6, 0], head: [2, 0, 0], ...hold(0, -0.2, 0.5), RL: { f: [0.03, 0.16, -0.24], toe: -25, lift: 45 } }, 'even'], [0.35, 'Throw it hard', { ...g, pos: [0, 0.81, 0.12], pel: [6, 6, 0], ch: [20, 6, 0], head: [-16, 0, 0], ...hold(-0.1, -0.12, 0.45, undefined, 0.16), RL: { f: [0.03, 0.17, -0.22], toe: -20, lift: 48 } }, 'out'], [0.7, 'Throw it hard', { ...g, pos: [0, 0.81, 0.12], pel: [6, 6, 0], ch: [20, 6, 0], head: [-16, 0, 0], ...hold(-0.1, -0.16, 0.42, undefined, 0.16), RL: { f: [0.03, 0.17, -0.22], toe: -20, lift: 48 } }], [0.8, '', g]] };
  })(),

  // Throwing drills
  rocker: (() => {
    const w: Partial<Pose> = { ...SET, pos: [0, 0.8, 0.12], ...feet({ f: [0, 0.08, -0.3], toe: -88 }, { f: [0, 0.08, 0.5], toe: -30 }) };
    return { say: 'Feet apart, rock the weight back, rock forward, and throw', cam: [-62, 9], open: true, base: w, still: 2.05, props: [{ k: 'ball', to: AWAY, from: 4 }], keys: [[0.7, 'Rock back', { ...w, pos: [0, 0.78, -0.04], pel: [-92, 0, 4] }], [0.5, 'Rock forward', { ...w, pos: [0, 0.78, 0.18], pel: [-84, 0, 0] }], [0.4, 'Rock back', { ...w, pos: [0, 0.78, 0.0], pel: [-92, 0, 3], R: { u: [0.6, -0.8, -0.2], f: [0.4, -0.9, 0.1], p: [0, 0, -1] }, L: { u: [0.8, -0.3, 0.3], f: [0.3, -0.1, 1], p: [0, -1, 0] } }], [0.45, 'Throw', COCK], ...throwIt(0.9).map(([s, c, p, e]): Key => [s, c, p.pel === SET.pel ? w : p, e])] };
  })(),
  pivotPickoff: (() => {
    const g: Partial<Pose> = { pos: [0, 0.86, -0.02], pel: [-150, 3, 0], ch: [-8, 6, 0], head: [60, 0, 0], ...feet({ f: [0.04, 0.08, -0.2], toe: -95 }, { f: [0.02, 0.08, 0.26], toe: -100 }), ...hold(0, -0.18, 0.22, undefined, 0.05) };
    return { say: 'Chest facing away from the partner, the hips and shoulders turn and throw with the feet staying put', cam: [-60, 9], open: true, base: g, still: 1.02, props: [{ k: 'ball', to: AWAY, from: 3 }], keys: [[0.5, 'Chest away from him', { ...g, pos: [0, 0.84, -0.06] }], [0.5, 'Hips turn first', { ...COCK, pos: [0, 0.83, 0.02], pel: [-84, 4, 0], ch: [-34, 0, 0], head: [90, 0, 0], ...feet({ f: [0.04, 0.08, -0.2], toe: -90 }, { f: [0.02, 0.08, 0.26], toe: -45 }) }], ...throwIt(1.0).map(([s, c, p, e]): Key => [s, c, p.pel === SET.pel ? g : { ...p, pos: [p.pos![0], 0.82, p.pos![2] * 0.35], ...feet({ f: [0.04, 0.11, -0.19], toe: -60, lift: 22 }, { f: [0.02, 0.08, 0.26], toe: -25 }) }, e])] };
  })(),
  walkingWindup: (() => {
    const w = (z: number, r: number, l: number, up: 'r' | 'l' | ''): Partial<Pose> => ({ pos: [0, 0.89, z], pel: [0, 2, 0], ...hold(0, -0.2, 0.22, undefined, 0.05), ...feet({ f: [0.09, up === 'r' ? 0.2 : 0.08, r], toe: 0, lift: up === 'r' ? 30 : 0 }, { f: [-0.09, up === 'l' ? 0.2 : 0.08, l], toe: 0, lift: up === 'l' ? 30 : 0 }) });
    return { say: 'A few walking steps, then straight into the delivery and throw', cam: [-62, 9], open: true, base: w(-1.35, -1.45, -1.25, ''), still: 2.1, props: [{ k: 'ball', to: AWAY, from: 7 }], keys: [[0.3, 'Walk in', w(-1.15, -1.2, -1.25, 'r'), 'in'], [0.3, 'Walk in', w(-0.95, -0.72, -1.25, ''), 'even'], [0.3, 'Walk in', w(-0.68, -0.72, -0.7, 'l'), 'even'], [0.35, 'Walk in', { ...w(-0.45, -0.72, -0.2, ''), pel: [-20, 2, 0] }, 'even'], [0.4, 'Into your delivery', { ...SET, pos: [0, 0.88, -0.22], pel: [-85, 0, 0], RL: { f: [0, 0.08, -0.3], toe: -88 }, LL: { f: [0.14, 0.52, -0.1], toe: -90, lift: 20, k: [0, 0.3, 1] } }, 'even'], [0.45, 'Into your delivery', COCK, 'even'], ...throwIt(0.9).map(([s, c, p, e]): Key => [s, c, p.pel === SET.pel ? { ...w(-1.35, -1.45, -1.25, '') } : p, e])] };
  })(),

  threadNeedle: (() => {
    const on: Partial<Pose> = { pos: [0, 0.52, -0.3], pel: [0, 82, 0], RL: { t: [0.03, 0, 1], s: [0, -1, 0.05], lift: 75 }, LL: { t: [0.03, 0, 1], s: [0, -1, 0.05], lift: 75 }, L: { h: [-0.2, 0.05, 0.16], at: 'w', wrist: 1, wr: -85, e: [0.6, -0.6, 0], p: [0, -1, 0] } };
    return { say: 'On hands and knees, one arm reaches under the body, then opens up to the ceiling with the eyes following', cam: [-40, 16], open: true, base: { ...on, ch: [0, 6, 0], R: { u: [0.05, 0, 1], f: [0, 0, 1], p: [-1, 0, 0] } }, still: 3.1, keys: [[1.2, 'Reach under your body', { ...on, ch: [34, 14, 0], head: [6, 0, 0], R: { u: [-0.75, -0.05, 0.65], f: [-0.95, -0.05, 0.3], p: [-0.3, 0, -1] } }], [0.4, 'Reach under your body', { ...on, ch: [36, 15, 0], head: [6, 0, 0], R: { u: [-0.78, -0.05, 0.6], f: [-0.95, -0.05, 0.28], p: [-0.3, 0, -1] } }], [0.8, 'Open up to the ceiling', {}, 'in'], [1, 'Eyes follow your hand', { ...on, ch: [-48, 6, 0], head: [-34, -8, 0], R: { u: [1, 0.05, -0.15], f: [1, 0.05, -0.2], p: [0, 0, 1] } }, 'out'], [0.5, 'Eyes follow your hand', { ...on, ch: [-50, 6, 0], head: [-34, -8, 0], R: { u: [1, 0.05, -0.18], f: [1, 0.05, -0.22], p: [0, 0, 1] } }], [1, 'Back down', {}]] };
  })(),
  mbSlam: (() => {
    const fe = feet({ f: [0.18, 0.08, 0], toe: -8 }, { f: [-0.18, 0.08, 0], toe: 8 }); const up: Partial<Pose> = { ...fe, pos: [0, 0.895, 0], ch: [0, -8, 0], head: [0, 4, 0], ...hold(0, 0.5, 0.12, [0.6, 0.2, 1]) };
    return { say: 'Reach a med ball overhead with both hands and slam it into the ground in front', cam: [-58, 9], open: true, base: { ...fe, pos: [0, 0.89, 0], ...hold(0, -0.25, 0.3) }, still: 0.8, props: [{ k: 'medball', to: [0, 0.1, 0.5], from: 2 }], keys: [[0.8, 'Reach tall', up], [0.3, 'Reach tall', up], [0.2, 'Slam it', { ...fe, pos: [0, 0.78, -0.1], pel: [0, 32, 0], ch: [0, 26, 0], head: [0, -16, 0], ...hold(0, -0.12, 0.44) }, 'in'], [0.25, 'Slam it', { ...fe, pos: [0, 0.7, -0.16], pel: [0, 44, 0], ch: [0, 24, 0], head: [0, -20, 0], ...hold(0, -0.35, 0.34, undefined, 0.16) }, 'out'], [0.6, 'Pick it up and go again', { ...fe, pos: [0, 0.58, -0.2], pel: [0, 52, 0], ch: [0, 18, 0], head: [0, -20, 0], ...hold(0, -0.1, 0.48) }], [0.8, '', {}]] };
  })(),

  // Lifts and tests
  squat: (() => {
    const arms = both({ h: [0.38, 0.055, -0.125], at: 'c', e: [0.3, -1, -0.2], p: [0, -0.3, 1] }); const fe = feet({ f: [0.2, 0.08, 0], toe: -18, k: [0.45, 0, 1] }, { f: [-0.2, 0.08, 0], toe: 18, k: [0.45, 0, 1] });
    return { say: 'With a bar on the upper back, sit down between the heels until the thighs are level, then stand tall', cam: [-52, 8], open: true, base: { ...arms, ...fe, pos: [0, 0.89, -0.02], ch: [0, 4, 0] }, props: [{ k: 'bar', on: 'back' }], still: 1.9, keys: [[1.8, 'Sit down between your heels', { pos: [0, 0.5, -0.2], pel: [0, 30, 0], ch: [0, 8, 0], head: [0, -24, 0] }], [0.3, 'Thighs level', { pos: [0, 0.49, -0.2], pel: [0, 30, 0], ch: [0, 8, 0], head: [0, -24, 0] }], [1.1, 'Stand tall', {}], [0.5, 'Stand tall', {}]] };
  })(),
  hexBar: (() => {
    const g = (y: number): Partial<Pose> => ({ R: { h: [0.3, y, 0.02], at: 'w', e: [0.5, 0, -1], p: [-1, 0, 0] }, L: { h: [-0.3, y, 0.02], at: 'w', e: [0.5, 0, -1], p: [-1, 0, 0] } }); const fe = feet({ f: [0.13, 0.08, 0], toe: -6 }, { f: [-0.13, 0.08, 0], toe: 6 });
    return { say: 'Standing in the middle of a hex bar, flat back, push the floor away and stand tall, then set it down under control', cam: [-52, 10], open: true, base: { ...fe, pos: [0, 0.57, -0.24], pel: [0, 40, 0], ch: [0, 6, 0], head: [0, -26, 0], ...g(0.3) }, props: [{ k: 'hexbar' }], still: 0.1, keys: [[1.3, 'Push the floor away', { pos: [0, 0.905, 0], pel: [0, 0, 0], ch: [0, 0, 0], head: [0, 0, 0], ...g(0.74) }], [0.6, 'Stand tall', { pos: [0, 0.905, 0], pel: [0, 0, 0], ch: [0, 0, 0], head: [0, 0, 0], ...g(0.74) }], [1.7, 'Set it down under control', {}], [0.5, 'Chest up, back flat', {}]] };
  })(),
  bench: (() => {
    const g = (y: number, f: number): Partial<Pose> => ({ R: { h: [0.34, y, f], at: 'w', e: [0.8, -0.7, -1], p: [0, 0.1, 1] }, L: { h: [-0.34, y, f], at: 'w', e: [0.8, -0.7, -1], p: [0, 0.1, 1] } });
    return { say: 'On a bench with feet flat, lower the bar to the chest, elbows partway in, then press', cam: [-58, 18], open: true, base: { pos: [0, 0.57, 0.1], pel: [0, -90, 0], ...feet({ f: [0.26, 0.08, 0.5], k: [0.3, 0, 1], toe: -12 }, { f: [-0.26, 0.08, 0.5], k: [0.3, 0, 1], toe: 12 }), ...g(1.13, -0.32) }, props: [{ k: 'bar', on: 'hands' }, { k: 'bench', from: -0.85, to: 0.3, y: 0.45, w: 0.3 }], still: 1.6, keys: [[1.7, 'Lower to your chest', g(0.74, -0.2)], [0.3, 'Touch your chest', g(0.735, -0.2)], [1, 'Press', {}], [0.5, 'Press', {}]] };
  })(),
  broadJump: (() => {
    const fe = (z: number, y = 0.08, lift = 0) => feet({ f: [0.12, y, z], lift }, { f: [-0.12, y, z], lift });
    const dip: Partial<Pose> = { pos: [0, 0.62, -0.95], pel: [0, 46, 0], ch: [0, 10, 0], head: [0, -28, 0], ...fe(-0.8), ...both({ u: [0.2, -0.75, -1], f: [0.1, -0.7, -0.8] }) };
    return { say: 'Swing the arms, jump forward off both feet, and hold the landing', cam: [-66, 9], open: true, base: { pos: [0, 0.91, -0.8], ...fe(-0.8), ...both({ u: [0.15, 0.2, 1], f: [0.1, 0.4, 1] }) }, still: 0.97, keys: [[0.7, 'Swing your arms back', dip], [0.16, 'Jump', { pos: [0, 0.8, -0.72], pel: [0, 36, 0], ch: [0, 8, 0], head: [0, -22, 0], ...fe(-0.8, 0.1, 15), ...both({ u: [0.2, -1, 0.1], f: [0.1, -0.9, 0.5] }) }, 'in'], [0.16, 'Jump', { pos: [0, 0.98, -0.45], pel: [0, 24, 0], ch: [0, 4, 0], head: [0, -14, 0], ...fe(-0.75, 0.2, 60), ...both({ u: [0.15, 0.6, 1], f: [0.1, 0.8, 1] }) }, 'even'], [0.3, 'Jump', { pos: [0, 1.06, 0.3], pel: [0, 20, 0], ch: [0, 20, 0], head: [0, -16, 0], ...fe(0.35, 0.46, 20), ...both({ u: [0.15, 0.2, 1], f: [0.1, 0.3, 1] }) }, 'even'], [0.3, 'Land on both feet', { pos: [0, 0.6, 0.78], pel: [0, 44, 0], ch: [0, 10, 0], head: [0, -28, 0], ...fe(0.98), ...both({ u: [0.3, -0.5, 0.9], f: [0.1, -0.1, 1] }) }, 'out'], [1.2, 'Hold the landing', { pos: [0, 0.6, 0.8], pel: [0, 42, 0], ch: [0, 10, 0], head: [0, -28, 0], ...fe(0.98), ...both({ u: [0.3, -0.5, 0.9], f: [0.1, -0.1, 1] }) }], [1, '', {}]] };
  })(),
};

// The same move under another name.
const as = (id: string, more: Partial<Move>): Move => ({ ...MOVES[id], ...more });
MOVES.stridePush = as('firmFrontLeg', { base: { ...MOVES.firmFrontLeg.base, ...hold(0.06, -0.36, 0.28) },
  keys: MOVES.firmFrontLeg.keys.map(([s, c, p, e], i): Key => [s, i === 0 ? 'Ball at your back hip' : i === 1 ? 'Load' : i < 3 ? 'Stride' : i < 6 ? 'Push it out with both hands' : c, i < 3 || i === 7 ? { ...p, ...hold(0.06, -0.36, 0.28) } : p, e]), say: 'Sideways with the ball at the back hip, stride and push it into the wall with both hands as the front foot lands' });
MOVES.mbRotational = MOVES.medballRotation;
MOVES.reverseThrowNet = as('reverseThrow', { say: 'Back to a net, the ball is thrown behind into it', cam: [-58, 9], open: true, props: [{ k: 'ball', to: [0.4, 1.5, -1.7], from: 2 }, { k: 'wall', f: -1.8 }], still: 1.1,
  keys: MOVES.reverseThrowBall.keys.map(([s, c, p, e]): Key => [s, c, { ...p, ...LUNGE }, e]), base: { ...MOVES.reverseThrowBall.base, ...LUNGE } });
