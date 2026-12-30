import { Rng, clamp } from './rng';
import { ATTRS, STYLES, WEIGHTS, familiarity, formationSlots, posAt, styleName, type Attr, type Attrs, type Player, type Pos, type Sliders, type Slot, type Tactic } from './model';

/** Metres. A match is 450 s of simulated play, shown as 90 minutes. */
export const PL = 105, PW = 68, MATCH_SECONDS = 450, DT = 0.05;
const MID = PW / 2, GOAL = 3.66;
/** Seconds of play for a match watched live. Play always runs at natural speed, so a longer setting has more football in it. The rest of the time is stoppages. */
export const playSeconds = (minutes: number) => minutes * 60 * .84 - 26;
/** How hard scoring is at each length, so every setting averages about the same number of goals: [seconds, aim error, extra save chance, eagerness to shoot]. Short matches get more and better shots, not weaker keepers. See scripts/lengths.ts. */
export const FINISHING: [number, number, number, number][] = [[125, .1, 0, 10], [226, .34, -.07, 4], [450, 1, 0, 1], [478, 1.06, .03, .98], [982, 1.75, .33, .67]];
function finishing(sec: number) {
  const i = Math.max(1, FINISHING.findIndex(f => f[0] >= sec)), a = FINISHING[i - 1], b = FINISHING[i], t = clamp((sec - a[0]) / (b[0] - a[0]), 0, 1);
  return { aim: a[1] + (b[1] - a[1]) * t, save: a[2] + (b[2] - a[2]) * t, eager: a[3] + (b[3] - a[3]) * t };
}
/** Average added minutes in a match, and seconds spent letting attacks finish. Taken off the 90 so a match still lasts as long as its setting says. */
const ADDED = 6, LATE = 8;
/** How strongly ability gaps show on the pitch. 1 = raw attributes; lower gives underdogs a chance. */
const SPREAD = .36;
type T = 0 | 1;

/** Something a player does that needs an animation. `at` is the step it happens on: ball contact, landing a save, being tripped. */
export interface Act { k: 'kick' | 'head' | 'throwin' | 'roll' | 'trap' | 'poke' | 'slide' | 'fall' | 'stumble' | 'dive' | 'catch' | 'pick' | 'jump'; at: number; from: number; pw: number; side: number; z: number; down: number; /** Direction of a kick or fall. */ dir?: number }
/** Ball kids around the pitch, who throw in a new ball when the old one has gone. */
export const KIDS: [number, number][] = [...[14, 39, 66, 91].flatMap(x => [[x, -3.3], [x, PW + 3.3]] as [number, number][]), ...[20, 48].flatMap(y => [[-3.4, y], [PL + 3.4, y]] as [number, number][])];
/** Where substitutes wait to come on: beside the halfway line, on the side nearest the camera. */
export const GATE: [number, number] = [PL / 2 + 1.5, PW + 1.1];
/** A substitution, from being asked for until the new player steps on. `x`, `y` is where the new player is while waiting. */
export interface Change { team: T; out: MP; in: Player; n: MP; on: boolean; t: number; x: number; y: number }
/** A card being shown. Play waits while it is. */
export interface Booking { who: MP; red: boolean; second: boolean; at: number }
export interface MP {
  num: number;
  acts: Act[];
  p: Player; team: T; slot: number; pos: Pos; x: number; y: number; px: number; py: number; vx: number; vy: number;
  tx: number; ty: number; urg: number; energy: number; a: Attrs; stun: number; cool: number; run: number; runCd: number;
  fx: number; fy: number; phase: number; off: boolean; yellow: number; red: boolean; /** Badly injured: has to come off. */ hurt: boolean; /** A minor injury: plays on, but slower and less sharp. */ knock: boolean;
  goals: number; assists: number; saves: number; blocks: number; clears: number; /** Passes that led straight to a shot, assists included. */ chances: number; rating: number; mins: number; from: number; dive: number;
}
export interface Setup { club: number; name: string; tactic: Tactic; xi: Player[]; bench: Player[]; ai: boolean; subs?: boolean }
export interface TStats { shots: number; on: number; xg: number; pass: number; ok: number; poss: number; fouls: number; corners: number; tackles: number; yellow: number; red: number }
export interface Ev { min: number; /** Minutes into added time, or 0. */ plus: number; team: T; kind: 'goal' | 'tactic' | 'pen' | 'chance' | 'card' | 'sub' | 'injury' | 'info'; text: string; pid?: number }
type RType = 'kickoff' | 'throw' | 'goalkick' | 'corner' | 'free' | 'pen';
interface Restart { type: RType; team: T; x: number; y: number; t: number; taker: MP; quick: boolean; since: number; ball: 'loose' | 'carry' | 'air' | 'ready'; goal: boolean; run: boolean; who: MP | null; wait: number; path: number[]; subbed: boolean; /** Defenders lined up in front of a free kick. */ wall: MP[] }
interface Shot { by: MP; xg: number; t: number; assist: MP | null; header: boolean; resolved: boolean; on: boolean; pen: boolean; ky: number; h: number; eta: number; shift: number }

/** Something worth a word from the commentator. */
export interface Cue { at: number; k: 'start' | 'break' | 'end' | 'shot' | 'goal' | 'save' | 'wide' | 'block' | 'corner' | 'goalkick' | 'offside' | 'free' | 'pen' | 'yellow' | 'second' | 'red' | 'hurt' | 'knock' | 'sub' | 'tackle' | 'shootout' | 'step' | 'scored' | 'saved' | 'missed' | 'won'; team: T; who?: MP; by?: MP; /** Distance of a shot, or its quality. */ v?: number }
/** A penalty shoot-out in progress. `goal` is the goal line being used, `s` the penalties scored and `n` those taken. */
export interface Shootout { goal: number; order: MP[][]; n: number[]; s: number[]; turn: T; taker: MP; keeper: MP; phase: 'walk' | 'set' | 'run' | 'flight' | 'after' | 'won'; t: number; ok: boolean; how: 'in' | 'save' | 'post' | 'miss'; ball: 'loose' | 'carry' | 'air' | 'ready'; path: number[]; line: number; from: number; shift: number; eta: number; winner: T | null }

const zero = (): TStats => ({ shots: 0, on: 0, xg: 0, pass: 0, ok: 0, poss: 0, fouls: 0, corners: 0, tackles: 0, yellow: 0, red: 0 });
const hyp = (a: number, b: number) => Math.sqrt(a * a + b * b); // Math.hypot is many times slower
const sig = (v: number) => 1 / (1 + Math.exp(-v));
const last = (m: MP) => m.p.name.split(' ').slice(1).join(' ');

export class Match {
  r: Rng; time = 0; half = 1; finished = false; halfTime = false;
  teams: Setup[]; on: MP[][] = [[], []]; used: MP[] = []; bench: Player[][]; subsLeft = [5, 5];
  score = [0, 0]; stats = [zero(), zero()]; events: Ev[] = [];
  ball = { x: PL / 2, y: MID, z: 0, px: PL / 2, py: MID, pz: 0, vx: 0, vy: 0, vz: 0 };
  owner: MP | null = null; restart: Restart | null = null; shot: Shot | null = null;
  goalFlash = 0; lastGoal: T | null = null;
  /** True once a level knockout match has gone past 90 minutes. */
  extra = false; so: Shootout | null = null; cues: Cue[] = []; /** Last time the ball hit a post. */ wood = -99;
  /** Final score of a penalty shoot-out, and each kick as it is taken. */
  pens: number[] | null = null; kicks: { team: T; p: Player; ok: boolean }[] = [];
  /** The player holding the ball in their hands, if any. */
  hands: MP | null = null;
  /** The old ball, still lying where it went out while a new one is thrown in. */
  spare: { x: number; y: number; z: number } | null = null;
  /** Last time the ball hit the net, and the last ball kid to throw one in. */
  net: { at: number; x: number; y: number; z: number; pw: number } | null = null; kid: { i: number; at: number } | null = null;
  /** Substitutions asked for (`on` false) or happening now (`on` true). They are made at the next stoppage. */
  changes: Change[] = []; booking: Booking | null = null;
  /** Counts of things the referee whistles for, so the match screen can play the sound. */
  offsides = 0; private nums = new Map<number, number>();
  private actAs: Act['k'] | null = null;
  /** True before each half kicks off, while both teams stand in formation. */
  linedUp = false;
  private poss: T = 0; private lastTouch: MP | null = null; private kicker: MP | null = null; private target: MP | null = null;
  private passer: MP | null = null; private assist: MP | null = null; private passLive = false; private offside: MP | null = null;
  private decideIn = 0; private thinkIn = 0; private hold = 0; private dx = 1; private dy = 0; private tries = new Map<MP, number>();
  private chasers: (MP | null)[] = [null, null]; private path: { x: number; y: number; z: number; t: number }[] = [];
  private aiIn = 0; private lineX = [0, 0]; private kickFirst: T;

  /** Added minutes for this half, once the board has gone up, and the time lost so far that earns them. */
  added: number | null = null; private lost = 0;
  /** Seconds of play in 90 minutes on the match clock, without added time, and how much each second counts compared with a standard match. */
  readonly length: number; private k: number; private fin: ReturnType<typeof finishing>;

  constructor(home: Setup, away: Setup, seed: number, private opt: { knockout?: boolean; neutral?: boolean; seconds?: number } = {}) {
    this.r = new Rng(seed); const sec = opt.seconds ?? MATCH_SECONDS; this.length = (sec - LATE) / (1 + ADDED / 90); this.k = MATCH_SECONDS / sec; this.fin = finishing(sec);
    this.teams = [home, away].map(t => ({ ...t, tactic: structuredClone(t.tactic) }));
    this.bench = [[...home.bench], [...away.bench]]; for (const b of this.bench) b.forEach((p, i) => this.nums.set(p.id, 12 + i));
    for (const t of [0, 1] as T[]) this.teams[t].xi.forEach((p, i) => this.on[t].push(this.mk(p, t, i)));
    this.kickFirst = this.r.chance(.5) ? 0 : 1;
    this.place(); this.setRestart('kickoff', this.kickFirst, PL / 2, MID, 1);
    this.lineUp();
    this.cue('start', this.kickFirst); this.say(this.kickFirst, 'info', `${home.name} against ${away.name} is under way.`);
  }
  /** Steps played, including while the match clock is stopped. */
  clock = 0;
  get minute() { return Math.min([45, 90, 105, 120][this.half - 1], Math.floor(this.time / this.length * 90) + 1); }
  /** When this half is due to end, before added time. */
  private get due() { return this.length * [.5, 1, 7 / 6, 4 / 3][this.half - 1]; }
  /** Minutes into added time, or 0. It stays on the last one while an attack is allowed to finish. */
  get plus() { return this.added === null ? 0 : clamp(Math.floor((this.time - this.due) / this.length * 90) + 1, 1, this.added); }
  private cue(k: Cue['k'], team: T, who?: MP, by?: MP, v?: number) { this.cues.push({ at: this.clock, k, team, who, by, v }); }
  all() { return [...this.on[0], ...this.on[1]]; }
  everyone() { return [...this.all(), ...this.used]; }

  private mk(p: Player, team: T, slot: number): MP {
    const pos = this.slotPos(team, slot);
    const m: MP = { num: this.nums.get(p.id) ?? slot + 1, acts: [], p, team, slot, pos, x: PL / 2, y: 0, px: 0, py: 0, vx: 0, vy: 0, tx: 0, ty: 0, urg: .5, energy: p.fit, a: { ...p.a }, stun: 0, cool: 0, run: 0, runCd: this.r.range(1, 6), fx: 1, fy: 0, phase: this.r.range(0, 6.3), off: false, yellow: 0, red: false, hurt: false, knock: false, goals: 0, assists: 0, saves: 0, blocks: 0, clears: 0, chances: 0, rating: 6.4, mins: 0, from: this.time, dive: 0 };
    this.refresh(m); return m;
  }
  private slotPos(t: T, s: number): Pos { const q = this.teams[t].tactic.slots[s]; return s === 0 ? 'GK' : posAt(q.x, q.y); }
  private refresh(m: MP) {
    const f = familiarity(m.p.pos, m.pos) * (.78 + .22 * m.energy / 100) * (m.team === 0 && !this.opt.neutral ? 1.012 : 1) * (m.knock ? .95 : 1) * (1 + (m.p.form - 6.7) * .012);
    for (const k of ATTRS) m.a[k] = (.64 + (m.p.a[k] / 100 - .64) * SPREAD) * f;
  }
  private act(m: MP, k: Act['k'], o: Partial<Act> = {}) { m.acts.push({ k, at: this.clock, from: this.clock, pw: .5, side: 1, z: 0, down: 0, ...o }); if (m.acts.length > 5) m.acts.shift(); }
  private say(team: T, kind: Ev['kind'], text: string, pid?: number) { this.events.push({ min: this.minute, plus: this.plus, team, kind, text, pid }); }

  // --- frame helpers: relative coordinates always attack towards +x
  dir(t: T) { return (t === 0) === (this.half % 2 === 1) ? 1 : -1; }
  private rx(t: T, x: number) { return this.dir(t) > 0 ? x : PL - x; }
  private ry(t: T, y: number) { return this.dir(t) > 0 ? y : PW - y; }
  private opp(t: T) { return this.on[1 - t]; }
  private spd(m: MP) { return (5.4 + 3.4 * m.a.pac) * (.86 + .14 * m.energy / 100) * (m.knock ? .93 : 1); }

