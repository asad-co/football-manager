// Checks that every match length setting gives similar goals, cards, tiredness and upsets, and really lasts as long as it says.
import { fileURLToPath } from 'node:url';
import { DT, FINISHING, Match, playSeconds } from '../src/engine';
import { newGame, player } from '../src/world';
import { pool } from './pool';
const LEN = (process.env.ONLY ?? '3,5,10,20').split(',').map(Number), N = Number(process.env.N ?? 14), J = 12, KEYS = ['goals', 'shots', 'on', 'yellow', 'red', 'hurt', 'subs', 'energy', 'rating', 'draw', 'favourite wins', 'underdog wins', 'real minutes'];
if (process.env.FIN) for (const [i, row] of (JSON.parse(process.env.FIN) as [number, number, number, number][]).entries()) FINISHING[i] = row;
if (process.env.JOB) {
  const j = Number(process.env.JOB), g = newGame(0, 700 + j), s = (id: number) => { const c = g.clubs[id]; return { club: id, name: c.short, tactic: c.tactic, xi: c.lineup.map(i => player(g, i)), bench: c.bench.map(i => player(g, i)), ai: true }; };
  console.log(JSON.stringify(LEN.map(len => {
    const t = KEYS.map(() => 0);
    for (let i = 0; i < N; i++) {
      const a = (i * 7 + j) % 24, b = (a + 6 + (i * 5 + j) % 12) % 24, m = new Match(s(a), s(b), i * 991 + j, { seconds: playSeconds(len) }); let n = 0; while (!m.finished) { m.tick(); n++; }
      const e = m.everyone(), d = Math.sign(m.score[0] - m.score[1]) * Math.sign(g.clubs[a].rep - g.clubs[b].rep);
      [m.score[0] + m.score[1], m.stats[0].shots + m.stats[1].shots, m.stats[0].on + m.stats[1].on, m.stats[0].yellow + m.stats[1].yellow, m.stats[0].red + m.stats[1].red, e.filter(q => q.hurt).length, 10 - m.subsLeft[0] - m.subsLeft[1], m.all().filter(q => q.mins > 400).reduce((x, q, _, z) => x + q.energy / z.length, 0), e.reduce((x, q) => x + q.rating / e.length, 0), +(d === 0), +(d > 0), +(d < 0), n * DT / 60].forEach((v, k) => (t[k] += v));
    }
    return t;
  })));
} else { const rs = await pool<number[][]>(fileURLToPath(import.meta.url), J); LEN.forEach((l, i) => console.log(`${l} min:`.padEnd(8), KEYS.map((k, q) => `${k} ${(rs.reduce((s, r) => s + r[i][q], 0) / N / J).toFixed(2)}`).join('  '))); console.log(`${N * J} matches each`); }
