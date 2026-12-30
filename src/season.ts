import { Match, type Setup } from './engine';
import * as M from './model';
import type { Club, Fixture, Game, Player, Pos } from './model';
import { clamp } from './rng';
import { MAX_SQUAD, aiMarket, news, withRng } from './market';
import { autoPick, available, makeFixtures, makePlayer, newLedger, player, squad, table, tidyLineup, wageBill } from './world';

export const setupFor = (g: Game, id: number, ai: boolean): Setup => {
  const c = g.clubs[id];
  return { club: id, name: c.short, tactic: c.tactic, xi: c.lineup.map(i => player(g, i)), bench: c.bench.map(i => player(g, i)), ai };
};
export const userFixture = (g: Game, s = g.step) => g.fixtures.find(f => f.step === s && (f.h === g.user || f.a === g.user));
export const makeMatch = (g: Game, f: Fixture, assisted = false) =>
  new Match({ ...setupFor(g, f.h, f.h !== g.user || assisted), subs: g.settings.autoSubs }, { ...setupFor(g, f.a, f.a !== g.user || assisted), subs: g.settings.autoSubs }, withRng(g, r => r.int(1, 2 ** 30)));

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
      const add = (pos: Pos) => { const p = makePlayer(r, g.nextId++, pos, clamp(c.rep - 14, 36, 70), 17, c.id); p.wage = 300; g.players.push(p); if (c.id === g.user) news(g, 'info', `${p.name} (${p.pos}) is called up from the academy as cover.`); };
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
export const prizeFor = (div: number, pos: number) => div === 0 ? 1.5e6 + (12 - pos) * 9e5 : 3e5 + (12 - pos) * 2.6e5;

export function applyMatch(g: Game, f: Fixture, m: Match) {
  f.hg = m.score[0]; f.ag = m.score[1];
  f.scorers = m.events.filter(e => e.kind === 'goal').map(e => ({ c: e.team === 0 ? f.h : f.a, p: e.pid!, m: e.min }));
  for (const id of [f.h, f.a]) for (const p of squad(g, id)) { if (p.ban > 0) p.ban--; if (p.inj > 0) p.inj--; }
  withRng(g, r => {
    for (const q of m.everyone()) {
      const p = q.p, s = p.stats;
      if (q.mins > 20) { s.rating = (s.rating * s.apps + q.rating) / (s.apps + 1); s.apps++; p.form = p.form * .7 + clamp(q.rating, 5, 9) * .3; }
      s.goals += q.goals; s.assists += q.assists; s.yellow += q.yellow; p.fit = q.energy;
      if (q.red) { s.red++; p.ban = q.yellow > 1 ? 1 : 2; }
      if (q.hurt) { p.inj = r.pick([1, 1, 2, 2, 3, 4, 6]); if (p.club === g.user) news(g, 'warn', `${p.name} is injured and will miss ${p.inj} ${p.inj === 1 ? 'match' : 'matches'}.`); }
    }
  });
  gate(g, f);
}
function gate(g: Game, f: Fixture) {
  const h = g.clubs[f.h], a = g.clubs[f.a];
  f.att = withRng(g, r => Math.round(h.cap * clamp(.8 + (a.rep - h.rep) * .006 + r.range(-.08, .12), .5, 1)));
  const inc = f.att * ticket(h); h.balance += inc; if (h.id === g.user) g.ledger.gate += inc;
}
/** Rough scoreline without playing the match. Only used to test finances over many seasons. */
export function quickResult(g: Game, f: Fixture) {
  withRng(g, r => { const d = (g.clubs[f.h].rep - g.clubs[f.a].rep) / 12, po = (l: number) => { let k = 0, p = r.next(); const e = Math.exp(-l); while (p > e) { p *= r.next(); k++; } return k; }; f.hg = po(1.4 * Math.exp(d * .6)); f.ag = po(1.15 * Math.exp(-d * .6)); });
  for (const id of [f.h, f.a]) for (const pid of g.clubs[id].lineup) { const p = player(g, pid); p.stats.apps++; }
  gate(g, f);
}

/** Finish the current date and move to the next one. All of this date's fixtures must have results. */
export function advance(g: Game) {
  if (g.step >= M.LAST_STEP) return;
  for (const c of g.clubs) {
    const tv = tvPerStep(c), w = wagesPerStep(g, c.id); c.balance += tv - w;
    if (c.id === g.user) { g.ledger.tv += tv; g.ledger.wages += w; }
  }
  for (const p of g.players) p.fit = Math.min(100, p.fit + 17 + p.a.sta * .12);
  const was = M.windowOpen(g.step);
  g.step++;
  const now = M.windowOpen(g.step);
  if (now) { if (!was) news(g, 'info', `The ${now.toLowerCase()} transfer window is open.`); aiMarket(g); }
  else { if (was) { g.offers = []; g.talks = {}; news(g, 'info', `The ${was.toLowerCase()} transfer window has closed.`); } readyClubs(g); }
  tidyLineup(g, g.clubs[g.user]);
  if (g.step === M.LAST_STEP) endSeason(g);
}