  /** Stand everyone in their kick-off positions, ball on the spot. */
  private lineUp() {
    for (const m of this.all()) { m.x = m.px = m.tx; m.y = m.py = m.ty; m.vx = m.vy = 0; }
    const b = this.ball; b.x = b.px = PL / 2; b.y = b.py = MID; b.z = b.pz = 0; b.vx = b.vy = b.vz = 0; this.linedUp = true; this.hands = this.spare = null; if (this.restart) this.restart.ball = 'ready'; for (const m of this.all()) m.acts = [];
  }
  // --- manager actions
  setSliders(t: T, s: Partial<Sliders>) { Object.assign(this.teams[t].tactic, s); }
  setSlots(t: T, formation: string, slots: Slot[]) {
    const tac = this.teams[t].tactic; tac.formation = formation; tac.slots = structuredClone(slots);
    for (const [s, m] of this.bestShape(t, tac.slots)) { m.slot = s; m.pos = this.slotPos(t, s); this.refresh(m); }
    if (this.linedUp && this.restart) { const r = this.restart; this.setRestart('kickoff', r.team, r.x, r.y, r.t); this.lineUp(); }
  }
  /** Who plays where in a shape, and how well it suits them. */
  private bestShape(t: T, slots: Slot[]) {
    const free = this.on[t].filter(m => m.slot !== 0), pairs: [number, MP, number][] = [];
    for (let s = 1; s < 11; s++) for (const m of free) pairs.push([s, m, this.fit(m.p, posAt(slots[s].x, slots[s].y))]);
    pairs.sort((a, b) => b[2] - a[2]);
    const ds = new Set<number>(), dm = new Set<MP>();
    return pairs.filter(([s, m]) => !ds.has(s) && !dm.has(m) && !!ds.add(s) && !!dm.add(m));
  }
  private fit(p: Player, pos: Pos) { let s = 0; const w = WEIGHTS[pos]; for (const k in w) s += p.a[k as Attr] * w[k as Attr]!; return s * familiarity(p.pos, pos); }
  /** Substitutions a team can still ask for. */
  left(t: T) { return this.subsLeft[t] - this.changes.filter(c => c.team === t).length; }
  leaving(m: MP) { return this.changes.some(c => c.out === m); }
  /** Ask for a substitution. Before a half starts it happens at once, otherwise at the next stoppage. */
  sub(t: T, outId: number, inId: number): boolean {
    const o = this.on[t].find(m => m.p.id === outId), p = this.bench[t].find(q => q.id === inId);
    if (!o || !p || this.left(t) < 1 || this.finished || this.so || this.leaving(o) || this.changes.some(c => c.in === p)) return false;
    const n = this.mk(p, t, o.slot), c: Change = { team: t, out: o, in: p, n, on: false, t: 0, x: GATE[0], y: PW + 6 };
    this.changes.push(c); if (this.linedUp) { n.x = n.px = o.x; n.y = n.py = o.y; n.tx = o.tx; n.ty = o.ty; this.swap(c); }
    return true;
  }
  /** Change your mind, as long as the player hasn't started to walk off. */
  cancelSub(outId: number) { this.changes = this.changes.filter(c => c.on || c.out.p.id !== outId || c.out.hurt); }
  /** Time on the pitch, in seconds of a standard match. Added time doesn't count. */
  private played(m: MP) { return Math.max(0, this.time - m.from) * MATCH_SECONDS / this.length; }
  private swap(c: Change) {
    const { team: t, out: o, n } = c, i = this.on[t].indexOf(o); this.changes = this.changes.filter(x => x !== c); if (i < 0) return;
    n.slot = o.slot; n.pos = o.pos; n.from = this.time; this.refresh(n); // the shape may have changed since it was asked for
    this.on[t][i] = n; this.bench[t] = this.bench[t].filter(p => p !== c.in); this.subsLeft[t]--;
    o.mins = this.played(o); this.lost += .25; o.off = true; this.used.push(o);
    if (this.owner === o) this.owner = n;
    if (this.restart?.taker === o) this.restart.taker = n;
    if (this.target === o) this.target = n;
    if (this.passer === o) this.passer = null;
    this.chasers = [null, null];
    this.cue('sub', t, n, o); this.say(t, 'sub', `${last(n)} replaces ${last(o)} for ${this.teams[t].name}.`, n.p.id);
  }
  /** Finish anything still being acted out, because the half is over. */
  private wrapUp() { if (this.booking) this.endBooking(); for (const c of [...this.changes]) { c.n.x = c.n.px = GATE[0]; c.n.y = c.n.py = GATE[1]; this.swap(c); } }
  private endBooking() { const b = this.booking!; this.booking = null; if (b.red) this.remove(b.who); }
  /** Cards and substitutions during a stoppage. Returns true while play has to wait for them. */
  private ceremony(s: Restart, dt: number) {
    const b = this.booking; if (b) { if ((this.clock - b.at) * DT > (b.second ? 5 : 3.8)) this.endBooking(); return true; }
    if (!s.run && !s.subbed && !(s.goal && s.since < 3)) for (const c of this.changes) if (!c.on && this.hands !== c.out && s.who !== c.out) {
      c.on = true; c.t = 0; s.quick = false; const k = this.changes.filter(x => x.on).length - 1; c.x = GATE[0] + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 1.6; c.y = PW + 6;
      if (s.taker === c.out && s.type !== 'goalkick') s.taker = this.on[c.team].filter(m => m.slot && !this.leaving(m)).sort((p, q) => hyp(p.x - s.x, p.y - s.y) - hyp(q.x - s.x, q.y - s.y))[0] ?? s.taker;
      this.place();
    }
    let busy = false;
    for (const c of this.changes.filter(x => x.on)) {
      busy = true; c.t += dt; c.y = Math.max(GATE[1], c.y - 2.6 * dt);
      if (c.t > 2.2 && (hyp(c.out.x - c.x, c.out.y - PW) < 2.6 || c.t > 7)) { const n = c.n; n.x = n.px = c.x; n.y = n.py = c.y; this.swap(c); s.subbed = true; this.place(); }
    }
    return busy;
  }
  private remove(m: MP) {
    this.changes = this.changes.filter(c => c.out !== m);
    m.off = true; m.mins = this.played(m); this.on[m.team] = this.on[m.team].filter(x => x !== m); this.used.push(m);
    if (this.owner === m) this.owner = null;
    if (this.target === m) this.target = null;
    this.chasers = [null, null];
    if (m.slot === 0) { // someone has to go in goal
      const gk = this.bench[m.team].find(p => p.pos === 'GK');
      const weakest = [...this.on[m.team]].sort((a, b) => this.fit(a.p, a.pos) - this.fit(b.p, b.pos))[0];
      if (weakest) { weakest.slot = 0; weakest.pos = 'GK'; this.refresh(weakest); if (gk && this.left(m.team) > 0) this.sub(m.team, weakest.p.id, gk.id); }
    }
  }

  // --- main loop
  tick() {
    if (this.finished) return;
    const dt = DT; this.clock++;
    this.halfTime = this.linedUp = false;
    if (!this.restart || this.restart.t > 0) this.time += dt; // clock stops while teams get set
    this.goalFlash = Math.max(0, this.goalFlash - dt);
    if (!this.so && this.added === null && this.time >= this.due) {
      this.added = clamp(Math.round([.6, 1.8, .2, .4][this.half - 1] + this.lost + this.r.range(0, 1)), 1, 9);
      this.say(0, 'info', `${this.added} added minute${this.added > 1 ? 's' : ''} at the end of ${['the first half', 'the match', 'the first half of extra time', 'extra time'][this.half - 1]}.`);
    }
    if (!this.so && this.added !== null && this.time >= this.due + this.added * this.length / 90 && this.calm()) {
      const level = !!this.opt.knockout && this.score[0] === this.score[1];
      if (this.half === 1 || this.half === 3 || (this.half === 2 && level)) this.nextHalf();
      else if (level) this.startShootout();
      else this.finish();
      return;
    }
    const b = this.ball; b.px = b.x; b.py = b.y; b.pz = b.z;
    for (const m of this.all()) { m.px = m.x; m.py = m.y; m.stun -= dt; m.cool -= dt; m.run -= dt; m.runCd -= dt; m.dive -= dt; const a = m.acts[m.acts.length - 1]; if (a?.k === 'dive') { const u = (this.clock - a.at) * dt - a.down; if (u > 0 && u <= .4) m.y += a.side * 1.2 * dt / .4; } // getting up where the body landed, not where the feet were
      else if (a?.k === 'fall') { const u = (this.clock - a.at) * dt - .95; if (u > 0 && u <= .35) { m.x += Math.sin(a.dir!) * 1.2 * dt / .35; m.y += Math.cos(a.dir!) * 1.2 * dt / .35; } } }
    if (this.so) { this.playShootout(this.so, dt); return; }
    if ((this.thinkIn -= dt) <= 0) { this.thinkIn = .2; this.think(); }
    if ((this.aiIn -= dt) <= 0) { this.aiIn = 15 / this.k; for (const m of this.all()) this.refresh(m); for (const t of [0, 1] as T[]) if (this.teams[t].ai || this.teams[t].subs) this.coach(t); }
    this.move(dt);
    if (this.restart) this.doRestart(dt);
    else { this.stats[this.poss].poss += dt; if (this.owner) this.withBall(dt); else this.freeBall(dt); }
  }

  /** Whether the referee can blow for the end of a half: never in the middle of an attack, only once the defenders have won the ball and got it clear, or it is out of play. */
  private calm() {
    if (this.shot || this.booking) return false;
    const s = this.restart, long = this.time > this.due + this.added! * this.length / 90 + 30; // an attack can't go on for ever
    if (s) return s.type !== 'pen' && s.since > (s.goal ? 4 : 1) && (long || !(s.type === 'corner' || (s.type === 'free' && this.rx(s.team, s.x) > 66)));
    if (this.hands || this.owner?.slot === 0) return true; // safe with the keeper
    const x = this.rx(this.poss, this.ball.x); if (long) return x > 25 && x < 80;
    return !!this.owner && x > 25 && x < PL / 2;
  }
  private tally() { return `${this.teams[0].name} ${this.score[0]}–${this.score[1]} ${this.teams[1].name}`; }
  /** Half-time, or the start of either period of extra time. */
  private nextHalf() {
    const was = this.half; this.wrapUp(); this.owner = null; this.shot = null; this.restart = null; this.cue('break', 0, undefined, undefined, was);
    this.say(0, 'info', was === 1 ? `Half-time: ${this.tally()}.` : was === 2 ? `Full-time: ${this.tally()}. We go to 30 minutes of extra time.` : `Half-time in extra time: ${this.tally()}.`);
    this.time = this.due; this.added = null; this.lost = 0; this.tries.clear(); // added time doesn't carry over to the next half
    this.half++; this.halfTime = true; if (was === 2) { this.extra = true; this.subsLeft = this.subsLeft.map(n => n + 1); this.kickFirst = this.r.chance(.5) ? 0 : 1; }
    for (const m of this.all()) m.energy = Math.min(100, m.energy + (was === 3 ? 1 : 5));
    for (const t of [0, 1] as T[]) if (this.teams[t].ai) this.manage(t, true);
    this.setRestart('kickoff', this.half % 2 ? this.kickFirst : (1 - this.kickFirst) as T, PL / 2, MID, 1.2); this.lineUp();
  }
  private finish() {
    if (this.booking) this.endBooking(); this.changes = []; this.finished = true;
    for (const m of this.all()) m.mins = this.played(m);
    this.cue('end', 0); this.say(0, 'info', `${this.extra ? 'After extra time' : 'Full-time'}: ${this.tally()}.`); this.finalRatings();
  }

