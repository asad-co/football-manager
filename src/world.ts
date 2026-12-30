import { Rng, clamp } from './rng';
import * as M from './model';
import type { Player, Pos, Club, Game, Fixture, Tactic } from './model';
import { CLUBS, makeName } from './names';

export function makePlayer(r: Rng, id: number, pos: Pos, target: number, age: number, club: number | null): Player {
  const type = r.pick(M.TYPES.filter(t => t.pos === pos));
  const w = M.WEIGHTS[pos];
  const a = {} as M.Attrs;
  for (const k of M.ATTRS) {
    let base = w[k] ? target : target - 18;
    if (k === 'gk' && pos !== 'GK') base = 12;
    if (pos === 'GK' && !w[k]) base = 40;
    if (pos === 'GK' && (k === 'pas' || k === 'str')) base = target - 15;
    a[k] = base + (type.mod[k] ?? 0) + r.gauss(4);
  }
  const d = target - M.ovrAt(a, pos);
  for (const k of M.ATTRS) { if (w[k]) a[k] += d; a[k] = Math.round(clamp(a[k], 5, 97)); }
  const o = Math.round(M.ovrAt(a, pos));
  const room = age <= 18 ? 17 : age <= 21 ? 12 : age <= 24 ? 6 : age <= 27 ? 2 : 0;
  const pot = Math.round(clamp(o + Math.max(0, r.range(0, room) + (room ? r.gauss(3) : 0)), o, 95));
  return {
    id, ...makeName(r), age, pos, type: type.name, a, pot, club, fit: 100, inj: 0, ban: 0, listed: false,
    wage: Math.round(M.fairWage(o) * r.range(.88, 1.1) / 50) * 50, stats: M.freshStats(), form: 6.7,
  };
}

const SQUAD: Pos[] = ['GK', 'GK', 'CB', 'CB', 'CB', 'CB', 'FB', 'FB', 'FB', 'FB', 'DM', 'DM', 'CM', 'CM', 'CM', 'AM', 'AM', 'WG', 'WG', 'WG', 'ST', 'ST', 'ST'];
const randAge = (r: Rng) => clamp(Math.round(25.5 + r.gauss(4.4)), 17, 36);

export function newGame(user: number, seed = (Math.random() * 2 ** 31) | 0): Game {
  const r = new Rng(seed);
  let id = 1;
  const players: Player[] = [];
  const clubs: Club[] = CLUBS.map(([name, short, code, c1, c2, rep, stadium, cap, form, style], i) => {
    const seen: Partial<Record<Pos, number>> = {};
    for (const pos of SQUAD) {
      const n = (seen[pos] = (seen[pos] ?? 0) + 1);
      const age = randAge(r);
      const q = rep - (n - 1) * 1.6 + r.gauss(3) - (age < 20 ? 6 : 0);
      players.push(makePlayer(r, id++, pos, clamp(q, 38, 90), age, i));
    }
    return { id: i, name, short, code, div: i < 12 ? 0 : 1, c1, c2, crest: i % 4, rep, stadium, cap, balance: 0, wageCap: 0, tactic: M.makeTactic(form, style), style, lineup: [], bench: [] };
  });
  for (let i = 0; i < 36; i++) players.push(makePlayer(r, id++, r.pick(SQUAD), r.range(46, 68), randAge(r), null));
  const g: Game = {
    version: 1, seed: r.s, year: 2027, step: 0, user, clubs, players, nextId: id, fixtures: [], news: [], offers: [], talks: {},
    ledger: newLedger(), settings: { matchMinutes: 5, names: true, autoSubs: false }, history: [], review: null,
  };
  for (const c of clubs) {
    c.balance = M.nice(1.2e6 * Math.exp((c.rep - 55) * .115) * r.range(.85, 1.2));
    c.wageCap = Math.round(wageBill(g, c.id) * 1.18 / 1000) * 1000;
    autoPick(g, c);
  }
  makeFixtures(g, r);
  g.seed = r.s;
  return g;
}
export const newLedger = (): M.Ledger => ({ gate: 0, tv: 0, prize: 0, sales: 0, buys: 0, wages: 0 });
export const squad = (g: Game, c: number | null) => g.players.filter(p => p.club === c);
export const wageBill = (g: Game, c: number) => squad(g, c).reduce((s, p) => s + p.wage, 0);
export const player = (g: Game, id: number) => g.players.find(p => p.id === id)!;
export const available = (p: Player) => p.inj <= 0 && p.ban <= 0;

