import * as M from '../model';
import type { Fixture, Game } from '../model';
import * as C from '../comps';
import * as S from '../season';
import { groupTable, playedDiv, table, wageBill, type Row } from '../world';
import { crest, ord } from './bits';

export const clubLine = (g: Game, id: number, size = 20) => `<span class="cl">${crest(g.clubs[id], size)}${g.clubs[id].short}</span>`;
/** Coloured edge for a league position: continental places, promotion or relegation. */
const zone = (d: number, i: number) => M.tierOf(d) ? (i < 2 ? 'up' : '') : i < 9 ? 'e' + Math.floor(i / 3) : i > 9 ? 'down' : '';
export const zoneKey = (d: number) => `<p class="key">${M.tierOf(d) ? '<i class="up"></i>Promoted' : M.EUROS.map((n, i) => `<i class="e${i}"></i>${n}`).join('') + '<i class="down"></i>Relegated'}</p>`;
export function tableHtml(g: Game, rows: Row[], off: number, d: number | null, small = false, through = 0) {
  return `<table class="lg"><thead><tr><th></th><th>Club</th><th>P</th>${small ? '' : '<th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th>'}<th>GD</th><th>Pts</th>${small ? '' : '<th>Form</th>'}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.club === g.user ? 'me' : ''} ${d === null ? (i < through ? 'up' : '') : zone(d, i + off)}"><td>${i + off + 1}</td><td>${clubLine(g, r.club)}</td><td>${r.p}</td>${small ? '' : `<td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf}</td><td>${r.ga}</td>`}<td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td><b>${r.pts}</b></td>${small ? '' : `<td class="form">${r.form.slice(-5).map(x => `<i class="${x}">${x}</i>`).join('')}</td>`}</tr>`).join('')}</tbody></table>`;
}
const pens = (f: Fixture) => f.pens ? `<small>${f.pens[0]}–${f.pens[1]} pens</small>` : f.aet ? '<small>extra time</small>' : '';
export const resultList = (g: Game, fs: Fixture[]) => `<ul class="res">${fs.map(f => `<li class="${f.h === g.user || f.a === g.user ? 'me' : ''}"><span>${clubLine(g, f.h)}</span><b>${M.scoreText(f)}${pens(f)}</b><span>${clubLine(g, f.a)}</span></li>`).join('')}</ul>`;

/** Whether you are at home, from your side of the fixture. */
export const venue = (g: Game, f: Fixture) => f.neutral ? 'Neutral' : f.h === g.user ? 'Home' : 'Away';
export const venueLine = (g: Game, f: Fixture) => f.neutral ? 'You play on neutral ground' : f.h === g.user ? `You play at home, at ${g.clubs[f.h].stadium}` : `You play away, at ${g.clubs[f.a === g.user ? f.h : f.a].stadium}`;
export const venueTag = (g: Game, f: Fixture) => `<span class="ven ${venue(g, f).toLowerCase()}">${venue(g, f)}</span>`;
// ---------- fixtures
export function fixturesPage(g: Game) {
  const mine = g.fixtures.filter(f => f.h === g.user || f.a === g.user).sort((a, b) => a.step - b.step), left = mine.filter(f => f.hg === undefined), done = mine.filter(f => f.hg !== undefined).reverse(), place = new Map<number, number>(), pd = playedDiv(g, g.user);
  const t = table(g, pd); if (t.some(r => r.p)) t.forEach((r, i) => place.set(r.club, i + 1));
  const day = (f: Fixture) => M.dayDate(g.year, f.step).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), opp = (f: Fixture) => f.h === g.user ? f.a : f.h;
  const row = (f: Fixture, next: boolean) => {
    const o = opp(f), us = f.h === g.user ? f.hg! : f.ag!, them = f.h === g.user ? f.ag! : f.hg!, w = M.winner(f), r = w === g.user ? 'W' : w === null ? 'D' : 'L';
    return `<tr class="${next ? 'me' : ''}"><td>${day(f)}${next ? ' <small>Next</small>' : ''}</td><td>${venueTag(g, f)}</td><td>${clubLine(g, o)}${f.hg === undefined && place.has(o) ? ` <small>${ord(place.get(o)!)}</small>` : ''}</td><td>${M.compName(f)}<small> ${M.roundName(f).toLowerCase()}</small></td>${f.hg === undefined ? '' : `<td class="form"><i class="${r}">${r}</i> <b>${us}–${them}</b>${f.pens ? ` <small>${f.h === g.user ? f.pens.join('–') : [...f.pens].reverse().join('–')} pens</small>` : f.aet ? ' <small>extra time</small>' : ''}</td>`}</tr>`;
  };
  const head = (res: boolean) => `<thead><tr><th>Date</th><th>Where</th><th>Opponent</th><th>Competition</th>${res ? '<th>Result</th>' : ''}</tr></thead>`;
  return `<h2>Fixtures <small>${left.length} to play, ${done.length} played</small></h2><div class="grid"><section class="scroll"><h3>Coming up</h3>${left.length ? `<table class="lg fx">${head(false)}<tbody>${left.map((f, i) => row(f, i === 0)).join('')}</tbody></table><p class="hint">Later cup rounds are added here once you reach them.</p>` : '<p class="hint">No matches left this season.</p>'}</section>
  <section class="scroll"><h3>Results <small>your goals first</small></h3>${done.length ? `<table class="lg fx">${head(true)}<tbody>${done.map(f => row(f, false)).join('')}</tbody></table>` : '<p class="hint">You haven\'t played yet.</p>'}</section></div>`;
}

// ---------- cups
export type CupPick = { kind: 'C' | 'S' | 'E'; div: number };
export function cupsPage(g: Game, pick: CupPick, country: number) {
  const chip = (p: CupPick, n: string) => `<button data-act="cup" data-v="${p.kind}${p.div}" aria-pressed="${p.kind === pick.kind && p.div === pick.div}">${n}</button>`;
  const top = `<div class="picks"><div class="chips">${M.EUROS.map((n, i) => chip({ kind: 'E', div: i }, n)).join('')}</div><div class="chips"><label>Country <select data-chg="cupCountry">${M.COUNTRIES.map((c, i) => `<option value="${i}" ${i === country ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>${chip({ kind: 'C', div: country * 2 }, M.cupName(country * 2))}${chip({ kind: 'C', div: country * 2 + 1 }, M.cupName(country * 2 + 1))}${chip({ kind: 'S', div: country }, M.superName(country))}</div></div>`;
  const fs = C.fixturesOf(g, pick.kind, pick.div), name = pick.kind === 'E' ? M.EUROS[pick.div] : pick.kind === 'C' ? M.cupName(pick.div) : M.superName(pick.div);
  const won = C.cupWinner(g, pick.kind, pick.div), head = `<h2>${name}</h2>${won !== null ? `<p class="won">${crest(g.clubs[won], 34)} <b>${g.clubs[won].name}</b> are the winners.</p>` : ''}`;
  const ties = (list: Fixture[], empty: string) => list.length ? list.map(f => { const w = M.winner(f), side = (id: number, i: number) => `<div class="${w === id ? 'w' : ''} ${id === g.user ? 'mine' : ''}">${clubLine(g, id, 18)}<b>${f.hg === undefined ? '' : (i ? f.ag : f.hg) + (f.pens ? ` (${f.pens[i]})` : '')}</b></div>`; return `<div class="tie">${side(f.h, 0)}${side(f.a, 1)}</div>`; }).join('') : `<p class="hint">${empty}</p>`;
  const bracket = (rounds: [string, number, number][]) => `<section class="wide"><div class="rounds r${rounds.length}">${rounds.map(([n, step, rd]) => `<div><h4>${n} <small>${M.dateOf(g, step)}</small></h4>${ties(fs.filter(f => f.rd === rd), 'Not drawn yet.')}</div>`).join('')}</div></section>`;
  if (pick.kind === 'S') return top + head + `<div class="grid"><section><h4>One match, neutral ground <small>${M.dateOf(g, M.SUPER_STEP)}</small></h4>${ties(fs, `The winners of the ${M.cupName(pick.div * 2)} and the ${M.cupName(pick.div * 2 + 1)} meet here.`)}</section></div>`;
  if (!fs.length) return top + head + '<p class="hint">There are no matches in this competition this season. It starts next summer.</p>';
  if (pick.kind === 'C') return top + head + `<div class="grid">${bracket(M.CUP_ROUNDS.map((n, i) => [n, M.CUP_STEPS[i], i]))}</div><p class="hint">For the 12 clubs in the ${M.DIVS[pick.div]}. The four with the best reputation skip the first round. Level matches go to 30 minutes of extra time, then penalties.</p>`;
  const mine = fs.filter(f => f.rd < 5 && (f.h === g.user || f.a === g.user));
  return top + head + `<div class="grid three">${[0, 1, 2].map(i => `<section><h3>Group ${'ABC'[i]}</h3>${tableHtml(g, groupTable(g, pick.div, i), 0, null, true, 2)}</section>`).join('')}</div><div class="grid">${bracket([5, 6, 7].map(rd => [M.euroRound(rd), M.EURO_STEPS[rd], rd]))}${mine.length ? `<section><h3>Your group matches</h3>${resultList(g, mine)}</section>` : ''}</div>
  <p class="hint">For the clubs that finished ${['in the top three', '4th to 6th', '7th to 9th'][pick.div]} of the five top leagues last season. The top two in each group and the two best third-placed clubs reach the quarter-finals.</p>`;
}

// ---------- finances
export function financesPage(g: Game) {
  const c = g.clubs[g.user], l = g.ledger, f = S.forecast(g), div = playedDiv(g, c.id), A = div & ~1, B = A + 1, done = g.step === M.LAST_STEP, started = table(g, div).some(r => r.p);
  const r = (n: string, v: number, note = '') => `<div><dt>${n}${note ? `<small>${note}</small>` : ''}</dt><dd class="${v < 0 ? 'neg' : ''}">${M.money(v)}</dd></div>`;
  const euro = g.euro.findIndex(e => e.includes(c.id)), m = [0, 1, 2].map(C.euroMoney), cups = [C.cupMoney(A), C.cupMoney(B)], sup = C.superMoney(M.countryOf(div));
  const hot = (on: boolean) => on ? ' class="mycol"' : '', money = (v: number, on: boolean) => `<td${hot(on)}>${M.money(v)}</td>`;
  const where = (i: number) => i < 9 ? M.EUROS[Math.floor(i / 3)] : i > 9 ? 'Relegated' : '';
  const euroRows: [string, (x: ReturnType<typeof C.euroMoney>) => number][] = [['Qualifying', x => x.entry], ['Each group win', x => x.win], ['Each group draw', x => x.draw], ['Reaching the quarter-final', x => x.reach[0]], ['Reaching the semi-final', x => x.reach[1]], ['Reaching the final', x => x.reach[2]], ['Winning it', x => x.champion], ['Most you can earn', x => x.entry + x.win * 4 + x.reach[0] + x.reach[1] + x.reach[2] + x.champion]];
  return `<h2>Finances</h2><div class="grid"><section><h3>This season so far</h3><dl class="led">${r('Tickets', l.gate)}${r('TV and sponsors', l.tv)}${r('Prize money', l.prize)}${r('Player sales', l.sales)}${r('Player signings', -l.buys)}${r('Wages', -l.wages)}<hr>${r('Money in the bank', c.balance)}</dl></section>
  <section><h3>Expected by the end of the season</h3>${done ? '<p>The season is over and all prize money has been paid.</p>' : `<dl class="led">${r('In the bank now', c.balance)}${r('Tickets', f.gate, `${f.homes} home ${f.homes === 1 ? 'match' : 'matches'} left`)}${r('TV and sponsors', f.tv)}${r('League prize', f.league, started ? `if you finish ${ord(f.pos)}, where you are now` : `if you finish ${ord(f.pos)}, as expected for your reputation`)}${r('Wages', -f.wages, `${M.money(wageBill(g, c.id))} a week`)}<hr>${r('Expected balance', f.end)}</dl><p class="hint">Future transfers and cup winnings are not included, so a good cup run is extra.</p>`}</section>
  <section><h3>League prize money</h3><table class="lg"><thead><tr><th></th><th>${M.DIVS[A]}</th><th>Next season</th><th>${M.DIVS[B]}</th><th>Next season</th></tr></thead><tbody>${[...Array(12).keys()].map(i => { const at = i + 1 === f.pos; return `<tr><td>${ord(i + 1)}</td>${money(C.leaguePrize(A, i + 1), at && div === A)}<td>${where(i)}</td>${money(C.leaguePrize(B, i + 1), at && div === B)}<td>${i < 2 ? 'Promoted' : ''}</td></tr>`; }).join('')}</tbody></table><p class="hint">Paid at the end of the season. The highlighted amount is ${done ? 'where you finished' : started ? 'your position now' : 'your expected finish'}.</p></section>
  <section><h3>Prize money received</h3>${g.prizes.length ? `<dl class="led">${[...g.prizes].reverse().map(p => r(p.label, p.amount, M.dateOf(g, p.step))).join('')}<hr>${r('Total', g.ledger.prize)}</dl>` : '<p class="hint">Nothing yet.</p>'}</section>
  <section><h3>Cup prize money</h3><table class="lg"><thead><tr><th></th><th>${M.cupName(A)}</th><th>${M.cupName(B)}</th></tr></thead><tbody>${['Taking part', 'Reaching the quarter-final', 'Reaching the semi-final', 'Reaching the final', 'Winning it'].map((n, i) => `<tr><td>${n}</td>${cups.map((x, k) => money(i < 4 ? x.reach[i] : x.win, div === A + k)).join('')}</tr>`).join('')}</tbody></table><h4>${M.superName(M.countryOf(div))}</h4><dl class="led">${r('Taking part', sup.reach[0])}${r('Winning it', sup.win)}</dl><p class="hint">Amounts add up: a cup winner is paid for every round on the way.</p></section>
  <section><h3>Continental prize money</h3><table class="lg"><thead><tr><th></th>${M.EUROS.map(n => `<th>${n}</th>`).join('')}</tr></thead><tbody>${euroRows.map(([n, k]) => `<tr><td>${n}</td>${m.map((x, i) => money(k(x), i === euro)).join('')}</tr>`).join('')}</tbody></table><p class="hint">${euro >= 0 ? `You are in the ${M.EUROS[euro]} this season.` : 'You are not in a continental competition this season.'} Finish in the top nine of the ${M.DIVS[A]} to qualify.</p></section></div>`;
}
