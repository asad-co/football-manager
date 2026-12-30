import { Rng, clamp } from './rng';
import * as M from './model';
import type { Club, Game, News, Player, Pos } from './model';
import { autoPick, player, squad, tidyLineup, wageBill } from './world';

const DEPTH: Record<Pos, number> = { GK: 2, CB: 4, FB: 4, DM: 2, CM: 3, AM: 2, WG: 3, ST: 3 };
const STARTERS: Record<Pos, number> = { GK: 1, CB: 2, FB: 2, DM: 1, CM: 2, AM: 1, WG: 2, ST: 1 };
export const MAX_SQUAD = 30, MIN_SQUAD = 15;

export function withRng<X>(g: Game, f: (r: Rng) => X): X { const r = new Rng(g.seed); const x = f(r); g.seed = r.s; return x; }
export const news = (g: Game, kind: News['kind'], text: string) => { g.news.unshift({ step: g.step, year: g.year, text, kind }); g.news.length = Math.min(g.news.length, 120); };
const wobble = (p: Player) => ((p.id * 7919) % 100) / 100;

/** What the owning club wants for a player. */
export function askPrice(g: Game, p: Player) {
  if (p.club === null) return 0;
  const better = squad(g, p.club).filter(q => q.pos === p.pos && M.ovr(q) > M.ovr(p)).length;
  let k = 1 + wobble(p) * .15 + (better < STARTERS[p.pos] ? .3 : 0) + (p.age <= 21 && p.pot - M.ovr(p) > 6 ? .15 : 0);
  if (p.listed) k = .8 + wobble(p) * .12;
  return M.nice(M.value(p) * k);
}
export const wageDemand = (g: Game, p: Player, to: Club) => {
  const from = p.club === null ? null : g.clubs[p.club];
  const step = from ? clamp((from.rep - to.rep) * .015, 0, .35) : 0;
  return Math.round(Math.max(p.wage * (from ? 1.06 : .8), M.fairWage(M.ovr(p))) * (1 + step) / 50) * 50;
};
/** Why a player won't join, or null if they would. */
export function refusal(p: Player, to: Club) {
  if (M.ovr(p) > to.rep + 10) return `${p.name} wants to play for a bigger club.`;
  return null;
}
export function buyBlock(g: Game, p: Player): string | null {
  const c = g.clubs[g.user];
  if (p.club !== null && !M.windowOpen(g.step)) return 'The transfer window is closed. You can still sign free agents.';
  if (squad(g, c.id).length >= MAX_SQUAD) return `Your squad is full (${MAX_SQUAD} players). Sell or release someone first.`;
  if (p.club !== null && squad(g, p.club).length <= MIN_SQUAD) return `${g.clubs[p.club].name} have too few players to sell.`;
  if (g.talks[p.id]?.blocked) return 'Talks have broken down until the next window.';
  return refusal(p, c);
}
export function bid(g: Game, p: Player, fee: number): { r: 'accept' | 'counter' | 'reject'; ask: number } {
  const ask = askPrice(g, p), t = (g.talks[p.id] ??= { bids: 0, blocked: false });
  if (fee >= ask * .98) return { r: 'accept', ask };
  if (++t.bids >= 4) { t.blocked = true; return { r: 'reject', ask }; }
  return { r: fee >= ask * .72 ? 'counter' : 'reject', ask };
}
export function signPlayer(g: Game, p: Player, fee: number, wage: number): string | null {
  const c = g.clubs[g.user], stop = buyBlock(g, p);
  if (stop) return stop;
  if (fee > c.balance) return `You only have ${M.money(c.balance)}.`;
  if (wageBill(g, c.id) + wage > c.wageCap) return `That would break your ${M.money(c.wageCap)} a week wage cap.`;
  if (fee < askPrice(g, p) * .98) return 'The fee has not been agreed.';
  if (wage < wageDemand(g, p, c)) return 'The wage has not been agreed.';
  move(g, p, c.id, fee, wage);
  return null;
}
export function move(g: Game, p: Player, to: number, fee: number, wage: number) {
  const from = p.club; if (from !== null) { g.clubs[from].balance += fee; if (from === g.user) g.ledger.sales += fee; }
  g.clubs[to].balance -= fee; if (to === g.user) g.ledger.buys += fee;
  p.club = to; p.wage = wage; p.listed = false; g.offers = g.offers.filter(o => o.player !== p.id);
  if (from !== null) tidyLineup(g, g.clubs[from]);
  const mine = from === g.user || to === g.user, big = fee > 4e6;
  if (mine || big) news(g, 'deal', `${p.name} (${p.pos}, ${M.ovr(p)}) joins ${g.clubs[to].name}${from === null ? ' on a free' : ` from ${g.clubs[from].name} for ${M.money(fee)}`}.`);
}
export const releaseCost = (p: Player) => M.nice(p.wage * 12);
export function release(g: Game, p: Player): string | null {
  const c = g.clubs[g.user];
  if (squad(g, c.id).length <= MIN_SQUAD) return `You need at least ${MIN_SQUAD} players.`;
  if (c.balance < releaseCost(p)) return `Releasing ${p.name} costs ${M.money(releaseCost(p))}, which you can't afford.`;
  c.balance -= releaseCost(p); g.ledger.wages += releaseCost(p); p.club = null; p.listed = false; tidyLineup(g, c);
  g.offers = g.offers.filter(o => o.player !== p.id);
  news(g, 'deal', `${p.name} has been released.`); return null;
}
export function answerOffer(g: Game, id: number, act: 'accept' | 'reject' | 'raise'): string {
  const o = g.offers.find(x => x.id === id); if (!o) return 'That offer has gone.';
  const p = player(g, o.player), b = g.clubs[o.from];
  if (act === 'reject') { g.offers = g.offers.filter(x => x !== o); return `You turned down ${b.name}.`; }
  if (act === 'raise') {
    if (o.max > o.fee * 1.03) { o.fee = M.nice(o.max); o.max = o.fee; return `${b.name} raise their offer to ${M.money(o.fee)}. That's their limit.`; }
    g.offers = g.offers.filter(x => x !== o); return `${b.name} walk away from the deal.`;
  }
  if (squad(g, g.user).length <= MIN_SQUAD) return `You need at least ${MIN_SQUAD} players. Sign someone first.`;
  if (!M.windowOpen(g.step)) return 'The transfer window is closed.';
  move(g, p, b.id, o.fee, Math.max(p.wage, M.fairWage(M.ovr(p)))); return `${p.name} sold to ${b.name} for ${M.money(o.fee)}.`;
}

