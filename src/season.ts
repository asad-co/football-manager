import { Match, type Setup } from './engine';
import * as M from './model';
import type { Club, Fixture, Game, Player, Pos } from './model';
import { clamp } from './rng';
import * as K from './market';
import { MAX_SQUAD, news, withRng } from './market';
import { euroPlaces, leaguePrize, earn, openSeason, seedEuro, settleCups, cupWinner, trophies } from './comps';
import { autoPick, available, makePlayer, newLedger, player, playedDiv, squad, table, tidyLineup, wageBill } from './world';
import type { Rng } from './rng';

/** The country a club plays in, used for the nationality of its young players. */
const homeOf = (c: Club) => M.COUNTRIES[M.countryOf(c.div)].name;

export const setupFor = (g: Game, id: number, ai: boolean): Setup => {
  const c = g.clubs[id];
  return { club: id, name: c.short, tactic: c.tactic, xi: c.lineup.map(i => player(g, i)), bench: c.bench.map(i => player(g, i)), ai };
};
export const userFixture = (g: Game, s = g.step) => g.fixtures.find(f => f.step === s && (f.h === g.user || f.a === g.user));
export const makeMatch = (g: Game, f: Fixture, assisted = false, seconds?: number) =>
  new Match({ ...setupFor(g, f.h, f.h !== g.user || assisted), subs: g.settings.autoSubs }, { ...setupFor(g, f.a, f.a !== g.user || assisted), subs: g.settings.autoSubs }, withRng(g, r => r.int(1, 2 ** 30)), { knockout: M.isKnockout(f), neutral: f.neutral, seconds });

/** Problems that stop the user kicking off. */
export function lineupProblem(g: Game): string | null {
  const c = g.clubs[g.user]; tidyLineup(g, c);
  const gaps = c.lineup.filter(id => !id).length;
  return gaps ? `${gaps} ${gaps === 1 ? 'position is' : 'positions are'} empty in your line-up.` : null;
}
/** Make sure every club can put a team out. */
export function readyClubs(g: Game) {
  withRng(g, r => {
    for (const c of g.clubs) {
      const ok = () => squad(g, c.id).filter(available);
      const add = (pos: Pos) => { const p = makePlayer(r, g.nextId++, pos, clamp(c.rep - 14, 36, 70), 17, c.id, homeOf(c)); p.wage = 300; g.players.push(p); if (c.id === g.user) news(g, 'info', `${p.name} (${p.pos}) is called up from the academy as cover.`); };
      if (!ok().some(p => p.pos === 'GK')) add('GK');
      while (ok().length < 13) add(r.pick(['CB', 'FB', 'CM', 'WG', 'ST'] as Pos[]));
      if (c.id !== g.user) autoPick(g, c);
    }
  });
}

const typicalBill = (rep: number) => 23 * M.fairWage(rep - 1.5) * 52;
export const ticket = (c: Club) => 8 + (c.rep - 50) * .9;
export const tvPerStep = (c: Club) => { const t = typicalBill(c.rep), gate = c.cap * .85 * ticket(c) * 11; return Math.max(t * .3, t * 1.08 - gate) / M.STEPS; };
export const wagesPerStep = (g: Game, id: number) => wageBill(g, id) * 52 / M.STEPS;

