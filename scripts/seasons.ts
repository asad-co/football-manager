// Job 0 plays one full season through the real match engine. The others run many seasons with quick scorelines to check money, squads and ages stay healthy.
import { fileURLToPath } from 'node:url';
import { newGame, squad, table, autoPick, wageBill } from '../src/world';
import * as S from '../src/season';
import * as M from '../src/model';
import { pool } from './pool';
const YEARS = Number(process.env.YEARS ?? 10);
if (process.env.JOB) {
  const j = Number(process.env.JOB), g = newGame(j * 5, 77 + j), real = j === 0, out: string[] = [], bad: string[] = [];
  let deals = 0; const t0 = performance.now();
  for (let y = 0; y < (real ? 1 : YEARS); y++) {
    while (g.step < M.LAST_STEP) {
      autoPick(g, g.clubs[g.user]);
      if (M.isMatchStep(g.step)) for (const f of g.fixtures.filter(f => f.step === g.step)) { if (real) { const m = S.makeMatch(g, f, true); m.runToEnd(); if (!m.finished) bad.push('unfinished match'); S.applyMatch(g, f, m); } else S.quickResult(g, f); }
      const own = new Map(g.players.map(p => [p.id, p.club])); S.advance(g);
      if (M.windowOpen(g.step)) deals += g.players.filter(p => own.has(p.id) && own.get(p.id) !== p.club).length;
      for (const c of g.clubs) { const n = squad(g, c.id).length; if (n < 13 || n > 32) bad.push(`${c.name} squad ${n} step ${g.step}`); if (!Number.isFinite(c.balance)) bad.push('NaN balance'); }
      if (g.step < M.LAST_STEP && g.clubs.some(c => new Set(c.lineup.filter(Boolean)).size !== c.lineup.filter(Boolean).length)) bad.push('duplicate in line-up');
    }
    if (real) for (const d of [0, 1]) for (const r of table(g, d)) out.push(`${g.clubs[r.club].short.padEnd(12)} rep ${g.clubs[r.club].rep.toFixed(0)} P${r.p} W${r.w} D${r.d} L${r.l} ${r.gf}-${r.ga} ${r.pts}`);
    if (real) { out.push('top scorers: ' + [...g.players].sort((a, b) => b.stats.goals - a.stats.goals).slice(0, 5).map(p => `${p.name} ${p.type} ${p.stats.goals}`).join(', ')); const by: Record<string, number> = {}; for (const p of g.players) by[p.pos] = (by[p.pos] ?? 0) + p.stats.goals; out.push('goals by position: ' + JSON.stringify(by)); }
    if (real || y === 0 || y === YEARS - 1) { const q = (d: number) => { const cs = g.clubs.filter(c => c.div === d), ps = g.players.filter(p => p.club !== null && g.clubs[p.club].div === d); return `div${d + 1} ovr ${(ps.reduce((s, p) => s + M.ovr(p), 0) / ps.length).toFixed(1)} age ${(ps.reduce((s, p) => s + p.age, 0) / ps.length).toFixed(1)} squad ${(ps.length / 12).toFixed(1)} bal ${M.money(Math.min(...cs.map(c => c.balance)))}..${M.money(Math.max(...cs.map(c => c.balance)))}`; }; const u = g.clubs[g.user]; out.push(`job${j} year ${y + 1}: ${q(0)} | ${q(1)} | user ${u.short} passive: ${M.money(u.balance)} wages ${M.money(wageBill(g, u.id))}/${M.money(u.wageCap)} | deals so far ${deals} | players ${g.players.length}`); }
    S.startNextSeason(g);
  }
  console.log(JSON.stringify({ out, bad: [...new Set(bad)].slice(0, 8), s: ((performance.now() - t0) / 1000).toFixed(1) }));
} else for (const r of await pool<{ out: string[]; bad: string[]; s: string }>(fileURLToPath(import.meta.url), 4)) { console.log(r.out.join('\n')); console.log(r.bad.length ? 'PROBLEMS: ' + r.bad.join('; ') : 'no problems', `(${r.s}s)\n`); }
