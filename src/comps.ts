import * as M from './model';
import type { Fixture, Game } from './model';
import type { Rng } from './rng';
import { byPoints, groupTable, leagueFixtures, playedDiv, table } from './world';
import { news, withRng } from './market';

// ---------- prize money
/** Cups pay a club each time it reaches a round, plus extra for winning the final. */
export interface CupMoney { reach: number[]; win: number }
export const leaguePrize = (div: number, pos: number) => (M.tierOf(div) ? 3e5 + (12 - pos) * 2.6e5 : 1.5e6 + (12 - pos) * 9e5) * M.COUNTRIES[M.countryOf(div)].money;
export function cupMoney(div: number): CupMoney { const k = (M.tierOf(div) ? .4 : 1) * M.COUNTRIES[M.countryOf(div)].money; return { reach: [5e4, 15e4, 35e4, 7e5].map(v => v * k), win: 15e5 * k }; }
export const superMoney = (country: number): CupMoney => ({ reach: [4e5 * M.COUNTRIES[country].money], win: 6e5 * M.COUNTRIES[country].money });
const EURO_SCALE = [1, .5, .25];
export function euroMoney(comp: number) { const k = EURO_SCALE[comp]; return { entry: 3e6 * k, win: 6e5 * k, draw: 2e5 * k, reach: [15e5, 2e6, 25e5].map(v => v * k), champion: 35e5 * k }; }

export function earn(g: Game, club: number, amount: number, label: string) {
  g.clubs[club].balance += amount;
  if (club === g.user) { g.ledger.prize += amount; g.prizes.push({ step: g.step, label, amount }); }
}

// ---------- draws
const comp = (g: Game, kind: M.Kind, div: number, rd?: number) => g.fixtures.filter(f => f.kind === kind && f.div === div && (rd === undefined || f.rd === rd));
export const fixturesOf = comp;
const tell = (g: Game, f: Fixture) => {
  if (f.h !== g.user && f.a !== g.user) return; const o = g.clubs[f.h === g.user ? f.a : f.h].name;
  news(g, 'info', `${M.compName(f)}, ${M.roundName(f).toLowerCase()}: you will play ${o}${f.neutral ? '' : f.h === g.user ? ' at home' : ' away'}.`);
};
function tie(g: Game, base: Pick<Fixture, 'step' | 'kind' | 'div' | 'rd'>, h: number, a: number, neutral = false) { const f: Fixture = { ...base, h, a, ...(neutral ? { neutral } : {}) }; g.fixtures.push(f); tell(g, f); }

function drawCup(g: Game, r: Rng, div: number, rd: number, clubs: number[]) {
  const t = r.shuffle([...clubs]), m = cupMoney(div), base = { step: M.CUP_STEPS[rd], kind: 'C' as const, div, rd };
  for (const c of clubs) earn(g, c, m.reach[rd], `${M.cupName(div)}: ${rd ? 'reached the ' + M.CUP_ROUNDS[rd].toLowerCase() : 'entry'}`);
  for (let i = 0; i + 1 < t.length; i += 2) tie(g, base, t[i], t[i + 1], rd === 3);
}
function drawEuroGroups(g: Game, r: Rng, c: number) {
  const groups: number[][] = [[], [], []], m = euroMoney(c);
  // one club from every country in each group
  for (let i = 0; i < g.euro[c].length; i += 3) r.shuffle(g.euro[c].slice(i, i + 3)).forEach((id, k) => groups[k].push(id));
  groups.forEach((t, grp) => { r.shuffle(t); for (let rd = 0; rd < 5; rd++) for (let a = 0; a < 5; a++) for (const d of [1, 2]) if ((2 * a + d) % 5 === rd) g.fixtures.push({ step: M.EURO_STEPS[rd], kind: 'E', div: c, rd, grp, h: t[a], a: t[(a + d) % 5] }); });
  for (const id of g.euro[c]) earn(g, id, m.entry, `${M.EUROS[c]}: entry`);
  if (g.euro[c].includes(g.user)) news(g, 'info', `You are in the ${M.EUROS[c]} this season.`);
}
/** Top two from each group and the two best third-placed clubs. */
export function euroQualifiers(g: Game, c: number) {
  const t = [0, 1, 2].map(i => groupTable(g, c, i)), at = (i: number) => t.map(x => x[i]).sort(byPoints);
  return [...at(0), ...at(1), ...at(2).slice(0, 2)].map(r => r.club);
}

/** Where every club would go if qualification were decided by the tables now. */
export function euroPlaces(g: Game): number[][] {
  const out: number[][] = [[], [], []];
  M.COUNTRIES.forEach((_, c) => { const t = table(g, c * 2); t.slice(0, 9).forEach((r, i) => out[Math.floor(i / 3)].push(r.club)); });
  return out;
}
/** Before there are any results, the strongest clubs qualify. */
export function seedEuro(g: Game) {
  g.euro = [[], [], []];
  M.COUNTRIES.forEach((_, c) => g.clubs.filter(x => x.div === c * 2).sort((a, b) => b.rep - a.rep).slice(0, 9).forEach((x, i) => g.euro[Math.floor(i / 3)].push(x.id)));
}
/** Set up every competition for the season. g.euro must already hold the qualified clubs. */
export function openCups(g: Game) {
  withRng(g, r => {
    for (let c = 0; c < 3; c++) drawEuroGroups(g, r, c);
    for (let div = 0; div < M.DIVS.length; div++) {
      const t = g.clubs.filter(c => c.div === div).sort((a, b) => b.rep - a.rep).map(c => c.id), m = cupMoney(div);
      for (const id of t.slice(0, 4)) earn(g, id, m.reach[0], `${M.cupName(div)}: entry`);
      drawCup(g, r, div, 0, t.slice(4)); // the top four skip the first round
      if (t.slice(0, 4).includes(g.user)) news(g, 'info', `You go straight into the ${M.cupName(div)} quarter-finals.`);
    }
  });
}
export function openSeason(g: Game) { g.fixtures = []; g.prizes = []; withRng(g, r => leagueFixtures(g, r)); openCups(g); }

