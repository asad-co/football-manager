// Plays many seasons with quick results to check that competitions, money, squads and ages stay healthy. In job 0 the user's league goes through the real match engine for one season.
import { fileURLToPath } from 'node:url';
import { newGame, squad, table, autoPick, wageBill, playedDiv } from '../src/world';
import * as S from '../src/season';
import * as C from '../src/comps';
import * as M from '../src/model';
import { pool } from './pool';
const YEARS = Number(process.env.YEARS ?? 10);
if (process.env.JOB) {
  const j = Number(process.env.JOB), g = newGame([0, 5, 14, 60][j], 77 + j), real = j === 0, out: string[] = [], bad = new Set<string>();
  S.beginGame(g); let deals = 0, matches = 0, slowest = 0; const t0 = performance.now(), check = (ok: boolean, t: string) => { if (!ok) bad.add(t); };
  const xi = (id: number) => { const c = g.clubs[id]; return squad(g, id).map(M.ovr).sort((a, b) => b - a).slice(0, 11).reduce((s, v) => s + v, 0) / 11 - c.rep; };
  const drops: Record<number, number[]> = {};
  for (let y = 0; y < (real ? 1 : YEARS); y++) {
    for (const c of g.euro) check(new Set(c).size === 15 && c.every(id => M.tierOf(playedDiv(g, id)) === 0), 'continental entrants');
    let tired = 100;
    while (g.step < M.LAST_STEP) {
      autoPick(g, g.clubs[g.user]);
      const today = S.todays(g); check(!!M.kindAt(g.step) === today.length > 0, 'empty match date ' + g.step);
      check(new Set(today.flatMap(f => [f.h, f.a])).size === today.length * 2, 'club plays twice on one date');
      if (real) for (const f of today.filter(f => f.h === g.user || f.a === g.user || (f.kind === 'L' && f.div === playedDiv(g, g.user)))) { const m = S.makeMatch(g, f, true); m.runToEnd(); check(m.finished, 'unfinished match'); S.applyMatch(g, f, m); }
      S.playRest(g); matches += today.length; for (const f of today) check(!M.isKnockout(f) || M.winner(f) !== null, 'knockout with no winner');
      tired = Math.min(tired, g.players.filter(p => p.club !== null && p.club !== g.user && g.clubs[p.club].lineup.includes(p.id)).reduce((s, p, _, a) => s + p.fit / a.length, 0));
      const own = new Map(g.players.map(p => [p.id, p.club])), before = new Map(g.players.map(p => [p, [p.age, M.ovr(p)]])), t = performance.now(); S.advance(g); slowest = Math.max(slowest, performance.now() - t);
      if (g.step === M.LAST_STEP) for (const p of g.players) { const b = before.get(p); if (b) (drops[p.age] ??= []).push(M.ovr(p) - b[1]); }
      if (M.windowOpen(g.step)) deals += g.players.filter(p => own.has(p.id) && own.get(p.id) !== p.club).length;
      for (const c of g.clubs) { const n = squad(g, c.id).length; check(n >= 13 && n <= 32, `squad size ${n}`); check(Number.isFinite(c.balance), 'NaN balance'); }
      if (g.step < M.LAST_STEP) check(g.clubs.every(c => new Set(c.lineup.filter(Boolean)).size === c.lineup.filter(Boolean).length), 'duplicate in line-up');
    }
    M.DIVS.forEach((n, d) => { check(table(g, d).length === 12 && table(g, d).every(r => r.p === 22), n + ' table'); check(g.clubs.filter(c => c.div === d).length === 12, n + ' size after promotion'); check(C.cupWinner(g, 'C', d) !== null, n + ' cup'); });
    for (const c of [0, 1, 2]) { check(C.cupWinner(g, 'E', c) !== null, 'no continental winner'); check(g.nextEuro[c].length === 15, 'qualifiers'); }
    for (const c of [0, 1, 2, 3, 4]) check(C.cupWinner(g, 'S', c) !== null, 'no super cup winner');
    if (real) for (const r of table(g, 0)) out.push(`${g.clubs[r.club].short.padEnd(12)} P${r.p} W${r.w} D${r.d} L${r.l} ${r.gf}-${r.ga} ${r.pts}`);
    if (real) out.push('scorers by league: ' + M.DIVS.map((n, d) => n + ' ' + Math.max(...g.players.filter(p => p.club !== null && playedDiv(g, p.club) === d).map(p => p.stats.lg))).join(', '));
    if (real || y === 0 || y === YEARS - 1 || y === YEARS >> 1) {
      const q = (tier: number) => { const cs = g.clubs.filter(c => M.tierOf(c.div) === tier), ps = g.players.filter(p => p.club !== null && M.tierOf(g.clubs[p.club].div) === tier); return `${tier ? 'B' : 'A'} leagues: best XI ${(cs.reduce((s, c) => s + xi(c.id) + c.rep, 0) / 60).toFixed(1)} (${(cs.reduce((s, c) => s + xi(c.id), 0) / 60).toFixed(1)} v reputation) age ${(ps.reduce((s, p) => s + p.age, 0) / ps.length).toFixed(1)} squad ${(ps.length / 60).toFixed(1)}`; };
      const u = g.clubs[g.user]; out.push(`job${j} year ${y + 1}: ${q(0)} | ${q(1)} | deals ${deals} | lowest average fitness ${tired.toFixed(0)} | ${u.short}: ${M.money(u.balance)}, prizes ${M.money(g.ledger.prize)}, tickets ${M.money(g.ledger.gate)}, tv ${M.money(g.ledger.tv)}, wages ${M.money(wageBill(g, u.id) * 52)} | save ${(JSON.stringify(g).length / 1024).toFixed(0)} KB`);
      out.push('  continental winners: ' + [0, 1, 2].map(c => { const id = C.cupWinner(g, 'E', c)!; return `${g.clubs[id].short} (${M.COUNTRIES[M.countryOf(playedDiv(g, id))].name})`; }).join(', '));
    }
    S.startNextSeason(g);
  }
  if (!real) out.push('  average yearly rating change by age: ' + [20, 25, 29, 31, 32, 33, 34, 35, 36].map(a => `${a}: ${((drops[a] ?? []).reduce((s, v) => s + v, 0) / (drops[a]?.length || 1)).toFixed(1)}`).join('  '));
  console.log(JSON.stringify({ out, bad: [...bad].slice(0, 10), s: `${((performance.now() - t0) / 1000).toFixed(1)}s, ${matches} matches, slowest date change ${slowest.toFixed(0)} ms` }));
} else for (const r of await pool<{ out: string[]; bad: string[]; s: string }>(fileURLToPath(import.meta.url), 4)) { console.log(r.out.join('\n')); console.log(r.bad.length ? 'PROBLEMS: ' + r.bad.join('; ') : 'no problems', `(${r.s})\n`); }
