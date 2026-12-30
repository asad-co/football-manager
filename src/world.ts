import { Rng, clamp } from './rng';
import * as M from './model';
import type { Player, Pos, Club, Game, Fixture, Tactic } from './model';
import { clubsOf, makeName } from './names';

export function makePlayer(r: Rng, id: number, pos: Pos, target: number, age: number, club: number | null, nat?: string): Player {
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
    id, ...makeName(r, nat), age, pos, type: type.name, a, pot, club, fit: 100, inj: 0, ban: 0, listed: false,
    wage: Math.round(M.fairWage(o) * r.range(.88, 1.1) / 50) * 50, stats: M.freshStats(), form: 6.7,
  };
}

const SQUAD: Pos[] = ['GK', 'GK', 'CB', 'CB', 'CB', 'CB', 'FB', 'FB', 'FB', 'FB', 'DM', 'DM', 'CM', 'CM', 'CM', 'AM', 'AM', 'WG', 'WG', 'WG', 'ST', 'ST', 'ST'];
const randAge = (r: Rng) => clamp(Math.round(25.5 + r.gauss(4.4)), 17, 36);

/** Create one country's 24 clubs and their squads. */
export function addCountry(clubs: Club[], players: Player[], r: Rng, country: number, nextId: number) {
  let id = nextId; const C = M.COUNTRIES[country];
  clubsOf(country, C.rep).forEach(([name, short, code, c1, c2, rep, stadium, cap, form, style], i) => {
    const seen: Partial<Record<Pos, number>> = {}, cid = clubs.length, mine: Player[] = [];
    for (const pos of SQUAD) {
      const n = (seen[pos] = (seen[pos] ?? 0) + 1);
      const age = randAge(r);
      const q = rep - (n - 1) * 1.6 + r.gauss(3) - (age < 20 ? 6 : 0);
      mine.push(makePlayer(r, id++, pos, clamp(q, 38, 90), age, cid, C.name));
    }
    players.push(...mine);
    clubs.push({
      id: cid, name, short, code, div: country * 2 + (i < 12 ? 0 : 1), c1, c2, crest: (i + country) % 4, rep, stadium, cap,
      balance: M.nice(1.2e6 * Math.exp((rep - 55) * .115) * r.range(.85, 1.2)), wageCap: Math.round(mine.reduce((t, p) => t + p.wage, 0) * 1.18 / 1000) * 1000,
      tactic: M.makeTactic(form, style), style, lineup: [], bench: [],
    });
  });
  return id;
}
export function addFreeAgents(players: Player[], r: Rng, nextId: number, n: number) {
  let id = nextId; for (let i = 0; i < n; i++) players.push(makePlayer(r, id++, r.pick(SQUAD), r.range(46, 68), randAge(r), null, r.pick(M.COUNTRIES).name)); return id;
}
/** A new world with squads but no fixtures yet. Call openSeason in season.ts to start playing. */
export function newGame(user: number, seed = (Math.random() * 2 ** 31) | 0): Game {
  const r = new Rng(seed), players: Player[] = [], clubs: Club[] = [];
  let id = 1;
  for (let c = 0; c < M.COUNTRIES.length; c++) id = addCountry(clubs, players, r, c, id);
  id = addFreeAgents(players, r, id, 120);
  const g: Game = {
    version: 2, seed: r.s, year: 2027, step: 0, user, clubs, players, nextId: id, fixtures: [], news: [], offers: [], talks: {},
    ledger: newLedger(), prizes: [], settings: { matchMinutes: 5, names: true, autoSubs: false }, euro: [[], [], []], nextEuro: [[], [], []], history: [], review: null,
  };
  for (const c of clubs) autoPick(g, c);
  return g;
}
export const newLedger = (): M.Ledger => ({ gate: 0, tv: 0, prize: 0, sales: 0, buys: 0, wages: 0 });
export const squad = (g: Game, c: number | null) => g.players.filter(p => p.club === c);
export const wageBill = (g: Game, c: number) => squad(g, c).reduce((s, p) => s + p.wage, 0);
const byId = new WeakMap<Player[], { n: number; m: Map<number, Player> }>();
/** Players are only ever added with push or removed by replacing the array, so the length tells us when to re-index. */
export function player(g: Game, id: number): Player {
  let c = byId.get(g.players);
  if (!c || c.n !== g.players.length) byId.set(g.players, c = { n: g.players.length, m: new Map(g.players.map(p => [p.id, p])) });
  return c.m.get(id)!;
}
export const available = (p: Player) => p.inj <= 0 && p.ban <= 0;

