// Body movement for the 3D players: running styles and key-framed actions. Angles are in degrees; forward and outward are positive.
import type { Act } from '../engine';

/** y lift, fz forward shift, rx body pitch, rz body roll, cx/cy chest pitch and twist, then for each side (A, B): thigh, leg out, knee, arm forward, arm out, elbow. gr 1 keeps the lower foot on the grass. */
const KEYS = ['y', 'fz', 'rx', 'rz', 'cx', 'cy', 'tA', 'sA', 'kA', 'aA', 'oA', 'eA', 'tB', 'sB', 'kB', 'aB', 'oB', 'eB', 'gr'] as const;
type K = (typeof KEYS)[number]; export type Pose = Record<K, number>;
export const pose = (p: Partial<Pose> = {}): Pose => ({ y: 0, fz: 0, rx: 0, rz: 0, cx: 4, cy: 0, tA: 2, sA: 4, kA: 5, aA: 4, oA: 9, eA: 16, tB: 2, sB: 4, kB: 5, aB: 4, oB: 9, eB: 16, gr: 1, ...p });
export function mix(a: Pose, b: Pose, w: number) { if (w > 0) for (const k of KEYS) a[k] += (b[k] - a[k]) * w; return a; }
const mirror = (p: Pose): Pose => ({ ...p, rz: -p.rz, cy: -p.cy, tA: p.tB, sA: p.sB, kA: p.kB, aA: p.aB, oA: p.oB, eA: p.eB, tB: p.tA, sB: p.sA, kB: p.kA, aB: p.aA, oB: p.oA, eB: p.eA });
const smooth = (u: number) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };

// ---------- walking and running: joint angles through one stride, from foot strike to foot strike
const RUN_T = [38, 28, 8, -12, -22, -10, 18, 46, 58, 50], RUN_K = [18, 38, 30, 16, 28, 74, 106, 92, 52, 20], WALK_T = [25, 20, 10, 0, -9, -13, -2, 16, 27, 28], WALK_K = [4, 14, 11, 5, 7, 24, 54, 60, 30, 6];
function cyc(a: number[], u: number) { const n = a.length, x = ((u % 1) + 1) % 1 * n, i = Math.floor(x), f = x - i, p = a[(i + n - 1) % n], q = a[i], r = a[(i + 1) % n], s = a[(i + 2) % n]; return q + .5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p))); }
/** ph counts strides. fwd and side are the share of movement forwards (negative is backwards) and to the B side. */
export function gait(ph: number, v: number, fwd: number, side: number, t: number, id: number): Pose {
  const run = smooth((v - 1.6) / 2.4), amp = Math.min(1, v / .9) * (run > .5 ? .72 + .28 * smooth((v - 3) / 4.5) : 1), f = Math.abs(fwd), dir = fwd < 0 ? -1 : 1, p = pose(), back = dir < 0 ? .6 : 1, br = Math.sin(t * 1.6 + id);
  const leg = (u: number) => { const x = dir * u, th = cyc(WALK_T, x) * (1 - run) + cyc(RUN_T, x) * run, kn = cyc(WALK_K, x) * (1 - run) + cyc(RUN_K, x) * run; return [th * amp * back * (.25 + .75 * f), kn * amp * back * (.45 + .55 * f)]; };
  const [ta, ka] = leg(ph), [tb, kb] = leg(ph + .5), swing = 22 + 26 * run, a = Math.sin(ph * 2 * Math.PI), s = Math.abs(side) * amp;
  p.tA += ta; p.kA += ka; p.tB += tb; p.kB += kb; p.sA += s * (9 + 15 * Math.sin(ph * 2 * Math.PI)); p.sB += s * (9 - 15 * Math.sin(ph * 2 * Math.PI)); // sidestep opens and closes the feet
  const arm = Math.cos((ph - .02) * 2 * Math.PI) * swing * amp * f; p.aA += -arm - 4 * run; p.aB += arm - 4 * run; p.eA = p.eB = 16 + 68 * run * amp; p.eA += -arm * .35; p.eB += arm * .35; p.oA += 5 * run; p.oB += 5 * run;
  p.cy = Math.cos(ph * 2 * Math.PI) * 9 * amp * f; p.cx += 3 * (1 - run) * amp + 11 * run * fwd; p.y = .05 * run * amp * Math.max(0, Math.cos((ph * 2 - .86) * 2 * Math.PI)); void a;
  const still = 1 - Math.min(1, v / .6); p.cx += br * 1.4 * still; p.tA += still * (id % 2 ? 7 : -3); p.sA += still * 4; p.sB += still * 3; p.aA += br * 2 * still; p.aB -= br * 1.5 * still;
  return p;
}