function champion(g: Game, f: Fixture, amount: number) {
  const w = M.winner(f)!, l = w === f.h ? f.a : f.h, name = M.compName(f); earn(g, w, amount, `${name}: winners`);
  const near = f.kind === 'E' || M.countryOf(playedDiv(g, g.user)) === (f.kind === 'S' ? f.div : M.countryOf(f.div));
  if (w === g.user) news(g, 'match', `You have won the ${name}!`);
  else if (near) news(g, 'info', `${g.clubs[w].name} win the ${name}, beating ${g.clubs[l].name} ${M.scoreText(f)}${f.pens ? ' and then on penalties' : ''}.`);
}
/** Once every match on this date is played: pay prizes and draw the next round. */
export function settleCups(g: Game) {
  const kind = M.kindAt(g.step); if (!kind || kind === 'L') return;
  withRng(g, r => {
    if (kind === 'C') {
      const rd = M.CUP_STEPS.indexOf(g.step);
      for (let div = 0; div < M.DIVS.length; div++) {
        const fs = comp(g, 'C', div, rd); if (!fs.length) continue;
        if (rd === 3) { champion(g, fs[0], cupMoney(div).win); continue; }
        const next = fs.map(f => M.winner(f)!);
        if (rd === 0) { const played = new Set(fs.flatMap(f => [f.h, f.a])); for (const c of g.clubs) if (playedDiv(g, c.id) === div && !played.has(c.id)) next.push(c.id); }
        drawCup(g, r, div, rd + 1, next);
      }
      if (rd === 3) M.COUNTRIES.forEach((_, c) => {
        const w = [0, 1].map(t => M.winner(comp(g, 'C', c * 2 + t, 3)[0])!);
        for (const id of w) earn(g, id, superMoney(c).reach[0], `${M.superName(c)}: taking part`);
        tie(g, { step: M.SUPER_STEP, kind: 'S', div: c, rd: 0 }, w[0], w[1], true);
      });
    }
    if (kind === 'S') for (const f of g.fixtures.filter(f => f.kind === 'S')) champion(g, f, superMoney(f.div).win);
    if (kind === 'E') {
      const rd = M.EURO_STEPS.indexOf(g.step);
      for (let c = 0; c < 3; c++) {
        const fs = comp(g, 'E', c, rd), m = euroMoney(c), name = M.EUROS[c];
        if (rd < 5) for (const f of fs) for (const [id, d] of [[f.h, f.hg! - f.ag!], [f.a, f.ag! - f.hg!]]) if (d >= 0) earn(g, id, d ? m.win : m.draw, `${name}: group ${d ? 'win' : 'draw'}`);
        if (rd === 7) { champion(g, fs[0], m.champion); continue; }
        if (rd < 4) continue;
        const next = rd === 4 ? euroQualifiers(g, c) : r.shuffle(fs.map(f => M.winner(f)!)), base = { step: M.EURO_STEPS[rd + 1], kind: 'E' as const, div: c, rd: rd + 1 };
        for (const id of next) earn(g, id, m.reach[rd - 4], `${name}: reached the ${M.euroRound(rd + 1).toLowerCase()}`);
        if (rd === 4) { // best four at home, kept apart from clubs in their own group where possible
          const grp = new Map(comp(g, 'E', c).filter(f => f.rd < 5).flatMap(f => [[f.h, f.grp], [f.a, f.grp]] as [number, number][])), top = next.slice(0, 4); let low = next.slice(4);
          for (let i = 0; i < 40 && top.some((id, k) => grp.get(id) === grp.get(low[k])); i++) low = r.shuffle([...low]);
          top.forEach((id, k) => tie(g, base, id, low[k]));
        } else for (let i = 0; i < next.length; i += 2) tie(g, base, next[i], next[i + 1], rd === 6);
      }
    }
  });
}
/** Winners so far this season: one per cup, super cup and continental competition. */
export const cupWinner = (g: Game, kind: M.Kind, div: number) => { const f = comp(g, kind, div, kind === 'C' ? 3 : kind === 'S' ? 0 : 7)[0]; return f ? M.winner(f) : null; };
export function trophies(g: Game, club: number): string[] {
  const div = playedDiv(g, club), out: string[] = [];
  if (g.step === M.LAST_STEP && table(g, div)[0].club === club) out.push(M.DIVS[div]);
  for (const f of g.fixtures) if ((f.h === club || f.a === club) && (f.kind === 'S' || (f.kind === 'C' && f.rd === 3) || (f.kind === 'E' && f.rd === 7)) && M.winner(f) === club) out.push(M.compName(f));
  return out;
}