  // --- penalty shoot-out
  private startShootout() {
    this.wrapUp(); this.owner = this.hands = null; this.restart = null; this.spare = null; this.passLive = false; this.linedUp = false;
    const goal = this.r.chance(.5) ? 0 : PL, first: T = this.r.chance(.5) ? 0 : 1, order = this.on.map(l => [...l].sort((a, b) => (a.slot ? 0 : 1) - (b.slot ? 0 : 1) || b.p.a.sho - a.p.a.sho));
    this.cue('shootout', first); this.say(first, 'info', `Still level after 120 minutes: ${this.tally()}. It goes to penalties, and ${this.teams[first].name} go first.`);
    this.so = { goal, order, n: [0, 0], s: [0, 0], turn: first, taker: order[first][0], keeper: this.keeperOf(1 - first as T), phase: 'walk', t: 0, ok: false, how: 'in', ball: 'air', path: [], line: MID, from: this.clock, shift: 0, eta: 0, winner: null };
    const b = this.ball; b.vx = b.vy = b.vz = 0; this.kidTo(this.so);
  }
  private keeperOf(t: T) { return this.on[t].find(m => m.slot === 0) ?? this.on[t][0]; }
  /** The ball kid beside the goal throws a ball to the penalty spot. */
  private kidTo(s: Shootout) {
    let i = 0, bd = 1e9; const px = s.goal ? PL - 11 : 11; KIDS.forEach(([x, y], k) => { const d = hyp(x - px, y - MID); if (d < bd) { bd = d; i = k; } });
    const b = this.ball, [x, y] = KIDS[i]; this.kid = { i, at: this.clock }; b.x = b.px = x; b.y = b.py = y; b.z = b.pz = 1.2; s.ball = 'air'; s.path = [x, y, 1.2, 0, clamp(bd / 12, .8, 1.8)];
  }
  /** Where everybody stands: takers on the halfway line, the resting keeper beside the box. */
  private soSpots(s: Shootout) {
    const d = s.goal ? 1 : -1, spot = s.goal - d * 11, other = this.keeperOf(s.turn), nt = 1 - s.turn as T, next = s.phase === 'flight' || s.phase === 'after' ? s.order[nt][s.n[nt] % s.order[nt].length] : null; // sets off as soon as the kick before is struck
    for (const t of [0, 1] as T[]) { let i = 0; for (const m of this.on[t]) {
      if (s.phase === 'won') { const star = s.how === 'in' ? s.taker : s.keeper; if (t === s.winner) { m.tx = m === star ? s.goal - d * 20 : star.x + Math.cos(m.phase) * 2.2; m.ty = m === star ? MID + 6 : star.y + Math.sin(m.phase) * 2.2; m.urg = .95; } else { m.tx = m.x; m.ty = m.y; m.urg = .1; } continue; }
      m.tx = PL / 2 + d * 1; m.ty = MID + (t ? 1 : -1) * (3 + i++ * 1.7); m.urg = .4;
      if (m === s.keeper) { m.tx = s.goal - d * .4; m.ty = MID; m.urg = .7; if (s.ball === 'loose' && s.phase === 'after' && s.t > .8) { m.urg = 1; m.tx = this.ball.x; m.ty = this.ball.y; } }
      else if (m === other && m !== s.taker) { m.tx = s.goal - d * (s.phase === 'after' && s.t > 2 ? 3 : 1); m.ty = MID - (s.phase === 'after' && s.t > 2 ? 7 : 13); m.urg = .8; }
      else if (m === s.taker) { if (s.phase === 'after') { m.tx = m.x; m.ty = m.y; m.urg = .2; } else { m.tx = spot - (s.phase === 'run' ? 0 : d * 3.4); m.ty = MID - (s.phase === 'run' ? 0 : .9); m.urg = s.phase === 'run' ? .85 : .9; } }
      else if (m === next) { m.tx = s.goal - d * 24; m.ty = MID - 3; m.urg = .8; }
    } }
  }
  private playShootout(s: Shootout, dt: number) {
    const b = this.ball, d = s.goal ? 1 : -1, spot = s.goal - d * 11, k = s.keeper; s.t += dt; this.soSpots(s); this.move(dt);
    // the ball: thrown to the spot, waiting there, struck, then in the net, off the frame or away
    if (s.ball === 'air') { const [x, y, z, u0, dur] = s.path, u = Math.min(1, u0 + dt / dur); s.path[3] = u; b.x = x + (spot - x) * u; b.y = y + (MID - y) * u; b.z = z * (1 - u) + 4.9 * dur * dur * u * (1 - u); if (u >= 1) { s.ball = 'ready'; b.z = 0; } }
    else if (s.ball === 'carry') { b.x = k.x; b.y = k.y; b.z = 0; }
    else if (s.ball === 'loose' && s.phase !== 'flight') this.rollDead(b, dt, s.how === 'in');
    if (s.phase === 'walk') {
      if ((hyp(s.taker.x - s.taker.tx, s.taker.y - s.taker.ty) < .7 && Math.abs(k.y - MID) < .5 && Math.abs(k.x - k.tx) < .5 && k.stun <= 0 && s.ball === 'ready' && (s.n[0] + s.n[1] || this.all().every(m => m === s.taker || !m.slot || Math.abs(m.x - s.goal) > 34))) || s.t > 22) { s.phase = 'set'; s.t = 0; s.ball = 'ready'; b.x = spot; b.y = MID; b.z = 0; b.vx = b.vy = b.vz = 0; this.cue('step', s.turn, s.taker); }
    } else if (s.phase === 'set') { if (s.t > 1.2) { s.phase = 'run'; s.t = 0; } }
    else if (s.phase === 'run') { if (hyp(s.taker.x - spot, s.taker.y - MID) < .95 || s.t > 3) this.takePen(s, spot, d); }
    else if (s.phase === 'flight') {
      k.y = s.line + s.shift * clamp(s.t / s.eta, 0, 1); b.x += b.vx * dt; b.y += b.vy * dt; b.vz -= 9.8 * dt; b.z = Math.max(0, b.z + b.vz * dt);
      const at = s.how === 'save' ? k.x : s.goal; if ((b.x - at) * d >= -.1 || s.t > 2) this.penResult(s, d);
    } else if (s.phase === 'after') {
      if (s.ball === 'loose' && s.t > .8) { // the keeper fetches it, unless it has gone into the crowd
        const far = Math.abs(b.y - MID) > 13 || (b.x - s.goal) * d > 2.6 || (s.goal - b.x) * d > 20;
        if (s.t > (far ? 1.4 : 5)) this.kidTo(s); else if (!far && k.stun <= 0 && hyp(k.x - b.x, k.y - b.y) < 1.3) { this.act(k, 'pick', { at: this.clock + 5 }); k.stun = .7; this.hands = k; s.ball = 'carry'; s.eta = s.t + .75; }
      } else if (s.ball === 'carry' && s.t > s.eta) { this.hands = null; this.act(k, 'kick', { pw: .4, dir: Math.atan2(spot - k.x, MID - k.y) }); s.ball = 'air'; s.path = [k.x, k.y, .5, 0, clamp(hyp(k.x - spot, k.y - MID) / 13, .6, 1.4)]; }
      if (s.t > 1.8 && s.ball !== 'loose' && s.ball !== 'carry') { s.turn = 1 - s.turn as T; s.taker = s.order[s.turn][s.n[s.turn] % s.order[s.turn].length]; s.keeper = this.keeperOf(1 - s.turn as T); s.phase = 'walk'; s.t = 0; }
    } else if (s.t > 5.5) { this.pens = [...s.s]; this.finish(); }
  }
  private takePen(s: Shootout, spot: number, d: number) {
    const r = this.r, k = s.keeper, b = this.ball, p = s.taker.p, side = r.chance(.5) ? 1 : -1, guess = r.chance(.45); s.ok = r.chance(clamp(.76 + (p.a.sho - k.p.a.gk) * .004, .5, .92));
    s.how = s.ok ? 'in' : r.chance(.7) ? 'save' : r.chance(.35) ? 'post' : 'miss'; let ty = side * r.range(1.7, 3.1), tz = r.range(.15, 1.7), dive = guess ? side : -side;
    if (s.how === 'in' && guess) { ty = side * r.range(2.8, 3.35); tz = r.range(.6, 2.1); }
    if (s.how === 'save') { ty = side * r.range(1, 2.4); tz = r.range(.2, 1.3); dive = side; } if (s.how === 'post') { ty = side * (GOAL + .02); tz = r.range(.3, 1.9); }
    if (s.how === 'miss') { if (r.chance(.5)) ty = side * (GOAL + r.range(.5, 1.6)); else tz = r.range(2.75, 3.8); }
    const v = 21 + p.a.sho * .05, end = s.how === 'save' ? 10.6 : 11, T = hyp(end, ty) / v; b.x = spot; b.y = MID; b.z = 0; s.ball = 'loose'; this.kick(s.taker, d * end / T, ty / T, tz / T + 4.9 * T);
    k.x = s.goal - d * .4; k.y = s.line = MID; k.vx = k.vy = 0; const reach = s.how === 'save' ? Math.abs(ty) : r.range(1.9, 2.8); s.shift = dive * clamp(reach - 1.9, 0, 1.1); s.eta = T; k.stun = T + 1.75;
    this.act(k, 'dive', { at: this.clock + Math.round(T / DT), side: dive, z: s.how === 'save' ? tz : r.range(.3, 1.2), pw: clamp(reach / 2.1, .5, 1), down: .8 }); s.phase = 'flight'; s.t = 0;
  }
  private penResult(s: Shootout, d: number) {
    const b = this.ball, t = s.turn, who = s.taker, r = this.r; s.n[t]++; if (s.ok) { s.s[t]++; this.goalFlash = 1.5; } this.kicks.push({ team: t, p: who.p, ok: s.ok });
    if (s.how === 'save') { b.vx = -d * r.range(2, 5); b.vy = Math.sign(b.y - MID) * r.range(2, 5); b.vz = 2; } else if (s.how === 'post') { b.x = s.goal - d * .15; b.vx *= -.35; b.vy = -Math.sign(b.y - MID) * r.range(1, 4); this.wood = this.clock; }
    this.cue(s.ok ? 'scored' : s.how === 'save' ? 'saved' : 'missed', t, who, s.keeper);
    this.say(t, 'pen', `${last(who)} ${s.ok ? 'scores' : s.how === 'save' ? `is denied by ${last(s.keeper)}` : s.how === 'post' ? 'hits the post' : 'misses the target'}. ${this.teams[0].name} ${s.s[0]}–${s.s[1]} ${this.teams[1].name} on penalties.`, who.p.id);
    const over = s.n[0] >= 5 && s.n[1] >= 5 ? s.n[0] === s.n[1] && s.s[0] !== s.s[1] : ([0, 1] as T[]).some(x => s.s[x] > s.s[1 - x] + 5 - s.n[1 - x]);
    s.phase = 'after'; s.t = 0; if (!over) return;
    s.winner = s.s[0] > s.s[1] ? 0 : 1; s.phase = 'won'; this.cue('won', s.winner); this.say(s.winner, 'info', `${this.teams[s.winner].name} win ${s.s[s.winner]}–${s.s[1 - s.winner]} on penalties!`);
  }

