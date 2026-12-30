// Effect of each tactic slider alone at its extremes, against an otherwise identical team.
import { fileURLToPath } from 'node:url';
import { Match } from '../src/engine';
import { newGame, player } from '../src/world';
import { makeTactic, type Sliders } from '../src/model';
import { pool } from './pool';
const keys: (keyof Sliders)[] = ['mentality', 'press', 'tempo', 'width', 'line', 'passing'], only = process.env.ONLY?.split(','), cases = keys.filter(k => !only || only.includes(k)).flatMap(k => [1, 5].map(v => [k, v] as const));
const N = Number(process.env.N ?? 18), J = 6; type R = number[][];
if (process.env.JOB) {
  const j = Number(process.env.JOB), g = newGame(0, 500 + j), out: R = cases.map(() => [0, 0, 0]);
  for (let i = 0; i < N; i++) cases.forEach(([k, v], ci) => {
    const c = g.clubs[(i * 5 + j + ci) % 24], side = (i + j) % 2;
    const mk = (mod: boolean) => ({ club: c.id, name: c.short, tactic: { ...makeTactic('4-3-3', 'Balanced'), ...(mod ? { [k]: v } : {}) }, xi: c.lineup.map(q => player(g, q)), bench: c.bench.map(q => player(g, q)), ai: true });
    const m = new Match(mk(side === 0), mk(side === 1), i * 313 + j * 17 + ci); m.runToEnd();
    const f = m.score[side], a = m.score[1 - side]; out[ci][0] += f; out[ci][1] += a; out[ci][2] += f > a ? 3 : f === a ? 1 : 0;
  });
  console.log(JSON.stringify(out));
} else {
  const rs = await pool<R>(fileURLToPath(import.meta.url), J), n = N * J;
  cases.forEach(([k, v], i) => { const t = [0, 1, 2].map(q => rs.reduce((s, r) => s + r[i][q], 0) / n); console.log(`${k} ${v}`.padEnd(13), `for ${t[0].toFixed(2)} against ${t[1].toFixed(2)} pts ${t[2].toFixed(2)}`); });
  console.log(`n=${n} per row; an even match-up is about 1.37 pts`);
}