// ---------- actions. Times are seconds from the moment of contact.
type Clip = [number, Pose][];
const kneel = pose({ y: -.42, cx: 26, tA: 4, kA: 96, tB: 84, kB: 88, aA: 25, aB: 40, eA: 30, eB: 50, gr: 0 }), crouch = pose({ cx: 34, tA: 44, kA: 78, tB: 44, kB: 78, sA: 9, sB: 9, aA: 38, aB: 38, oA: 28, oB: 28, eA: 55, eB: 55 });
export const READY = pose({ cx: 27, tA: 30, kA: 50, tB: 30, kB: 50, sA: 11, sB: 11, aA: 26, aB: 26, oA: 34, oB: 34, eA: 42, eB: 42 });
export const HOLD = { aA: 42, aB: 42, oA: -9, oB: -9, eA: 92, eB: 92 }, OVERHEAD = { aA: 168, aB: 168, oA: -6, oB: -6, eA: 62, eB: 62, cx: -8 };
export const WINGS = { aA: 12, aB: 12, oA: 92, oB: 92, eA: 6, eB: 6 }, ARMS_UP = { aA: 158, aB: 158, oA: 22, oB: 22, eA: 12, eB: 12 };
const KICK: Clip = [[-.32, pose({ cx: 6 })], [-.13, pose({ tB: -38, kB: 88, tA: 16, kA: 18, aA: 48, oA: 42, aB: -34, oB: 24, eA: 25, cy: 16, cx: 2 })], [0, pose({ tB: 24, kB: 16, tA: 4, kA: 16, aA: 12, oA: 50, aB: 4, cy: -6, cx: 11 })], [.13, pose({ tB: 76, kB: 6, tA: -7, kA: 10, aA: -32, oA: 40, aB: 44, cy: -18, cx: 19 })], [.3, pose({ tB: 36, kB: 38, cx: 10 })], [.44, pose()]];
const HEAD: Clip = [[-.38, pose()], [-.24, pose({ cx: 20, tA: 34, kA: 62, tB: 34, kB: 62, aA: -34, aB: -34, eA: 40, eB: 40 })], [-.08, pose({ y: .8, cx: -20, tA: -10, kA: 34, tB: -4, kB: 40, aA: 62, aB: 62, oA: 34, oB: 34, eA: 60, eB: 60, gr: 0 })], [0, pose({ y: 1, cx: 14, tA: 6, kA: 30, tB: 8, kB: 34, aA: 14, aB: 14, oA: 42, oB: 42, eA: 65, eB: 65, gr: 0 })], [.12, pose({ y: .75, cx: 34, tA: 16, kA: 26, tB: 18, kB: 28, oA: 40, oB: 40, gr: 0 })], [.3, pose({ cx: 20, tA: 26, kA: 48, tB: 26, kB: 48, oA: 26, oB: 26 })], [.48, pose()]];
const THROW: Clip = [[-.5, pose({ ...OVERHEAD })], [-.17, pose({ ...OVERHEAD, cx: -26, eA: 100, eB: 100, tA: 14, kA: 16, tB: -16, kB: 14 })], [0, pose({ cx: 16, aA: 150, aB: 150, oA: 2, oB: 2, eA: 12, eB: 12, tA: 16, tB: -18 })], [.18, pose({ cx: 32, aA: 84, aB: 84, eA: 10, eB: 10, tA: 18, tB: -14, kB: 20 })], [.46, pose()]];
const ROLL: Clip = [[-.42, pose({ ...HOLD })], [-.16, pose({ aB: -70, oB: 28, eB: 20, aA: 60, cy: 28, tA: 26, tB: -20, kB: 20 })], [0, pose({ aB: 118, oB: 12, eB: 8, aA: -10, cy: -20, cx: 20, tA: 28, kA: 24, tB: -20, kB: 24 })], [.2, pose({ aB: 40, cx: 26, tA: 24, kA: 24 })], [.46, pose()]];
const TRAP: Clip = [[-.16, pose()], [-.02, pose({ tB: 34, kB: 18, sB: 10, cx: 8, oA: 26, oB: 26 })], [.1, pose({ tB: 10, kB: 42, sB: 8, cx: 12, oA: 22, oB: 22 })], [.26, pose()]];
const POKE: Clip = [[-.24, pose({ cx: 16, tA: 26, kA: 46, tB: 20, kB: 56, oA: 26, oB: 26 })], [0, pose({ cx: -3, tA: 24, kA: 62, tB: 66, kB: 6, sB: 9, aA: 34, oA: 52, aB: -30, oB: 44, cy: -12 })], [.14, pose({ cx: 4, tA: 20, kA: 58, tB: 56, kB: 14, oA: 46, oB: 40 })], [.46, pose()]];
const down = pose({ y: .1, fz: .9, rx: -74, cx: 34, tB: 4, kB: 4, tA: 44, kA: 86, aA: -34, oA: 48, eA: 14, aB: 30, oB: 56, eB: 20, gr: 0 });
const SLIDE: Clip = [[-.34, pose({ cx: 20, tA: 20, kA: 44, tB: 34, kB: 40 })], [-.14, pose({ y: -.2, fz: .35, rx: -34, cx: 22, tB: 40, kB: 10, tA: 34, kA: 84, oA: 44, oB: 44, gr: 0 })], [0, down], [.62, pose({ ...down, cx: 46 })], [.95, kneel], [1.3, pose()]];
const prone = pose({ y: .14, rx: 84, cx: -6, tA: -4, kA: 16, tB: -2, kB: 30, aA: 128, oA: 24, eA: 62, aB: 118, oB: 30, eB: 74, gr: 0 });
const FALL: Clip = [[-.04, pose()], [.14, pose({ rx: 30, y: .02, cx: 12, tA: -30, kA: 62, tB: 22, kB: 40, aA: 78, aB: 92, oA: 30, oB: 30, gr: 0 })], [.38, prone], [.95, pose({ ...prone, kA: 52 })], [1.3, kneel], [1.75, pose()]];
const STUMBLE: Clip = [[-.03, pose()], [.12, pose({ cx: 34, tB: 52, kB: 50, tA: -26, kA: 58, oA: 58, oB: 58, aA: 20 })], [.32, pose({ cx: 24, tA: 42, kA: 40, tB: -20, kB: 46, oA: 46, oB: 40 })], [.56, pose()]];
export const WALL = { aA: 24, aB: 24, oA: -13, oB: -13, eA: 34, eB: 34, cx: 6 };
const JUMP: Clip = [[-.34, pose({ ...WALL })], [-.2, pose({ ...WALL, cx: 18, tA: 32, kA: 58, tB: 32, kB: 58 })], [0, pose({ ...WALL, y: .42, cx: -2, tA: -4, kA: 14, tB: -4, kB: 14, gr: 0 })], [.17, pose({ ...WALL, cx: 12, tA: 22, kA: 42, tB: 22, kB: 42 })], [.4, pose()]];
const PICK: Clip = [[-.42, pose()], [0, pose({ cx: 74, tA: 46, kA: 82, tB: 38, kB: 70, aA: 74, aB: 74, oA: -4, oB: -4, eA: 6, eB: 6 })], [.42, pose({ ...HOLD })]];
function diveClip(a: Act): Clip {
  const w = a.pw, side = pose({ y: .16, rz: -90, cx: 6, tA: 10, kA: 28, tB: 30, kB: 52, aA: 150, oA: 6, eA: 20, aB: 158, oB: 6, eB: 14, gr: 0 }), up = a.down, high = Math.min(1, a.z / 2.2);
  return [[-.46, crouch], [-.28, pose({ rz: -14 - 16 * w, cx: 20, tA: -4, kA: 14, sA: 16, tB: 34, kB: 62, aA: 80, aB: 100, eA: 30, eB: 25 })], [0, pose({ y: .12 + .5 * high * w, rz: -34 - 48 * w, cx: 2, tA: -6, kA: 16, sA: 8, tB: 26, kB: 44, aA: 158, aB: 170, oA: 4, oB: 8, eA: 10, eB: 4, gr: 0 })],
    [.2, side], [up, pose({ ...side, aA: 112, aB: 120, eA: 55, eB: 40, tB: 48, kB: 78 })], [up + .4, kneel], [up + .85, READY]];
}
function catchClip(a: Act): Clip {
  const high = a.z > 1.9, low = a.z < .6;
  return [[-.36, READY], [0, high ? pose({ y: .5, cx: -4, aA: 170, aB: 170, oA: 0, oB: 0, eA: 14, eB: 14, tB: 40, kB: 70, gr: 0 }) : low ? pose({ cx: 66, tA: 48, kA: 92, tB: 22, kB: 100, aA: 66, aB: 66, oA: -4, oB: -4, eA: 10, eB: 10 }) : pose({ cx: 12, tA: 22, kA: 36, tB: 22, kB: 36, aA: 74, aB: 74, oA: -4, oB: -4, eA: 40, eB: 40 })], [.26, pose({ ...HOLD, cx: 24, tA: 14, kA: 24, tB: 14, kB: 24 })], [.6, pose({ ...HOLD })]];
}
const CLIPS: Partial<Record<Act['k'], Clip>> = { kick: KICK, head: HEAD, throwin: THROW, roll: ROLL, trap: TRAP, poke: POKE, slide: SLIDE, fall: FALL, stumble: STUMBLE, pick: PICK, jump: JUMP };
const RANK: Record<Act['k'], number> = { trap: 0, poke: 2, jump: 2, kick: 3, roll: 3, throwin: 4, head: 4, catch: 4, pick: 4, stumble: 5, slide: 6, dive: 7, fall: 8 };
/** The most important action happening now, and how far to blend it over normal movement. sideX is +1 when the action goes to the player's B side. */
export function action(acts: Act[], clock: number, dt: number, sideX: (a: Act) => number, lefty: boolean): { p: Pose; w: number; a: Act } | null {
  let best: { p: Pose; w: number; a: Act } | null = null, rank = -1;
  for (const a of acts) {
    const t = (clock - a.at) * dt; if (t < -.5 || t > 3.6 || RANK[a.k] < rank) continue;
    const clip = a.k === 'dive' ? diveClip(a) : a.k === 'catch' ? catchClip(a) : CLIPS[a.k]!;
    let t0 = clip[0][0], u = t; const lead = (a.from - a.at) * dt; // a shot from close range leaves less time to react, so the start is quicker
    if ((a.k === 'dive' || a.k === 'catch') && t < 0 && lead > t0) { const L = Math.min(-.12, lead); u = t * (t0 / L); t0 = L; if (t < L) continue; }
    const end = clip[clip.length - 1][0]; if (u < clip[0][0] || u > end) continue;
    let i = 0; while (i < clip.length - 2 && clip[i + 1][0] <= u) i++;
    let p = mix({ ...clip[i][1] }, clip[i + 1][1], smooth((u - clip[i][0]) / (clip[i + 1][0] - clip[i][0])));
    if (a.k === 'head') p.y *= Math.min(.55, Math.max(.05, (a.z - 1.75) * .5));
    if (a.k === 'dive' || a.k === 'slide' ? sideX(a) < 0 : (a.k === 'kick' || a.k === 'trap' || a.k === 'poke') && lefty) p = mirror(p);
    const w = Math.min(smooth((u - clip[0][0]) / .1), smooth((end - u) / .14)) * (a.k === 'kick' ? .45 + .55 * a.pw : a.k === 'trap' ? .8 : 1);
    best = { p, w, a }; rank = RANK[a.k];
  }
  return best;
}