  // --- off-ball thinking
  private think() {
    if (this.restart) { this.place(); return; }
    const b = this.ball;
    this.path = [];
    if (!this.owner) {
      let { x, y, z, vx, vy, vz } = b;
      for (let t = 0; t < 4; t += .1) {
        this.path.push({ x, y, z, t });
        const k = z > .05 ? .15 : .5; vx *= 1 - k * .1; vy *= 1 - k * .1; x += vx * .1; y += vy * .1;
        if (z > 0 || vz > 0) { vz -= .98; z += vz * .1; if (z < 0) { z = 0; vz = -vz * .45; if (vz < 1) vz = 0; } }
      }
    }
    for (const t of [0, 1] as T[]) {
      const xs = this.on[t].map(m => this.rx(t, m.x)).sort((a, c) => a - c);
      this.lineX[t] = xs[1] ?? 0; // second-last defender, relative to own goal
    }
    for (const t of [0, 1] as T[]) {
      this.chasers[t] = null;
      if (!this.owner) {
        let best: MP | null = null, bt = 99;
        for (const m of this.on[t]) {
          if (m === this.kicker && m.cool > 0) continue;
          const e = this.eta(m) - (m === this.target ? .5 : 0);
          const bx = this.rx(t, b.x), by = Math.abs(b.y - MID);
          if (m.slot === 0 && !(bx < (m.p.type === 'Sweeper Keeper' ? 27 : 17) && by < 21)) continue;
          if (e < bt) { bt = e; best = m; }
        }
        this.chasers[t] = best;
      }
      this.shape(t);
    }
  }
  private eta(m: MP) {
    const v = this.spd(m) * .92;
    for (const q of this.path) if (q.z < 2.1 && hyp(q.x - m.x, q.y - m.y) / v + .1 <= q.t + .1) return q.t;
    const e = this.path[this.path.length - 1]; return e ? 4 + hyp(e.x - m.x, e.y - m.y) / v : 9;
  }
  private meet(m: MP) {
    const v = this.spd(m) * .92;
    for (const q of this.path) if (q.z < 2.1 && hyp(q.x - m.x, q.y - m.y) / v <= q.t + .1) return q;
    return this.path[this.path.length - 1] ?? { x: this.ball.x, y: this.ball.y };
  }
  /** Position a slot wants given where the ball is. Relative frame. */
  private home(t: T, m: MP, att: boolean): [number, number] {
    const tac = this.teams[t].tactic, s = tac.slots[m.slot];
    const bx = this.rx(t, this.ball.x), by = this.ry(t, this.ball.y);
    const men = tac.mentality - 3, ln = tac.line - 3;
    if (m.slot === 0) {
      const out = att ? clamp(bx * .16 + (m.p.type === 'Sweeper Keeper' ? 5 : 1), 3, 20) : clamp(bx * .1 + (m.p.type === 'Sweeper Keeper' ? 2 : 0), 1.2, 13);
      const gx = out, gy = MID + (by - MID) * clamp(out / Math.max(bx, 6), 0, .5);
      return [gx, clamp(gy, MID - 5, MID + 5)];
    }
    const base = att ? clamp(bx - 21 + ln * 2 + men * 2, 17, 60) : clamp(bx - 20 + ln * 4 + men * 1.5, 9 + ln, 50 + ln * 3);
    const depth = att ? 45 + men * 2.5 : 33 - ln;
    let u = (s.x - .2) / .62;
    let x = base + u * depth;
    if (s.duty === 'A') x += att ? 8 : 2; else if (s.duty === 'D') x -= att ? 7 : 2;
    const ty = m.p.type;
    if (att) {
      if (ty === 'Wing-Back' && m.pos === 'FB') x += 9;
      if (ty === 'False Nine' && m.pos === 'ST') x -= 9;
      if (ty === 'Box-to-Box') x += 5;
      if (ty === 'Shadow Striker' && bx > 60) x += 8;
      if (ty === 'Deep Playmaker') x -= 4;
    } else if (ty === 'Box-to-Box') x -= 3;
    let wf = (att ? .84 : .6) + (tac.width - 3) * (att ? .065 : .03);
    if (ty === 'Speed Winger' && m.pos === 'WG' && att) wf += .08;
    let y = MID + (s.y - .5) * PW * wf + (by - MID) * (att ? .22 : .42);
    if (att && ty === 'Inside Forward' && m.pos === 'WG' && bx > 58) y = MID + (y - MID) * .55;
    const osc = att ? 2.6 : 1; x += Math.sin(this.time * .5 + m.phase) * osc; y += Math.cos(this.time * .43 + m.phase * 2) * osc;
    return [clamp(x, 3, 101), clamp(y, 2, 66)];
  }
  /** How much a team packs its own end, 0 to 1: careful and with a low line. */
  private deep(t: T) { const s = this.teams[t].tactic; return clamp((6 - s.mentality - s.line) / 4, 0, 1); }
  private shape(t: T) {
    const o = this.owner, att = o ? o.team === t : this.poss === t, b = this.ball;
    const tac = this.teams[t].tactic, dir = this.dir(t), off = Math.max(PL - this.lineX[1 - t], this.rx(t, b.x), PL / 2);
    const abs = (m: MP, x: number, y: number, u: number) => { m.tx = dir > 0 ? x : PL - x; m.ty = dir > 0 ? y : PW - y; m.urg = u; };
    const pressers = new Set<MP>(), deep = this.deep(t);
    if (o && !att && this.hold <= 0) {
      const obx = this.rx(t, o.x);
      const trigger = 46 + tac.press * 6 + (tac.mentality - 3) * 3;
      const near = this.on[t].filter(m => m.slot !== 0 && m.stun <= 0).sort((p, q) => hyp(p.x - o.x, p.y - o.y) - hyp(q.x - o.x, q.y - o.y));
      if (obx < trigger || hyp(near[0].x - o.x, near[0].y - o.y) < 5) pressers.add(near[0]);
      if (near[1] && (obx < 28 + deep * 10 || (tac.press >= 4 && obx < trigger && hyp(near[1].x - o.x, near[1].y - o.y) < 1 + tac.press * .8) || near[1].p.type === 'Ball-Winner')) pressers.add(near[1]);
    }
    const marked = new Set<MP>();
    for (const m of this.on[t]) {
      if (m === o) continue;
      const c = this.chasers[t] === m;
      if (c && !this.shot) { const q = this.meet(m); m.tx = clamp(q.x, -1, PL + 1); m.ty = clamp(q.y, -1, PW + 1); m.urg = 1; continue; }
      if (pressers.has(m) && o) { // approach goal-side
        const gx = dir > 0 ? 0 : PL, d = hyp(gx - o.x, MID - o.y) || 1, k = hyp(m.x - o.x, m.y - o.y) > 3 ? 1.3 : .3;
        m.tx = o.x + (gx - o.x) / d * k + o.vx * .25; m.ty = o.y + (MID - o.y) / d * k + o.vy * .25; m.urg = 1; continue;
      }
      let [x, y] = this.home(t, m, att), u = .55;
      if (att && o && m.slot !== 0) {
        const adv = m.pos === 'ST' || m.pos === 'WG' || m.pos === 'AM' || m.slot > 0 && tac.slots[m.slot].duty === 'A';
        const mx = this.rx(t, m.x);
        if (adv && m.runCd <= 0 && mx > off - 9 && mx < off + .2 && this.rx(t, o.x) > 32) {
          const keen = m.p.type === 'Poacher' ? 1.7 : m.p.type === 'Shadow Striker' || m.p.type === 'Speed Winger' ? 1.25 : m.p.type === 'Target Man' || m.p.type === 'False Nine' ? .6 : 1;
          if (this.r.chance(.13 * keen)) { m.run = 1.8; m.runCd = this.r.range(4, 9) / keen; }
        }
        if (m.run > 0) { x = off + 12; y = this.ry(t, m.y) + (MID - this.ry(t, m.y)) * .2; u = 1; }
        else if (adv || m.pos === 'CM') {
          x = Math.min(x, off - .6);
          // fill the box when the ball is wide
          const bx = this.rx(t, o.x), by = this.ry(t, o.y);
          if (bx > 76 && Math.abs(by - MID) > 13 && (m.pos === 'ST' || m.pos === 'AM' || (m.pos === 'WG' && (y - MID) * (by - MID) < 0))) { x = Math.min(PL - 8 - (m.phase % 1) * 6, Math.max(off - .3, bx - 1)); y = MID + (m.phase - 3.1) * 2.2; u = .95; }
        }
        // drift away from the nearest marker
        const e = this.nearest(m, 1 - t as T);
        if (e && m.run <= 0) { const d = hyp(e.x - m.x, e.y - m.y); if (d < 5) { const s = (5 - d) * .5; y += (this.ry(t, m.y) - this.ry(t, e.y)) / (d + .1) * s; x -= s * .4; } }
      } else if (!att && m.slot !== 0) {
        const px = dir > 0 ? x : PL - x, py = dir > 0 ? y : PW - y;
        const bx = this.rx(t, b.x), reach = bx < 40 ? 13 : 9;
        let best: MP | null = null, bd = reach;
        for (const e of this.opp(t)) { if (e === o || marked.has(e) || e.slot === 0) continue; const d = hyp(e.x - px, e.y - py) - (PL - this.rx(1 - t as T, e.x) < 25 ? 2 : 0); if (d < bd) { bd = d; best = e; } }
        if (best) {
          marked.add(best);
          const ex = this.rx(t, best.x), ey = this.ry(t, best.y), k = bx < 32 + deep * 8 ? .82 : .5 + (tac.press - 3) * .02;
          const gx = ex - 2.3, gy = ey + (MID - ey) * .09;
          x += (Math.max(gx, bx < 25 ? 3 : x - 7) - x) * k; y += (gy - y) * k; u = bx < 40 || best.run > 0 ? .95 : .7;
        }
        if (this.rx(t, m.x) > bx + 6) u = Math.max(u, .8 + tac.press * .03);
      }
      if (m.slot === 0) u = .8;
      abs(m, x, y, u);
    }
  }
  private nearest(m: { x: number; y: number }, t: T, skipGk = false) {
    let b: MP | null = null, bd = 1e9;
    for (const e of this.on[t]) { if (skipGk && e.slot === 0 || (e as unknown) === m) continue; const d = (e.x - m.x) ** 2 + (e.y - m.y) ** 2; if (d < bd) { bd = d; b = e; } }
    return b;
  }