/** One round of AI transfer activity plus fresh offers for the user's players. */
export function aiMarket(g: Game) {
  withRng(g, r => {
    for (const c of r.shuffle(g.clubs.filter(c => c.id !== g.user))) {
      const mine = squad(g, c.id);
      for (const p of mine) p.listed = mine.length > 24 ? mine.filter(q => q.pos === p.pos && M.ovr(q) > M.ovr(p)).length >= DEPTH[p.pos] : p.listed && mine.length > 21;
      if (mine.length > 27 || !r.chance(.55)) continue;
      const need = M.POSITIONS.map(pos => {
        const have = mine.filter(p => p.pos === pos).map(M.ovr).sort((a, b) => b - a), n = STARTERS[pos];
        const lvl = have.slice(0, n).reduce((s, v) => s + v, 0) / n;
        return { pos, floor: have[n - 1] ?? 0, score: (have.length < DEPTH[pos] ? 8 : 0) + c.rep - lvl + r.gauss(2), short: have.length < DEPTH[pos] };
      }).sort((a, b) => b.score - a.score)[0];
      const bill = wageBill(g, c.id);
      const best = g.players.filter(p => p.pos === need.pos && p.club !== c.id && p.club !== g.user && M.ovr(p) >= (need.short ? c.rep - 9 : need.floor + 2) && !refusal(p, c) && (p.club === null || squad(g, p.club).length > 19))
        .map(p => ({ p, fee: askPrice(g, p), wage: wageDemand(g, p, c) }))
        .filter(d => d.fee <= c.balance * .75 && bill + d.wage <= c.wageCap)
        .sort((a, b) => score(b) - score(a))[0];
      function score(d: { p: Player; fee: number }) { return M.ovr(d.p) + Math.max(0, d.p.pot - M.ovr(d.p)) * .25 - Math.max(0, d.p.age - 28) - d.fee / (c.balance + 1) * 7; }
      if (best) { move(g, best.p, c.id, best.fee, best.wage); }
    }
    // offers for the user's players
    g.offers = [];
    for (const p of squad(g, g.user)) {
      if (!r.chance(p.listed ? .6 : .045)) continue;
      const v = M.value(p), fee = M.nice(v * (p.listed ? r.range(.72, 1.02) : r.range(.95, 1.3)));
      const buyers = g.clubs.filter(c => c.id !== g.user && c.balance * .8 > fee && Math.abs(M.ovr(p) - c.rep) < 9 && squad(g, c.id).length < 28);
      if (buyers.length) { const b = r.pick(buyers); g.offers.push({ id: g.nextId++, player: p.id, from: b.id, fee, max: Math.min(b.balance, fee * r.range(1, 1.28)) }); news(g, 'deal', `${b.name} offer ${M.money(fee)} for ${p.name}.`); }
    }
  });
  for (const c of g.clubs) if (c.id !== g.user) autoPick(g, c);
}