export function leagueFixtures(g: Game, r: Rng, divs = M.DIVS.map((_, i) => i)) {
  for (const div of divs) {
    const t = r.shuffle(g.clubs.filter(c => c.div === div).map(c => c.id));
    const n = t.length;
    for (let rd = 0; rd < n - 1; rd++) {
      for (let i = 0; i < n / 2; i++) {
        const a = i === 0 ? t[n - 1] : t[(rd + i) % (n - 1)];
        const b = t[(rd + n - 1 - i) % (n - 1)];
        const flip = i === 0 ? rd % 2 === 1 : i % 2 === 1;
        const [h, w] = flip ? [b, a] : [a, b];
        g.fixtures.push({ step: M.LEAGUE_STEPS[rd], kind: 'L', div, rd: rd + 1, h, a: w }, { step: M.LEAGUE_STEPS[rd + 11], kind: 'L', div, rd: rd + 12, h: w, a: h });
      }
    }
  }
}

/** Greedy best XI for a tactic. */
export function pickXI(pool: Player[], t: Tactic, worth = (p: Player, rating: number) => rating * (.6 + .4 * p.fit / 100) + (p.form - 6.7)) {
  const pairs: { s: number; p: Player; v: number }[] = [];
  for (let s = 0; s < 11; s++) for (const p of pool) pairs.push({ s, p, v: worth(p, M.ratingAt(p, M.slotPos(t, s))) });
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
/** The manager's own team, picked with tiredness in mind: the chosen formation, the best player for each place, and worn-out players rested. */
export function autoLineup(g: Game, c: Club) {
  const pool = squad(g, c.id).filter(available), t = c.tactic, worth = (p: Player, rating: number) => rating - (100 - p.fit) * .41 - Math.max(0, 65 - p.fit) * .5 + (p.form - 6.7) * 2; // the match engine's own cost of tiredness, plus a reason to rest anyone exhausted
  const { xi } = pickXI(pool, t, worth), at = (id: number, s: number) => { const p = pool.find(q => q.id === id); return p ? worth(p, M.ratingAt(p, M.slotPos(t, s))) : -99; };
  for (let better = true, n = 0; better && n < 40; n++) { // try every swap and every replacement until nothing helps
    better = false;
    for (let a = 0; a < 11; a++) for (let b = a + 1; b < 11; b++) if (at(xi[a], b) + at(xi[b], a) > at(xi[a], a) + at(xi[b], b) + .01) { [xi[a], xi[b]] = [xi[b], xi[a]]; better = true; }
    for (let a = 0; a < 11; a++) for (const p of pool) if (!xi.includes(p.id) && at(p.id, a) > at(xi[a], a) + .01) { xi[a] = p.id; better = true; }
  }
  const rest = pool.filter(p => !xi.includes(p.id)).sort((a, b) => worth(b, M.ovr(b)) - worth(a, M.ovr(a))), gk = rest.find(p => p.pos === 'GK');
  c.lineup = xi; c.bench = [...(gk ? [gk] : []), ...rest.filter(p => p.pos !== 'GK')].slice(0, 7).map(p => p.id);
}
/** Remove players who left or can't play, keeping everything else the manager chose. */
export function tidyLineup(g: Game, c: Club) {
  const ok = (id: number) => { const p = player(g, id); return !!p && p.club === c.id && available(p); };
  c.lineup = c.lineup.map(id => (id && ok(id) ? id : 0));
  c.bench = c.bench.filter(id => id && ok(id) && !c.lineup.includes(id)).slice(0, 7);
}

export interface Row { club: number; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number; form: string[] }
/** The division a club is playing in this season. Club.div already points at next season once promotion is settled. */
export const playedDiv = (g: Game, id: number) => g.fixtures.find(f => f.kind === 'L' && (f.h === id || f.a === id))?.div ?? g.clubs[id].div;
function rank(g: Game, fixtures: Fixture[]): Row[] {
  const rows = new Map<number, Row>();
  const row = (id: number) => { let r = rows.get(id); if (!r) rows.set(id, r = { club: id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }); return r; };
  for (const f of fixtures.sort((a, b) => a.step - b.step)) {
    for (const [id, gf, ga] of [[f.h, f.hg, f.ag!], [f.a, f.ag, f.hg!]] as [number, number | undefined, number][]) {
      const r = row(id); if (gf === undefined) continue;
      r.p++; r.gf += gf; r.ga += ga;
      if (gf > ga) { r.w++; r.pts += 3; r.form.push('W'); } else if (gf === ga) { r.d++; r.pts++; r.form.push('D'); } else { r.l++; r.form.push('L'); }
    }
  }
  return [...rows.values()].sort((a, b) => byPoints(a, b) || g.clubs[a.club].name.localeCompare(g.clubs[b.club].name));
}
export const byPoints = (a: Row, b: Row) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf;
export const table = (g: Game, div: number) => rank(g, g.fixtures.filter(f => f.kind === 'L' && f.div === div));
export const groupTable = (g: Game, comp: number, grp: number) => rank(g, g.fixtures.filter(f => f.kind === 'E' && f.div === comp && f.grp === grp));