function grow(p: Player, d: number) { for (const k of M.ATTRS) if (M.WEIGHTS[p.pos][k]) p.a[k] = clamp(Math.round(p.a[k] + d), 5, 97); }
export function endSeason(g: Game) {
  const t = [table(g, 0), table(g, 1)], me = g.clubs[g.user], pos = t[me.div].findIndex(r => r.club === me.id) + 1;
  const up = t[1].slice(0, 2).map(r => r.club), down = t[0].slice(-2).map(r => r.club), champs = [t[0][0].club, t[1][0].club];
  t.forEach((rows, div) => rows.forEach((r, i) => {
    const c = g.clubs[r.club], pz = prizeFor(div, i + 1); c.balance += pz; if (c.id === g.user) g.ledger.prize += pz;
    const exp = div === 0 ? 80 - i * 1.4 : 65 - i * 1.2; c.rep = clamp(c.rep + clamp((exp - c.rep) * .22, -2, 2), 48, 86);
  }));
  const scorer = [...g.players].filter(p => p.club !== null && g.clubs[p.club].div === me.div).sort((a, b) => b.stats.goals - a.stats.goals)[0];
  g.history.unshift({ year: g.year, champ: champs, userPos: pos, userDiv: me.div, top: { name: scorer.name, goals: scorer.stats.goals, club: g.clubs[scorer.club!].name } });
  for (const id of up) g.clubs[id].div = 0; for (const id of down) g.clubs[id].div = 1;
  const rv: M.Review = { champs, up, down, pos, prize: prizeFor(t[0].some(r => r.club === me.id) ? 0 : 1, pos), changes: [], retired: [], youth: [] };
  withRng(g, r => {
    for (const p of [...g.players]) {
      const o = M.ovr(p), mine = p.club === g.user; p.age++;
      if (p.age >= 34 && r.chance((p.age - 33) * .22)) { g.players = g.players.filter(q => q !== p); if (mine) rv.retired.push(p.name); continue; }
      if (p.age <= 27 && p.pot > o) grow(p, Math.max(0, (p.pot - o) * r.range(.12, .32) * (.55 + Math.min(1, p.stats.apps / 16) * .75) + .3));
      else if (p.age >= 31) { grow(p, -r.range(.2, 1) * (p.age - 29) * (p.pos === 'GK' ? .3 : .6)); p.a.pac = Math.max(20, p.a.pac - r.int(0, 2)); p.a.sta = Math.max(20, p.a.sta - r.int(0, 2)); }
      const n = M.ovr(p); p.pot = Math.max(p.pot, n); if (p.age >= 28) p.pot = n;
      if (mine && n !== o) rv.changes.push({ name: p.name, from: o, to: n });
      p.wage = Math.round((p.wage + M.fairWage(n)) / 2 / 50) * 50; p.fit = 100; p.inj = 0; p.ban = 0; p.form = 6.7;
    }
    const need: Pos[] = ['GK', 'CB', 'CB', 'FB', 'DM', 'CM', 'AM', 'WG', 'ST'];
    for (const c of g.clubs) {
      const size = squad(g, c.id).length, n = clamp(21 - size, 2, 10) - Math.max(0, size + 2 - MAX_SQUAD);
      for (let i = 0; i < n; i++) {
        const s = squad(g, c.id), short = (['GK', 'CB', 'FB', 'DM', 'CM', 'AM', 'WG', 'ST'] as Pos[]).find(q => s.filter(p => p.pos === q).length < 2);
        const y = makePlayer(r, g.nextId++, short ?? r.pick(need), clamp(c.rep - r.range(5, 16), 38, 74), r.int(17, 18), c.id); y.wage = Math.max(250, Math.round(y.wage * .5 / 50) * 50); g.players.push(y);
        if (c.id === g.user) rv.youth.push(`${y.name} (${y.pos}, ${M.ovr(y)})`);
      }
      const bill = wageBill(g, c.id), typ = typicalBill(c.rep) / 52; c.wageCap = Math.round(Math.max(bill * 1.06, typ * 1.2) / 1000) * 1000;
      if (c.id !== g.user) { // AI clubs spend spare cash on facilities and never go bust
        const cap = 5e5 + 2.6e6 * Math.exp((c.rep - 55) * .115); if (c.balance > cap) c.balance = cap; if (c.balance < 0) c.balance = 1e5;
        const s = squad(g, c.id).sort((a, b) => M.ovr(a) + Math.max(0, a.pot - M.ovr(a)) * .5 - M.ovr(b) - Math.max(0, b.pot - M.ovr(b)) * .5);
        for (const p of s) { if (squad(g, c.id).length <= 26) break; if (squad(g, c.id).filter(q => q.pos === p.pos).length > 2) { p.club = null; p.listed = false; } }
      }
    }
    // keep the free-agent pool a sensible size
    const free = g.players.filter(p => p.club === null).sort((a, b) => M.ovr(b) - M.ovr(a)); const drop = new Set(free.slice(40)); g.players = g.players.filter(p => !drop.has(p));
    for (let i = free.length; i < 30; i++) g.players.push(makePlayer(r, g.nextId++, r.pick(need), r.range(46, 68), r.int(19, 32), null));
  });
  rv.changes.sort((a, b) => (b.to - b.from) - (a.to - a.from));
  g.review = rv;
}
export function startNextSeason(g: Game) {
  g.year++; g.step = 0; g.review = null; g.offers = []; g.talks = {}; g.ledger = newLedger();
  for (const p of g.players) p.stats = M.freshStats();
  withRng(g, r => makeFixtures(g, r));
  news(g, 'info', 'A new season begins. The summer transfer window is open.');
  aiMarket(g); tidyLineup(g, g.clubs[g.user]);
}
