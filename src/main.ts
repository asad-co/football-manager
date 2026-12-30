import '@fontsource/barlow/400.css'; import '@fontsource/barlow/500.css'; import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/500.css'; import '@fontsource/barlow-condensed/600.css'; import '@fontsource/barlow-condensed/700.css';
import './style.css';
import * as M from './model';
import type { Game, Player, Pos } from './model';
import { autoLineup, available, newGame, playedDiv, player, squad, table, tidyLineup, wageBill } from './world';
import * as K from './market';
import * as S from './season';
import { playSeconds } from './engine';
import { migrate } from './migrate';
import { audioInput, audioPanel, crest, fitBar, fullScreen, graphicsPanel, ink, num, onWhite, ord, posTag, potText, sliders, SLIDERS, status } from './ui/bits';
import { clubLine as line, cupsPage, financesPage, fixturesPage, resultList, tableHtml, venueLine, venueTag, zoneKey, type CupPick } from './ui/pages';
import { MatchView } from './ui/matchview';

const KEY = 'touchline-save';
type View = 'home' | 'squad' | 'tactics' | 'transfers' | 'fixtures' | 'league' | 'cups' | 'finances' | 'club';
let g: Game | null = null, view: View = 'home', match: MatchView | null = null, busy = false;
let pick: { slot?: number; pid?: number } | null = null, sortKey = 'pos', sortDir = 1, div = 0, round = 0, startIn = 0, cup: CupPick = { kind: 'C', div: 0 }, cupIn = 0;
let deal: { pid: number; stage: 'info' | 'bid' | 'wage'; fee: number; msg: string } | null = null;
const flt = { q: '', pos: '', type: '', max: '', min: '', lg: '', free: false, sort: 'ovr' };
const app = document.getElementById('app')!, modal = document.getElementById('modal')!, toastEl = document.getElementById('toast')!;
const me = () => g!.clubs[g!.user];
let toastT = 0;
function toast(t: string) { toastEl.textContent = t; toastEl.className = 'on'; clearTimeout(toastT); toastT = window.setTimeout(() => (toastEl.className = ''), 3800); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch { toast("Couldn't save. Your browser storage may be full or turned off."); } }
function load(): Game | null {
  try {
    const raw = localStorage.getItem(KEY), s = JSON.parse(raw ?? 'null');
    if (s?.version === 1) { localStorage.setItem(KEY + '-v1', raw!); const n = migrate(s); localStorage.setItem(KEY, JSON.stringify(n)); return n; } // the old save is kept under its own key
    if (s?.version !== 2) return null;
    for (const p of (s as Game).players) p.stats = { ...M.freshStats(), ...p.stats, chances: p.stats.chances ?? p.stats.assists }; // saves from before some stats were kept
    return s;
  } catch { return null; }
}
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

// ---------- shell
function theme() { const c = me(), r = document.documentElement.style; r.setProperty('--club', c.c1); r.setProperty('--club-ink', ink(c.c1)); r.setProperty('--club2', c.c2); r.setProperty('--club-text', onWhite(c.c1)); }
function render() {
  if (match) return;
  if (!g) return start();
  theme();
  const c = me(), w = M.windowOpen(g.step), f = S.userFixture(g), end = g.step === M.LAST_STEP;
  const nav: [View, string][] = [['home', 'Home'], ['squad', 'Squad'], ['tactics', 'Tactics'], ['fixtures', 'Fixtures'], ['transfers', 'Transfers'], ['league', 'Leagues'], ['cups', 'Cups'], ['finances', 'Finances'], ['club', 'Club']];
  const label = end ? 'Start next season' : f ? 'Go to match' : w ? (running ? 'Stop' : 'Start days') : 'Continue', left = w ? M.daysLeft(g) : 0;
  const y = document.querySelector('main')?.scrollTop ?? 0;
  app.innerHTML = `<div class="shell"><aside class="side"><div class="brand">${crest(c, 46)}<b>${c.name}</b><small>${M.DIVS[c.div]}</small></div><nav>${nav.map(([k, n]) => `<button data-act="nav" data-v="${k}" aria-current="${view === k}">${n}${k === 'transfers' && g!.offers.length ? `<em>${g!.offers.length}</em>` : ''}</button>`).join('')}</nav></aside>
  <div class="col"><header class="top"><div><b>${M.dateOf(g)}</b><small>${end ? 'End of season' : w ? `${w} transfer window, ${left === 1 ? 'deadline day' : `${left} days left`}` : f ? `${M.compName(f)}, ${M.roundName(f).toLowerCase()}` : 'Transfer window closed'}</small></div>
  <div><b class="${c.balance < 0 ? 'neg' : ''}">${M.money(c.balance)}</b><small>Transfer budget</small></div><div><b>${M.money(wageBill(g, c.id))}<i> / ${M.money(c.wageCap)}</i></b><small>Weekly wages</small></div>
  <span class="acts">${w ? `<button data-act="skipwin" ${running ? 'disabled' : ''}>Skip to match day</button>` : ''}<button class="go big" data-act="continue" ${busy ? 'disabled' : ''}>${label}</button></span></header>${w ? calendar() : ''}<main>${{ home, squad: squadView, tactics, transfers, fixtures: () => fixturesPage(g!), league, cups: () => cupsPage(g!, cup, cupIn), finances: () => financesPage(g!), club: clubView }[view]()}</main></div></div>`;
  document.querySelector('main')!.scrollTop = y;
  if (view === 'tactics') bindPitch();
}
/** The next three weeks, while the transfer window is open. */
function calendar() {
  const today = M.dayNo(g!), end = today + M.daysLeft(g!), from = Math.max(0, Math.min(today - 2, end - 20)), waiting = (g!.bids ?? []).filter(b => b.state === 'sent').length;
  const base = M.dayDate(g!.year, g!.step, (g!.day ?? 0) - today), cell = (n: number) => { const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + n); return `<li class="${n < today ? 'past' : n === today ? 'now' : ''} ${n === end ? 'game' : n === end - 1 ? 'last' : ''}" ${n === today ? 'aria-current="date"' : ''}><small>${n === from || d.getDate() === 1 ? d.toLocaleDateString('en-GB', { month: 'short' }) : d.toLocaleDateString('en-GB', { weekday: 'short' })}</small><b>${d.getDate()}</b>${n === end ? '<em>Match</em>' : n === end - 1 ? '<em>Deadline</em>' : ''}</li>`; };
  return `<div class="cal"><ol>${Array.from({ length: Math.min(21, end - from + 1) }, (_, i) => cell(from + i)).join('')}</ol>${waiting ? `<span>${waiting} ${waiting === 1 ? 'offer' : 'offers'} waiting for a reply</span>` : ''}</div>`;
}
function start() {
  const s = load();
  const probe = (window as unknown as { _probe?: Game })._probe ??= newGame(0, 1);
  document.documentElement.style.removeProperty('--club');
  app.innerHTML = `<div class="start"><header><h1>Touchline Manager</h1><p>Pick a club, build a squad, set the tactics and watch it play out.</p>${s ? `<button class="go big" data-act="resume">Continue with ${s.clubs[s.user].name}, ${s.year}/${(s.year + 1) % 100}</button><p class="hint">Choosing a club below starts a new game and replaces this save.</p>` : ''}</header>
  <div class="chips">${M.COUNTRIES.map((c, i) => `<button data-act="country" data-v="${i}" aria-pressed="${startIn === i}">${c.name}</button>`).join('')}</div>
  ${[startIn * 2, startIn * 2 + 1].map(d => `<h2>${M.DIVS[d]}</h2><div class="clubs">${probe.clubs.filter(c => c.div === d).map(c => `<button data-act="choose" data-v="${c.id}" style="--c:${c.c1};--c2:${c.c2}">${crest(c, 40)}<span><b>${c.name}</b><small>${c.stadium}, ${c.cap.toLocaleString('en-GB')}</small></span><span class="rep"><b>${Math.round(c.rep)}</b><small>${outlook(probe, c)}</small></span></button>`).join('')}</div>`).join('')}</div>`;
}

