// The 3D match view. It only draws what the engine reports; nothing here affects the result.
import * as T from 'three';
import { DT, GATE, KIDS, PL, PW, type MP, type Match } from '../engine';
import type { Club } from '../model';
import { ink } from './bits';
import type { Official, Officials } from './officials';
import { ARMS_UP, HOLD, OVERHEAD, READY, WALL, WINGS, action, gait, mix, type Pose } from './moves';

export type Cam = 'tv' | 'close' | 'behind' | 'top';
export interface Look { home: Club; away: Club; kit: [string, string]; night: boolean; comp: string; side: 0 | 1; names: boolean; officials: Officials }

const HX = PL / 2, HZ = PW / 2, SIZE = 1.28;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const SKIN = ['#f3cfb3', '#e4b08a', '#c98e63', '#a56b43', '#7b4a2d', '#553220'], HAIR = ['#17120f', '#2b1c12', '#4a2f1b', '#7a5128', '#b98b48', '#1b1b1f'];
const GK = ['#d7f24a', '#f7a8d0'];

function canvasTex(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; paint(cv.getContext('2d')!);
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------- footballers. One set of instanced body parts is shared by everyone; each player has an invisible skeleton that positions them.
const PARTS = ['torso', 'hips', 'neck', 'head', 'hair', 'sleeve', 'fore', 'hand', 'thigh', 'knee', 'shin', 'boot'] as const;
type Part = (typeof PARTS)[number];
const PAIRS = new Set<Part>(['sleeve', 'fore', 'hand', 'thigh', 'knee', 'shin', 'boot']), CREW = 34, REFS = CREW + KIDS.length, MAX = REFS + 4, RAD = Math.PI / 180;
/** Steps the picture runs behind the engine, so players can wind up for things that are about to happen. */
export const LAG = 8;
function partGeometry(): Record<Part, T.BufferGeometry> {
  const limb = (top: number, bottom: number, len: number) => new T.CylinderGeometry(top, bottom, len, 9, 1).translate(0, -len / 2, 0);
  const torso = new T.LatheGeometry([[.001, -.03], [.172, -.03], [.165, .1], [.195, .28], [.222, .42], [.212, .49], [.16, .54], [.06, .57], [.001, .57]].map(([x, y]) => new T.Vector2(x, y)), 14); torso.scale(1, 1, .62);
  const hips = new T.CylinderGeometry(.168, .195, .2, 12); hips.scale(1, 1, .72); hips.translate(0, -.02, 0);
  const hair = new T.SphereGeometry(.122, 12, 8, 0, Math.PI * 2, 0, Math.PI * .56); hair.scale(1, 1.08, 1.1); hair.rotateX(-.35); hair.translate(0, .025, -.008);
  const head = new T.SphereGeometry(.112, 14, 11); head.scale(.92, 1.16, 1);
  const boot = new T.BoxGeometry(.09, .075, .25, 1, 1, 2); boot.translate(0, -.03, .06);
  return { torso, hips, neck: new T.CylinderGeometry(.052, .06, .12, 8), head, hair, sleeve: limb(.078, .062, .29), fore: limb(.048, .036, .26), hand: new T.SphereGeometry(.045, 7, 6), thigh: limb(.105, .092, .3), knee: limb(.066, .06, .16).translate(0, -.28, 0), shin: limb(.07, .046, .42), boot };
}
class Rig {
  root = new T.Object3D(); body = new T.Object3D(); chest = new T.Object3D(); j: Record<Part, T.Object3D[]>;
  arm: T.Object3D[] = []; elbow: T.Object3D[] = []; leg: T.Object3D[] = []; knee: T.Object3D[] = [];
  head!: T.Object3D; who: MP | null = null; leaving = false; x = 0; z = 0; face = 0; ph = 0; vx = 0; vz = 0; ax = 0; az = 0; seen = false; held = 0;
  number: T.Mesh<T.PlaneGeometry, T.MeshLambertMaterial>;
  constructor(public i: number, plane: T.PlaneGeometry) {
    const o = (p: T.Object3D, x = 0, y = 0, z = 0) => { const n = new T.Object3D(); n.position.set(x, y, z); p.add(n); return n; };
    this.root.scale.setScalar(SIZE); this.root.add(this.body); const hip = o(this.body, 0, .95); this.chest = o(hip, 0, .04);
    const arms = [-1, 1].map(s => { const a = o(this.chest, s * .235, .49), e = o(a, 0, -.29); this.arm.push(a); this.elbow.push(e); return { a, e, h: o(e, 0, -.28) }; });
    const legs = [-1, 1].map(s => { const l = o(hip, s * .095, -.06), k = o(l, 0, -.43); this.leg.push(l); this.knee.push(k); return { l, k, b: o(k, 0, -.42) }; });
    this.j = { torso: [this.chest], hips: [hip], neck: [o(this.chest, 0, .57)], head: [o(this.chest, 0, .72, .015)], hair: [o(this.chest, 0, .735, .005)], sleeve: arms.map(a => a.a), fore: arms.map(a => a.e), hand: arms.map(a => a.h), thigh: legs.map(l => l.l), knee: legs.map(l => l.l), shin: legs.map(l => l.k), boot: legs.map(l => l.b) }; this.head = this.j.head[0];
    this.number = new T.Mesh(plane, new T.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); this.number.matrixAutoUpdate = false;

  }
}

/** What the engine looked like after one step. */
interface Snap { c: number; ps: Map<MP, [number, number, number, number]>; b: [number, number, number]; owner: MP | null; hands: MP | null; spare: { x: number; y: number; z: number } | null; type: string; taker: MP | null; flash: number; dir: number; refs: Official[]; focus: [number, number] | null; board: [number, number] | null; wall: MP[]; so: { goal: number; keeper: MP; taker: MP; winner: number | null; star: MP } | null }

export class Pitch3D {
  private tape: Snap[] = []; private now = 0; private started = false; private balls: T.InstancedMesh; private nets: { g: T.BufferGeometry; base: Float32Array; n: [number, number]; end: number; moving: boolean }[] = []; private kidHold: number[] = KIDS.map(() => 1); private hb = 0; private hv = new T.Vector3();
  private r: T.WebGLRenderer; private scene = new T.Scene(); private cam = new T.PerspectiveCamera(30, 1.6, .5, 420);
  private rigs: Rig[] = []; private mesh = {} as Record<Part, T.InstancedMesh>; private byMP = new Map<MP, Rig>();
  private ball: T.Mesh; private ring: T.Mesh; private sun: T.DirectionalLight; private stands: { g: T.Object3D; hide: (p: T.Vector3) => boolean }[] = []; private crowd: T.InstancedMesh[] = [];
  private look = new T.Vector3(); private eye = new T.Vector3(); private fresh = true; private t = 0; private cheer = 0; private plane = new T.PlaneGeometry(.27, .3);
  private spin = new T.Vector3(); private lastBall = new T.Vector3(); private numbers = new Map<string, T.Texture>(); private zoom = 1;
  private slow = 0; private frames = 0; private level = 0; private ratio: number; private col = new T.Color();
  mode: Cam = 'tv';

  constructor(private cv: HTMLCanvasElement, private o: Look) {
    this.r = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    this.ratio = Math.min(devicePixelRatio || 1, 1.5); this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFShadowMap;
    this.r.toneMapping = T.ACESFilmicToneMapping; this.r.toneMappingExposure = o.night ? 1.05 : 1.12;
    const sky = o.night ? '#0d1626' : '#a9cde6'; this.scene.background = new T.Color(sky); this.scene.fog = new T.Fog(sky, 150, 330);
    this.scene.add(new T.HemisphereLight(o.night ? '#b9cdf0' : '#dcefff', '#4c6b3e', o.night ? 1.25 : 1.7));
    this.sun = new T.DirectionalLight(o.night ? '#eef4ff' : '#fff1d8', o.night ? 2.2 : 2.7); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1536, 1536); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .03;
    const s = this.sun.shadow.camera; s.left = -46; s.right = 46; s.top = 40; s.bottom = -40; s.near = 10; s.far = 160; this.scene.add(this.sun, this.sun.target);
    this.grass(); this.goals(); this.stadium(); this.boards();
    const geo = partGeometry(), mat = new T.MeshLambertMaterial();
    for (const p of PARTS) { const m = new T.InstancedMesh(geo[p], mat, MAX * (PAIRS.has(p) ? 2 : 1)); m.castShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); for (let i = 0; i < m.count; i++) m.setColorAt(i, this.col.set('#fff')); this.mesh[p] = m; this.scene.add(m); }
    for (let i = 0; i < MAX; i++) { const g = new Rig(i, this.plane); this.rigs.push(g); this.scene.add(g.number); }
    this.ball = new T.Mesh(new T.SphereGeometry(.2, 18, 14), new T.MeshLambertMaterial({ map: canvasTex(256, 128, c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#1b1f27'; for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) { c.beginPath(); for (let k = 0; k < 5; k++) c.lineTo(x * 51 + (y % 2) * 25 + 14 + 12 * Math.sin(k * 1.257), 22 + y * 42 - 12 * Math.cos(k * 1.257)); c.fill(); } }) }));
    this.ball.castShadow = true; this.scene.add(this.ball); this.balls = new T.InstancedMesh(this.ball.geometry, this.ball.material as T.Material, KIDS.length + 1); this.balls.frustumCulled = false; this.scene.add(this.balls);
    this.crewKit();
    KIDS.forEach((_, i) => { const g = this.rigs[CREW + i]; g.face = Math.atan2(HX - KIDS[i][0], HZ - KIDS[i][1]); this.paint(g, { torso: '#ff7a1a', hips: '#23282d', neck: SKIN[i % 6], head: SKIN[i % 6], hair: HAIR[i % 5], sleeve: '#ff7a1a', fore: SKIN[i % 6], hand: SKIN[i % 6], thigh: '#23282d', knee: SKIN[i % 6], shin: '#e8e8e8', boot: '#151515' }); });
    this.ring = new T.Mesh(new T.RingGeometry(.62, .8, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffe14a', transparent: true, opacity: .85, depthWrite: false })); this.ring.position.y = .03; this.scene.add(this.ring);
    cv.onwheel = e => { e.preventDefault(); this.zoom = clamp(this.zoom * (e.deltaY > 0 ? 1.08 : .93), .55, 1.5); };
  }

  // ---------- the ground
  private grass() {
    const W = 121, D = 84, px = Math.min(4096, this.r.capabilities.maxTextureSize) / W;
    const tex = canvasTex(Math.round(W * px), Math.round(D * px), c => {
      const X = (x: number) => (x + 8) * px, Y = (y: number) => (y + 8) * px;
      c.fillStyle = '#3f8a3c'; c.fillRect(0, 0, c.canvas.width, c.canvas.height);
      for (let i = -1; i < 13; i++) { c.fillStyle = i % 2 ? '#4a9a43' : '#3f8a3c'; c.fillRect(X(i * 8.75), 0, 8.75 * px + 1, c.canvas.height); }
      for (let i = 0; i < 26000; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,190,.05)' : 'rgba(0,35,0,.07)'; c.fillRect(Math.random() * c.canvas.width, Math.random() * c.canvas.height, 1 + Math.random() * 3, 1 + Math.random() * 4); }
      c.strokeStyle = c.fillStyle = 'rgba(255,255,255,.93)'; c.lineWidth = .15 * px;
      const R = (x: number, y: number, a: number, b: number) => c.strokeRect(X(x), Y(y), a * px, b * px), A = (x: number, y: number, r: number, p = 0, q = 6.2832) => { c.beginPath(); c.arc(X(x), Y(y), r * px, p, q); c.stroke(); }, dot = (x: number, y: number) => { c.beginPath(); c.arc(X(x), Y(y), .2 * px, 0, 7); c.fill(); };
      R(0, 0, PL, PW); R(0, 13.84, 16.5, 40.32); R(PL - 16.5, 13.84, 16.5, 40.32); R(0, 24.84, 5.5, 18.32); R(PL - 5.5, 24.84, 5.5, 18.32);
      c.beginPath(); c.moveTo(X(HX), Y(0)); c.lineTo(X(HX), Y(PW)); c.stroke(); A(HX, HZ, 9.15); A(11, HZ, 9.15, -.925, .925); A(PL - 11, HZ, 9.15, Math.PI - .925, Math.PI + .925); dot(HX, HZ); dot(11, HZ); dot(PL - 11, HZ);
      A(0, 0, 1, 0, Math.PI / 2); A(PL, 0, 1, Math.PI / 2, Math.PI); A(PL, PW, 1, Math.PI, Math.PI * 1.5); A(0, PW, 1, Math.PI * 1.5, Math.PI * 2);
    });
    tex.anisotropy = this.r.capabilities.getMaxAnisotropy();
    const g = new T.Mesh(new T.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map: tex })); g.receiveShadow = true; this.scene.add(g);
    const out = new T.Mesh(new T.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: this.o.night ? '#27313a' : '#6d7a73' })); out.position.y = -.05; this.scene.add(out);
    const flag = new T.ConeGeometry(.22, .5, 3).rotateZ(-Math.PI / 2), pole = new T.CylinderGeometry(.03, .03, 1.6, 5), fm = new T.MeshLambertMaterial({ color: '#ffd23f' }), pm = new T.MeshLambertMaterial({ color: '#f4f4f4' });
    for (const x of [-HX, HX]) for (const z of [-HZ, HZ]) { const p = new T.Mesh(pole, pm), f = new T.Mesh(flag, fm); p.position.set(x, .8, z); f.position.set(x + .25, 1.45, z); this.scene.add(p, f); }
  }
  private goals() {
    const white = new T.MeshLambertMaterial({ color: '#ffffff' }), net = canvasTex(64, 64, c => { c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 5; c.strokeRect(0, 0, 64, 64); }); net.wrapS = net.wrapT = T.RepeatWrapping;
    const W = 7.32, H = 2.44, D = 2, sheet = (o: number[], u: number[], v: number[], nu: number, nv: number, n: [number, number], end: number) => {
      const pos: number[] = [], uv: number[] = [], ix: number[] = [], len = (a: number[]) => Math.hypot(a[0], a[1], a[2]) * 3.5;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { for (let k = 0; k < 3; k++) pos.push(o[k] + u[k] * i / nu + v[k] * j / nv); uv.push(i / nu * len(u), j / nv * len(v)); if (i < nu && j < nv) { const q = j * (nu + 1) + i; ix.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
      const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: net, transparent: true, opacity: .55, side: T.DoubleSide, depthWrite: false })); m.frustumCulled = false; this.scene.add(m); if (n[0] || n[1]) this.nets.push({ g, base: new Float32Array(pos), n, end, moving: false });
    };
    for (const s of [-1, 1]) {
      const x = s * (HX + .05), bar = (len: number, r = .07) => { const b = new T.Mesh(new T.CylinderGeometry(r, r, len, 8), white); b.castShadow = true; this.scene.add(b); return b; };
      for (const z of [-W / 2, W / 2]) { bar(H).position.set(x, H / 2, z); bar(H, .035).position.set(x + s * D, H / 2, z); sheet([x, 0, z], [s * D, 0, 0], [0, H, 0], 5, 6, [0, Math.sign(z)], s); }
      const top = bar(W + .14); top.rotation.x = Math.PI / 2; top.position.set(x, H, 0); sheet([x + s * D, 0, -W / 2], [0, 0, W], [0, H, 0], 18, 7, [s, 0], s); sheet([x, H, -W / 2], [0, 0, W], [s * D, 0, 0], 8, 2, [0, 0], s);
    }
  }
  /** Bulge the net where the ball hit it, then let it settle. */
  private ripple(m: Match) {
    const h = m.net, t = h ? (this.now - h.at) * DT : 9, on = !!h && t >= 0 && t < 1.6;
    for (const q of this.nets) {
      const here = on && Math.sign(h!.x - HX) === q.end; if (!here && !q.moving) continue; const p = q.g.attributes.position as T.BufferAttribute, a = p.array as Float32Array; q.moving = here;
      for (let i = 0; i < a.length; i += 3) { let k = 0; if (here) { const dx = q.base[i] - (h!.x - HX), dy = q.base[i + 1] - h!.z, dz = q.base[i + 2] - (h!.y - HZ), d2 = dx * dx + dy * dy + dz * dz, edge = Math.min(1, q.base[i + 1] * 2); k = (.25 + .65 * h!.pw) * Math.exp(-d2 / 1.7) * Math.exp(-t * 2.6) * Math.cos(t * 9) * Math.min(1, t / .06) * edge; } a[i] = q.base[i] + q.n[0] * k; a[i + 2] = q.base[i + 2] + q.n[1] * k; }
      p.needsUpdate = true;
    }
  }
  /** Stand size follows the home club's ground, so a village side doesn't play in a cathedral. */
  private stadium() {
    const cap = this.o.home.cap, main = Math.round(clamp(8 + cap / 3600, 9, 23)), end = Math.round(main * .8), seats: { x: number; y: number; z: number; ry: number; away: boolean }[] = [];
    const concrete = new T.MeshLambertMaterial({ color: this.o.night ? '#59626b' : '#8d969b' }), roofMat = new T.MeshLambertMaterial({ color: this.o.home.c1, side: T.DoubleSide }), wall = new T.MeshLambertMaterial({ color: this.o.night ? '#39424b' : '#c3cacd' }), depth = .95, rise = .62, base = 1.3;
    const make = (len: number, rows: number, place: (g: T.Object3D) => void, hide: (p: T.Vector3) => boolean, awayPart: number) => {
      const g = new T.Group(), d = rows * depth, h = base + rows * rise, s = new T.Shape(); s.moveTo(0, 0); s.lineTo(0, base); s.lineTo(d, h); s.lineTo(d + 2, h); s.lineTo(d + 2, 0);
      const slab = new T.Mesh(new T.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }), concrete); slab.rotation.y = -Math.PI / 2; slab.position.x = len / 2; // local: x along the touchline, z away from the pitch
      const back = new T.Mesh(new T.BoxGeometry(len, 6.5, .5), wall); back.position.set(0, h + 3, d + 1.8); const roof = new T.Mesh(new T.BoxGeometry(len + 1, .4, d * .8), roofMat); roof.position.set(0, h + 6.4, d * .62 + 1.6); roof.rotation.x = -.07; g.add(slab, back, roof);
      place(g); g.updateMatrixWorld(true); this.scene.add(g); this.stands.push({ g, hide });
      const v = new T.Vector3(), n = Math.floor(len / .8);
      for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) { const k = hash(r * 977 + i * 13 + len * 7 + this.stands.length * 31); if (k > .9 || i % 24 === 0) continue; v.set((i - n / 2 + .5) * .8, base + (r + .5) * rise + .12, (r + .5) * depth).applyMatrix4(g.matrixWorld); seats.push({ x: v.x, y: v.y, z: v.z, ry: this.stands.length - 1, away: awayPart > 0 && i / n < awayPart }); }
    };
    const gap = 6.5;
    make(PL + 6, main, g => { g.rotation.y = Math.PI; g.position.set(0, 0, -HZ - gap); }, p => p.z < -HZ - gap + 1, 0);
    make(PL + 6, main, g => g.position.set(0, 0, HZ + gap), p => p.z > HZ + gap - 3, 0);
    make(PW + 6, end, g => { g.rotation.y = Math.PI / 2; g.position.set(HX + gap, 0, 0); }, p => p.x > HX + gap - 3, .45);
    make(PW + 6, end, g => { g.rotation.y = -Math.PI / 2; g.position.set(-HX - gap, 0, 0); }, p => p.x < -HX - gap + 3, 0);
    const person = new T.BoxGeometry(.44, .55, .3).translate(0, .28, 0), face = new T.BoxGeometry(.2, .24, .2).translate(0, .7, 0), m = new T.Matrix4(), c = this.col, plain = ['#d9dde0', '#30353b', '#6b7681', '#93734f', '#24466b', '#b9b2a4'];
    // two halves per stand, so the crowd can bounce out of step
    for (let st = 0; st < 4; st++) for (const half of [0, 1]) {
      const list = seats.filter((s, i) => s.ry === st && i % 2 === half), im = new T.InstancedMesh(person, new T.MeshLambertMaterial(), list.length);
      list.forEach((s, i) => { const k = hash(i * 3.3 + st * 57 + half * 9), club = s.away ? this.o.away : this.o.home; m.makeScale(1, .85 + k * .3, 1).setPosition(s.x, s.y, s.z); im.setMatrixAt(i, m); c.set(k < .5 ? club.c1 : k < .68 ? club.c2 : plain[Math.floor(k * 97) % plain.length]); c.multiplyScalar(.7 + hash(i * 7.7) * .35); im.setColorAt(i, c); });
      im.computeBoundingSphere(); this.scene.add(im); this.crowd.push(im);
      const heads = new T.InstancedMesh(face, new T.MeshLambertMaterial(), list.length); heads.instanceMatrix = im.instanceMatrix; list.forEach((_, i) => heads.setColorAt(i, c.set(SKIN[Math.floor(hash(i * 5.1 + st) * SKIN.length)]))); heads.frustumCulled = false; im.add(heads);
    }
    const mast = new T.MeshLambertMaterial({ color: '#7d8890' }), lamp = new T.MeshBasicMaterial({ color: this.o.night ? '#ffffff' : '#dfe6ea', fog: false });
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = new T.Mesh(new T.CylinderGeometry(.35, .6, 36, 7), mast), l = new T.Mesh(new T.BoxGeometry(8, 4.5, .6), lamp); p.position.set(x * (HX + 14), 18, z * (HZ + 14)); l.position.set(x * (HX + 14), 37, z * (HZ + 14)); l.lookAt(0, 0, 0); this.scene.add(p, l); }
  }
  private nearBoard: T.Object3D | null = null;
  private boards() {
    const { home, away, comp } = this.o, words: [string, string, string][] = [[home.name, home.c1, ink(home.c1)], [comp, '#10171c', '#ffd23f'], [home.stadium, '#f2f4f5', '#10171c'], ['Touchline Manager', '#ffd23f', '#10171c'], [away.name, away.c1, ink(away.c1)], [comp, '#10171c', '#ffffff']];
    const strip = canvasTex(4096, 64, c => words.forEach(([t, bg, fg], i) => { const w = 4096 / words.length; c.fillStyle = bg; c.fillRect(i * w, 0, w + 1, 64); c.fillStyle = fg; c.font = '700 46px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t.toUpperCase(), (i + .5) * w, 35, w - 30); }));
    const dark = new T.MeshLambertMaterial({ color: '#2a3238' });
    const add = (len: number, x: number, z: number, ry: number) => { const t = strip.clone(); t.needsUpdate = true; t.wrapS = T.RepeatWrapping; t.repeat.x = len / 105; const b = new T.Mesh(new T.BoxGeometry(len, 1.05, .15), [dark, dark, dark, dark, new T.MeshBasicMaterial({ map: t, color: this.o.night ? '#ffffff' : '#e8e8e8' }), dark]); b.position.set(x, .52, z); b.rotation.y = ry; this.scene.add(b); if (z > HZ) this.nearBoard = b; };
    add(105, 0, -HZ - 4.4, 0); add(105, 0, HZ + 4.4, Math.PI); for (const s of [-1, 1]) for (const z of [-1, 1]) add(26, s * (HX + 4.6), z * 19.5, -s * Math.PI / 2);
  }

  // ---------- people
  private numberTex(n: number, col: string) {
    const k = n + col; let t = this.numbers.get(k);
    if (!t) this.numbers.set(k, t = canvasTex(128, 128, c => { c.fillStyle = col; c.font = '700 122px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), 64, 70); })); return t;
  }
  private paint(g: Rig, col: Record<Part, string>) {
    for (const p of PARTS) { const m = this.mesh[p]; if (PAIRS.has(p)) { m.setColorAt(g.i * 2, this.col.set(col[p])); m.setColorAt(g.i * 2 + 1, this.col); } else m.setColorAt(g.i, this.col.set(col[p])); m.instanceColor!.needsUpdate = true; }
  }
  private dress(g: Rig, q: MP) {
    const gk = q.slot === 0, shirt = gk ? GK[q.team] : this.o.kit[q.team], club = q.team ? this.o.away : this.o.home, shorts = gk ? '#20262b' : club.c1 !== shirt ? club.c1 : club.c2, skin = SKIN[Math.floor(hash(q.p.id) * SKIN.length)], hair = HAIR[Math.floor(hash(q.p.id * 3 + 1) * HAIR.length)];
    const boot = ['#f5f5f5', '#ff5a36', '#151515', '#38d6e0'][q.p.id % 4], col: Record<Part, string> = { torso: shirt, hips: shorts, neck: skin, head: skin, hair, sleeve: shirt, fore: gk ? shirt : skin, hand: gk ? '#f1f1f1' : skin, thigh: shorts, knee: skin, shin: shirt, boot };
    this.paint(g, col);
    g.number.material.map = this.numberTex(q.num, ink(shirt)); g.number.material.needsUpdate = true;

  }
  /** Put a skeleton into a pose. */
  private apply(g: Rig, p: Pose, leanF = 0, leanS = 0, look = 0, grow = 1) {
    const th = [p.tA, p.tB], kn = [p.kA, p.kB], out = [p.sA, p.sB], reach = [0, 1].map(i => .43 * Math.cos(th[i] * RAD) + .42 * Math.cos((th[i] - kn[i]) * RAD)), low = Math.max(reach[0], reach[1]);
    g.root.scale.setScalar(SIZE * grow * (this.mode === 'top' ? 1.9 : 1)); g.root.position.set(g.x + Math.sin(g.face) * p.fz * SIZE, 0, g.z + Math.cos(g.face) * p.fz * SIZE); g.root.rotation.y = g.face;
    g.body.position.y = p.y + (low - .85) * p.gr; g.body.rotation.set((p.rx + leanF) * RAD, 0, (p.rz + leanS) * RAD); g.chest.rotation.set(p.cx * RAD, p.cy * RAD, 0); g.head.rotation.set(-p.cx * .6 * RAD, clamp(look, -1.1, 1.1), 0);
    [0, 1].forEach(i => {
      const o = i ? 1 : -1, plant = clamp(1 - (low - reach[i]) * 6, 0, 1) * p.gr; g.leg[i].rotation.set(-th[i] * RAD, 0, o * out[i] * RAD); g.knee[i].rotation.x = Math.max(0, kn[i]) * RAD; g.j.boot[i].rotation.x = plant * (th[i] - kn[i]) * RAD + (1 - plant) * .55;
      g.arm[i].rotation.set(-(i ? p.aB : p.aA) * RAD, 0, o * (i ? p.oB : p.oA) * RAD); g.elbow[i].rotation.x = -(i ? p.eB : p.eA) * RAD;
    });
  }
  private pose(g: Rig, q: MP, A: Snap, B: Snap, u: number, dt: number, scorer: MP | null, happy: number) {
    const a = A.ps.get(q)!, b = B.ps.get(q) ?? a, ex = a[0] + (b[0] - a[0]) * u - HX, ez = a[1] + (b[1] - a[1]) * u - HZ;
    const nx = ex, nz = ez, vx = a[2] + (b[2] - a[2]) * u, vz = a[3] + (b[3] - a[3]) * u;
    const ez2 = g.seen ? 1 - Math.exp(-dt * 12) : 1, dvx = vx - g.vx, dvz = vz - g.vz; g.vx += dvx * ez2; g.vz += dvz * ez2; g.x = nx; g.z = nz;
    const v = Math.hypot(g.vx, g.vz), tx = B.b[0] - HX - nx, tz = B.b[1] - HZ - nz, dBall = Math.hypot(tx, tz), ballA = Math.atan2(tx, tz), wrap = (r: number) => Math.atan2(Math.sin(r), Math.cos(r));
    const act = action(q.acts, this.now, DT, x => -Math.sin(g.face) * x.side || 1, q.p.id % 5 === 0), k = act?.a.k, grounded = k === 'dive' || k === 'slide' || k === 'fall';
    // look where you run; at lower speeds square up to the ball and shuffle
    let want = dBall < .4 ? g.face : ballA; if (v > 1) { const run = Math.atan2(g.vx, g.vz), off = Math.abs(wrap(run - ballA)); if (v > 3.7 || dBall > 32 || B.owner === q || (off < .6 && v > 2)) want = run; }
    if (act && act.a.dir !== undefined && (k === 'kick' || k === 'throwin' || k === 'roll' || k === 'fall')) want = act.a.dir;
    const turn = wrap(want - g.face), rate = k === 'dive' || k === 'slide' ? 0 : k === 'fall' ? .5 : 5 + v * .5; g.face = g.seen ? wrap(g.face + clamp(turn * (1 - Math.exp(-dt * 11)), -rate * dt * 1.6, rate * dt * 1.6)) : want; g.seen = true;
    const sf = Math.sin(g.face), cf = Math.cos(g.face), fwd = v > .05 ? (g.vx * sf + g.vz * cf) / v : 1, side = v > .05 ? (g.vx * cf - g.vz * sf) / v : 0;
    if (v > .15) g.ph += v * dt / (1.35 + .44 * v) * (Math.abs(side) > .7 ? 1.35 : 1);
    // lean into speeding up, braking and turning
    const s = 1 - Math.exp(-dt * 7); if (dt > 0) { g.ax += (clamp(dvx * 12, -9, 9) - g.ax) * s; g.az += (clamp(dvz * 12, -9, 9) - g.az) * s; } const leanF = clamp((g.ax * sf + g.az * cf) * 1.5, -11, 13), leanS = clamp(-(g.ax * cf - g.az * sf) * 1.7, -14, 14);
    const p = gait(g.ph, v, fwd, side, this.t, q.p.id), keeper = q.slot === 0;
    if (keeper && dBall < 42 && v < 3.4 && B.type !== 'kickoff' && (!A.so || A.so.keeper === q && A.so.winner === null)) { const c = clamp((42 - dBall) / 16, 0, 1) * (1 - v / 5), hop = dBall < 26 ? Math.abs(Math.sin(this.t * 5.2)) * 5 : 0, base = { ...READY, tA: READY.tA + (p.tA - 2) * .8 + hop, kA: READY.kA + (p.kA - 5) * .7 + hop * 2, tB: READY.tB + (p.tB - 2) * .8 + hop, kB: READY.kB + (p.kB - 5) * .7 + hop * 2, sA: p.sA + 7, sB: p.sB + 7 }; mix(p, base, c); }
    if (v < 1.2 && A.wall.includes(q)) mix(p, { ...p, ...WALL }, 1 - v / 1.2);
    if (happy > 0 && !keeper) mix(p, { ...p, ...(q === scorer ? WINGS : ARMS_UP), ...(q === scorer ? {} : { aA: 150 + Math.sin(this.t * 8 + q.p.id) * 16, aB: 150 + Math.sin(this.t * 8 + q.p.id + 1) * 16 }) }, happy);
    if (happy < 0) mix(p, { ...p, cx: p.cx + 18, aA: 8, aB: 8 }, -happy);
    if (act) mix(p, act.p, act.w);
    const holding = B.hands === q; g.held += ((holding ? 1 : 0) - g.held) * (dt > 0 ? 1 - Math.exp(-dt * 12) : 1);
    if (g.held > .02 && k !== 'throwin' && k !== 'roll') { const h = B.type === 'throw' ? OVERHEAD : HOLD, busy = (k === 'dive' || k === 'catch' || k === 'pick') && act!.w > .5 ? .35 : 1; mix(p, { ...p, ...h }, g.held * busy); }
    const calm = act ? 1 - act.w : 1; this.apply(g, p, leanF * calm, leanS * calm, grounded ? 0 : wrap(ballA - g.face) * .75);
  }
  private place(g: Rig, on: boolean, kid = false) {
    g.number.visible = on && !kid; if (!on) g.root.scale.setScalar(0);
    g.root.updateMatrixWorld(true);
    for (const p of PARTS) g.j[p].forEach((o, i) => this.mesh[p].setMatrixAt(PAIRS.has(p) ? g.i * 2 + i : g.i, o.matrixWorld));
    if (on) g.number.matrix.copy(g.chest.matrixWorld).multiply(BACK);
  }

  // ---------- every frame
  /** Call after every engine step. */
  record(m: Match) {
    if (m.linedUp) { this.tape.length = 0; this.started = false; }
    const r = m.restart, b = m.ball, c = m.changes.find(q => q.on); if (this.tape.length && this.tape[this.tape.length - 1].c === m.clock) this.tape.pop();
    this.tape.push({ c: m.clock, ps: new Map(m.all().map(q => [q, [q.x, q.y, q.vx, q.vy]])), b: [b.x, b.y, b.z], owner: m.owner, hands: m.hands, spare: m.spare && { ...m.spare }, type: r?.type ?? '', taker: m.so?.taker ?? r?.taker ?? null, flash: m.goalFlash, dir: m.dir(this.o.side), refs: this.o.officials.all.map(o => ({ ...o })),
      focus: m.booking && (m.clock - m.booking.at) * DT > .5 ? [m.booking.who.x, m.booking.who.y] : c ? [GATE[0], GATE[1]] : null, board: c ? [c.out.num, c.n.num] : null, wall: r?.wall ?? [], so: m.so && { goal: m.so.goal, keeper: m.so.keeper, taker: m.so.taker, winner: m.so.winner, star: m.so.how === 'in' ? m.so.taker : m.so.keeper } });
    for (const q of m.changes) if (q.on) this.tape[this.tape.length - 1].ps.set(q.n, [q.x, q.y, 0, q.y > GATE[1] ? -2.6 : 0]);
    if (this.tape.length > LAG + 4) this.tape.shift();
  }
  /** Start afresh, for example after skipping ahead. */
  reset() { this.tape.length = 0; this.started = false; }
  /** k is how far we are between two engine steps, real the wall-clock time since the last frame. Returns the goal banner's strength. */
  draw(m: Match, k: number, real: number, names: boolean) {
    if (!this.tape.length || m.linedUp) this.record(m);
    this.o.names = names; this.t += real; const T0 = this.tape, want = Math.max(T0[0].c, Math.min(T0[T0.length - 1].c, m.clock - 1 + k - LAG)), i = Math.max(0, Math.min(T0.length - 2, Math.floor(want) - T0[0].c)), A = T0[i], B = T0[i + 1] ?? A, u = clamp(want - A.c, 0, 1);
    const dt = this.started ? clamp((want - this.now) * DT, 0, .5) : 0; this.now = want;
    if (!this.started) for (const g of this.rigs) { g.seen = false; g.vx = g.vz = 0; }
    for (const [q, g] of this.byMP) if (!A.ps.has(q)) { this.byMP.delete(q); if (this.started) g.leaving = true; else { g.who = null; this.place(g, false); } }
    const flash = A.flash; this.cheer = flash > 0 || (A.so && A.so.winner !== null) ? 1 : Math.max(0, this.cheer - dt * .5); const scorer = A.so ? A.so.star : m.scorer, elated = clamp(this.cheer * 1.6 - .2, 0, 1);
    for (const q of A.ps.keys()) {
      let g = this.byMP.get(q); if (!g) { g = this.rigs.slice(0, CREW).find(r => !r.who); if (!g) continue; g.who = q; g.seen = g.leaving = false; g.held = 0; this.byMP.set(q, g); this.dress(g, q); }
      this.pose(g, q, A, B, u, dt, scorer, A.so ? (A.so.winner === null ? 0 : q.team === A.so.winner ? 1 : -1) : A.type === 'kickoff' && scorer ? (q.team === m.lastGoal ? elated : -elated) : 0); this.place(g, true);
    }
    for (const g of this.rigs.slice(0, CREW)) if (g.leaving) { // substituted or sent off: walk to the touchline
      const v = 3.2; g.z += v * dt; g.face += clamp(Math.atan2(Math.sin(-g.face), Math.cos(-g.face)), -4 * dt, 4 * dt); g.ph += v * dt / 2.7; this.apply(g, gait(g.ph, v, 1, 0, this.t, 1)); if (g.z > HZ + 5.8) { g.leaving = false; g.who = null; this.place(g, false); } else this.place(g, true);
    } else if (this.fresh && !g.who) this.place(g, false);
    this.kids(m, A, dt); this.referees(A, B, u, dt);
    for (const p of PARTS) this.mesh[p].instanceMatrix.needsUpdate = true;
    // the ball: in someone's hands, at their feet, or wherever the engine has it
    const jump = Math.hypot(B.b[0] - A.b[0], B.b[1] - A.b[1]) > 3.2, w = jump ? (u > .5 ? 1 : 0) : u, mid = (q: number) => A.b[q] + (B.b[q] - A.b[q]) * w; let bx = mid(0) - HX, bz = mid(1) - HZ, by = mid(2) + .2;
    const carrier = A.owner && this.byMP.get(A.owner), holder = B.hands && this.byMP.get(B.hands);
    if (carrier && !B.hands) { const v = Math.hypot(carrier.vx, carrier.vz), push = Math.abs(Math.sin(carrier.ph * Math.PI * 2)) * .32 * clamp(v / 5, 0, 1); bx += Math.sin(carrier.face) * push; bz += Math.cos(carrier.face) * push; }
    if (holder) { const e = holder.j.hand[0].matrixWorld.elements, f = holder.j.hand[1].matrixWorld.elements; this.hv.set((e[12] + f[12]) / 2, (e[13] + f[13]) / 2, (e[14] + f[14]) / 2); }
    this.hb = holder ? Math.min(1, this.hb + dt * 7) : Math.max(0, this.hb - dt * 9); if (jump && !holder) this.hb = 0;
    if (this.hb > 0) { bx += (this.hv.x - bx) * this.hb; by += (Math.max(.2, this.hv.y) - by) * this.hb; bz += (this.hv.z - bz) * this.hb; }
    this.ball.position.set(bx, by, bz); this.spin.copy(this.ball.position).sub(this.lastBall); const d = this.spin.length(); const roll = Math.hypot(this.spin.x, this.spin.z); if (roll > .001 && d < 4 && this.hb < .5) { this.ball.rotateOnWorldAxis(this.axis.set(this.spin.z / roll, 0, -this.spin.x / roll), roll / .2 * .6); this.ball.quaternion.normalize(); } // a ball moving straight up has no direction to roll in, which used to flatten it
    this.lastBall.copy(this.ball.position);
    this.ball.scale.setScalar(this.mode === 'top' ? 2.4 : 1); this.ring.visible = !!carrier && !B.hands; if (carrier) { this.ring.position.set(carrier.x, .03, carrier.z); this.ring.scale.setScalar(this.mode === 'top' ? 2.2 : 1); }
    this.ripple(m);
    this.crowd.forEach((c, i) => (c.position.y = this.cheer > 0 ? Math.abs(Math.sin(this.t * 7 + i * 1.6)) * .42 * this.cheer : Math.abs(Math.sin(this.t * 1.6 + i)) * .035));
    this.camera(A.dir, bx, by, bz, real, A.focus, A.so); this.sun.target.position.set(clamp(bx, -28, 28), 0, 0); this.sun.position.set(this.sun.target.position.x - 28, 62, 34);
    this.tag(A); this.watchSpeed(real); this.r.render(this.scene, this.cam); this.fresh = false; this.started = true; return flash;
  }
  /** Name and stamina over the player on the ball and the opponent closest to challenging. */
  private labels: { s: T.Sprite; c: CanvasRenderingContext2D; key: string; q: MP | null }[] = [0, 1].map(() => {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 144; const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace;
    const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthTest: false, sizeAttenuation: false, toneMapped: false, fog: false })); s.renderOrder = 5; s.visible = false; this.scene.add(s); return { s, c: cv.getContext('2d')!, key: '', q: null };
  });
  private tag(A: Snap) {
    const [on, by] = this.labels, holder = A.owner ?? A.hands ?? A.taker; // a pass in the air keeps the last pair until someone controls it
    if (on.q && !A.ps.has(on.q)) on.q = null; if (by.q && !A.ps.has(by.q)) by.q = null; if (holder && A.ps.has(holder)) on.q = holder;
    const me = on.q && A.ps.get(on.q); let best: MP | null = null, bd = 14;
    if (me) for (const [q, a] of A.ps) if (q.team !== on.q!.team && q.slot && a[1] <= PW + .5) { const d = Math.hypot(a[0] - me[0], a[1] - me[1]) - (q === by.q ? 1.5 : 0) - (q.acts.some(x => (x.k === 'slide' || x.k === 'poke') && Math.abs(this.now - x.at) * DT < .7) ? 6 : 0); if (d < bd) { bd = d; best = q; } } // stay with the same challenger unless another is clearly closer or goes in for the tackle
    if (A.so) best = A.so.keeper; by.q = best;
    for (const l of this.labels) {
      const g = l.q && this.byMP.get(l.q); l.s.visible = !!g && this.o.names; if (!g || !l.q) continue;
      const e = Math.round(l.q.energy), card = l.q.yellow > 0, hurt = l.q.knock || l.q.hurt, key = `${l.q.p.id}:${e}:${card}:${hurt}`, top = this.mode === 'top';
      if (key !== l.key) {
        l.key = key; const c = l.c, name = l.q.p.name.split(' ').slice(1).join(' '); c.clearRect(0, 0, 512, 144); c.font = '600 62px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        const icons = (card ? 44 : 0) + (hurt ? 58 : 0), w = Math.min(506, Math.max(230, c.measureText(name).width + 52 + icons)), x = 256 - w / 2; c.fillStyle = 'rgba(12,18,22,.8)'; c.beginPath(); c.roundRect(x, 4, w, 132, 12); c.fill(); c.fillStyle = l.q.slot ? this.o.kit[l.q.team] : GK[l.q.team]; c.fillRect(x, 16, 9, 108);
        c.fillStyle = '#fff'; c.fillText(name, 260 - icons / 2, 48, w - 34 - icons); let ix = x + w - 14;
        if (hurt) { ix -= 46; c.fillStyle = '#fff'; c.beginPath(); c.roundRect(ix, 22, 46, 46, 8); c.fill(); c.fillStyle = '#e3131f'; c.fillRect(ix + 17, 28, 12, 34); c.fillRect(ix + 6, 39, 34, 12); ix -= 12; }
        if (card) { ix -= 32; c.fillStyle = '#ffd800'; c.beginPath(); c.roundRect(ix, 22, 32, 46, 5); c.fill(); }
        const bw = w - 48; c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(x + 26, 94, bw, 20); c.fillStyle = e < 60 ? '#ff5146' : e < 80 ? '#ffc021' : '#35d36b'; c.fillRect(x + 26, 94, bw * e / 100, 20); l.s.material.map!.needsUpdate = true;
      }
      const k = (top ? .105 : .115) * Math.tan(this.cam.fov * Math.PI / 360) / .268; // the same size on screen in every camera
      l.s.scale.set(k, k * 144 / 512, 1); l.s.center.set(.5, top ? 1 : 0); l.s.position.set(g.x, top ? .5 : 2.75, g.z + (top ? 2.2 : 0));
    }
    // side by side in a tackle, so lift the label of whoever is further from the camera
    if (on.s.visible && by.s.visible) {
      this.cam.updateMatrixWorld(); const p = on.s.position.clone().project(this.cam), q = by.s.position.clone().project(this.cam), f = 1 / Math.tan(this.cam.fov * Math.PI / 360), h = on.s.scale.y * f, w = on.s.scale.x * f / this.cam.aspect, gap = Math.abs(p.y - q.y) / h;
      if (Math.abs(p.x - q.x) < w && gap < 1.05) (p.y > q.y ? on : by).s.center.y -= 1.05 - gap;
    }
  }
  private axis = new T.Vector3();
  private card!: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>; private flags: T.Group[] = []; private board!: T.Mesh<T.BoxGeometry, T.Material[]>; private boardNow = ''; private signs = [0, 1, 2, 3].map(() => ({ w: 0, s: '' as Official['sign'] }));
  /** Kit for the officials, and the things they hold. */
  private crewKit() {
    const dark = this.o.kit.some(k => { const c = new T.Color(k); return c.r * .3 + c.g * .59 + c.b * .11 < .09; }), shirt = dark ? '#14b8c4' : '#14171b';
    for (let i = 0; i < 4; i++) { const sk = SKIN[(i * 2 + 1) % 6]; this.paint(this.rigs[REFS + i], { torso: shirt, hips: '#14171b', neck: sk, head: sk, hair: HAIR[i % 4], sleeve: shirt, fore: sk, hand: sk, thigh: '#14171b', knee: sk, shin: '#14171b', boot: '#151515' }); }
    const held = <M extends T.Object3D>(o: M) => { o.matrixAutoUpdate = false; o.visible = false; this.scene.add(o); return o; };
    this.card = held(new T.Mesh(new T.PlaneGeometry(.2, .28).translate(0, -.17, 0), new T.MeshBasicMaterial({ side: T.DoubleSide })));
    const cloth = canvasTex(64, 64, c => { for (let i = 0; i < 4; i++) { c.fillStyle = (i % 2 + (i >> 1)) % 2 ? '#ffe000' : '#ff3b1f'; c.fillRect(i % 2 * 32, (i >> 1) * 32, 32, 32); } });
    for (let i = 0; i < 2; i++) { const g = new T.Group(); g.add(new T.Mesh(new T.CylinderGeometry(.012, .012, .62, 5).translate(0, -.3, 0), new T.MeshLambertMaterial({ color: '#dddddd' })), new T.Mesh(new T.PlaneGeometry(.36, .3).translate(.18, -.45, 0), new T.MeshLambertMaterial({ map: cloth, side: T.DoubleSide }))); this.flags.push(held(g)); }
    const edge = new T.MeshLambertMaterial({ color: '#1c2126' }); this.board = new T.Mesh(new T.BoxGeometry(1.15, .62, .06), [edge, edge, edge, edge, new T.MeshBasicMaterial(), new T.MeshBasicMaterial()]); this.board.visible = false; this.scene.add(this.board);
  }
  private referees(A: Snap, B: Snap, u: number, dt: number) {
    const wrap = (r: number) => Math.atan2(Math.sin(r), Math.cos(r)); this.card.visible = false; this.board.visible = false;
    A.refs.forEach((a, i) => {
      const b = B.refs[i], g = this.rigs[REFS + i], q = this.signs[i], first = !g.seen; g.x = a.x + (b.x - a.x) * u - HX; g.z = a.y + (b.y - a.y) * u - HZ; g.vx = a.vx + (b.vx - a.vx) * u; g.vz = a.vy + (b.vy - a.vy) * u;
      const v = Math.hypot(g.vx, g.vz), ball = Math.atan2(A.b[0] - HX - g.x, A.b[1] - HZ - g.z), want = v > 3.6 && !(b.sign && i === 0) ? Math.atan2(g.vx, g.vz) : a.aim ?? ball; g.seen = true;
      g.face = first ? want : wrap(g.face + clamp(wrap(want - g.face) * (1 - Math.exp(-dt * 9)), -7 * dt, 7 * dt)); if (b.sign) q.s = b.sign; q.w = clamp(q.w + (b.sign ? dt : -dt) * 5, 0, 1);
      const sf = Math.sin(g.face), cf = Math.cos(g.face); if (v > .15) g.ph += v * dt / (1.35 + .44 * v);
      const p = gait(g.ph, v, v > .05 ? (g.vx * sf + g.vz * cf) / v : 1, v > .05 ? (g.vx * cf - g.vz * sf) / v : 0, this.t, i + 40);
      const arm = { '': {}, whistle: { aB: 78, oB: -24, eB: 112 }, point: { aB: 88, oB: 4, eB: 3 }, yellow: { aB: 168, oB: 6, eB: 4 }, red: { aB: 168, oB: 6, eB: 4 }, up: { aB: 174, oB: 3, eB: 2 }, side: { aB: i && B.type === 'throw' ? 128 : 88, oB: 4, eB: 2 }, low: { aB: 42, oB: 4, eB: 2 }, board: { aA: 162, aB: 162, oA: 12, oB: 12, eA: 14, eB: 14 } }[q.s];
      mix(p, { ...p, ...arm }, q.w * q.w * (3 - 2 * q.w)); this.apply(g, p, 0, 0, b.sign === 'yellow' || b.sign === 'red' ? 0 : wrap(ball - g.face) * .7); this.place(g, true, true);
      if (i === 1 || i === 2) { this.flags[i - 1].visible = true; this.flags[i - 1].matrix.copy(g.j.hand[1].matrixWorld); this.flags[i - 1].matrixWorldNeedsUpdate = true; }
      if (i === 0 && (b.sign === 'yellow' || b.sign === 'red')) { this.card.visible = true; this.card.material.color.set(b.sign === 'red' ? '#e3131f' : '#ffd800'); this.card.matrix.copy(g.j.hand[1].matrixWorld); this.card.matrixWorldNeedsUpdate = true; }
      if (i === 3 && q.w > .6 && (B.board || this.boardNow)) {
        if (B.board && this.boardNow !== B.board.join()) { // red for off, green for on, whichever side you look from
          this.boardNow = B.board.join(); const [off, on] = B.board, tex = (l: number, lc: string, r: number, rc: string) => canvasTex(230, 124, c => { c.fillStyle = '#0b0d10'; c.fillRect(0, 0, 230, 124); c.font = '700 98px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = lc; c.fillText(String(l), 56, 67); c.fillStyle = rc; c.fillText(String(r), 174, 67); });
          for (const k of [4, 5]) { const m = this.board.material[k] as T.MeshBasicMaterial; m.map?.dispose(); m.map = tex(off, '#ff4a3d', on, '#3dff6e'); m.needsUpdate = true; }
        }
        const e = g.j.hand[0].matrixWorld.elements, f = g.j.hand[1].matrixWorld.elements, k = this.mode === 'top' ? 2 : 1; this.board.visible = true; this.board.scale.setScalar(k * 1.15); this.board.position.set((e[12] + f[12]) / 2, (e[13] + f[13]) / 2 + .32 * k, (e[14] + f[14]) / 2); this.board.rotation.y = g.face;
      }
    });
  }
  private kids(m: Match, A: Snap, dt: number) {
    const M4 = new T.Matrix4();
    KIDS.forEach(([x, y], i) => {
      const g = this.rigs[CREW + i], t = m.kid?.i === i ? (this.now - m.kid.at) * DT : 9, throwing = t > -.5 && t < .5; g.x = x - HX; g.z = y - HZ;
      const look = Math.atan2(A.b[0] - x, A.b[1] - y); if (throwing && B0(m)) g.face = Math.atan2(m.restart!.x - x, m.restart!.y - y); else g.face += clamp(Math.atan2(Math.sin(look - g.face), Math.cos(look - g.face)), -1.5 * dt, 1.5 * dt);
      const a = throwing ? action([{ k: 'throwin', at: m.kid!.at, from: 0, pw: 1, side: 1, z: 0, down: 0 }], this.now, DT, () => 1, false) : null; if (t >= 0 && t < 4) this.kidHold[i] = 0; else this.kidHold[i] = 1;
      const p = gait(0, 0, 1, 0, this.t, i); mix(p, { ...p, ...HOLD }, this.kidHold[i]); if (a) mix(p, a.p, a.w); this.apply(g, p, 0, 0, 0, .8); this.place(g, true, true);
      const e = g.j.hand[0].matrixWorld.elements, f = g.j.hand[1].matrixWorld.elements, s = this.kidHold[i] ? 1 : 0; this.balls.setMatrixAt(i, M4.makeScale(s, s, s).setPosition((e[12] + f[12]) / 2, (e[13] + f[13]) / 2, (e[14] + f[14]) / 2));
    });
    const o = A.spare, s = o ? 1 : 0; this.balls.setMatrixAt(KIDS.length, M4.makeScale(s, s, s).setPosition((o?.x ?? 0) - HX, (o?.z ?? 0) + .2, (o?.y ?? 0) - HZ)); this.balls.instanceMatrix.needsUpdate = true;
  }
  private camera(dir: number, bx: number, by: number, bz: number, real: number, focus: Snap['focus'], so: Snap['so']) {
    if (focus) { bx = focus[0] - HX; bz = focus[1] - HZ; by = 0; }
    const e = new T.Vector3(), l = new T.Vector3(), z = this.zoom; let fov = 30; this.cam.up.set(0, 1, 0);
    if (so && this.mode !== 'top') { // behind the taker, looking at the goal
      const d = so.goal ? 1 : -1, gx = so.goal - HX; fov = this.mode === 'close' ? 34 : 38; l.set(gx - d * 4, 1, 0); e.set(gx - d * (this.mode === 'close' ? 24 : 31) * z, (this.mode === 'close' ? 4.5 : 8.5) * z, (this.mode === 'behind' ? 0 : 9) * z);
    } else if (this.mode === 'tv' && focus) { const fz = Math.min(bz, HZ - 6); l.set(bx, 1.1, fz); e.set(bx * .92, 9 * z, fz + 25 * z); } // move in for cards and substitutions
    else if (this.mode === 'tv') { l.set(clamp(bx, -40, 40), 0, bz * .5 - 2); e.set(bx * .8, 25 * z, l.z + 60 * z); }
    else if (this.mode === 'close') { fov = 38; l.set(bx, 1.2 + by * .3, bz); e.set(bx * .985, 5.5 * z, bz + 20 * z); }
    else if (this.mode === 'behind') { const d = dir; fov = 40; const x = d * clamp(d * bx, -44, 34); l.set(x + d * 10, 0, bz * .5); e.set(x - d * 29 * z, 14 * z, bz * .45); }
    else { fov = 36; const need = Math.max((PW + 10) / 2, (PL + 8) / 2 / this.cam.aspect / this.free) / Math.tan(fov * Math.PI / 360); l.set(0, 0, 0); e.set(0, need * z, .01); }
    const s = this.fresh ? 1 : 1 - Math.exp(-real * (this.mode === 'close' ? 4 : 2.6)); this.eye.lerp(e, s); this.look.lerp(l, s);
    if (this.cam.fov !== fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    this.cam.position.copy(this.eye); this.cam.lookAt(this.look); const near = this.mode === 'top'; if (this.nearBoard) this.nearBoard.visible = near || this.eye.z < HZ + 4;
    this.stands.forEach((x, i) => { const on = !near && !x.hide(this.eye); x.g.visible = on; this.crowd[i * 2].visible = this.crowd[i * 2 + 1].visible = on; });
  }
  setCam(c: Cam) { this.mode = c; this.fresh = true; this.zoom = 1; }
  /** Drop detail step by step if this computer can't keep up. */
  /** Frame rate limit, so that a limited picture isn't taken for a slow computer. 0 for none. */
  limit = 0;
  private watchSpeed(real: number) {
    if (document.hidden || real > .5) return; this.slow += real; if (++this.frames < 50) return; const ms = this.slow / this.frames * 1000; this.slow = this.frames = 0;
    if (ms < (this.limit ? Math.max(30, 1250 / this.limit) : 30) || this.level > 3) return; this.level++;
    if (this.level === 1) this.ratio = Math.min(this.ratio, 1); else if (this.level === 2) this.crowd.forEach(c => { c.count >>= 1; (c.children[0] as T.InstancedMesh).count = c.count; }); else if (this.level === 3) this.ratio *= .75; else { this.sun.castShadow = false; }
    this.resize();
  }
  get detail() { return this.level; }
  resize() { const p = this.cv.parentElement!, w = p.clientWidth, h = Math.max(100, p.clientHeight); this.r.setPixelRatio(this.ratio); this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.setViewOffset(w, h, this.inset / 2, 0, w, h); this.free = (w - this.inset) / w; }
  private inset = 0; private free = 1;
  /** Pixels on the right covered by the side panel. The play is centred in what is left. */
  setInset(px: number) { if (px !== this.inset) { this.inset = px; this.resize(); } }
  destroy() {
    this.scene.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); for (const x of m.material ? [m.material].flat() : []) { (x as T.MeshLambertMaterial).map?.dispose(); x.dispose(); } if ((o as T.InstancedMesh).isInstancedMesh) (o as T.InstancedMesh).dispose(); });
    this.numbers.forEach(t => t.dispose()); this.sun.dispose(); this.r.dispose(); this.r.forceContextLoss();
  }
}
const B0 = (m: Match) => m.restart !== null;
/** Where the shirt number sits, relative to the chest. */
const BACK = new T.Matrix4().makeRotationY(Math.PI).setPosition(0, .32, -.135);
