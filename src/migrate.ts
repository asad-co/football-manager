import * as M from './model';
import type { Fixture, Game } from './model';
import { Rng } from './rng';
import { addCountry, addFreeAgents, autoPick, leagueFixtures, table } from './world';
import { euroPlaces, openCups, seedEuro, settleCups } from './comps';
import { news } from './market';
import { playRest } from './season';

/** Turn a version 1 save (one country, two leagues, no cups) into the current format. Squads, results, money and history are kept. */
export function migrate(old: unknown): Game {
  const g = old as Game, was = g.step, ended = was === 29, r = new Rng(g.seed);
  const winter = [...Array(M.STEPS).keys()].filter(s => M.windowOpen(s) === 'Winter');
  const newStep = (s: number) => s <= 3 ? s : s <= 14 ? M.LEAGUE_STEPS[s - 4] : s <= 17 ? winter[s - 15] : s <= 28 ? M.LEAGUE_STEPS[s - 7] : M.LAST_STEP;
  g.fixtures = (g.fixtures as Omit<Fixture, 'kind' | 'rd'>[]).map(f => ({ ...f, step: newStep(f.step), kind: 'L', rd: f.step <= 14 ? f.step - 3 : f.step - 6 }));
  g.news.forEach(n => (n.step = newStep(n.step)));
  for (const p of g.players) { p.stats.lg = p.stats.goals; p.stats.la = p.stats.assists; }
  const theirs = new Map(g.players.map(p => [p, structuredClone({ stats: p.stats, fit: p.fit, inj: p.inj, ban: p.ban, form: p.form })]));
  for (let c = 1; c < M.COUNTRIES.length; c++) g.nextId = addCountry(g.clubs, g.players, r, c, g.nextId);
  g.nextId = addFreeAgents(g.players, r, g.nextId, 84);
  leagueFixtures(g, r, M.DIVS.map((_, i) => i).slice(2));
  g.seed = r.s; g.version = 2; g.prizes = []; g.euro = [[], [], []]; g.nextEuro = [[], [], []]; g.review = null;
  g.step = 0;
  if (!ended) { seedEuro(g); openCups(g); } // a finished season has no time left for cups
  // play what the rest of the world would already have played by now
  const until = newStep(was);
  for (; g.step < until; g.step++) {
    if (!M.kindAt(g.step)) continue;
    for (const c of g.clubs) if (c.id !== g.user) autoPick(g, c);
    playRest(g); if (!ended) settleCups(g);
    for (const p of g.players) p.fit = Math.min(100, p.fit + 30);
  }
  for (const [p, s] of theirs) Object.assign(p, s);
  if (ended) {
    g.nextEuro = euroPlaces(g);
    for (let c = 1; c < M.COUNTRIES.length; c++) { const up = table(g, c * 2 + 1).slice(0, 2), down = table(g, c * 2).slice(-2); for (const x of up) g.clubs[x.club].div = c * 2; for (const x of down) g.clubs[x.club].div = c * 2 + 1; }
  }
  for (const c of g.clubs) if (c.id !== g.user) autoPick(g, c);
  news(g, 'info', `The football world has grown: five countries, cups and continental competitions.${!ended && until > M.CUP_STEPS[0] ? ' Cup matches from earlier this season were played for you.' : ''}`);
  return g;
}
