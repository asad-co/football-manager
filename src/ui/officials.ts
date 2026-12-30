// The referee, two assistants and the fourth official. They only watch: nothing here can change a match.
import { DT, GATE, PL, PW, type Match } from '../engine';

export type Sign = '' | 'whistle' | 'point' | 'yellow' | 'red' | 'up' | 'side' | 'low' | 'board';
export interface Official { x: number; y: number; vx: number; vy: number; /** Direction they turn to when standing or signalling, or null to watch the ball. */ aim: number | null; sign: Sign }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export class Officials {
  /** Referee, assistant on the far side (right half), assistant on the near side (left half), fourth official. */
  all: Official[] = [0, 0, 0, 0].map(() => ({ x: 0, y: 0, vx: 0, vy: 0, aim: null, sign: '' as Sign }));
  private was: Match['restart'] = null; private offs = 0; private call: { at: number; type: string; dir: number; flag: number; x: number; y: number; offside: boolean } | null = null;
  constructor(m: Match) { this.reset(m); }
  reset(m: Match) { const at = [[PL / 2 - 7, PW / 2 + 9], [PL * .72, -1.3], [PL * .28, PW + 1.3], [GATE[0] - 4, PW + 2.6]]; this.all.forEach((o, i) => { [o.x, o.y] = at[i]; o.vx = o.vy = 0; o.aim = null; o.sign = ''; }); this.was = m.restart; this.offs = m.offsides; this.call = null; }
  /** Call once after every engine step. */
  step(m: Match) {
    if (m.linedUp) { this.reset(m); return; }
    const b = m.ball, r = m.restart, [ref, far, near, fourth] = this.all;
    if (r !== this.was) { // a new stoppage: decide who signals what
      if (r) { const offside = m.offsides > this.offs, flag = offside || r.type === 'corner' || r.type === 'goalkick' ? (r.x > PL / 2 ? 1 : 2) : r.type === 'throw' ? (r.y < PW / 2 ? 1 : 2) : 0; this.call = { at: m.clock, type: r.type, dir: m.dir(r.team), flag, x: r.x, y: r.y, offside }; }
      this.was = r; this.offs = m.offsides;
    }
    if (m.so) { // shoot-out: referee beside the spot, one assistant on the goal line, the others at halfway
      const d = m.so.goal ? 1 : -1, g = m.so.goal, near2 = d > 0 ? far : near, rest = d > 0 ? near : far; this.call = null; for (const o of this.all) { o.sign = ''; o.aim = null; }
      this.go(ref, g - d * 9, PW / 2 + 8, 5, m); this.go(near2, g + d * .6, PW / 2 + 9.2, 5); this.go(rest, PL / 2 - d * 3, PW / 2 + (d > 0 ? 22 : -22), 5, m); this.go(fourth, GATE[0] - 4, PW + 2.6, 2);
      if (m.so.phase === 'set' && m.so.t > .4) { ref.sign = 'whistle'; } return;
    }
    const c = this.call, t = c ? (m.clock - c.at) * DT : 99, k = m.booking, kt = k ? (m.clock - k.at) * DT : 0;
    // referee: follow play from about ten metres, on the side away from the nearer assistant
    let tx: number, ty: number, top = 6.6; const lean = clamp((b.x - PL / 2) / 18, -1, 1);
    tx = b.x - lean * 9; ty = b.y + lean * 10 + (Math.abs(lean) < .5 ? (b.y < PW / 2 ? 6 : -6) * (1 - Math.abs(lean) * 2) : 0);
    if (r) {
      if (r.type === 'kickoff') { tx = PL / 2 - m.dir(r.team) * 6; ty = PW / 2 + 9; top = 4.5; }
      else if (r.type === 'pen') { tx = r.x - Math.sign(r.x - PL / 2) * 3; ty = PW / 2 + 9; }
      else if (r.type === 'corner') { tx = r.x > PL / 2 ? PL - 15 : 15; ty = PW / 2 + (r.x > PL / 2 ? 8 : -8); }
      else if (r.type === 'goalkick') { tx = PL / 2 + (r.x > PL / 2 ? 14 : -14); ty = PW / 2 + 8; }
    }
    ref.sign = ''; ref.aim = null;
    if (k) {
      const w = k.who, dx = ref.x - w.x, dy = ref.y - w.y, d = Math.hypot(dx, dy) || 1; tx = w.x + dx / d * 1.9; ty = w.y + dy / d * 1.9; top = 8; ref.aim = Math.atan2(w.x - ref.x, w.y - ref.y);
      if (kt > 1.5 && (d < 5 || kt > 2.2)) ref.sign = k.second ? (kt < 2.9 ? 'yellow' : kt > 3.2 ? 'red' : '') : k.red ? 'red' : 'yellow';
    } else if (c && (c.type === 'free' || c.type === 'pen') && t < 2.6) { ref.sign = t < .7 ? 'whistle' : 'point'; if (t >= .7) { ref.aim = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2; top = 2.5; } }
    if (k && kt < .7) ref.sign = 'whistle';
    this.go(ref, tx, ty, top, m);
    // assistants: level with the second-last defender or the ball, whichever is nearer the goal line
    for (const [o, i] of [[far, 1], [near, 2]] as [Official, number][]) {
      const right = i === 1, def = m.dir(0) > 0 === right ? 1 : 0, xs = m.on[def].map(q => q.x).sort((p, q) => (right ? q - p : p - q)), line = xs[1] ?? PL / 2;
      let x = right ? Math.max(PL / 2, line, Math.min(b.x, PL)) : Math.min(PL / 2, line, Math.max(b.x, 0)); o.aim = right ? 0 : Math.PI; o.sign = '';
      if (c && c.flag === i && r && t < 3.2) { x = c.offside ? o.x : clamp(c.x, right ? PL / 2 : 0, right ? PL : PL / 2); if (t > .15) o.sign = c.offside ? (t < 1.9 ? 'up' : 'side') : c.type === 'throw' ? 'side' : 'low'; if (c.type === 'throw') o.aim = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
      this.go(o, x, right ? -1.3 : PW + 1.3, 7.4);
    }
    fourth.sign = m.changes.some(q => q.on) ? 'board' : ''; fourth.aim = Math.PI; this.go(fourth, GATE[0] - (fourth.sign ? 2.2 : 4), PW + (fourth.sign ? 1.4 : 2.6), 2);
  }
  private go(o: Official, tx: number, ty: number, top: number, m?: Match) {
    const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy), v = d < .5 ? 0 : Math.min(top, d * 1.1); let vx = d ? dx / d * v : 0, vy = d ? dy / d * v : 0;
    if (m) for (const q of m.all()) { const ex = o.x - q.x, ey = o.y - q.y, e = Math.hypot(ex, ey); if (e < 1.6 && e > .01) { vx += ex / e * (1.6 - e) * 3; vy += ey / e * (1.6 - e) * 3; } } // keep out of the players' way
    const ax = vx - o.vx, ay = vy - o.vy, a = Math.hypot(ax, ay), lim = 7 * DT, f = a > lim ? lim / a : 1; o.vx += ax * f; o.vy += ay * f; o.x += o.vx * DT; o.y += o.vy * DT;
  }
}