  private move(dt: number) {
    for (const list of this.on) for (const m of list) {
      let vx = 0, vy = 0;
      if (m.stun <= 0 && !(this.clock < this.held.until && this.held.by.includes(m)) && !(this.shot && m.slot === 0 && this.shot.by.team !== m.team)) {
        const dx = m.tx - m.x, dy = m.ty - m.y, d = hyp(dx, dy);
        const top = this.spd(m) * (this.owner === m ? .86 : 1);
        const v = Math.min(top * (.35 + .65 * m.urg), d * (m.urg > .9 ? 4 : 1.6));
        if (d > .15) { vx = dx / d * v; vy = dy / d * v; }
      }
      const acc = (m.urg > .8 ? 7 + 3 * m.a.pac : 5) * dt, ax = vx - m.vx, ay = vy - m.vy, al = hyp(ax, ay);
      const k = al > acc ? acc / al : 1; m.vx += ax * k; m.vy += ay * k;
      m.x = clamp(m.x + m.vx * dt, -4, PL + 4); m.y = clamp(m.y + m.vy * dt, -4, PW + 4);
      const s = hyp(m.vx, m.vy); if (s > .5) { m.fx = m.vx / s; m.fy = m.vy / s; }
      m.energy = Math.max(15, m.energy - (s * s * .0034 + .02) * dt * this.k * (1.65 - m.p.a.sta / 100) * (.7 + this.teams[m.team].tactic.press * .1 + (this.teams[m.team].tactic.tempo - 3) * .015));
    }
    // personal space
    for (const list of this.on) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const p = list[i], q = list[j], dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
      if (d2 < 4 && d2 > .0001 && !(this.restart?.wall.includes(p) && this.restart.wall.includes(q)) && !(this.clock < this.held.until && this.held.by.includes(p))) { const d = Math.sqrt(d2); const s = (2 - d) * .04; p.x -= dx / d * s; p.y -= dy / d * s; q.x += dx / d * s; q.y += dy / d * s; }
    }
    // opponents can jostle but not stand inside each other
    for (const p of this.on[0]) for (const q of this.on[1]) {
      const dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy; if (d2 > .5 || d2 < .0001) continue;
      const d = Math.sqrt(d2), s = (.71 - d) * .22; p.x -= dx / d * s; p.y -= dy / d * s; q.x += dx / d * s; q.y += dy / d * s;
    }
  }

  // --- on the ball
  private take(m: MP) {
    if (this.passLive && this.passer) { if (m.team === this.passer.team && m !== this.passer) { this.stats[m.team].ok++; this.assist = this.passer; this.passer.rating += .012 * this.k; } else if (m.team !== this.passer.team) { this.assist = null; m.rating += .03 * this.k; this.passer.rating -= .015 * this.k; } }
    else if (this.lastTouch && this.lastTouch.team !== m.team) this.assist = null;
    if (this.offside === m) { this.offside = null; this.passLive = false; this.say(m.team, 'info', `${last(m)} is caught offside.`, m.p.id); this.offsides++; this.cue('offside', m.team, m); this.setRestart('free', 1 - m.team as T, this.ball.x, this.ball.y, 1.2); return; }
    { const b = this.ball, sp = hyp(b.vx, b.vy); if (m.slot !== 0 && sp > 5) this.act(m, 'trap', { pw: Math.min(1, sp / 20), z: b.z }); }
    this.hands = null; this.passLive = false; this.offside = null; this.shot = null; this.target = null; this.owner = m; this.lastTouch = m; m.run = 0;
    if (this.poss !== m.team) { this.poss = m.team; }
    this.ball.vz = 0;
    const tempo = this.teams[m.team].tactic.tempo;
    this.decideIn = .5 - tempo * .06 + this.r.range(0, .3) - m.a.dri * .15;
    this.dx = this.dir(m.team); this.dy = 0; this.hold = 0;
    if (m.slot === 0 && this.rx(m.team, m.x) < 16.5 && Math.abs(m.y - MID) < 20) { const a = m.acts[m.acts.length - 1], saved = a?.k === 'dive' && (this.clock - a.at) * DT < 1; this.hold = this.decideIn = saved ? 2.6 : 1.3; if (saved) m.stun = 1.7; else this.act(m, 'catch', { z: this.ball.z }); this.hands = m; }
    this.thinkIn = 0;
  }
  private withBall(dt: number) {
    const o = this.owner!, t = o.team, b = this.ball;
    if (this.hold > 0) { this.hold -= dt; o.tx = o.x; o.ty = o.y; }
    else {
      const gx = o.x + this.dx * 6, gy = clamp(o.y + this.dy * 6, 1.5, PW - 1.5);
      o.tx = clamp(gx, 1, PL - 1); o.ty = gy; o.urg = .92;
    }
    { const ax = b.x - o.px, ay = b.y - o.py; b.x = o.x + ax + (o.fx * .7 - ax) * .4; b.y = o.y + ay + (o.fy * .7 - ay) * .4; b.z = Math.max(0, b.z - 7 * dt); b.vx = o.vx; b.vy = o.vy; } // brought under control over a few steps
    if (b.x < 0 || b.x > PL || b.y < 0 || b.y > PW) { b.x = clamp(b.x, .1, PL - .1); b.y = clamp(b.y, .1, PW - .1); }
    if (this.hold <= 0) for (const m of this.opp(t)) {
      if (m.stun > 0 || m.cool > 0) continue;
      const d = hyp(m.x - b.x, m.y - b.y); if (d > 1.65) continue;
      const press = this.teams[m.team].tactic.press, bite = this.rx(m.team, o.x) < 38 ? Math.max(press, 3) + this.deep(m.team) * 5 : press; // however little a team presses upfield, it challenges near its own goal
      if (!this.r.chance((1.48 + bite * .08 + (m.p.type === 'Ball-Winner' || m.p.type === 'Stopper' ? .4 : 0)) * dt)) continue;
      const edge = m.a.tac * .75 + m.a.str * .25 - o.a.dri * .75 - o.a.str * .25;
      const own = this.rx(m.team, o.x), win = clamp(.5 + edge * 1.25 + (own < 38 ? this.deep(m.team) * .1 : 0), .12, .88);
      const inBox = own < 16.5 && Math.abs(o.y - MID) < 20.2;
      const slide = this.r.chance(inBox ? .12 : .3), wideOf = Math.abs(b.y - MID) - (MID - 9), side = Math.sign(b.y - m.y) || 1;
      this.act(m, slide ? 'slide' : 'poke', { side, pw: slide ? 1 : .6 });
      if (this.r.chance((inBox ? .045 : .15) + press * .008 + (.6 - m.a.tac) * .1)) { this.foul(m, o, inBox, slide); return; }
      if (this.r.chance(win)) {
        this.cue('tackle', m.team, m, o); this.stats[m.team].tackles++; m.rating += .06 * this.k; o.rating -= .03 * this.k; o.stun = .5; this.act(o, 'stumble'); this.assist = null; this.passLive = false;
        if (slide) { m.stun = .95; m.cool = 1; }
        if (wideOf > 0 && this.r.chance(.6)) { this.loose(m, this.r.range(-3, 3), Math.sign(b.y - MID) * this.r.range(9, 13)); this.offWay = 1; } // knocked out for a throw-in
        else if (!slide && this.r.chance(.6)) this.take(m);
        else { const a = this.r.range(0, 6.28), deep = this.rx(m.team, b.x) < 18; this.loose(m, Math.cos(a) * 5 - (deep ? 6 * this.dir(m.team) : 0), Math.sin(a) * 5); }
        return;
      }
      m.stun = slide ? 1.25 : .45 + press * .06; m.cool = slide ? 1.5 : .95; o.rating += .02 * this.k;
    }
    if ((this.decideIn -= dt) <= 0) this.decide(o);
  }
  /** Seconds in which nobody can reach a ball that has just been knocked away. */
  private offWay = 0;
  private loose(by: MP, vx: number, vy: number) { const b = this.ball; this.owner = null; this.lastTouch = by; this.kicker = null; b.vx = vx; b.vy = vy; this.thinkIn = 0; }
  private xgAt(x: number, y: number) {
    const dx = Math.max(.5, PL - x), dy = Math.abs(y - MID), d = hyp(dx, dy);
    const ang = Math.atan2(2 * GOAL * dx, dx * dx + dy * dy - GOAL * GOAL), a = ang < 0 ? ang + Math.PI : ang;
    return sig(-1.2 - .115 * d + 1.6 * a);
  }
  private worth(x: number, y: number) { const d = hyp(PL - x, y - MID); return .012 + .055 * (x / PL) ** 2 + .2 * Math.exp(-d / 11); }

  private decide(o: MP) {
    const t = o.team, tac = this.teams[t].tactic, r = this.r, opp = this.opp(t);
    const x = this.rx(t, o.x), y = this.ry(t, o.y);
    const near = this.nearest(o, 1 - t as T), pd = near ? hyp(near.x - o.x, near.y - o.y) : 20, press = clamp((4 - pd) / 4, 0, 1);
    const risk = 1 + (3 - tac.mentality) * .16, noise = .022 * (1.15 - o.a.pos * .5 - o.a.pas * .3);
    let best = -9, act: () => void = () => {};
    const consider = (v: number, f: () => void) => { v += r.gauss(noise); if (v > best) { best = v; act = f; } };

    // shoot
    if (x > 70) {
      let xg = this.xgAt(x, y), block = 0;
      for (const e of opp) { if (e.slot === 0) continue; const ex = this.rx(t, e.x), ey = this.ry(t, e.y); if (ex < x) continue; const f = (ex - x) / (PL - x + .01); if (f < 1 && Math.abs(ey - (y + (MID - y) * f)) < .9) block++; }
      const v = this.fin.eager * xg * (.55 + .75 * o.a.sho) * (1 - press * .25) * .68 ** block;
      const keen = o.p.type === 'Inside Forward' || o.p.type === 'Shadow Striker' || o.p.type === 'Poacher' ? 1.12 : 1;
      if (v > .016) consider(v * 3.1 * keen + (tac.mentality - 3) * .004, () => this.shoot(o, v, press, false));
    }
    // pass
    const off = Math.max(PL - this.lineX[1 - t], x, PL / 2);
    for (const m of this.on[t]) {
      if (m === o) continue;
      const mx = this.rx(t, m.x), my = this.ry(t, m.y), isOff = mx > off + .4;
      if (isOff && r.chance(.93)) continue;
      const vx = m.vx * this.dir(t), vy = m.vy * this.dir(t);
      for (let kind = 0; kind < 3; kind++) { // 0 to feet, 1 through ball, 2 lofted
        const d0 = hyp(mx - x, my - y); let tx = mx, ty = my;
        if (kind === 1) { if (m.run <= 0 || mx < x - 5) continue; const lead = 9 + 5 * m.a.pac; tx = mx + lead; ty = my + (MID - my) * .15; if (tx > PL - 3) tx = PL - 3; }
        else { const tt = kind === 2 ? .8 + d0 / 22 : d0 / 13; tx += vx * tt * .8; ty += vy * tt * .8; }
        tx = clamp(tx, 2, PL - 2); ty = clamp(ty, 1.5, PW - 1.5);
        const d = hyp(tx - x, ty - y); if (d < 4 || d > (kind === 2 ? 58 : 38) || (kind === 2 && d < 17)) continue;
        let p = 1; const v0 = 6.5 + .5 * d, ux = (tx - x) / d, uy = (ty - y) / d;
        for (const e of opp) {
          const ex = this.rx(t, e.x), ey = this.ry(t, e.y);
          if (kind === 2) { const T = .7 + d / 21, ed = hyp(ex - tx, ey - ty), reach = 6.2 * Math.max(0, T - .5) * .6 + 1.4; p *= 1 - .55 * sig((reach - ed) * .8); continue; }
          const s = (ex - x) * ux + (ey - y) * uy; if (s < .6) continue;
          const sc = Math.min(s, d), h = hyp(ex - (x + ux * sc), ey - (y + uy * sc));
          const tb = -Math.log(Math.max(.05, 1 - .5 * sc / v0)) / .5;
          const cover = Math.max(0, tb - .28) * (kind === 1 && e.slot !== 0 ? 6.2 : 5.4) + .7;
          p *= 1 - .8 * sig((cover - h) * 1.5);
        }
        p *= clamp(1.06 - d * (.013 - .008 * o.a.pas) - press * (.3 - .22 * o.a.pas), .2, 1);
        let val = this.worth(tx, ty);
        const box = tx > 90 && Math.abs(ty - MID) < 13, wide = x > 74 && Math.abs(y - MID) > 13;
        if (kind === 2 && box) { val = .1 + .05 * m.a.str; if (m.p.type === 'Target Man') val += .055; if (wide) val += .02 + (tac.width - 3) * .008; }
        if (kind === 2) p *= .55 + .3 * o.a.pas + (m.p.type === 'Target Man' ? .15 : 0);
        const e = this.nearest(m, 1 - t as T); const open = e ? clamp(hyp(e.x - m.x, e.y - m.y) / 8, 0, 1) : 1;
        let v = p * (val + .022 * open + .01) - (1 - p) * (.028 + this.worth(PL - tx, ty) * .7) * risk;
        const longish = (d - 17) / 20; v += clamp(longish, -1, 1) * (tac.passing - 3) * .0015 + (tx - x) / 60 * ((tac.mentality - 3) * .004 + (tac.tempo - 3) * .003);
        if (m.p.type.includes('Playmaker') || m.p.type === 'Number Ten') v += .006;
        if (m === this.assist) v -= .008;
        if (m.slot === 0) v -= .018;
        if (kind === 1 && (o.p.type.includes('Playmaker') || o.p.type === 'Number Ten')) v += .006;
        const T0 = tx, T1 = ty; consider(v, () => this.pass(o, m, T0, T1, kind, press, isOff));
      }
    }
    // carry
    if (o.slot !== 0) for (const a of [-1.3, -.7, -.3, 0, .3, .7, 1.3, 2.4, -2.4]) {
      const cx = Math.cos(a), cy = Math.sin(a), nx = x + cx * 6, ny = y + cy * 6;
      if (ny < 1.5 || ny > 66.5 || nx > 103 || nx < 2) continue;
      let p = 1; for (const e of opp) { const ex = this.rx(t, e.x), ey = this.ry(t, e.y), d = hyp(ex - (x + cx * 3.5), ey - (y + cy * 3.5)); if (d < 5) p *= 1 - (1 - d / 5) * clamp(.85 - (o.a.dri - .5) * .9 - (o.a.pac - .5) * .3, .3, .95); }
      const wingy = (o.p.type === 'Speed Winger' || o.p.type === 'Wing-Back') && x > 50 ? .006 : 0;
      const v = p * (this.worth(nx, ny) + .021) - (1 - p) * .055 * risk + wingy - (tac.tempo - 3) * .001;
      const dir = this.dir(t); consider(v, () => { this.dx = cx * dir; this.dy = cy * dir; });
    }
    // clear
    if (x < 26 && press > .35) consider(-.012 - (tac.passing - 3) * -.003, () => this.clear(o));
    this.decideIn = .48 - tac.tempo * .05 + r.range(0, .12);
    act();
    if (o.slot === 0 && this.owner === o) this.clear(o);
  }

  private kick(m: MP, vx: number, vy: number, vz: number) {
    const b = this.ball, pw = Math.min(1, hyp(vx, vy) / 26); this.act(m, this.actAs ?? (this.hands === m && pw < .6 ? 'roll' : b.z > 1.2 && this.hands !== m ? 'head' : 'kick'), { pw, z: b.z, dir: Math.atan2(vx, vy) }); this.hands = null;
    this.owner = null; this.lastTouch = m; this.kicker = m; m.cool = .45; b.vx = vx; b.vy = vy; b.vz = vz; if (vz > 0) b.z = Math.max(b.z, .1); this.hold = 0; this.tries.clear(); this.thinkIn = 0;
  }
  private pass(o: MP, m: MP, rx: number, ry: number, kind: number, press: number, off: boolean) {
    const t = o.team, tx = this.rx(t, rx), ty = this.ry(t, ry), b = this.ball;
    const d = hyp(tx - b.x, ty - b.y), err = (.018 + .1 * (1 - o.a.pas)) * (1 + press * .8) * (kind === 2 ? 1.1 + Math.max(0, this.teams[t].tactic.passing - 3) * .4 : 1);
    const a = Math.atan2(ty - b.y, tx - b.x) + this.r.gauss(err), w = 1 + this.r.gauss(.05 + .06 * (1 - o.a.pas));
    this.stats[t].pass++; 
    if (kind === 2) { const T = .7 + d / 21, v = .15 * d * w / (1 - Math.exp(-.15 * T)); this.kick(o, Math.cos(a) * v, Math.sin(a) * v, 4.9 * T); }
    else { const v = ((kind === 1 ? 4.5 : 6.5) + .5 * d) * w; this.kick(o, Math.cos(a) * v, Math.sin(a) * v, 0); }
    this.passer = o; this.passLive = true; this.target = m; this.offside = off ? m : null;
  }
  private clear(o: MP) {
    const d = this.dir(o.team), v = 21, behind = o.slot !== 0 && this.rx(o.team, o.x) < 14 && this.r.chance(.4), a = behind ? Math.PI + this.r.range(-.3, .3) : Math.abs(o.y - MID) > 9 ? Math.sign(o.y - MID) * this.r.range(.15, 1) : this.r.range(-.7, .7);
    if (o.slot) o.clears++; this.stats[o.team].pass++; this.passer = o; this.passLive = true; this.target = null; this.offside = null;
    this.kick(o, Math.cos(a) * v * d, Math.sin(a) * v, 9);
  }
  private shoot(o: MP, xg: number, press: number, header: boolean, wall: MP[] = []) {
    const t = o.team, b = this.ball, gx = this.dir(t) > 0 ? PL : 0, d = hyp(gx - b.x, MID - b.y), k = this.opp(t).find(m => m.slot === 0);
    const side = k ? (k.y > MID + .3 ? -1 : k.y < MID - .3 ? 1 : this.r.chance(.5) ? 1 : -1) : 1;
    const skill = header ? o.a.str * .5 + o.a.sho * .3 : o.a.sho;
    const err = (press < 0 ? 1 : this.fin.aim) * d * (.108 + .3 * (1 - skill)) * (1 + press * .4) + .45;
    const ty = MID + side * this.r.range(1.2, 3.1) + this.r.gauss(err), tz = Math.abs(this.r.range(.2, 1.7) + this.r.gauss(d * .055 + .1));
    const v = header ? 15 : 21 + 9 * o.a.sho + this.r.gauss(1.5), L = hyp(gx - b.x, ty - b.y), T = L / v * (wall.length ? 1.22 : 1); // a free kick is lifted over the wall
    const on = Math.abs(ty - MID) < GOAL && tz < 2.44;
    this.stats[t].shots++; this.stats[t].xg += press < 0 ? xg : Math.min(.8, xg * 1.8) * this.k; o.rating += .03 * this.k;
    this.kick(o, (gx - b.x) / T, (ty - b.y) / T, (tz - b.z) / T + 4.9 * T);
    this.passLive = false; this.target = null; if (press >= 0 || xg > .5) this.cue('shot', t, o, k, d);
    this.shot = { by: o, xg, t: 0, assist: this.assist && this.assist.team === t && this.assist !== o ? this.assist : null, header, resolved: false, on, pen: press < 0, ky: 0, h: 0, eta: 0, shift: 0 };
    if (this.shot.assist) this.shot.assist.chances++;
    if (k) this.readShot(this.shot, k);
    if (wall.length) { const at = Math.round(9.3 / L * T / DT); this.held = { by: wall, until: this.clock + at + 5 }; for (const m of wall) this.act(m, 'jump', { at: this.clock + at, z: 0 }); }
  }

  private readShot(s: Shot, k: MP) {
    const b = this.ball, T = Math.max(.05, Math.abs(k.x - b.x) / Math.max(5, Math.abs(b.vx))), y = b.y + b.vy * T, z = b.z + b.vz * T - 4.9 * T * T, h = y - k.y;
    k.vx = k.vy = 0; s.ky = k.y; s.h = h; s.eta = T;
    if (Math.abs(b.y + b.vy * (T + .1) - MID) > GOAL + 1.3 || z > 3.2) return; // clearly missing, so leave it
    const dive = Math.abs(h) > .75; s.shift = dive ? Math.sign(h) * clamp(Math.abs(h) - 1.9, 0, 1.3) : clamp(h, -.6, .6);
    this.act(k, dive ? 'dive' : 'catch', { at: this.clock + Math.round(T / DT), side: Math.sign(h) || 1, z: Math.max(0, z), pw: clamp(Math.abs(h) / 2.1, .4, 1), down: .75 });
  }
  private freeBall(dt: number) {
    const b = this.ball, ox = b.x, oy = b.y;
    const k = b.z > .05 ? .15 : .5, f = Math.exp(-(this.shot ? .02 : k) * dt);
    b.vx *= f; b.vy *= f; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.z > 0 || b.vz > 0) { b.vz -= 9.8 * dt; b.z += b.vz * dt; if (b.z <= 0) { b.z = 0; b.vz = b.vz < -2 ? -b.vz * .45 : 0; } }
    if (this.shot && this.flight(this.shot, dt, ox)) return;
    if (this.out(ox, oy)) return;
    const speed = hyp(b.vx, b.vy);
    // contests
    let near: MP[] = [];
    for (const list of this.on) for (const m of list) {
      if (m.stun > 0 || Math.abs(m.x - b.x) > 4 || Math.abs(m.y - b.y) > 4 || (m === this.kicker && m.cool > 0)) continue;
      const vx = b.x - ox, vy = b.y - oy, L = vx * vx + vy * vy || 1e-6, s = clamp(((m.x - ox) * vx + (m.y - oy) * vy) / L, 0, 1);
      const d = hyp(ox + vx * s - m.x, oy + vy * s - m.y);
      if (d < (m.slot === 0 && this.rx(m.team, m.x) < 16 ? 1.7 : b.z > 1.2 ? 1.5 : 1.05) && (this.tries.get(m) ?? -9) < this.time - .4) near.push(m);
    }
    if (!this.shot && Math.abs(b.vx) > 1) { // only shots can score, so a stray ball heading for the goalmouth goes past the post
      const gx = b.vx > 0 ? PL : 0, T = (gx - b.x) / b.vx, y = b.y + b.vy * T - MID; if (T > .05 && T < 1.5 && Math.abs(y) < GOAL + .3) b.vy = (MID + (y < 0 ? -1 : 1) * (GOAL + .8) - b.y) / T;
    }
    if ((this.offWay -= dt) > 0 && Math.abs(b.y - MID) > MID - 11) return;
    if (!near.length || b.z > 2.7) return;
    if (this.shot) { // blocks
      const m = near.find(q => q.team !== this.shot!.by.team && q.slot !== 0); if (!m || b.z > 1.9) return;
      this.tries.set(m, this.time);
      if (this.r.chance(.42 + this.deep(m.team) * .28)) { m.blocks++; m.rating += .1 * this.k; this.lastTouch = m; this.kicker = m; m.cool = .3; this.act(m, 'poke', { pw: .7 }); this.cue('block', m.team, m, this.shot.by); { const k = this.on[m.team].find(q => q.slot === 0), a = k?.acts[k.acts.length - 1]; if (k && a && a.at > this.clock) { if ((a.at - this.clock) * DT > .3) k.acts.pop(); else k.stun = 1.4; } } this.shot = null; this.assist = null; b.vx *= this.r.chance(.6) ? .5 : this.r.range(-.3, .1); b.vy = (this.r.chance(.5) ? 1 : -1) * this.r.range(5, 14); b.vz = this.r.range(0, 4); this.thinkIn = 0; }
      return;
    }
    const gk = near.find(m => m.slot === 0 && this.rx(m.team, m.x) < 16 && Math.abs(m.y - MID) < 19);
    if (gk) { this.tries.set(gk, this.time); if (this.r.chance(b.z > 1.2 ? .55 + gk.a.gk * .4 : .97)) { this.take(gk); return; } near = near.filter(m => m !== gk); }
    if (b.z > 1.25) { // aerial duel
      if (!near.length) return;
      let w = near[0], bs = -9; for (const m of near) { const s = m.a.str * .65 + m.a.pos * .35 + this.r.gauss(.16) + (m.p.type === 'Target Man' || m.p.type === 'Stopper' ? .09 : 0); if (s > bs) { bs = s; w = m; } this.tries.set(m, this.time); }
      const x = this.rx(w.team, b.x), y = this.ry(w.team, b.y);
      if (this.offside === w) { this.take(w); return; }
      if (this.passLive && this.passer) { if (this.passer.team === w.team) { this.stats[w.team].ok++; this.assist = this.passer; } else this.assist = null; this.passLive = false; }
      this.poss = w.team; w.rating += .02 * this.k;
      if (x > 88 && Math.abs(y - MID) < 12) { this.shoot(w, this.xgAt(x, y) * (.35 + .35 * w.a.str), .5, true); return; }
      if (x < 14 && this.r.chance(.6)) { w.clears++; this.kick(w, -11 * this.dir(w.team), (b.y > MID ? 9 : -9), 3); return; }
      if (x < 30) { w.clears++; const wide = Math.abs(b.y - MID) > 14, a = Math.atan2(wide ? Math.sign(b.y - MID) * this.r.range(4, 22) : this.r.range(-12, 12), 16 * this.dir(w.team)); this.kick(w, Math.cos(a) * 12, Math.sin(a) * 12, 5); return; }
      if (this.r.chance(.45 + w.a.dri * .2)) { this.take(w); return; }
      const mates = this.on[w.team].filter(m => m !== w).sort((p, q) => hyp(p.x - b.x, p.y - b.y) - hyp(q.x - b.x, q.y - b.y)), m = mates[this.r.int(0, 1)];
      if (m) { const d = hyp(m.x - b.x, m.y - b.y) || 1, v = 5 + d * .4; this.kick(w, (m.x - b.x) / d * v, (m.y - b.y) / d * v, 1); this.target = m; }
      return;
    }
    near.sort((p, q) => hyp(p.x - b.x, p.y - b.y) - hyp(q.x - b.x, q.y - b.y));
    for (const m of near) {
      this.tries.set(m, this.time);
      const mine = m.team === this.lastTouch?.team;
      const c = mine ? 1.04 - Math.max(0, speed - 9) * (.028 - .02 * m.a.dri) : clamp(.86 + (m.a.pos - .6) * .5 - Math.max(0, speed - 7) * .028, .15, .97);
      const wing = Math.abs(b.y - MID) > MID - 10 && this.rx(m.team, b.x) < 80;
      if (wing && !mine && speed > 6 && this.r.chance(.45)) { this.act(m, 'poke'); this.loose(m, b.vx * .3, Math.sign(b.y - MID) * this.r.range(8, 12)); this.offWay = 1; return; } // cut out, but only into touch
      if (wing && mine && speed > 7 && this.r.chance(.1 * (1.7 - m.a.dri))) { this.tries.set(m, this.time + .6); this.lastTouch = m; b.vx *= .6; b.vy = Math.sign(b.y - MID) * this.r.range(5, 9); this.offWay = 1; return; } // a heavy touch
      if (this.r.chance(c)) { this.take(m); return; }
      if (!mine && this.rx(m.team, b.x) < 15 && this.r.chance(.6)) { m.clears++; b.vx = -9 * this.dir(m.team); b.vy = b.vy * .4 + this.r.gauss(3); this.lastTouch = m; this.kicker = m; m.cool = .5; this.thinkIn = 0; return; }
      if (!mine && Math.abs(b.y - MID) > MID - 12 && this.r.chance(.75)) { this.act(m, 'poke'); this.loose(m, this.r.range(-4, 4), Math.sign(b.y - MID) * this.r.range(8, 12)); this.offWay = 1; return; }
      if (!mine && this.r.chance(.4)) { b.vx = b.vx * .3 + this.r.gauss(2); b.vy = b.vy * .3 + this.r.gauss(2); this.lastTouch = m; this.thinkIn = 0; return; }
    }
  }

  /** Resolves a shot in flight. Returns true if play has moved on. */
  private flight(s: Shot, dt: number, ox: number) {
    const b = this.ball, dt0 = 1 - s.by.team as T, k = this.on[dt0].find(m => m.slot === 0), gx = this.dir(s.by.team) > 0 ? PL : 0, d = this.dir(s.by.team);
    s.t += dt; if (k && !s.resolved) k.y = s.ky + s.shift * clamp(s.t / s.eta, 0, 1);
    if (!s.resolved && k) {
      const kx = k.x * d, crossed = ox * d <= kx && b.x * d >= kx || (gx - b.x) * d <= .4;
      if (crossed) {
        s.resolved = true;
        if (s.on) {
          this.stats[s.by.team].on++;
          const h = Math.abs(b.y - s.ky), sp = hyp(b.vx, b.vy), reach = 1 + clamp(s.t - .16, 0, .8) * (2.4 + 3 * k.a.gk);
          const p = clamp(1.09 + (s.pen ? 0 : this.fin.save) - h / reach * .62 + (k.a.gk - .68) * 1.1 - (sp - 24) * .012 - (b.z > 1.8 ? .1 : 0), .04, .96);
          k.dive = .7;
          if (this.r.chance(p)) {
            k.saves++; k.rating += (.16 + s.xg * .6) * this.k; s.by.rating += .03 * this.k;
            if (s.xg > .16 || this.r.chance(.3)) this.say(s.by.team, 'chance', this.r.pick([`${last(k)} saves from ${last(s.by)}.`, `${last(s.by)} shoots, and ${last(k)} gets down to it.`, `Good stop by ${last(k)} to deny ${last(s.by)}.`]), s.by.p.id);
            this.cue('save', dt0, k, s.by, s.xg); this.shot = null; this.assist = null; k.cool = 0;
            if (this.r.chance(.38 + (k.a.gk - .6) * .5)) this.take(k);
            else { this.lastTouch = k; this.kicker = k; k.cool = .6; k.stun = Math.abs(s.h) > .75 ? 1.45 : .5; const wide = this.r.chance(.8), up = b.y > MID ? 1 : -1; b.vz = 2; this.thinkIn = 0;
              if (wide) { const need = GOAL + .7 - Math.abs(b.y - MID), T = Math.max(.22, Math.abs(gx - b.x) / 7, need / 13); b.vx = (gx - b.x) / T; b.vy = up * need / T; this.offWay = 0; } // pushed round the post
              else { b.vx = -d * this.r.range(3, 8); b.vy = up * this.r.range(6, 12); } }
            return true;
          }
        }
      }
    }
    if ((b.x - gx) * d >= 0) {
      if (k && s.shift) k.stun = 1.4;
      if (Math.abs(b.y - MID) < GOAL && b.z < 2.44) { const a = k?.acts[k.acts.length - 1]; if (a?.k === 'dive') { a.down = 1.6; k!.stun = 2.3; } this.goal(s); return true; }
      this.cue('wide', s.by.team, s.by, undefined, s.xg);
      if (s.xg > .13 || this.r.chance(.25)) this.say(s.by.team, 'chance', this.r.pick([`${last(s.by)} puts it wide.`, `${last(s.by)} misses the target.`, `Off target from ${last(s.by)}.`]), s.by.p.id);
      if (s.xg > .25) s.by.rating -= .15 * this.k;
    }
    if (s.t > 3) this.shot = null;
    return false;
  }
  private goal(s: Shot) {
    const t = s.by.team; this.lost += .5; this.scorer = s.by; this.score[t]++; this.lastGoal = t; s.by.goals++; s.by.rating += .95; this.shot = null; this.goalFlash = 2.5;
    let how = s.header ? 'heads in' : s.xg > .3 ? 'taps in' : s.xg < .05 ? 'scores from long range' : this.r.pick(['finishes', 'scores', 'beats the keeper']);
    if (s.assist) { s.assist.assists++; s.assist.rating += .6; how += `, set up by ${last(s.assist)}`; }
    this.cue('goal', t, s.by, s.assist ?? undefined, s.xg); this.say(t, 'goal', `GOAL! ${last(s.by)} ${how}. ${this.score[0]}–${this.score[1]}`, s.by.p.id);
    for (const m of this.opp(t)) if (m.pos === 'GK' || m.pos === 'CB' || m.pos === 'FB') m.rating -= .16;
    for (const m of this.on[t]) m.rating += .06;
    this.assist = null; this.setRestart('kickoff', 1 - t as T, PL / 2, MID, 3.4);
  }
  private out(ox: number, oy: number) {
    const b = this.ball; if (b.x >= 0 && b.x <= PL && b.y >= 0 && b.y <= PW) return false;
    const lt = this.lastTouch?.team ?? 0, to = 1 - lt as T; this.shot = null; this.assist = null; this.passLive = false;
    if (b.y < 0 || b.y > PW) { if (b.x >= 0 && b.x <= PL) { this.setRestart('throw', to, clamp(ox, 1, PL - 1), oy < MID ? 0 : PW, .9); return true; } }
    const left = b.x < PL / 2, defending = (this.dir(0) > 0) === left ? 0 : 1;
    if (lt === defending) { this.stats[to].corners++; this.cue('corner', to); this.setRestart('corner', to, left ? .3 : PL - .3, b.y < MID ? .3 : PW - .3, 2.2); }
    else { this.cue('goalkick', to); this.setRestart('goalkick', to, left ? 5.5 : PL - 5.5, MID + (b.y < MID ? -5 : 5), 1.6); }
    return true;
  }
  private foul(m: MP, o: MP, box: boolean, slide = false) {
    this.stats[m.team].fouls++; m.rating -= .06 * this.k; m.stun = slide ? 1.1 : .5; o.stun = 1.7; this.act(o, 'fall', { dir: Math.atan2(o.fx, o.fy) }); this.owner = null; this.assist = null; this.passLive = false;
    const rx = this.rx(o.team, o.x);
    if (this.r.chance(.004 * this.k)) { this.card(m, true); } else if (this.r.chance((m.yellow ? .06 : .16) * this.k)) this.card(m, false);
    if (this.r.chance(.022 * this.k)) this.injure(o); else if (!o.knock && this.r.chance(.05 * this.k)) { o.knock = true; this.refresh(o); this.cue('knock', o.team, o); this.say(o.team, 'info', `${last(o)} has taken a knock but can carry on.`, o.p.id); }
    this.cue(box ? 'pen' : 'free', o.team, o, m);
    if (box) { this.say(o.team, 'info', `Penalty to ${this.teams[o.team].name}! ${last(m)} brought down ${last(o)}.`); this.setRestart('pen', o.team, this.rx(o.team, PL - 11), MID, 2.6); }
    else this.setRestart('free', o.team, this.ball.x, this.ball.y, rx > 72 ? 2.2 : 1.1);
  }
  private card(m: MP, red: boolean) {
    this.lost += .4;
    this.cue(red ? 'red' : m.yellow ? 'second' : 'yellow', m.team, m);
    if (!red) { m.yellow++; m.rating -= .2; this.stats[m.team].yellow++; this.say(m.team, 'card', `Yellow card for ${last(m)}${m.yellow > 1 ? ', and that is a second. Sent off!' : '.'}`, m.p.id); this.booking = { who: m, red: m.yellow > 1, second: m.yellow > 1, at: this.clock }; if (m.yellow < 2) return; }
    else this.say(m.team, 'card', `Red card! ${last(m)} is sent off.`, m.p.id);
    if (red) this.booking = { who: m, red: true, second: false, at: this.clock };
    m.red = true; m.rating -= 1.2; this.stats[m.team].red++; // leaves once the referee has shown the card
  }
  private injure(m: MP) {
    if (this.leaving(m)) { m.hurt = true; return; }
    m.hurt = true; this.lost += .8; this.cue('hurt', m.team, m); this.say(m.team, 'injury', `${last(m)} is injured and can't continue.`, m.p.id);
    const pick = this.bestSub(m.team, m);
    if (!pick || !this.sub(m.team, m.p.id, pick.id)) this.remove(m);
  }

  // --- set pieces
  scorer: MP | null = null;
  private setRestart(type: RType, team: T, x: number, y: number, t: number) {
    this.owner = null; this.shot = null; this.passLive = false; this.offside = null; this.target = null; this.hold = 0;
    const b = this.ball, goal = type === 'kickoff' && this.goalFlash > 0, rolls = goal || type === 'throw' || type === 'corner' || type === 'goalkick'; this.hands = null; this.spare = null;
    if (!rolls) { b.vx = b.vy = b.vz = b.z = 0; if (type !== 'pen') { b.x = clamp(x, 0, PL); b.y = clamp(y, 0, PW); } } // otherwise the ball carries on into the net or off the pitch
    const up = this.on[team].filter(m => m.stun < 1 && !this.leaving(m)), L = up.length ? up : this.on[team], best = (f: (m: MP) => number) => [...L].filter(m => m.slot !== 0).sort((p, q) => f(q) - f(p))[0] ?? L[0];
    const taker = type === 'goalkick' ? this.on[team].find(m => m.slot === 0) ?? L[0] : type === 'pen' ? best(m => m.a.sho) : type === 'corner' ? best(m => m.a.pas - (m.pos === 'CB' || m.pos === 'ST' ? .3 : 0))
      : type === 'free' && this.rx(team, x) > 72 ? best(m => m.a.pas + m.a.sho) : type === 'kickoff' ? best(m => this.teams[team].tactic.slots[m.slot].x) : best(m => -hyp(m.x - x, m.y - y));
    const quick = type === 'free' && this.rx(team, x) <= 72 && this.r.chance(.1 + this.teams[team].tactic.tempo * .06);
    this.restart = { type, team, x, y, t, taker, quick, since: 0, ball: rolls || type === 'pen' ? 'loose' : 'ready', goal, run: false, who: null, wait: 0, path: [], subbed: false, wall: type === 'free' && !quick ? this.pickWall(1 - team as T, x, y) : [] }; this.poss = team; this.place();
  }
  /** Two to five defenders for a free kick within range of their goal, fewer from far out or a tight angle. The centre-backs stay with the attackers. */
  private pickWall(t: T, x: number, y: number) {
    const gx = this.dir(t) > 0 ? 0 : PL, d = hyp(x - gx, y - MID), wide = Math.abs(y - MID) / d; if (d > 33 || d < 10) return [];
    const n = Math.max(2, (d < 23 ? 5 : d < 28 ? 4 : 3) - (wide > .85 ? 2 : wide > .65 ? 1 : 0));
    return this.on[t].filter(m => m.slot && m.pos !== 'CB' && m.stun < 1.2 && !this.leaving(m) && m !== this.booking?.who).sort((p, q) => hyp(p.x - x, p.y - y) - hyp(q.x - x, q.y - y)).slice(0, n);
  }
  /** Shoulder to shoulder, 9.15 m from the ball, covering the near side of the goal. */
  private wallSpot(s: Restart, i: number): [number, number] {
    const gx = this.dir(s.team) > 0 ? PL : 0, side = Math.sign(s.y - MID) || 1, dx = gx - s.x, dy = MID + side * 1.6 - s.y, d = hyp(dx, dy), k = (i - (s.wall.length - 1) / 2) * .66;
    return [s.x + dx / d * 9.3 - dy / d * k, s.y + dy / d * 9.3 + dx / d * k];
  }
  private held: { by: MP[]; until: number } = { by: [], until: 0 };
  private place() {
    if (this.restart) this.restart.wall = this.restart.wall.filter(m => !m.off);
    const s = this.restart;
    for (const t of [0, 1] as T[]) {
      const dir = this.dir(t);
      for (const m of this.on[t]) {
        let x: number, y: number; const q = this.teams[t].tactic.slots[m.slot];
        if (!s || s.type === 'kickoff') { x = m.slot === 0 ? 4 : 14 + (q.x - .2) * 58; x = Math.min(x, 50); y = MID + (q.y - .5) * 62; if (s && s.team !== t && hyp(x - 52.5, y - MID) < 9.5) x = 42; }
        else {
          const att = s.team === t; [x, y] = this.home(t, m, att);
          const bx = this.rx(t, s.x);
          if (s.type === 'corner' || (s.type === 'free' && (att ? bx > 72 : bx < 33))) {
            const tall = m.pos === 'CB' || m.pos === 'ST' || m.pos === 'AM' || m.pos === 'DM';
            if (att) { if (tall && m !== s.taker) { x = PL - 6 - (m.phase * 1.7) % 7; y = MID + (m.phase - 3.1) * 2.6; } else if (m.slot) x = Math.min(x, m.pos === 'FB' ? 58 : 84); }
            else if (m.slot) { if (m.pos !== 'ST') { x = 4.5 + (m.phase * 1.7) % 7; y = MID + (m.phase - 3.1) * 2.5; } else x = 38; }
          }
          if (s.type === 'pen' && m.slot && m !== s.taker) { x = att ? Math.min(x, 86) : Math.max(x, 19); }
          if (s.type === 'pen' && !att && m.slot === 0) { x = .4; y = MID; }
          if (s.type === 'goalkick') x = clamp(x, att ? 14 : 22, 74);
          if (att) x = Math.min(x, Math.max(PL - this.lineX[1 - t] - .5, bx, 53));
        }
        m.tx = dir > 0 ? x : PL - x; m.ty = dir > 0 ? y : PW - y; m.urg = s?.type === 'kickoff' ? .9 : .8;
        if (s?.goal && s.since < 2.8) { // celebrate, or trudge back
          const c = this.scorer, party = t !== s.team && m.slot && c && !c.off;
          if (party && (m === c || hyp(m.x - c.x, m.y - c.y) < 26)) { const cx = this.dir(t) > 0 ? PL - 6 : 6, cy = c.y < MID ? 4 : PW - 4; m.tx = m === c ? cx : c.x - this.dir(t) * 1.5 + Math.cos(m.phase) * 2; m.ty = m === c ? cy : c.y + Math.sin(m.phase) * 2; m.urg = .85; } else m.urg = .25;
        }
        if (m === this.booking?.who) { m.tx = m.x; m.ty = m.y; m.urg = .2; continue; }
        { const c = this.changes.find(q => q.on && q.out === m); if (c) { m.tx = c.x; m.ty = PW + .4; m.urg = .72; continue; } }
        const w = s ? s.wall.indexOf(m) : -1; if (s && w >= 0) { [m.tx, m.ty] = this.wallSpot(s, w); m.urg = .95; continue; }
        if (s?.wall.length && s.team !== t && !m.slot) { m.ty = MID - Math.sign(s.y - MID) * .9; }
        if (s && m === s.who) { m.tx = this.ball.x; m.ty = this.ball.y; m.urg = .8; }
        else if (s && m === s.taker) { const [ux, uy] = s.run ? [0, 0] : this.behind(s); m.tx = s.x + ux; m.ty = s.type === 'throw' ? (s.y < MID ? -.5 : PW + .5) : s.y + uy; m.urg = s.run ? .85 : 1; }
        else if (s && s.team !== t) { const d = hyp(m.tx - s.x, m.ty - s.y); if (d < 8 && m.slot) { m.tx = s.x + (m.tx - s.x) / (d + .1) * 8.5 - (d < .5 ? dir * 8 : 0); m.ty = s.y + (m.ty - s.y) / (d + .1) * 8.5; } }
      }
    }
  }
  /** Where the taker waits before running up, relative to the ball. */
  private behind(s: Restart): [number, number] {
    const far = { pen: 3.4, corner: 2.4, goalkick: 3, free: this.rx(s.team, s.x) > 72 ? 3.2 : 1.6, kickoff: 0, throw: 0 }[s.type]; if (!far) return [0, 0];
    const dx = this.rx(s.team, 0) ? s.x - 8 : s.x - (PL - 8), dy = s.y - MID, d = s.type === 'goalkick' ? 0 : hyp(dx, dy);
    return d ? [dx / d * far, dy / d * far] : [-this.dir(s.team) * far, 0];
  }
  /** The ball between leaving play and being ready again: into the net or off the boards, then carried or thrown back. */
  private deadBall(s: Restart, dt: number) {
    const b = this.ball; s.since += dt;
    if (s.ball === 'loose') {
      this.rollDead(b, dt, s.goal);
      const late = s.since > 11, over = Math.max(-b.x, b.x - PL, -b.y, b.y - PW), gone = hyp(b.x - s.x, b.y - s.y), own = over < 3.2 && gone < (s.type === 'goalkick' ? 16 : 9) && !(over > .4 && Math.abs(b.x - PL / 2) > PL / 2 && Math.abs(b.y - MID) < GOAL + 1);
      if (s.goal || s.type === 'pen' || (own && !late) || s.who) { // someone picks it up. A ball that stops close by is used again, so there is never a second one
        if (!s.who && s.since > (s.goal ? 2.8 : .9) && (s.goal || s.type === 'pen' || hyp(b.vx, b.vy) < 3)) { s.who = s.goal ? this.on[s.team].find(m => m.slot === 0) ?? s.taker : s.taker; this.place(); }
        if (s.who?.off) s.who = null;
        if (s.who && s.who.stun <= 0 && hyp(s.who.x - b.x, s.who.y - b.y) < 1.3) { this.act(s.who, 'pick', { at: this.clock + 5 }); s.ball = 'carry'; s.wait = s.goal ? 1.3 : .6; s.who.stun = .55; this.hands = s.who; }
        else if (late) this.toss(s);
      } else if (s.since > (s.type === 'throw' ? .9 : 1.5) && (s.type !== 'throw' || hyp(s.taker.x - s.x, s.taker.y - s.y) < 5 || late)) this.toss(s);
    } else if (s.ball === 'carry') {
      const w = s.who ?? s.taker; s.wait -= dt; b.x = w.x; b.y = w.y; b.z = 0; b.vx = b.vy = b.vz = 0;
      if (s.goal) { if (s.wait <= 0) { const d = hyp(w.x - s.x, w.y - s.y); this.act(w, 'kick', { pw: .8, dir: Math.atan2(s.x - w.x, s.y - w.y) }); this.hands = null; s.who = null; s.ball = 'air'; s.path = [w.x + this.dir(w.team) * .8, w.y, .6, 0, clamp(d / 21, 1, 2.6), 0]; this.place(); } }
      else { s.who = null; if (s.wait <= 0) { w.tx = s.x; w.ty = s.y; if (hyp(w.x - s.x, w.y - s.y) < 1.1) { if (s.type === 'throw') { b.z = 1.6; s.ball = 'ready'; return; } this.hands = null; this.act(w, 'pick', { at: this.clock + 1 }); b.x = s.x; b.y = s.y; s.ball = 'ready'; s.t = Math.max(s.t, .5); } } }
    } else if (s.ball === 'air') {
      const [x, y, z, u0, dur, z1] = s.path, u = Math.min(1, u0 + dt / dur), hold = s.type === 'throw', ex = s.x, ey = hold ? s.taker.y : s.y; s.path[3] = u;
      b.x = x + (ex - x) * u; b.y = y + (ey - y) * u; b.z = z + (z1 - z) * u + 4.9 * dur * dur * u * (1 - u);
      if (u >= 1) { s.ball = 'ready'; b.z = hold ? z1 : 0; if (hold) this.hands = s.taker; }
    } else if (s.type === 'throw') { b.x = s.taker.x; b.y = s.taker.y; }
  }
  private toss(s: Restart) {
    let i = 0, bd = 1e9; KIDS.forEach(([x, y], k) => { const d = hyp(x - s.x, y - s.y); if (d < bd) { bd = d; i = k; } });
    const b = this.ball, [x, y] = KIDS[i]; this.spare = { x: b.x, y: b.y, z: b.z }; this.kid = { i, at: this.clock };
    b.x = b.px = x; b.y = b.py = y; b.z = b.pz = 1.2; b.vx = b.vy = b.vz = 0; s.who = null; s.ball = 'air'; s.path = [x, y, 1.2, 0, clamp(bd / 13, .6, 1.8), s.type === 'throw' ? 1.6 : 0];
  }
  private rollDead(b: Match['ball'], dt: number, inNet: boolean) {
    const f = Math.exp(-(b.z > .05 ? .15 : .9) * dt); b.vx *= f; b.vy *= f; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.z > 0 || b.vz > 0) { b.vz -= 9.8 * dt; b.z += b.vz * dt; if (b.z <= 0) { b.z = 0; b.vz = b.vz < -2 ? -b.vz * .45 : 0; } }
    const right = b.x > PL / 2, over = right ? b.x - PL : -b.x, sx = right ? 1 : -1;
    if (inNet) {
      const hit = (pw: number) => { if (!this.net || this.clock - this.net.at > 20) this.net = { at: this.clock, x: b.x, y: b.y, z: b.z, pw: Math.min(1, pw / 24) }; };
      if (over > 1.85) { hit(Math.abs(b.vx)); b.x = right ? PL + 1.85 : -1.85; b.vx *= -.07; b.vy *= .25; }
      if (Math.abs(b.y - MID) > GOAL - .15) { hit(Math.abs(b.vy)); b.y = MID + Math.sign(b.y - MID) * (GOAL - .15); b.vy *= -.1; }
      if (b.z > 2.25) { b.z = 2.25; b.vz = Math.min(0, b.vz); }
      if (over < .25) { b.x = right ? PL + .25 : -.25; b.vx = sx * .5; }
      return;
    }
    // a miss stays outside the net: off the side, the back or the roof
    if (over > 0 && over < 2 && Math.abs(b.y - MID) < GOAL && b.z < 2.44) {
      const before = right ? b.px - PL : -b.px;
      if (b.pz >= 2.4 && before > -.5) { b.z = 2.44; b.vz = Math.abs(b.vz) * .2; b.vx = sx * 2.5; b.vy *= .4; }
      else if (before >= 2) { b.x = right ? PL + 2 : -2; b.vx = sx * Math.abs(b.vx) * .2; }
      else { b.y = MID + (b.y > MID ? GOAL : -GOAL); b.vy = Math.sign(b.y - MID) * Math.abs(b.vy) * .15; b.vx *= .4; }
    }
    // roll clear of the pitch, and never back onto it
    if (over > 0 && over < 2.6 && (Math.abs(b.y - MID) > GOAL + .4 || over > 2)) b.vx = sx * Math.max(b.vx * sx, over < 2 ? 1.6 : 0);
    { const o = b.y > MID ? b.y - PW : -b.y, sy = b.y > MID ? 1 : -1; if (o > 0 && o < 2.6) b.vy = sy * Math.max(b.vy * sy, o < 2 ? 1.6 : 0); }
    // advertising boards, then the crowd
    const wall = Math.abs(b.y - MID) < 6.5 || (right ? b.px - PL : -b.px) > 4.6 ? 6.2 : 4.4, up = b.y > MID, outY = up ? b.y - PW : -b.y;
    const wasX = right ? b.px - PL : -b.px, wasY = up ? b.py - PW : -b.py;
    if (over > wall) { if (b.z < 1.1 && wasX <= wall + .05) { b.x = right ? PL + wall : -wall; b.vx *= -.3; } else if (over > wall + 2.5) b.vx = b.vy = 0; }
    if (outY > 4.2) { if (b.z < 1.1 && wasY <= 4.25) { b.y = up ? PW + 4.2 : -4.2; b.vy *= -.3; } else if (outY > 6.7) b.vx = b.vy = 0; }
  }
  /** Are the teams in position? Gives up waiting eventually so play can never stall. */
  private isSet(s: Restart) {
    const limit = { kickoff: 14, pen: 12, corner: 10, free: 8, goalkick: 7, throw: 3 }[s.type];
    if (s.t < -limit) return true;
    const rest = this.all().filter(m => m !== s.taker), near = (r: number) => rest.filter(m => hyp(m.x - m.tx, m.y - m.ty) < r).length / rest.length;
    if (s.type === 'kickoff') return near(3) === 1 && rest.every(m => this.rx(m.team, m.x) < PL / 2 + .5);
    if (s.type === 'pen') return near(4) > .9 && rest.every(m => !m.slot || this.rx(s.team, m.x) < PL - 16.5);
    if (s.type === 'throw') return near(6) >= .7;
    if (s.wall.some(m => hyp(m.x - m.tx, m.y - m.ty) > .5)) return false;
    return near(4) >= (s.type === 'corner' || this.rx(s.team, s.x) > 72 ? .9 : .8);
  }
  private doRestart(dt: number) {
    const s = this.restart!, b = this.ball; s.t -= dt; if (s.taker.off) s.taker = this.on[s.team][0]; this.deadBall(s, dt);
    if (this.ceremony(s, dt)) { s.t = Math.max(s.t, -.5); return; }
    const stuck = s.t < -18, m = s.taker;
    if (!stuck) {
      if (s.t > 0 || s.ball !== 'ready') return;
      if (!s.run) {
        if (hyp(m.x - m.tx, m.y - m.ty) > 1.2 && !s.quick || !s.quick && !this.isSet(s)) return;
        s.run = true; this.place();
      }
      if (hyp(m.x - s.x, m.y - s.y) > (s.type === 'kickoff' ? 1.5 : 1)) return;
    }
    b.x = s.x; b.y = s.y; b.z = 0; this.hands = null; this.spare = null; this.restart = null; this.assist = null; const t = s.team, r = this.r;
    const x = this.rx(t, s.x), y = this.ry(t, s.y), gd = hyp(PL - x, y - MID);
    this.lastTouch = m;
    if (s.type === 'pen') { this.shoot(m, .76, -.8, false); return; }
    if (s.type === 'free' && gd < 28 && r.chance(.55)) { this.shoot(m, .06, .1, false, s.wall); return; }
    if (s.type === 'corner' || (s.type === 'free' && x > 74)) {
      const c = this.on[t].filter(q => q !== m && this.rx(t, q.x) > 88).sort((p, q) => q.a.str - p.a.str), q = c[r.int(0, Math.min(2, c.length - 1))];
      if (q && r.chance(.85)) { this.pass(m, q, clamp(this.rx(t, q.x) + 1, 90, 99), this.ry(t, q.y), 2, 0, false); return; }
    }
    this.owner = m; this.passLive = false; this.decideIn = 0; this.dx = this.dir(t); this.dy = 0;
    // restarts must be passed, not carried
    const mates = this.on[t].filter(q => q !== m && q.slot !== 0).map(q => {
      const e = this.nearest(q, 1 - t as T)!, dd = hyp(q.x - m.x, q.y - m.y), max = s.type === 'throw' ? 24 : s.type === 'goalkick' ? 60 : 34;
      return { q, dd, v: Math.min(8, hyp(e.x - q.x, e.y - q.y)) - Math.abs(dd - (s.type === 'goalkick' && this.teams[t].tactic.passing > 3 ? 45 : 15)) * .22 + (this.rx(t, q.x) - x) * .06 - (dd > max ? 30 : 0) + r.gauss(1) };
    }).sort((p, q) => q.v - p.v)[0];
    if (mates && s.type === 'throw') { // two hands over the head
      const q = mates.q, T = .45 + mates.dd / 17, ex = q.x + q.vx * T * .6, ey = clamp(q.y + q.vy * T * .6, 1.5, PW - 1.5); this.stats[t].pass++; b.y = m.y;
      this.actAs = 'throwin'; this.kick(m, (ex - b.x) / T, (ey - b.y) / T, -1.8 / T + 4.9 * T); this.actAs = null; b.z = 2.1; b.y = m.y < MID ? .01 : PW - .01; this.passer = m; this.passLive = true; this.target = q;
    } else if (mates) this.pass(m, mates.q, this.rx(t, mates.q.x), this.ry(t, mates.q.y), mates.dd > 30 ? 2 : 0, 0, false);
  }

  // --- AI coach
  private bestSub(t: T, m: MP) { return [...this.bench[t]].filter(p => !this.changes.some(c => c.in === p) && (p.pos === 'GK') === (m.pos === 'GK')).sort((a, b) => this.fit(b, m.pos) - this.fit(a, m.pos))[0]; }
  /** What each computer manager has done so far: the plan they started with, when they last changed it, and how the chances have gone. */
  private boss = [0, 1].map(() => ({ first: null as { style: string; formation: string } | null, at: 0, changes: 0, seen: [] as { min: number; xg: number }[], key: '' }));
  /** How a manager sees the match: which style and shapes they want, and why. Null to leave things alone. */
  private wish(t: T): { style: string; shapes: string[]; why: string } | null {
    const min = this.minute, left = (this.extra ? 120 : 90) - min, lead = this.score[t] - this.score[1 - t], b = this.boss[t], men = this.on[t].length - this.on[1 - t].length;
    const then = b.seen.find(s => s.min >= min - 22) ?? b.seen[0], flow = this.stats[t].xg - this.stats[1 - t].xg - (then?.xg ?? 0); // chances made less chances given up lately
    const out = this.on[t].filter(m => m.slot), fresh = out.reduce((s, m) => s + m.energy, 0) / out.length > 56;
    if (lead < 0) {
      if (left <= 15) return { style: fresh ? 'High Press' : 'Wing Play', shapes: ['3-4-3', '4-3-3'], why: 'throwing everything forward for a goal' };
      if (left <= 40 || lead < -1) return { style: fresh ? 'High Press' : 'Wing Play', shapes: ['4-3-3', '4-2-3-1', '4-4-2'], why: 'chasing the game' };
      if (flow < -.25) return { style: 'Possession', shapes: ['4-2-3-1', '4-3-3', '4-4-2 Diamond'], why: 'to get a foothold after a poor spell' };
      return null;
    }
    if (men < 0) return { style: lead > 0 ? 'Park the Bus' : 'Counter', shapes: ['4-4-2', '5-3-2', '4-1-4-1'], why: 'to cope with a man fewer' };
    if (lead > 0) {
      if (left <= 14 && lead < 3) return { style: 'Park the Bus', shapes: ['5-3-2', '4-1-4-1'], why: 'to protect the lead' };
      if (left <= 40 && flow < -.2 && lead < 3) return { style: 'Counter', shapes: ['4-1-4-1', '5-3-2', '4-4-2'], why: 'under pressure and happy to hit on the break' };
      if (left <= 40 && lead > 1) return { style: 'Possession', shapes: [], why: 'to keep the ball and see the match out' };
    } else {
      if (flow < -.35) return { style: 'Counter', shapes: ['4-1-4-1', '4-4-2', '5-3-2'], why: 'after being pinned back' };
      if (left <= 25 && (flow > .15 || men > 0)) return { style: 'Wing Play', shapes: ['4-3-3', '4-2-3-1', '4-4-2'], why: 'on top and looking for a winner' };
    }
    return b.changes && b.first ? { style: b.first.style, shapes: [b.first.formation], why: 'back to the original plan' } : null;
  }
  /** A computer manager looks at the score and how the team is playing, and may change style and formation. */
  private manage(t: T, breakTime = false) {
    const tac = this.teams[t].tactic, b = this.boss[t], min = this.minute, now = styleName(tac), key = this.score.join() + this.on.map(l => l.length).join();
    b.first ??= { style: now, formation: tac.formation };
    const news = key !== b.key; if (news && b.key) b.at = Math.min(b.at, min - 9); b.key = key; // a goal or a red card makes them think again sooner
    b.seen.push({ min, xg: this.stats[t].xg - this.stats[1 - t].xg });
    if (this.so || (!breakTime && (min < 20 || min - b.at < 12 || !this.r.chance(.6)))) return;
    const w = this.wish(t), style = w && STYLES.find(s => s.name === w.style); if (!w || !style) return;
    const suits = (f: string) => { const l = this.bestShape(t, f === tac.formation ? tac.slots : formationSlots(f)); return l.reduce((s, q) => s + q[2], 0) / l.length; };
    const stay = suits(tac.formation), pick = w.shapes.includes(tac.formation) ? tac.formation : w.shapes.map(f => ({ f, v: suits(f) })).filter(q => q.v > stay * .96).sort((x, y) => y.v - x.v)[0]?.f ?? tac.formation; // only shapes the players can handle
    const shape = pick !== tac.formation; if (!shape && style.name === now) return;
    this.setSliders(t, style.s); if (shape) this.setSlots(t, pick, formationSlots(pick)); b.at = min; b.changes++;
    this.say(t, 'tactic', `${this.teams[t].name} switch to ${[shape ? pick : '', style.name === now ? '' : style.name].filter(Boolean).join(', ')}: ${w.why}.`);
  }
  private coach(t: T) {
    const min = this.minute; if (this.teams[t].ai) this.manage(t);
    if (min > 55 && this.left(t) > (min > 80 ? 0 : 1)) {
      const tired = this.on[t].filter(m => m.slot !== 0 && !this.leaving(m) && !m.red).map(m => { const s = this.bestSub(t, m); return { m, s, gain: s ? this.fit(s, m.pos) * (.78 + .22 * s.fit / 100) - this.fit(m.p, m.pos) * (.78 + .22 * m.energy / 100) + (m.knock ? 7 : 0) : -99 }; }).sort((a, b) => b.gain - a.gain)[0];
      if (tired?.s && (tired.gain > -1 || tired.m.energy < 55)) this.sub(t, tired.m.p.id, tired.s.id);
    }
  }
  private finalRatings() {
    for (const t of [0, 1] as T[]) { const d = Math.sign(this.score[t] - this.score[1 - t]), clean = this.score[1 - t] === 0; for (const m of this.everyone()) if (m.team === t) { m.rating += d * .22 + (clean && ['GK', 'CB', 'FB'].includes(m.pos) ? .35 : 0); m.rating = clamp(m.rating, 3, 10); } }
  }
  runToEnd() { let n = 0; while (!this.finished && n++ < 80000) this.tick(); }
}
