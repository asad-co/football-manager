// How well set the teams are at the moment each restart is taken.
import { DT, Match, PL, PW } from '../src/engine';
import { newGame, player } from '../src/world';
const g = newGame(0, 1000), s = (id: number) => { const c = g.clubs[id]; return { club: id, name: c.short, tactic: c.tactic, xi: c.lineup.map(i => player(g, i)), bench: c.bench.map(i => player(g, i)), ai: true }; };
const R: Record<string, { n: number; wrong: number; far: number; wait: number; max: number }> = {}; const N = Number(process.env.N ?? 60); let extra = 0, ticks = 0;
for (let i = 0; i < N; i++) {
  const m = new Match(s(i % 24), s((i * 7 + 5) % 24 === i % 24 ? (i + 1) % 24 : (i * 7 + 5) % 24), i); let w = 0, n = 0;
  while (!m.finished) {
    const r = m.restart; m.tick(); n++; if (!r) { w = 0; continue; } w += DT;
    if (m.restart === r) continue; if (m.restart || m.finished || m.halfTime) { w = 0; continue; }
    const k = r.type === 'free' ? ((m.dir(r.team) > 0 ? r.x : PL - r.x) > 72 ? 'free (attacking)' : 'free (elsewhere)') : r.type, q = (R[k] ??= { n: 0, wrong: 0, far: 0, wait: 0, max: 0 });
    const all = m.all().filter(p => p !== r.taker); q.n++; q.wait += w; q.max = Math.max(q.max, w); w = 0;
    q.far += all.filter(p => Math.hypot(p.x - p.tx, p.y - p.ty) > 5).length;
    if (k === 'kickoff') q.wrong += all.filter(p => (p.x - PL / 2) * m.dir(p.team) > 1).length;
    if (k === 'pen') q.wrong += all.filter(p => p.slot && Math.abs(p.x - r.x) < 5.5 && Math.abs(p.y - PW / 2) < 20.2).length;
  }
  ticks += n; extra += n * DT - m.time;
}
for (const k in R) { const q = R[k]; console.log(`${k.padEnd(17)} n=${String(q.n).padEnd(5)} in wrong area ${(q.wrong / q.n).toFixed(1)}  over 5 m from position ${(q.far / q.n).toFixed(1)} of 21  wait ${(q.wait / q.n).toFixed(1)}s (max ${q.max.toFixed(1)})`); }
console.log(`stopped-clock time per match ${(extra / N).toFixed(0)}s, total ${(ticks * DT / N).toFixed(0)}s`);