function outlook(w: Game, c: M.Club) { const i = w.clubs.filter(x => x.div === c.div && x.rep > c.rep).length; return M.tierOf(c.div) ? (i < 5 ? 'Promotion hopes' : 'Underdogs') : i < 3 ? 'Title favourites' : i < 9 ? 'Mid-table' : 'Survival fight'; }

// ---------- home
const clubLine = (id: number, size = 20) => line(g!, id, size);
function home() {
  const c = me(), pd = playedDiv(g!, c.id), t = table(g!, pd), i = t.findIndex(r => r.club === c.id), from = Math.max(0, Math.min(i - 2, t.length - 5));
  const next = g!.fixtures.filter(f => f.step >= g!.step && f.hg === undefined && (f.h === c.id || f.a === c.id)).sort((a, b) => a.step - b.step)[0];
  const best = squad(g!, c.id).sort((a, b) => M.ovr(b) - M.ovr(a)).slice(0, 5);
  const opp = next && g!.clubs[next.h === c.id ? next.a : next.h];
  const oppRow = opp ? t.findIndex(r => r.club === opp.id) + 1 : 0;
  return (g!.review ? review() : '') + `<div class="grid">
  ${next ? `<section class="next"><small>${M.dateOf(g!, next.step)}, ${M.compName(next)}, ${M.roundName(next).toLowerCase()}, ${next.neutral ? 'neutral ground' : next.h === c.id ? c.stadium : opp!.stadium}</small>${venueTag(g!, next)}<div class="vs">${[next.h, next.a].map(id => `<div>${crest(g!.clubs[id], 72)}<b>${g!.clubs[id].name}</b></div>`).join('<i>v</i>')}</div><p>${opp!.short} ${oppRow && t.some(r => r.p) ? `are ${ord(oppRow)} and ` : ''}play ${opp!.tactic.formation}, ${opp!.style}.</p></section>` : ''}
  <section><h3>${M.DIVS[pd]}</h3>${tableHtml(g!, t.slice(from, from + 5), from, pd, true)}</section>
  ${g!.offers.length ? `<section class="wide"><h3>Offers for your players</h3>${offers()}</section>` : ''}${g!.bids?.length ? `<section class="wide"><h3>Your offers</h3>${myBids()}</section>` : ''}
  <section><h3>News</h3><ul class="news">${g!.news.slice(0, 10).map(n => `<li class="n-${n.kind}"><small>${M.dayDate(n.year, n.step, n.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</small> ${n.text}</li>`).join('') || '<li>Nothing yet. Strengthen the squad before the first match.</li>'}</ul></section>
  <section><h3>Key players</h3><div class="plist">${best.map(p => `<button data-act="player" data-v="${p.id}">${posTag(p.pos)}<span>${p.name}<small>${p.type}</small></span>${status(p)}${num(M.ovr(p))}</button>`).join('')}</div></section></div>`;
}
function review() {
  const r = g!.review!, c = me(), n = (id: number) => g!.clubs[id].name, A = M.countryOf(c.div) * 2, h = g!.history[0];
  const head = r.won.length ? 'Champions!' : r.up.includes(c.id) ? 'Promoted!' : r.down.includes(c.id) ? 'Relegated' : `Finished ${ord(r.pos)}`;
  return `<section class="review"><h2>${head}</h2>${r.won.length ? `<p><b>You won: ${r.won.join(', ')}.</b></p>` : ''}<p>You finished ${ord(r.pos)} in the ${M.DIVS[h.userDiv]}${r.euro !== null ? ` and qualified for the ${M.EUROS[r.euro]}` : ''}. The league pays ${M.money(r.prize)}, which makes ${M.money(r.total)} in prize money this season.</p>
  <p>${n(r.champs[0])} win the ${M.DIVS[A]} and ${n(r.champs[1])} win the ${M.DIVS[A + 1]}. ${n(r.up[0])} and ${n(r.up[1])} go up, ${n(r.down[0])} and ${n(r.down[1])} go down.${h.euro ? ` ${h.euro.map((id, i) => `${n(id)} win the ${M.EUROS[i]}`).join(', ')}.` : ''}</p><div class="cols"><div><h4>Improved</h4>${r.changes.filter(x => x.to > x.from).slice(0, 7).map(x => `<p>${x.name} <b>${x.from} → ${x.to}</b></p>`).join('') || '<p>Nobody</p>'}</div><div><h4>Declined</h4>${r.changes.filter(x => x.to < x.from).slice(-7).map(x => `<p>${x.name} <b>${x.from} → ${x.to}</b></p>`).join('') || '<p>Nobody</p>'}</div><div><h4>From the academy</h4>${r.youth.map(x => `<p>${x}</p>`).join('') || '<p>Nobody</p>'}${r.retired.length ? `<h4>Retired</h4>${r.retired.map(x => `<p>${x}</p>`).join('')}` : ''}</div></div></section>`;
}
const offers = () => `<div class="offers">${g!.offers.map(o => { const p = player(g!, o.player); return `<div><button class="link" data-act="player" data-v="${p.id}">${posTag(p.pos)} ${p.name} ${num(M.ovr(p))}</button><span>${clubLine(o.from)}</span><span><b>${M.money(o.fee)}</b> <small>valued at ${M.money(M.value(p))}</small></span><span class="btns"><button data-act="offer" data-v="${o.id}" data-k="accept">Accept</button><button data-act="offer" data-v="${o.id}" data-k="raise">Ask for more</button><button data-act="offer" data-v="${o.id}" data-k="reject">Reject</button></span></div>`; }).join('')}</div>`;

const myBids = () => `<div class="offers">${g!.bids!.map(b => { const p = player(g!, b.player); return `<div><button class="link" data-act="player" data-v="${p.id}">${posTag(p.pos)} ${p.name} ${num(M.ovr(p))}</button><span>${clubLine(b.club)}</span><span><b>${M.money(b.fee)}</b> <small>${BID_TEXT[b.state](b)}</small></span><span class="btns">${b.state === 'sent' ? '' : `<button data-act="player" data-v="${p.id}">${b.state === 'accepted' ? 'Agree wages' : 'Reply'}</button>`}<button data-act="dropbid" data-v="${p.id}">Withdraw</button></span></div>`; }).join('')}</div>`;
const BID_TEXT: Record<M.Bid['state'], (b: M.Bid) => string> = { sent: () => 'waiting for a reply', accepted: () => 'accepted', counter: b => `they want ${M.money(b.ask!)}`, rejected: () => 'turned down' };

// ---------- squad
const ageText = (p: Player) => p.age >= S.PRIME_END ? `<span class="old" title="Abilities drop every year after ${S.PRIME_END}">${p.age} ↓</span>` : `${p.age}`;
const cols: [string, string, (p: Player) => number][] = [['pos', 'Pos', p => M.POSITIONS.indexOf(p.pos) * 100 - M.ovr(p)], ['name', 'Player', p => p.id], ['age', 'Age', p => p.age], ['ovr', 'Rating', p => -M.ovr(p)], ['pot', 'Potential', p => -p.pot],
  ...M.ATTRS.map(k => [k, k === 'gk' ? 'GK' : k[0].toUpperCase() + k.slice(1), (p: Player) => -p.a[k]] as [string, string, (p: Player) => number]), ['fit', 'Fit', p => -p.fit], ['apps', 'Apps', p => -p.stats.apps], ['goals', 'Goals', p => -p.stats.goals], ['assists', 'Ast', p => -p.stats.assists], ['avg', 'Avg', p => -p.stats.rating], ['wage', 'Wage', p => -p.wage], ['value', 'Value', p => -M.value(p)]];
function squadView() {
  const f = cols.find(c => c[0] === sortKey)![2], c = me();
  const ps = squad(g!, c.id).sort((a, b) => sortKey === 'name' ? a.name.localeCompare(b.name) * sortDir : (f(a) - f(b)) * sortDir);
  return `<h2>Squad <small>${ps.length} players</small></h2><div class="scroll"><table class="players"><thead><tr>${cols.map(([k, n]) => `<th title="${M.ATTR_NAME[k as M.Attr] ?? n}"><button data-act="sort" data-v="${k}" ${sortKey === k ? 'class="on"' : ''}>${n}</button></th>`).join('')}</tr></thead><tbody>${ps.map(p => `<tr data-act="player" data-v="${p.id}"><td>${posTag(p.pos)}</td><td class="nm"><button class="link">${p.name}</button><small>${p.type}</small>${status(p)}</td><td>${ageText(p)}</td><td>${num(M.ovr(p))}</td><td>${potText(p, true)}</td>${M.ATTRS.map(k => `<td class="${M.WEIGHTS[p.pos][k] ? 'key' : 'dim'}">${p.a[k]}</td>`).join('')}<td>${fitBar(p.fit)}</td><td>${p.stats.apps}</td><td>${p.stats.goals}</td><td>${p.stats.assists}</td><td>${p.stats.apps ? p.stats.rating.toFixed(1) : '–'}</td><td>${M.money(p.wage)}</td><td>${M.money(M.value(p))}</td></tr>`).join('')}</tbody></table></div><p class="hint">Darker numbers are the abilities that count for that player's position. A ↓ by the age means abilities will drop at the end of each season.</p>`;
}

// ---------- tactics
function tactics() {
  const c = me(), t = c.tactic; tidyLineup(g!, c);
  const sel = pick?.slot, selP = pick?.pid ?? (sel !== undefined ? c.lineup[sel] : 0);
  const tok = t.slots.map((s, i) => {
    const p = c.lineup[i] ? player(g!, c.lineup[i]) : null, pos = M.slotPos(t, i), fam = p ? M.familiarity(p.pos, pos) : 1;
    return `<button class="tok ${sel === i ? 'sel' : ''} ${fam < .87 ? 'wrong' : ''}" data-slot="${i}" style="left:${s.y * 100}%;top:${(1 - s.x) * 88 + 1}%"><i>${p ? Math.round(M.ratingAt(p, pos)) : '?'}</i><b>${p ? p.name.split(' ').slice(1).join(' ') : 'Empty'}</b><small>${pos}${s.duty === 'A' ? ' ▲' : s.duty === 'D' ? ' ▼' : ''}</small></button>`;
  }).join('');
  const pos = sel !== undefined ? M.slotPos(t, sel) : null;
  const sq = squad(g!, c.id).filter(p => !c.lineup.includes(p.id)).sort((a, b) => pos ? M.ratingAt(b, pos) - M.ratingAt(a, pos) : +c.bench.includes(b.id) - +c.bench.includes(a.id) || M.POSITIONS.indexOf(a.pos) - M.POSITIONS.indexOf(b.pos) || M.ovr(b) - M.ovr(a));
  const row = (p: Player) => { const b = c.bench.includes(p.id); return `<div class="prow ${pick?.pid === p.id ? 'sel' : ''}"><button data-act="choosep" data-v="${p.id}" ${available(p) ? '' : 'disabled'}>${posTag(p.pos)}<span>${p.name}<small>${p.type}</small></span>${status(p)}${fitBar(p.fit)}${num(pos ? M.ratingAt(p, pos) : M.ovr(p))}</button><button class="mini" data-act="bench" data-v="${p.id}" aria-pressed="${b}" ${available(p) ? '' : 'disabled'}>Bench</button></div>`; };
  const sp = selP ? player(g!, selP) : null;
  return `<div class="tac"><section><div class="bar"><label>Formation <select data-chg="formation">${M.FORMATIONS.concat(M.FORMATIONS.includes(t.formation) ? [] : [t.formation]).map(f => `<option ${f === t.formation ? 'selected' : ''}>${f}</option>`).join('')}</select></label><button data-act="auto">Pick best team</button></div><div class="fitp"><div class="pitch" id="pitch"><span class="box a"></span><span class="box b"></span><span class="mid"></span>${tok}</div></div><p class="hint">Drag players to reshape the team. Click one, then another, to swap them.</p></section>
  <section>${sel !== undefined ? `<h3>${sp ? sp.name : 'Empty position'} <small>${M.POS_NAME[pos!]}</small></h3>${sp ? `<p>${sp.type}: ${M.typeOf(sp.type).blurb}</p>${M.familiarity(sp.pos, pos!) < 1 ? `<p class="warn">Natural position is ${M.POS_NAME[sp.pos].toLowerCase()}, so plays at ${Math.round(100 * M.familiarity(sp.pos, pos!))}% here.</p>` : ''}` : ''}${sel ? `<div class="chips">${([['D', 'Stay back'], ['B', 'Balanced'], ['A', 'Get forward']] as const).map(([k, n]) => `<button data-act="duty" data-v="${k}" aria-pressed="${t.slots[sel].duty === k}">${n}</button>`).join('')}</div>` : ''}<h4>Replace with</h4>` : `<h3>Bench and reserves <small>${c.bench.length} of 7 on bench</small></h3>`}<div class="rows">${sq.map(row).join('')}</div></section>
  <section><h3>Team style</h3><div class="chips">${M.STYLES.map(s => `<button data-act="style" data-v="${s.name}" title="${s.blurb}" aria-pressed="${SLIDERS.every(([k]) => s.s[k] === t[k])}">${s.name}</button>`).join('')}</div>${sliders(t, 'tac')}<p class="hint">High pressing and fast tempo tire players sooner. A high line leaves space behind for quick strikers.</p></section></div>`;
}
function bindPitch() {
  const el = document.getElementById('pitch')!, t = me().tactic;
  el.querySelectorAll<HTMLElement>('.tok').forEach(k => {
    const i = +k.dataset.slot!;
    k.onclick = e => { if (e.detail === 0) tapSlot(i); }; // keyboard
    k.onpointerdown = e => {
      const x0 = e.clientX, y0 = e.clientY; let moved = false; k.setPointerCapture(e.pointerId);
      k.onpointermove = v => { if (!moved && Math.hypot(v.clientX - x0, v.clientY - y0) < 6) return; if (!i) return; moved = true; const r = el.getBoundingClientRect(); const s = t.slots[i]; s.y = Math.min(.95, Math.max(.05, (v.clientX - r.left) / r.width)); s.x = Math.min(.92, Math.max(.14, 1 - ((v.clientY - r.top) / r.height - .01) / .88)); k.style.left = s.y * 100 + '%'; k.style.top = (1 - s.x) * 88 + 1 + '%'; k.querySelector('small')!.textContent = M.posAt(s.x, s.y); };
      k.onpointerup = () => { k.onpointermove = k.onpointerup = null; if (moved) { t.formation = 'Custom'; save(); render(); } else tapSlot(i); };
    };
  });
}
function tapSlot(i: number) {
  const c = me();
  if (pick?.pid) { place(pick.pid, i); pick = null; }
  else if (pick?.slot !== undefined && pick.slot !== i) { [c.lineup[i], c.lineup[pick.slot]] = [c.lineup[pick.slot], c.lineup[i]]; pick = null; }
  else pick = pick?.slot === i ? null : { slot: i };
  save(); render();
}
function place(pid: number, slot: number) {
  const c = me(), old = c.lineup[slot], b = c.bench.indexOf(pid);
  c.lineup[slot] = pid; if (b >= 0) { if (old) c.bench[b] = old; else c.bench.splice(b, 1); }
}

// ---------- transfers
function transfers() {
  const w = M.windowOpen(g!.step);
  const o = (v: string, n: string, cur: string) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${n}</option>`;
  return `<h2>Transfers <small>${w ? `${w} window open` : 'Window closed. Only free agents can join.'}</small></h2>${g!.offers.length ? `<section><h3>Offers for your players</h3>${offers()}</section>` : ''}${g!.bids?.length ? `<section><h3>Your offers</h3>${myBids()}</section>` : ''}
  <section><div class="filters"><label>Name<input data-f="q" value="${esc(flt.q)}" placeholder="Search"></label><label>Position<select data-f="pos">${o('', 'Any', flt.pos)}${M.POSITIONS.map(p => o(p, M.POS_NAME[p], flt.pos)).join('')}</select></label><label>Type<select data-f="type">${o('', 'Any', flt.type)}${M.TYPES.filter(t => !flt.pos || t.pos === flt.pos).map(t => o(t.name, t.name, flt.type)).join('')}</select></label><label>League<select data-f="lg">${o('', 'Any', flt.lg)}${M.DIVS.map((n, i) => o(String(i), n, flt.lg)).join('')}</select></label><label>Most to pay<select data-f="max">${o('', 'Any', flt.max)}${o('b', 'My budget', flt.max)}${[5e5, 2e6, 5e6, 1e7, 2e7].map(v => o(String(v), M.money(v), flt.max)).join('')}</select></label><label>Lowest rating<select data-f="min">${o('', 'Any', flt.min)}${[50, 55, 60, 65, 70, 75, 80].map(v => o(String(v), String(v), flt.min)).join('')}</select></label><label>Sort by<select data-f="sort">${[['ovr', 'Rating'], ['pot', 'Potential'], ['price', 'Lowest price'], ['age', 'Youngest']].map(([a, b]) => o(a, b, flt.sort)).join('')}</select></label><label class="chk"><input type="checkbox" data-f="free" ${flt.free ? 'checked' : ''}> Free agents only</label></div><div id="mk">${market()}</div></section>`;
}
function market() {
  const c = me(), q = flt.q.toLowerCase(), cap = flt.max === 'b' ? c.balance : +flt.max || Infinity;
  const price = (p: Player) => p.club === null ? 0 : M.value(p);
  const all = g!.players.filter(p => p.club !== c.id && (!q || p.name.toLowerCase().includes(q)) && (!flt.pos || p.pos === flt.pos) && (!flt.type || p.type === flt.type) && price(p) <= cap && M.ovr(p) >= (+flt.min || 0) && (!flt.free || p.club === null) && (!flt.lg || (p.club !== null && g!.clubs[p.club].div === +flt.lg)));
  const sent = new Map((g!.bids ?? []).map(b => [b.player, b]));
  const mid = (p: Player) => p.age >= 28 ? M.ovr(p) : p.pot + (p.id * 31) % 5 - 2;
  const f: Record<string, (p: Player) => number> = { ovr: p => -M.ovr(p), pot: p => -mid(p), price: price, age: p => p.age };
  all.sort((a, b) => f[flt.sort](a) - f[flt.sort](b) || M.ovr(b) - M.ovr(a));
  if (!all.length) return '<p class="hint">No players match. Try widening the filters.</p>';
  return `<div class="scroll"><table class="players"><thead><tr><th>Pos</th><th>Player</th><th>Club</th><th>Age</th><th>Rating</th><th>Potential</th>${M.ATTRS.map(k => `<th title="${M.ATTR_NAME[k]}">${k === 'gk' ? 'GK' : k[0].toUpperCase() + k.slice(1)}</th>`).join('')}<th>Wage</th><th>Value</th></tr></thead><tbody>${all.slice(0, 60).map(p => `<tr data-act="player" data-v="${p.id}"><td>${posTag(p.pos)}</td><td class="nm"><button class="link">${p.name}</button><small>${p.type}</small>${status(p)}${sent.has(p.id) ? `<span class="tag">Offer ${BID_TEXT[sent.get(p.id)!.state](sent.get(p.id)!)}</span>` : ''}</td><td>${p.club === null ? 'Free agent' : clubLine(p.club, 18)}</td><td>${ageText(p)}</td><td>${num(M.ovr(p))}</td><td>${potText(p, false)}</td>${M.ATTRS.map(k => `<td class="${M.WEIGHTS[p.pos][k] ? 'key' : 'dim'}">${p.a[k]}</td>`).join('')}<td>${M.money(p.wage)}</td><td>${p.club === null ? 'Free' : M.money(M.value(p))}</td></tr>`).join('')}</tbody></table></div>${all.length > 60 ? `<p class="hint">Showing 60 of ${all.length}. Use the filters to narrow it down.</p>` : ''}`;
}
function playerModal() {
  if (!deal || !g) { modal.innerHTML = ''; return; }
  const p = player(g, deal.pid), c = me(), mine = p.club === c.id, stop = mine ? null : K.buyBlock(g, p), dem = K.wageDemand(g, p, c), b = mine ? undefined : K.bidFor(g, p.id);
  let foot = ''; if (b?.state === 'accepted') { deal.stage = 'wage'; deal.fee = b.fee; }
  if (mine) foot = `<button data-act="list" data-v="${p.id}">${p.listed ? 'Take off the transfer list' : 'Put up for sale'}</button><button data-act="release" data-v="${p.id}">Release for ${M.money(K.releaseCost(p))}</button>`;
  else if (stop) foot = `<p class="hint">${stop}</p>`;
  else if (b?.state === 'sent') foot = `<p class="hint">Your ${M.money(b.fee)} offer is with ${g.clubs[b.club].name}. They answer within three days, so press Start days and wait to hear.</p><button data-act="dropbid" data-v="${p.id}">Withdraw offer</button>`;
  else if (b && deal.stage === 'info') foot = `<p>${b.state === 'counter' ? `${g.clubs[b.club].name} want <b>${M.money(b.ask!)}</b>. You offered ${M.money(b.fee)}.` : `${g.clubs[b.club].name} turned down ${M.money(b.fee)}.`}</p>${b.state === 'counter' ? `<button class="go" data-act="meet" data-v="${p.id}">Pay ${M.money(b.ask!)}</button>` : ''}<button data-act="openbid">Make a new offer</button><button data-act="dropbid" data-v="${p.id}">Walk away</button>`;
  else if (deal.stage === 'info') foot = p.club === null ? '<button class="go" data-act="wage">Discuss wages</button>' : '<button class="go" data-act="openbid">Make an offer</button>';
  else if (deal.stage === 'bid') foot = `<form data-form="bid"><label>Your offer (£)<input id="amt" type="number" min="0" step="any" value="${deal.fee}" required></label><button class="go">Send offer</button></form><p class="hint">You have ${M.money(c.balance)}. The club answers in one to three days. After four low offers it stops talking.</p>`;
  else foot = `<p>${p.club !== null ? `Fee agreed at ${M.money(deal.fee)}. ` : ''}${p.name.split(' ')[0]} wants <b>${M.money(dem)}</b> a week. You have ${M.money(Math.max(0, c.wageCap - wageBill(g, c.id)))} of wage room.</p><button class="go" data-act="sign">Agree and sign</button>`;
  modal.innerHTML = `<div class="veil" data-act="close"><div class="card" role="dialog" aria-label="${p.name}"><header>${posTag(p.pos)}<div><h2>${p.name}</h2><small>${p.age} years old, ${p.nat}, ${p.club === null ? 'free agent' : g.clubs[p.club].name}</small></div><div class="ov">${num(M.ovr(p))}<small>Potential ${potText(p, mine)}</small></div><button class="x" data-act="close" aria-label="Close">×</button></header>
  <p><b>${p.type}.</b> ${M.typeOf(p.type).blurb} ${status(p)}</p><div class="attrs">${M.ATTRS.filter(k => k !== 'gk' || p.pos === 'GK').map(k => `<div class="${M.WEIGHTS[p.pos][k] ? 'key' : ''}"><span>${M.ATTR_NAME[k]}</span><i><u style="width:${p.a[k]}%"></u></i><b>${p.a[k]}</b></div>`).join('')}</div>
  <dl><div><dt>Value</dt><dd>${M.money(M.value(p))}</dd></div><div><dt>Wage</dt><dd>${M.money(p.wage)} a week</dd></div></dl><div class="season"><h4>This season</h4><dl>${([['Matches', p.stats.apps], ...M.keyStats(p)] as [string, number][]).map(([n, v]) => `<div><dt>${n}</dt><dd>${v}</dd></div>`).join('')}${p.stats.apps ? `<div><dt>Average rating</dt><dd>${p.stats.rating.toFixed(1)}</dd></div>` : ''}</dl></div>${deal.msg ? `<p class="msg" role="status">${deal.msg}</p>` : ''}<footer>${foot}</footer></div></div>`;
  modal.querySelector<HTMLInputElement>('#amt')?.select();
}

// ---------- league and club
function league() {
  const st = M.LEAGUE_STEPS[round], c = M.countryOf(div);
  const top = (k: 'lg' | 'la') => g!.players.filter(p => p.club !== null && p.stats[k] && playedDivs().get(p.club) === div).sort((a, b) => b.stats[k] - a.stats[k]).slice(0, 8).map(p => `<button data-act="player" data-v="${p.id}">${crest(g!.clubs[p.club!], 18)}<span>${p.name}</span><b>${p.stats[k]}</b></button>`).join('') || '<p class="hint">None yet.</p>';
  return `<div class="chips"><label>Country <select data-chg="country">${M.COUNTRIES.map((x, i) => `<option value="${i}" ${i === c ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label>${[c * 2, c * 2 + 1].map(i => `<button data-act="div" data-v="${i}" aria-pressed="${div === i}">${M.DIVS[i]}</button>`).join('')}</div><div class="grid lgv"><section>${tableHtml(g!, table(g!, div), 0, div)}${zoneKey(div)}</section><section><div class="bar"><button data-act="round" data-v="-1" ${round ? '' : 'disabled'}>Previous</button><b>Round ${round + 1}, ${M.dateOf(g!, st)}</b><button data-act="round" data-v="1" ${round < 21 ? '' : 'disabled'}>Next</button></div>${resultList(g!, g!.fixtures.filter(f => f.step === st && f.div === div && f.kind === 'L'))}</section><section><h3>Top scorers</h3><div class="plist">${top('lg')}</div></section><section><h3>Most assists</h3><div class="plist">${top('la')}</div></section></div>`;
}
const playedDivs = () => new Map(g!.fixtures.filter(f => f.kind === 'L' && f.rd === 1).flatMap(f => [[f.h, f.div], [f.a, f.div]] as [number, number][]));
function clubView() {
  const s = g!.settings, A = M.countryOf(me().div) * 2;
  return `<div class="grid"><section><h3>Settings</h3><h4>Match length</h4><div class="chips">${[3, 5, 10, 20].map(m => `<button data-act="mins" data-v="${m}" aria-pressed="${s.matchMinutes === m}">${m} minutes</button>`).join('')}</div><p class="hint">For the whole match. Play runs at the same speed on every setting, and longer matches have more of it. A cup match that ends level adds a third for extra time, then penalties.</p><label class="chk"><input type="checkbox" data-set="names" ${s.names ? 'checked' : ''}> Show player names on the pitch <small>(in 3D, the player on the ball and the nearest challenger, with stamina)</small></label><label class="chk"><input type="checkbox" data-set="autoSubs" ${s.autoSubs ? 'checked' : ''}> Let my assistant make substitutions</label>${graphicsPanel(s, 'act')}<h4>Sound</h4>${audioPanel(s)}</section>
  <section><h3>Save</h3><p class="hint">The game saves itself in this browser after everything you do.</p><button data-act="quit">Back to club selection</button></section>
  <section class="wide scroll"><h3>History</h3>${g!.history.length ? `<table class="lg"><thead><tr><th>Season</th><th>You finished</th><th>You won</th><th>Prize money</th><th>${M.DIVS[A]}</th><th>${M.DIVS[A + 1]}</th><th>${M.cupName(A)}</th><th>${M.EUROS[0]}</th><th>Your league's top scorer</th></tr></thead><tbody>${g!.history.map(h => `<tr><td>${h.year}/${(h.year + 1) % 100}</td><td>${ord(h.userPos)}, ${M.DIVS[h.userDiv]}</td><td>${h.won?.join(', ') || '–'}</td><td>${h.prize === undefined ? '–' : M.money(h.prize)}</td><td>${clubLine(h.champ[0])}</td><td>${clubLine(h.champ[1])}</td><td>${h.cups ? clubLine(h.cups[0]) : '–'}</td><td>${h.euro ? clubLine(h.euro[0]) : '–'}</td><td>${h.top.name}, ${h.top.goals}</td></tr>`).join('')}</tbody></table>` : '<p class="hint">Finish a season to start your history.</p>'}</section></div>`;
}

// ---------- playing
function openMatch(note = '') {
  const f = S.userFixture(g!)!, bad = S.lineupProblem(g!), c = me(), o = g!.clubs[f.h === g!.user ? f.a : f.h];
  const team = c.lineup.map((id, i) => { const p = id ? player(g!, id) : null, pos = M.slotPos(c.tactic, i); return `<div>${posTag(pos)}<span>${p ? p.name : 'Empty'}</span>${p ? fitBar(p.fit) + `<b>${Math.round(M.ratingAt(p, pos))}</b>` : ''}</div>`; }).join('');
  modal.innerHTML = `<div class="veil" data-act="close"><div class="card pre" role="dialog" aria-label="Match"><p><b>${M.compName(f)}</b>, ${M.roundName(f).toLowerCase()}</p><p class="where">${venueTag(g!, f)} ${venueLine(g!, f)}</p><div class="vs">${[f.h, f.a].map(id => `<div>${crest(g!.clubs[id], 72)}<b>${g!.clubs[id].name}</b></div>`).join('<i>v</i>')}</div><p>${o.short} line up in ${o.tactic.formation} and play ${o.style}.${M.isKnockout(f) ? ' If it ends level, there are 30 minutes of extra time and then penalties.' : ''}</p>
    <div class="prexi"><header><b>Your team, ${c.tactic.formation}</b><button data-act="autoxi">Auto line-up</button></header><div class="plist">${team}</div>${bad ? `<p class="warn">${bad}</p>` : `<p class="hint">${note || 'Auto line-up picks the best team for your formation and rests tired players.'}</p>`}</div>
    <footer><button data-act="close">Back</button><button class="go" data-act="watch" ${bad ? 'disabled' : ''}>Watch (${g!.settings.matchMinutes} min)</button><button data-act="instant" ${bad ? 'disabled' : ''}>Instant result</button><button data-act="totactics">Change tactics</button></footer></div></div>`;
}
function autoXI() {
  const c = me(), was = [...c.lineup], nm = (id: number) => player(g!, id).name.split(' ').slice(1).join(' '); autoLineup(g!, c); pick = null; save(); render();
  const on = c.lineup.filter(id => id && !was.includes(id)).map(nm), off = was.filter(id => id && !c.lineup.includes(id)).map(nm);
  openMatch(on.length ? `In: ${on.join(', ')}.${off.length ? ` Out: ${off.join(', ')}.` : ''}` : 'This is already your best team.');
}
function watch() {
  modal.innerHTML = ''; const f = S.userFixture(g!)!, m = S.makeMatch(g!, f, false, playSeconds(g!.settings.matchMinutes));
  match = new MatchView(g!, f, m, app, () => { const mm = match!.m; match = null; void finishRound(mm); });
}
// ---------- transfer window, day by day
let running = false, dayT = 0, held = false;
const DAY_MS = 750;
function stopDays() { if (!running) return; running = false; clearTimeout(dayT); const b = document.querySelector<HTMLButtonElement>('.top [data-act=continue]'), k = document.querySelector<HTMLButtonElement>('[data-act=skipwin]'); if (b) b.textContent = 'Start days'; if (k) k.disabled = false; }
function startDays() { running = true; render(); dayT = window.setTimeout(dayTick, DAY_MS); }
function dayTick() {
  if (!running || !g) return;
  if (held) { dayT = window.setTimeout(dayTick, 120); return; } // don't redraw under a mouse button that is down
  const news = passDay(); if (!M.windowOpen(g.step)) running = false;
  if (news.length) running = false; save(); render(); if (news.length) alertBox(news); else if (running) dayT = window.setTimeout(dayTick, DAY_MS);
}
function passDay() { const news = S.nextDay(g!); if (!M.windowOpen(g!.step)) skipIdle(); return news; }
/** Jump ahead, stopping only for answers to your own offers. */
function skipWindow() { let news: K.Alert[] = []; while (M.windowOpen(g!.step) && !news.length) news = passDay().filter(a => a.mine); save(); render(); if (news.length) alertBox(news); }
function alertBox(list: K.Alert[]) {
  const row = (a: K.Alert) => `<li><span>${a.text}</span>${a.player && player(g!, a.player) && (a.mine ? K.bidFor(g!, a.player) : true) ? `<button data-act="${a.mine ? 'player' : 'seeoffers'}" data-v="${a.player}">${a.mine ? 'Reply' : 'See offer'}</button>` : ''}</li>`;
  modal.innerHTML = `<div class="veil" data-act="close"><div class="card" role="dialog" aria-label="Transfer news"><header><h2>Transfer news <small>${M.dateOf(g!)}</small></h2><button class="x" data-act="close" aria-label="Close">×</button></header><ul class="alerts">${list.map(row).join('')}</ul><footer><button data-act="close">Close</button>${M.windowOpen(g!.step) ? '<button class="go" data-act="godays">Carry on</button>' : ''}</footer></div></div>`;
}
document.addEventListener('pointerdown', e => { held = true; if (running && (e.target as HTMLElement).closest('main')) stopDays(); });
for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, () => { setTimeout(() => (held = false), 0); });
for (const k of ['focusin', 'input']) document.addEventListener(k, e => { if (running && (e.target as HTMLElement).closest('main')) stopDays(); });

/** Skip dates when you have no match, so Continue always leads to something. */
function toNextDate() { S.advance(g!); skipIdle(); }
function skipIdle() { while (g!.step < M.LAST_STEP && M.kindAt(g!.step) && !S.userFixture(g!)) { S.playRest(g!); S.advance(g!); } }
async function finishRound(m: ReturnType<typeof S.makeMatch>) {
  busy = true; const st = g!.step, f = S.userFixture(g!)!, d = f.div, short = (id: number) => g!.clubs[id].short;
  S.applyMatch(g!, f, m);
  const same = g!.fixtures.filter(x => x.step === st && x.kind === f.kind && x.div === d), score = `${short(f.h)} ${M.scoreText(f)} ${short(f.a)}`; let n = 0;
  // your own league is played out in full; everything else today is worked out instantly
  const full = f.kind === 'L' ? same.filter(x => x !== f) : [];
  for (const x of full) {
    modal.innerHTML = `<div class="veil"><div class="card pre"><h2>Full-time: ${score}</h2><p>Playing the other matches</p><progress max="${full.length}" value="${n++}"></progress></div></div>`;
    await new Promise(r => setTimeout(r, 0));
    const q = S.makeMatch(g!, x); q.runToEnd(); S.applyMatch(g!, x, q);
  }
  S.playRest(g!);
  const goals = (f.scorers ?? []).map(s => `${player(g!, s.p)?.name.split(' ').slice(1).join(' ')} ${s.m}'`).join(', '), pens = f.pens ? ` (${f.pens[0]}–${f.pens[1]} on penalties)` : f.aet ? ' after extra time' : '';
  K.news(g!, 'match', `${f.kind === 'L' ? '' : M.compName(f) + ': '}${score}${pens}.${goals ? ' ' + goals + '.' : ''}`);
  const res = resultList(g!, same), prizes = g!.prizes.length; toNextDate(); busy = false; save(); view = 'home'; if (f.kind === 'L') { round = f.rd - 1; div = d; } else cup = { kind: f.kind, div: d }; render();
  let say = '';
  if (f.kind === 'L') { const pos = table(g!, d).findIndex(r => r.club === g!.user) + 1; say = `You are ${ord(pos)} in the ${M.DIVS[d]}.`; }
  else if (M.isKnockout(f)) { const won = M.winner(f) === g!.user, last = f.kind === 'S' || M.roundName(f) === 'Final'; say = last ? (won ? `You have won the ${M.compName(f)}!` : `You are runners-up in the ${M.compName(f)}.`) : won ? 'You are through to the next round.' : `You are out of the ${M.compName(f)}.`; }
  else if (f.rd === 4) say = g!.fixtures.some(x => x.kind === 'E' && x.div === d && x.rd === 5 && (x.h === g!.user || x.a === g!.user)) ? 'You are through to the quarter-finals.' : `You are out of the ${M.compName(f)}.`;
  const got = g!.prizes.slice(prizes).filter(p => p.step === st).reduce((s, p) => s + p.amount, 0);
  modal.innerHTML = `<div class="veil"><div class="card pre" role="dialog" aria-label="Results"><p>${M.compName(f)}, ${M.roundName(f).toLowerCase()}</p><h2>${score}</h2>${f.pens ? `<p>${f.pens[0]}–${f.pens[1]} on penalties</p>` : f.aet ? '<p>After extra time</p>' : ''}<p>${goals || 'No goals.'}</p>${same.length > 1 ? res : ''}${say ? `<p><b>${say}</b></p>` : ''}${got ? `<p>Prize money: ${M.money(got)}</p>` : ''}<footer><button class="go" data-act="close">Continue</button></footer></div></div>`;
}

/** Point the league and cup pages at your own competitions. */
function lookHome() { div = playedDiv(g!, g!.user); cupIn = M.countryOf(div); const e = g!.euro.findIndex(x => x.includes(g!.user)); cup = e >= 0 ? { kind: 'E', div: e } : { kind: 'C', div }; }

// ---------- events
document.addEventListener('click', e => {
  if (match) return; const el = e.target as HTMLElement, b = el.closest<HTMLElement>('[data-act]'); if (!b || busy) return; const v = b.dataset.v ?? '', c = g ? me() : null;
  switch (b.dataset.act) {
    case 'resume': g = load(); view = 'home'; if (g) lookHome(); render(); break;
    case 'choose': if (load() && !confirm('Start a new game? This replaces your saved game.')) return; g = newGame(+v); S.beginGame(g); view = 'home'; lookHome(); round = 0; save(); render(); break;
    case 'skipwin': skipWindow(); break;
    case 'godays': modal.innerHTML = ''; startDays(); break;
    case 'seeoffers': modal.innerHTML = ''; view = 'transfers'; render(); break;
    case 'dropbid': K.dropBid(g!, +v); save(); render(); if (deal) { deal.stage = 'info'; playerModal(); } break;
    case 'meet': { const err = K.meetPrice(g!, +v); deal!.msg = err ?? ''; save(); render(); playerModal(); break; }
    case 'quit': stopDays(); g = null; render(); break;
    case 'nav': view = v as View; pick = null; render(); document.querySelector('main')!.scrollTop = 0; break;
    case 'continue': if (g!.step === M.LAST_STEP) { S.startNextSeason(g!); lookHome(); round = 0; view = 'home'; save(); render(); } else if (S.userFixture(g!)) openMatch(); else if (running) stopDays(); else if (M.windowOpen(g!.step)) startDays(); else { toNextDate(); save(); render(); } break;
    case 'watch': watch(); break;
    case 'instant': { const m = S.makeMatch(g!, S.userFixture(g!)!, false); m.teams.forEach(t => (t.subs = true)); m.runToEnd(); void finishRound(m); break; }
    case 'totactics': modal.innerHTML = ''; view = 'tactics'; render(); break;
    case 'close': if (b.classList.contains('veil') && el !== b) return; deal = null; modal.innerHTML = ''; break;
    case 'player': stopDays(); deal = { pid: +v, stage: 'info', fee: 0, msg: '' }; playerModal(); break;
    case 'openbid': deal!.stage = 'bid'; deal!.fee = M.value(player(g!, deal!.pid)); playerModal(); break;
    case 'wage': deal!.stage = 'wage'; playerModal(); break;
    case 'sign': { const p = player(g!, deal!.pid), err = K.signPlayer(g!, p, deal!.fee, K.wageDemand(g!, p, c!)); if (err) { deal!.msg = err; playerModal(); } else { deal = null; modal.innerHTML = ''; toast(`${p.name} has signed for ${c!.name}.`); save(); render(); } break; }
    case 'list': { const p = player(g!, +v); p.listed = !p.listed; deal!.msg = p.listed ? 'Up for sale. Clubs may make offers on any day while the window is open.' : ''; save(); render(); playerModal(); break; }
    case 'release': { const p = player(g!, +v); if (!confirm(`Release ${p.name}? This can't be undone.`)) return; const err = K.release(g!, p); if (err) { deal!.msg = err; playerModal(); } else { deal = null; modal.innerHTML = ''; save(); render(); } break; }
    case 'offer': toast(K.answerOffer(g!, +v, b.dataset.k as 'accept')); save(); render(); break;
    case 'sort': sortDir = sortKey === v ? -sortDir : 1; sortKey = v; render(); break;
    case 'autoxi': autoXI(); break;
    case 'auto': autoLineup(g!, c!); pick = null; save(); render(); break;
    case 'choosep': if (pick?.slot !== undefined) { place(+v, pick.slot); pick = null; } else pick = pick?.pid === +v ? null : { pid: +v }; save(); render(); break;
    case 'bench': { const i = c!.bench.indexOf(+v); if (i >= 0) c!.bench.splice(i, 1); else if (c!.bench.length >= 7) toast('The bench is full. Take someone off it first.'); else c!.bench.push(+v); save(); render(); break; }
    case 'duty': c!.tactic.slots[pick!.slot!].duty = v as M.Duty; save(); render(); break;
    case 'style': Object.assign(c!.tactic, M.STYLES.find(s => s.name === v)!.s); save(); render(); break;
    case 'country': startIn = +v; render(); break;
    case 'cup': cup = { kind: v[0] as 'C', div: +v.slice(1) }; render(); break;
    case 'div': div = +v; render(); break;
    case 'round': round += +v; render(); break;
    case 'fps': g!.settings.fps = +v as 30; save(); render(); break;
    case 'mins': g!.settings.matchMinutes = +v as 3; save(); render(); break;
  }
});
document.addEventListener('input', e => {
  const i = e.target as HTMLInputElement; if (match || !g) return; if (audioInput(g.settings, i)) { save(); return; }
  const k = i.dataset.tac as keyof M.Sliders; if (k) { me().tactic[k] = +i.value; i.parentElement!.querySelector('output')!.textContent = SLIDERS.find(s => s[0] === k)![2][+i.value - 1]; save(); }
  if (i.dataset.f === 'q') { flt.q = i.value; document.getElementById('mk')!.innerHTML = market(); }
});
document.addEventListener('change', e => {
  const i = e.target as HTMLInputElement; if (match || !g) return;
  if (i.dataset.tac) render();
  if (i.dataset.chg === 'country') { div = +i.value * 2; render(); }
  if (i.dataset.chg === 'cupCountry') { cupIn = +i.value; cup = { kind: 'C', div: cupIn * 2 }; render(); }
  if (i.dataset.chg === 'formation' && M.FORMATIONS.includes(i.value)) { const c = me(); c.tactic.formation = i.value; c.tactic.slots = M.formationSlots(i.value); autoLineup(g, c); pick = null; save(); render(); }
  const f = i.dataset.f; if (f && f !== 'q') { if (f === 'free') flt.free = i.checked; else { (flt as Record<string, unknown>)[f] = i.value; if (f === 'pos' && flt.type && M.typeOf(flt.type).pos !== (i.value as Pos)) flt.type = ''; } render(); }
  if (i.dataset.set) { (g.settings as unknown as Record<string, boolean>)[i.dataset.set] = i.checked; save(); }
});
document.addEventListener('submit', e => {
  e.preventDefault(); if (!g || !deal) return; const p = player(g, deal.pid), fee = Math.round(+modal.querySelector<HTMLInputElement>('#amt')!.value), c = me(), own = g.clubs[p.club!].name; deal.fee = fee;
  if (fee > c.balance) deal.msg = `You only have ${M.money(c.balance)}.`;
  else { const b = K.sendBid(g, p, fee); deal.stage = 'info'; deal.msg = b.state === 'sent' ? '' : b.state === 'accepted' ? `${own} accept your offer. It's deadline day, so they answered at once.` : 'It\'s deadline day, so they answered at once.'; save(); render(); }
  playerModal();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !match && !busy && modal.querySelector('.veil[data-act=close]')) { deal = null; modal.innerHTML = ''; } });
document.addEventListener('keydown', e => { // F for full screen, unless it is being typed into a box
  if (e.key.toLowerCase() !== 'f' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input:not([type=checkbox]):not([type=range]),select,textarea')) return;
  e.preventDefault(); void fullScreen();
});
render();