const LAYOFF = [1, 1, 2, 2, 3, 4, 6];
/** Injured and banned players sit this match out. */
function serve(g: Game, f: Fixture) { for (const p of g.players) if (p.club === f.h || p.club === f.a) { if (p.ban > 0) p.ban--; if (p.inj > 0) p.inj--; } }
export function applyMatch(g: Game, f: Fixture, m: Match) {
  f.hg = m.score[0]; f.ag = m.score[1]; if (m.extra) f.aet = true; if (m.pens) f.pens = m.pens;
  if (f.h === g.user || f.a === g.user) f.scorers = m.events.filter(e => e.kind === 'goal').map(e => ({ c: e.team === 0 ? f.h : f.a, p: e.pid!, m: e.min }));
  serve(g, f);
  withRng(g, r => {
    for (const q of m.everyone()) {
      const p = q.p, s = p.stats;
      if (q.mins > 20) { s.rating = (s.rating * s.apps + q.rating) / (s.apps + 1); s.apps++; p.form = p.form * .7 + clamp(q.rating, 5, 9) * .3; }
      s.saves += q.saves; s.blocks += q.blocks; s.clears += q.clears; s.chances += q.chances; if (q.pos === 'GK' && q.mins >= 300 && !m.score[1 - q.team]) s.cs++; // at least an hour in goal
      s.goals += q.goals; s.assists += q.assists; s.yellow += q.yellow; p.fit = Math.max(15, q.energy - (q.knock ? 8 : 0)); if (f.kind === 'L') { s.lg += q.goals; s.la += q.assists; }
      if (q.red) { s.red++; p.ban = q.yellow > 1 ? 1 : 2; }
      if (q.hurt) { p.inj = r.pick(LAYOFF); if (p.club === g.user) news(g, 'warn', `${p.name} is injured and will miss ${p.inj} ${p.inj === 1 ? 'match' : 'matches'}.`); }
    }
  });
  gate(g, f);
}
const NEUTRAL_CROWD = 45000;
function gate(g: Game, f: Fixture) {
  const h = g.clubs[f.h], a = g.clubs[f.a], pay = (c: Club, v: number) => { c.balance += v; if (c.id === g.user) g.ledger.gate += v; };
  if (f.neutral) { f.att = NEUTRAL_CROWD; for (const c of [h, a]) pay(c, NEUTRAL_CROWD / 2 * (ticket(h) + ticket(a)) / 2); return; }
  f.att = withRng(g, r => Math.round(h.cap * clamp(.8 + (a.rep - h.rep) * .006 + r.range(-.08, .12), .5, 1)));
  pay(h, f.att * ticket(h));
}

