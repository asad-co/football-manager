// Plays many matches and prints averages, to check that results look like football.
import { fileURLToPath } from 'node:url';
import { Match, type Setup } from '../src/engine';
import { newGame, player } from '../src/world';
import { STYLES, makeTactic, type Game } from '../src/model';
import { pool } from './pool';
const N = Number(process.env.N ?? 60), STY = STYLES.map(s => s.name);
type Res = { row: Record<string, number>; gap: number[][]; sty: Record<string, number[]>; ms: number };
const setup = (g: Game, id: number): Setup => { const c = g.clubs[id]; return { club: id, name: c.short, tactic: c.tactic, xi: c.lineup.map(i => player(g, i)), bench: c.bench.map(i => player(g, i)), ai: true }; };
if (process.env.JOB) {
  const j = Number(process.env.JOB), g = newGame(0, 1000 + j), t0 = performance.now();
  const row: Record<string, number> = {}, gap: number[][] = [], sty: Record<string, number[]> = {};
  const add = (k: string, v: number) => (row[k] = (row[k] ?? 0) + v);
  for (let i = 0; i < N; i++) {
    const a = (i * 7 + j) % 24, b = (a + 1 + (i * 5 + (i >> 2)) % 23) % 24;
    const m = new Match(setup(g, a), setup(g, b), i * 991 + j); m.runToEnd();
    add('goals', m.score[0] + m.score[1]); add('homeWin', +(m.score[0] > m.score[1])); add('draw', +(m.score[0] === m.score[1]));
    for (const s of m.stats) for (const k of ['shots', 'on', 'xg', 'pass', 'ok', 'fouls', 'corners', 'tackles', 'yellow', 'red'] as const) add(k, s[k]);
    const all = m.everyone(); add('rating', all.reduce((s, p) => s + p.rating, 0) / all.length); add('energy', m.all().reduce((s, p) => s + p.energy, 0) / m.all().length);
    gap.push([g.clubs[a].rep - g.clubs[b].rep, Math.sign(m.score[0] - m.score[1])]);
    // style test: same squads, one side changes style against a balanced mirror
    const st = STY[i % STY.length], h = setup(g, a), o = setup(g, a); const side = i % 2;
    h.tactic = makeTactic('4-3-3', side ? 'Balanced' : st); o.tactic = makeTactic('4-3-3', side ? st : 'Balanced');
    const q = new Match(h, o, i * 77 + j); q.runToEnd(); const f = q.score[side], ag = q.score[1 - side];
    (sty[st] ??= [0, 0, 0, 0]); sty[st][0]++; sty[st][1] += f; sty[st][2] += ag; sty[st][3] += f > ag ? 3 : f === ag ? 1 : 0;
  }
  console.log(JSON.stringify({ row, gap, sty, ms: (performance.now() - t0) / N / 2 } satisfies Res));
} else {
  const J = 6, rs = await pool<Res>(fileURLToPath(import.meta.url), J), n = J * N;
  const row: Record<string, number> = {}; for (const r of rs) for (const k in r.row) row[k] = (row[k] ?? 0) + r.row[k];
  console.log(`${n} matches, ${(rs.reduce((s, r) => s + r.ms, 0) / J).toFixed(0)} ms each (both teams combined, per match):`);
  console.log(Object.entries(row).map(([k, v]) => `${k} ${(v / n).toFixed(2)}`).join('  '), ` pass% ${(100 * row.ok / row.pass).toFixed(0)}`);
  const gap = rs.flatMap(r => r.gap);
  for (const [lo, hi] of [[-99, -10], [-10, -4], [-4, 4], [4, 10], [10, 99]]) { const s = gap.filter(q => q[0] >= lo && q[0] < hi); const p = (v: number) => (100 * s.filter(q => q[1] === v).length / s.length).toFixed(0); console.log(`home rep advantage ${lo}..${hi}: W ${p(1)}% D ${p(0)}% L ${p(-1)}%  (n=${s.length})`); }
  for (const st of STY) { const a = [0, 0, 0, 0]; for (const r of rs) r.sty[st]?.forEach((v, i) => (a[i] += v)); console.log(`${st.padEnd(13)} vs mirror: for ${(a[1] / a[0]).toFixed(2)} against ${(a[2] / a[0]).toFixed(2)} pts ${(a[3] / a[0]).toFixed(2)} (n=${a[0]})`); }
}
