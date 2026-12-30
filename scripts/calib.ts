// Fits the quick scoreline model in season.ts to the real match engine: how goals depend on the rating gap between two line-ups.
import { fileURLToPath } from 'node:url';
import { Match } from '../src/engine';
import { newGame, player } from '../src/world';
import { ratingAt, slotPos } from '../src/model';
import { pool } from './pool';
type R = { d: number; h: number; a: number; en: number[]; hurt: number; y: number; r: number }[];
if (process.env.JOB) {
  const j = Number(process.env.JOB), g = newGame(0, 300 + j), out: R = [];
  const s = (id: number) => { const c = g.clubs[id]; return { club: id, name: c.short, tactic: c.tactic, xi: c.lineup.map(i => player(g, i)), bench: c.bench.map(i => player(g, i)), ai: true }; };
  const str = (id: number) => { const c = g.clubs[id]; return c.lineup.reduce((t, i, k) => t + ratingAt(player(g, i), slotPos(c.tactic, k)), 0) / 11; };
  for (let i = 0; i < Number(process.env.N ?? 120); i++) {
    const a = (i * 7 + j) % 24, b = (a + 1 + (i * 5 + (i >> 2)) % 23) % 24, m = new Match(s(a), s(b), i * 991 + j); m.runToEnd();
    const e = m.everyone(); out.push({ d: str(a) - str(b), h: m.score[0], a: m.score[1], en: m.all().filter(q => q.slot && q.mins > 400).map(q => q.energy), hurt: e.filter(q => q.hurt).length, y: e.reduce((t, q) => t + q.yellow, 0), r: e.filter(q => q.red).length });
  }
  console.log(JSON.stringify(out));
} else {
  const all = (await pool<R>(fileURLToPath(import.meta.url), 6)).flat(), n = all.length;
  // log-linear Poisson fit: home = exp(h + k d), away = exp(a - k d)
  let H = .2, A = .1, K = .03; for (let it = 0; it < 4000; it++) { let gh = 0, ga = 0, gk = 0; for (const m of all) { const eh = m.h - Math.exp(H + K * m.d), ea = m.a - Math.exp(A - K * m.d); gh += eh; ga += ea; gk += (eh - ea) * m.d; } H += gh / n * .05; A += ga / n * .05; K += gk / n * .0003; }
  console.log(`n=${n} home ${Math.exp(H).toFixed(3)} away ${Math.exp(A).toFixed(3)} k ${K.toFixed(4)}`);
  const en = all.flatMap(m => m.en).sort((a, b) => a - b); console.log('energy after 90: p10', en[en.length * .1 | 0], 'median', en[en.length >> 1], 'p90', en[en.length * .9 | 0]);
  console.log('per match: injuries', all.reduce((t, m) => t + m.hurt, 0) / n, 'yellows', all.reduce((t, m) => t + m.y, 0) / n, 'reds', all.reduce((t, m) => t + m.r, 0) / n);
  console.log('draws', all.filter(m => m.h === m.a).length / n);
}