/** How good the chosen team is. Tiredness costs about .4 rating points per 1% of fitness, as it does in the match engine. */
const strength = (g: Game, c: Club) => c.lineup.reduce((t, id, i) => { const p = id ? player(g, id) : null; return t + (p ? M.ratingAt(p, M.slotPos(c.tactic, i)) - (100 - p.fit) * .41 + (p.form - 6.7) * 2 : 35); }, 0) / 11;
const GOALS: Record<Pos, number> = { GK: 0, CB: .5, FB: .4, DM: .5, CM: 1.2, AM: 2.4, WG: 2.6, ST: 5 }, SETS: Record<Pos, number> = { GK: .05, CB: .3, FB: 1.2, DM: 1, CM: 2, AM: 3, WG: 3, ST: 1.3 };
/** Average per match in the engine, for matches worked out instantly: blocks, clearances and chances created that didn't end in a goal. */
const WORK: Record<Pos, [number, number, number]> = { GK: [0, 0, .01], CB: [.2, .53, .06], FB: [.06, .57, .17], DM: [.09, .47, .34], CM: [.05, .36, .5], AM: [.01, .25, .51], WG: [.03, .21, .25], ST: [0, .03, .18] }, SAVES = 1.42;
function weighted<X>(r: Rng, a: X[], w: (x: X) => number) { let t = a.reduce((s, x) => s + w(x), 0) * r.next(); for (const x of a) if ((t -= w(x)) <= 0) return x; return a[a.length - 1]; }
/** Result for a match the user isn't close to: same averages as the match engine (see scripts/calib.ts), worked out instantly. */
export function quickResult(g: Game, f: Fixture) {
  serve(g, f);
  withRng(g, r => {
    const cs = [g.clubs[f.h], g.clubs[f.a]], d = strength(g, cs[0]) - strength(g, cs[1]), base = f.neutral ? [1.04, 1.04] : [1.099, .989];
    const po = (l: number) => { let k = 0, p = r.next(); const e = Math.exp(-l); while (p > e) { p *= r.next(); k++; } return k; };
    const sc = [po(base[0] * Math.exp(.0356 * d)), po(base[1] * Math.exp(-.0356 * d))];
    if (M.isKnockout(f) && sc[0] === sc[1]) { f.aet = true; sc[0] += po(base[0] * Math.exp(.0356 * d) / 3); sc[1] += po(base[1] * Math.exp(-.0356 * d) / 3); } // 30 more minutes
    f.hg = sc[0]; f.ag = sc[1];
    if (M.isKnockout(f) && sc[0] === sc[1]) { const w = r.chance(.5), lose = r.pick([2, 3, 3, 4, 4]), win = lose === 2 ? 4 : lose + 1; f.pens = w ? [win, lose] : [lose, win]; }
    cs.forEach((c, t) => {
      const xi = c.lineup.flatMap((id, i) => id ? [{ p: player(g, id), pos: M.slotPos(c.tactic, i) }] : []); if (!xi.length) return;
      const won = Math.sign(sc[t] - sc[1 - t]), rate = new Map(xi.map(q => [q.p, 6.5 + won * .22 + (sc[1 - t] === 0 && ['GK', 'CB', 'FB'].includes(q.pos) ? .35 : 0) + r.gauss(.35)]));
      for (let i = 0; i < sc[t]; i++) {
        const by = weighted(r, xi, q => GOALS[q.pos] * q.p.a.sho ** 2).p; by.stats.goals++; if (f.kind === 'L') by.stats.lg++; rate.set(by, rate.get(by)! + .9);
        if (r.chance(.72)) { const as = weighted(r, xi.filter(q => q.p !== by), q => SETS[q.pos] * q.p.a.pas ** 2).p; if (as) { as.stats.assists++; as.stats.chances++; if (f.kind === 'L') as.stats.la++; rate.set(as, rate.get(as)! + .4); } }
      }
      const off = new Set(r.shuffle(xi.filter(q => q.pos !== 'GK')).slice(0, 4).map(q => q.p)), on = c.bench.map(id => player(g, id)).filter(p => p && p.pos !== 'GK').slice(0, 4);
      for (const { p, pos } of xi) {
        const s = p.stats, v = clamp(rate.get(p)!, 4, 10); s.rating = (s.rating * s.apps + v) / (s.apps + 1); s.apps++; p.form = p.form * .7 + clamp(v, 5, 9) * .3;
        p.fit = Math.max(20, p.fit - (pos === 'GK' ? 8 : 39 * (1.65 - p.a.sta / 100) * (off.has(p) ? .7 : 1) * (f.aet ? 1.25 : 1)));
        const edge = Math.exp(.0356 * (t ? -d : d)), part = off.has(p) ? .75 : 1, [bl, cl, ch] = WORK[pos]; s.blocks += po(bl * part / edge); s.clears += po(cl * part / edge); s.chances += po(ch * part * edge); if (pos === 'GK') { s.saves += po(SAVES / edge); if (!sc[1 - t]) s.cs++; }
        if (r.chance(.084)) s.yellow++; if (r.chance(.0044)) { s.red++; p.ban = r.int(1, 2); } if (r.chance(.0118)) p.inj = r.pick(LAYOFF);
      }
      for (const p of on) { const s = p.stats; s.rating = (s.rating * s.apps + 6.5) / (s.apps + 1); s.apps++; p.fit = Math.max(20, p.fit - 12); }
    });
  });
  gate(g, f);
}
export const todays = (g: Game) => g.fixtures.filter(f => f.step === g.step && f.hg === undefined);
/** Everything still to be played today, worked out instantly. */
export function playRest(g: Game) { for (const f of todays(g)) quickResult(g, f); }

/** Let one day pass while the transfer window is open. The day after the last one is the next match day. */
export function nextDay(g: Game): K.Alert[] {
  if ((g.day ?? 0) + 1 >= M.daysIn(g.step)) return nextStep(g);
  g.day = (g.day ?? 0) + 1; return K.marketDay(g);
}
/** Finish the current date and move to the next one in the calendar, playing out any days in between. All of this date's fixtures must have results. */
export function advance(g: Game) {
  if (g.step >= M.LAST_STEP) return;
  const s = g.step; if (!M.windowOpen(s)) { nextStep(g); return; }
  while (g.step === s) nextDay(g);
}
function nextStep(g: Game): K.Alert[] {
  settleCups(g);
  for (const c of g.clubs) {
    const tv = tvPerStep(c), w = wagesPerStep(g, c.id); c.balance += tv - w;
    if (c.id === g.user) { g.ledger.tv += tv; g.ledger.wages += w; }
  }
  for (const p of g.players) p.fit = Math.min(100, p.fit + 24 + p.a.sta * .12);
  const was = M.windowOpen(g.step);
  g.step++; g.day = 0; let alerts: K.Alert[] = [];
  const now = M.windowOpen(g.step);
  if (now) { if (!was) news(g, 'info', `The ${now.toLowerCase()} transfer window is open.`); alerts = K.marketDay(g); }
  else { if (was) { g.offers = []; g.talks = {}; g.bids = []; news(g, 'info', `The ${was.toLowerCase()} transfer window has closed.`); } readyClubs(g); }
  tidyLineup(g, g.clubs[g.user]);
  if (g.step === M.LAST_STEP) endSeason(g);
  return alerts;
}