export function makeFixtures(g: Game, r: Rng) {
  g.fixtures = [];
  for (let div = 0; div < 2; div++) {
    const t = r.shuffle(g.clubs.filter(c => c.div === div).map(c => c.id));
    const n = t.length;
    for (let rd = 0; rd < n - 1; rd++) {
      for (let i = 0; i < n / 2; i++) {
        const a = i === 0 ? t[n - 1] : t[(rd + i) % (n - 1)];
        const b = t[(rd + n - 1 - i) % (n - 1)];
        const flip = i === 0 ? rd % 2 === 1 : i % 2 === 1;
        const [h, w] = flip ? [b, a] : [a, b];
        g.fixtures.push({ step: 4 + rd, div, h, a: w } as Fixture, { step: 18 + rd, div, h: w, a: h } as Fixture);
      }
    }
  }
}

/** Greedy best XI for a tactic. */
export function pickXI(pool: Player[], t: Tactic) {
  const pairs: { s: number; p: Player; v: number }[] = [];
  for (let s = 0; s < 11; s++) for (const p of pool) pairs.push({ s, p, v: M.ratingAt(p, M.slotPos(t, s)) * (.7 + .3 * p.fit / 100) + (p.form - 6.7) });
  pairs.sort((a, b) => b.v - a.v);
  const xi: number[] = Array(11).fill(0), used = new Set<number>();
  for (const { s, p } of pairs) if (!xi[s] && !used.has(p.id)) { xi[s] = p.id; used.add(p.id); }
  const rest = pool.filter(p => !used.has(p.id)).sort((a, b) => M.ovr(b) - M.ovr(a));
  const gk = rest.find(p => p.pos === 'GK');
  const bench = [...(gk ? [gk] : []), ...rest.filter(p => p !== gk && p.pos !== 'GK')].slice(0, 7).map(p => p.id);
  return { xi, bench };
}
export function autoPick(g: Game, c: Club) {
  const { xi, bench } = pickXI(squad(g, c.id).filter(available), c.tactic);
  c.lineup = xi; c.bench = bench;
}
/** Remove players who left or can't play, keeping everything else the manager chose. */
export function tidyLineup(g: Game, c: Club) {
  const ok = (id: number) => { const p = player(g, id); return !!p && p.club === c.id && available(p); };
  c.lineup = c.lineup.map(id => (id && ok(id) ? id : 0));
  c.bench = c.bench.filter(id => id && ok(id) && !c.lineup.includes(id)).slice(0, 7);
}

export interface Row { club: number; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number; form: string[] }
/** The division a club is playing in this season. Club.div already points at next season once promotion is settled. */
export const playedDiv = (g: Game, id: number) => g.fixtures.find(f => f.h === id || f.a === id)?.div ?? g.clubs[id].div;
export function table(g: Game, div: number): Row[] {
  const rows = new Map<number, Row>();
  for (const c of g.clubs) if (playedDiv(g, c.id) === div) rows.set(c.id, { club: c.id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] });
  for (const f of [...g.fixtures].sort((a, b) => a.step - b.step)) {
    if (f.div !== div || f.hg === undefined) continue;
    for (const [id, gf, ga] of [[f.h, f.hg, f.ag!], [f.a, f.ag!, f.hg]]) {
      const r = rows.get(id); if (!r) continue;
      r.p++; r.gf += gf; r.ga += ga;
      if (gf > ga) { r.w++; r.pts += 3; r.form.push('W'); } else if (gf === ga) { r.d++; r.pts++; r.form.push('D'); } else { r.l++; r.form.push('L'); }
    }
  }
  return [...rows.values()].sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || g.clubs[a.club].name.localeCompare(g.clubs[b.club].name));
}
