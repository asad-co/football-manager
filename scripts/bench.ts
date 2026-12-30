// Times matches in one warm process.
import { Match } from '../src/engine';
import { newGame, player } from '../src/world';
const g = newGame(0, 1000), s = (id: number) => { const c = g.clubs[id]; return { club: id, name: c.short, tactic: c.tactic, xi: c.lineup.map(i => player(g, i)), bench: c.bench.map(i => player(g, i)), ai: true }; };
const ts: number[] = []; for (let i = 0; i < 12; i++) { const t = performance.now(); new Match(s(i), s(i + 12), i).runToEnd(); ts.push(Math.round(performance.now() - t)); }
console.log('ms per match', ts.join(' '));