/** Whole-number changes that average out to d, so small yearly changes still show up. */
function grow(r: Rng, p: Player, d: number) { for (const k of M.ATTRS) if (M.WEIGHTS[p.pos][k]) p.a[k] = clamp(p.a[k] + Math.floor(d + r.next()), 5, 97); }
/** Abilities fall every year after this age. */
export const PRIME_END = 32;
export function birthday(r: Rng, p: Player) {
  const o = M.ovr(p); p.age++;
  if (p.age <= 27 && p.pot > o) grow(r, p, Math.max(0, (p.pot - o) * r.range(.12, .32) * (.55 + Math.min(1, p.stats.apps / 22) * .75) + .3));
  else if (p.age > PRIME_END) {
    const years = p.age - PRIME_END; grow(r, p, -r.range(.7, 1.1) * (.6 + years * .6) * (p.pos === 'GK' ? .6 : 1));
    p.a.pac = Math.max(20, p.a.pac - r.int(1, 2)); p.a.sta = Math.max(20, p.a.sta - r.int(0, 2));
  }
  const n = M.ovr(p); p.pot = p.age >= 28 ? n : Math.max(p.pot, n);
}
/** GKs last a little longer. */
const retires = (r: Rng, p: Player) => { const past = p.age - (p.pos === 'GK' ? 36 : 34); return past > 0 && r.chance(past * .25); };

export function endSeason(g: Game) {
  const me = g.clubs[g.user], mine = playedDiv(g, me.id), home = M.countryOf(mine), t = M.DIVS.map((_, d) => table(g, d)), pos = t[mine].findIndex(r => r.club === me.id) + 1;
  const ups = M.COUNTRIES.map((_, c) => t[c * 2 + 1].slice(0, 2).map(r => r.club)), downs = M.COUNTRIES.map((_, c) => t[c * 2].slice(-2).map(r => r.club)), champs = [t[home * 2][0].club, t[home * 2 + 1][0].club];
  g.nextEuro = euroPlaces(g);
  t.forEach((rows, div) => rows.forEach((r, i) => {
    const c = g.clubs[r.club], shift = M.COUNTRIES[M.countryOf(div)].rep; earn(g, c.id, leaguePrize(div, i + 1), `${M.DIVS[div]}: finished ${i + 1} of 12`);
    const exp = (M.tierOf(div) ? 65 - i * 1.2 : 80 - i * 1.4) + shift; c.rep = clamp(c.rep + clamp((exp - c.rep) * .22, -2, 2), 45, 86);
  }));
  const scorer = g.players.filter(p => p.club !== null && playedDiv(g, p.club) === mine).sort((a, b) => b.stats.lg - a.stats.lg)[0], won = trophies(g, me.id);
  const cups = [cupWinner(g, 'C', home * 2)!, cupWinner(g, 'C', home * 2 + 1)!, cupWinner(g, 'S', home)!], euro = [0, 1, 2].map(c => cupWinner(g, 'E', c)!);
  g.history.unshift({ year: g.year, champ: champs, userPos: pos, userDiv: mine, top: { name: scorer.name, goals: scorer.stats.lg, club: g.clubs[scorer.club!].name }, cups, euro, won, prize: g.ledger.prize });
  M.COUNTRIES.forEach((_, c) => { for (const id of ups[c]) g.clubs[id].div = c * 2; for (const id of downs[c]) g.clubs[id].div = c * 2 + 1; });
  const next = g.nextEuro.findIndex(e => e.includes(me.id));
  const rv: M.Review = { champs, up: ups[home], down: downs[home], pos, prize: leaguePrize(mine, pos), total: g.ledger.prize, won, euro: next < 0 ? null : next, changes: [], retired: [], youth: [] };
  withRng(g, r => {
    const gone = new Set<Player>();
    for (const p of g.players) {
      const o = M.ovr(p), own = p.club === g.user; birthday(r, p);
      if (retires(r, p)) { gone.add(p); if (own) rv.retired.push(p.name); continue; }
      const n = M.ovr(p); if (own && n !== o) rv.changes.push({ name: p.name, from: o, to: n });
      p.wage = Math.round((p.wage + M.fairWage(n)) / 2 / 50) * 50; p.fit = 100; p.inj = 0; p.ban = 0; p.form = 6.7;
    }
    g.players = g.players.filter(p => !gone.has(p));
    const need: Pos[] = ['GK', 'CB', 'CB', 'FB', 'DM', 'CM', 'AM', 'WG', 'ST'];
    for (const c of g.clubs) {
      const s = squad(g, c.id), n = clamp(21 - s.length, 2, 10) - Math.max(0, s.length + 2 - MAX_SQUAD);
      for (let i = 0; i < n; i++) {
        const short = M.POSITIONS.find(q => s.filter(p => p.pos === q).length < 2);
        const y = makePlayer(r, g.nextId++, short ?? r.pick(need), clamp(c.rep - r.range(5, 16), 38, 74), r.int(17, 18), c.id, homeOf(c)); y.wage = Math.max(250, Math.round(y.wage * .5 / 50) * 50); g.players.push(y); s.push(y);
        if (c.id === g.user) rv.youth.push(`${y.name} (${y.pos}, ${M.ovr(y)})`);
      }
      const bill = s.reduce((a, p) => a + p.wage, 0), typ = typicalBill(c.rep) / 52; c.wageCap = Math.round(Math.max(bill * 1.06, typ * 1.2) / 1000) * 1000;
      if (c.id !== g.user) { // AI clubs spend spare cash on facilities and never go bust
        const cap = 5e5 + 2.6e6 * Math.exp((c.rep - 55) * .115); if (c.balance > cap) c.balance = cap; if (c.balance < 0) c.balance = 1e5;
        const worth = (p: Player) => M.ovr(p) + Math.max(0, p.pot - M.ovr(p)) * .5; let left = s.length;
        for (const p of [...s].sort((a, b) => worth(a) - worth(b))) { if (left <= 26) break; if (s.filter(q => q.club === c.id && q.pos === p.pos).length > 2) { p.club = null; p.listed = false; left--; } }
      }
    }
    // keep the free-agent pool a sensible size
    const free = g.players.filter(p => p.club === null).sort((a, b) => M.ovr(b) - M.ovr(a)); const drop = new Set(free.slice(150)); g.players = g.players.filter(p => !drop.has(p));
    for (let i = free.length; i < 100; i++) g.players.push(makePlayer(r, g.nextId++, r.pick(need), r.range(46, 68), r.int(19, 32), null, r.pick(M.COUNTRIES).name));
  });
  rv.changes.sort((a, b) => (b.to - b.from) - (a.to - a.from));
  g.review = rv;
}
/** The first season of a new game. */
export function beginGame(g: Game) { seedEuro(g); openSeason(g); K.marketDay(g); news(g, 'info', `Welcome to ${g.clubs[g.user].name}. The summer transfer window is open.`); }
export function startNextSeason(g: Game) {
  g.year++; g.step = 0; g.day = 0; g.review = null; g.offers = []; g.bids = []; g.talks = {}; g.ledger = newLedger(); g.euro = g.nextEuro;
  for (const p of g.players) p.stats = M.freshStats();
  openSeason(g);
  news(g, 'info', 'A new season begins. The summer transfer window is open.');
  K.marketDay(g); tidyLineup(g, g.clubs[g.user]);
}

// ---------- what the rest of the season should bring in
export interface Forecast { gate: number; tv: number; wages: number; league: number; pos: number; homes: number; end: number }
export function forecast(g: Game): Forecast {
  const c = g.clubs[g.user], left = M.STEPS - g.step, div = playedDiv(g, c.id), t = table(g, div);
  // before a ball is kicked, go by reputation
  const pos = (t.some(r => r.p) ? t.map(r => r.club) : t.map(r => r.club).sort((a, b) => g.clubs[b].rep - g.clubs[a].rep)).indexOf(c.id) + 1;
  const homes = g.fixtures.filter(f => f.hg === undefined && f.h === c.id && !f.neutral).length;
  const gate = homes * c.cap * .82 * ticket(c), tv = left * tvPerStep(c), wages = left * wagesPerStep(g, c.id), league = left ? leaguePrize(div, pos) : 0;
  return { gate, tv, wages, league, pos, homes, end: c.balance + gate + tv + league - wages };
}
