import { clamp } from './rng';

export type Pos = 'GK' | 'CB' | 'FB' | 'DM' | 'CM' | 'AM' | 'WG' | 'ST';
export const POSITIONS: Pos[] = ['GK', 'CB', 'FB', 'DM', 'CM', 'AM', 'WG', 'ST'];
export const POS_NAME: Record<Pos, string> = { GK: 'Goalkeeper', CB: 'Centre-back', FB: 'Full-back', DM: 'Holding midfielder', CM: 'Central midfielder', AM: 'Attacking midfielder', WG: 'Winger', ST: 'Striker' };

export const ATTRS = ['pac', 'sho', 'pas', 'dri', 'tac', 'pos', 'str', 'sta', 'gk'] as const;
export type Attr = (typeof ATTRS)[number];
export type Attrs = Record<Attr, number>;
export const ATTR_NAME: Record<Attr, string> = { pac: 'Pace', sho: 'Shooting', pas: 'Passing', dri: 'Dribbling', tac: 'Tackling', pos: 'Positioning', str: 'Strength', sta: 'Stamina', gk: 'Goalkeeping' };

export interface PlayerType { name: string; pos: Pos; mod: Partial<Attrs>; blurb: string }
export const TYPES: PlayerType[] = [
  { name: 'Shot Stopper', pos: 'GK', mod: { gk: 4, pas: -8 }, blurb: 'Stays on the line and makes the big saves.' },
  { name: 'Sweeper Keeper', pos: 'GK', mod: { pac: 18, pas: 20, gk: -1 }, blurb: 'Rushes out behind a high line and passes well.' },
  { name: 'Stopper', pos: 'CB', mod: { tac: 6, str: 9, pas: -8, pac: -6 }, blurb: 'Steps out to win tackles and headers.' },
  { name: 'Ball-Playing Defender', pos: 'CB', mod: { pas: 14, dri: 6, str: -5 }, blurb: 'Starts attacks with passes from the back.' },
  { name: 'Cover Defender', pos: 'CB', mod: { pac: 12, pos: 5, str: -6 }, blurb: 'Quick enough to protect a high line.' },
  { name: 'Full-Back', pos: 'FB', mod: { tac: 6, pos: 5, dri: -6 }, blurb: 'Defends first and stays home.' },
  { name: 'Wing-Back', pos: 'FB', mod: { pac: 6, sta: 8, dri: 7, tac: -6, pos: -5 }, blurb: 'Bombs forward to cross. Leaves space behind.' },
  { name: 'Ball-Winner', pos: 'DM', mod: { tac: 8, sta: 6, pas: -9 }, blurb: 'Hunts the ball. Suits a pressing side.' },
  { name: 'Deep Playmaker', pos: 'DM', mod: { pas: 11, tac: -6, dri: 6 }, blurb: 'Everything goes through this player.' },
  { name: 'Box-to-Box', pos: 'CM', mod: { sta: 13, str: 6, tac: 5, pas: -4 }, blurb: 'Covers both penalty areas for 90 minutes.' },
  { name: 'Playmaker', pos: 'CM', mod: { pas: 9, dri: 5, tac: -8, str: -6 }, blurb: 'Wants the ball and picks the killer pass.' },
  { name: 'Number Ten', pos: 'AM', mod: { pas: 8, dri: 4, sho: -5 }, blurb: 'Creates chances between the lines.' },
  { name: 'Shadow Striker', pos: 'AM', mod: { sho: 9, pac: 6, pas: -7 }, blurb: 'Arrives late in the box to score.' },
  { name: 'Speed Winger', pos: 'WG', mod: { pac: 11, dri: 4, sho: -8 }, blurb: 'Hugs the touchline, beats defenders and crosses.' },
  { name: 'Inside Forward', pos: 'WG', mod: { sho: 12, dri: 2, pas: -5 }, blurb: 'Cuts inside to shoot.' },
  { name: 'Poacher', pos: 'ST', mod: { sho: 4, pos: 6, pac: 4, pas: -12, str: -6 }, blurb: 'Lives on the last defender. Feed with through balls.' },
  { name: 'Target Man', pos: 'ST', mod: { str: 18, pac: -14, dri: -6 }, blurb: 'Wins headers. Needs crosses and direct passing.' },
  { name: 'False Nine', pos: 'ST', mod: { pas: 18, dri: 9, str: -8, sho: -4 }, blurb: 'Drops deep to link the play.' },
];
export const typeOf = (n: string) => TYPES.find(t => t.name === n)!;

const W: Record<Pos, Partial<Attrs>> = {
  GK: { gk: .75, pos: .15, pas: .05, str: .05 },
  CB: { tac: .35, pos: .27, str: .2, pac: .1, pas: .08 },
  FB: { tac: .25, pos: .18, pac: .2, sta: .15, pas: .12, dri: .1 },
  DM: { tac: .3, pos: .22, pas: .22, sta: .14, str: .12 },
  CM: { pas: .32, pos: .13, sta: .17, tac: .13, dri: .15, sho: .1 },
  AM: { pas: .3, dri: .27, sho: .2, pac: .1, pos: .13 },
  WG: { pac: .27, dri: .3, pas: .18, sho: .15, sta: .1 },
  ST: { sho: .42, pos: .2, pac: .15, dri: .11, str: .12 },
};
export const WEIGHTS = W;

export interface SeasonStats { apps: number; goals: number; assists: number; rating: number; yellow: number; red: number; lg: number; la: number; saves: number; /** Clean sheets, for goalkeepers. */ cs: number; blocks: number; clears: number; chances: number }
/** goals and assists count every competition; lg and la are the league only. */
export const freshStats = (): SeasonStats => ({ apps: 0, goals: 0, assists: 0, rating: 0, yellow: 0, red: 0, lg: 0, la: 0, saves: 0, cs: 0, blocks: 0, clears: 0, chances: 0 });
/** This season's numbers for a player: the ones that matter most in their position first, then goals and assists if they have any. */
export function keyStats(p: Player): [string, number][] {
  const s = p.stats, goals: [string, number] = ['Goals', s.goals], assists: [string, number] = ['Assists', s.assists];
  const key: [string, number][] = p.pos === 'GK' ? [['Clean sheets', s.cs], ['Saves', s.saves]] : p.pos === 'CB' || p.pos === 'FB' ? [['Blocks', s.blocks], ['Clearances', s.clears]] : p.pos === 'DM' || p.pos === 'CM' || p.pos === 'AM' ? [['Chances created', s.chances], assists] : [goals, assists];
  return [...key, ...[goals, assists].filter(x => x[1] && !key.includes(x))];
}

export interface Player {
  id: number; name: string; nat: string; age: number; pos: Pos; type: string;
  a: Attrs; pot: number; wage: number; club: number | null;
  fit: number;          // condition 0-100
  inj: number;          // matches out injured
  ban: number;          // matches suspended
  listed: boolean; stats: SeasonStats;
  form: number;         // recent rating average
}

export function ovrAt(a: Attrs, pos: Pos) {
  let s = 0; const w = W[pos];
  for (const k in w) s += a[k as Attr] * w[k as Attr]!;
  return s;
}
export const ovr = (p: Player) => Math.round(ovrAt(p.a, p.pos));

const FAM: Partial<Record<Pos, Partial<Record<Pos, number>>>> = {
  CB: { DM: .92, FB: .92 }, FB: { CB: .9, WG: .92, DM: .88 }, DM: { CB: .92, CM: .97, AM: .85 },
  CM: { DM: .96, AM: .95, WG: .88 }, AM: { CM: .94, WG: .94, ST: .92 }, WG: { AM: .94, ST: .92, FB: .87, CM: .86 }, ST: { AM: .92, WG: .9 },
};
export const familiarity = (from: Pos, to: Pos) => from === to ? 1 : (from === 'GK' || to === 'GK') ? .4 : FAM[from]?.[to] ?? .8;
export const ratingAt = (p: Player, pos: Pos) => ovrAt(p.a, pos) * familiarity(p.pos, pos);

export function value(p: Player) {
  const o = ovr(p);
  const up = clamp(p.pot - o, 0, 20);
  const eff = o + (p.age <= 23 ? up * .45 : p.age <= 26 ? up * .25 : 0);
  let v = 350_000 * Math.exp((eff - 55) * .135);
  if (p.age >= 30) v *= Math.max(.12, 1 - (p.age - 29) * .16);
  return nice(v);
}
export const fairWage = (o: number) => Math.round(600 * Math.exp((o - 45) * .115) / 50) * 50;
export function nice(v: number) {
  const m = v >= 1e7 ? 5e5 : v >= 1e6 ? 1e5 : v >= 1e5 ? 1e4 : 1e3;
  return Math.max(1000, Math.round(v / m) * m);
}

export type Duty = 'D' | 'B' | 'A';
export interface Slot { x: number; y: number; duty: Duty }
export interface Sliders { mentality: number; press: number; tempo: number; width: number; line: number; passing: number }
export interface Tactic extends Sliders { formation: string; slots: Slot[] }

/** x: 0 own goal → 1 opponent goal. y: 0 left → 1 right. */
export function posAt(x: number, y: number): Pos {
  const wide = y < .24 || y > .76;
  if (wide) return x < .44 ? 'FB' : 'WG';
  return x < .32 ? 'CB' : x < .45 ? 'DM' : x < .6 ? 'CM' : x < .74 ? 'AM' : 'ST';
}
export const slotPos = (t: Tactic, i: number): Pos => i === 0 ? 'GK' : posAt(t.slots[i].x, t.slots[i].y);

const F: Record<string, [number, number][]> = {
  '4-4-2': [[.24, .1], [.2, .37], [.2, .63], [.24, .9], [.52, .1], [.48, .38], [.48, .62], [.52, .9], [.82, .4], [.82, .6]],
  '4-3-3': [[.24, .1], [.2, .37], [.2, .63], [.24, .9], [.4, .5], [.53, .32], [.53, .68], [.74, .12], [.84, .5], [.74, .88]],
  '4-2-3-1': [[.24, .1], [.2, .37], [.2, .63], [.24, .9], [.4, .38], [.4, .62], [.66, .12], [.66, .5], [.66, .88], [.84, .5]],
  '4-1-4-1': [[.24, .1], [.2, .37], [.2, .63], [.24, .9], [.38, .5], [.55, .1], [.52, .37], [.52, .63], [.55, .9], [.82, .5]],
  '4-4-2 Diamond': [[.24, .1], [.2, .37], [.2, .63], [.24, .9], [.38, .5], [.5, .3], [.5, .7], [.67, .5], [.83, .38], [.83, .62]],
  '3-5-2': [[.2, .28], [.18, .5], [.2, .72], [.42, .08], [.42, .92], [.4, .5], [.53, .33], [.53, .67], [.82, .4], [.82, .6]],
  '3-4-3': [[.2, .28], [.18, .5], [.2, .72], [.48, .1], [.47, .38], [.47, .62], [.48, .9], [.74, .16], [.84, .5], [.74, .84]],
  '5-3-2': [[.26, .08], [.2, .3], [.18, .5], [.2, .7], [.26, .92], [.42, .5], [.52, .32], [.52, .68], [.8, .4], [.8, .6]],
};
export const FORMATIONS = Object.keys(F);
export const formationSlots = (f: string): Slot[] => [{ x: .04, y: .5, duty: 'B' }, ...F[f].map(([x, y]) => ({ x, y, duty: 'B' as Duty }))];

export interface Style { name: string; blurb: string; s: Sliders }
export const STYLES: Style[] = [
  { name: 'Balanced', blurb: 'No extremes.', s: { mentality: 3, press: 3, tempo: 3, width: 3, line: 3, passing: 3 } },
  { name: 'Possession', blurb: 'Short passes, patient build-up.', s: { mentality: 3, press: 4, tempo: 2, width: 4, line: 4, passing: 1 } },
  { name: 'High Press', blurb: 'Win it back high. Tiring.', s: { mentality: 4, press: 5, tempo: 4, width: 3, line: 5, passing: 2 } },
  { name: 'Counter', blurb: 'Sit deep, then break fast.', s: { mentality: 3, press: 2, tempo: 4, width: 3, line: 2, passing: 5 } },
  { name: 'Wing Play', blurb: 'Stretch the pitch and cross.', s: { mentality: 4, press: 3, tempo: 4, width: 5, line: 3, passing: 4 } },
  { name: 'Park the Bus', blurb: 'Defend the box, protect a lead.', s: { mentality: 1, press: 1, tempo: 2, width: 1, line: 1, passing: 4 } },
];
/** The preset style these settings match, if any. */
export const styleName = (t: Sliders) => STYLES.find(s => (Object.keys(s.s) as (keyof Sliders)[]).every(k => s.s[k] === t[k]))?.name ?? 'Custom style';
export const makeTactic = (f: string, style: string): Tactic => ({ formation: f, slots: formationSlots(f), ...STYLES.find(s => s.name === style)!.s });

export interface Club {
  id: number; name: string; short: string; code: string; div: number; c1: string; c2: string; crest: number;
  rep: number; stadium: string; cap: number; balance: number; wageCap: number;
  tactic: Tactic; style: string; lineup: number[]; bench: number[];
}
/** L league, C league cup, S super cup, E continental. */
export type Kind = 'L' | 'C' | 'S' | 'E';
export interface Fixture {
  step: number; kind: Kind;
  div: number;          // L and C: division 0-9. S: country 0-4. E: competition 0-2
  rd: number;           // L: round 1-22. C: 0-3. E: 0-4 group rounds, 5 quarter-final, 6 semi-final, 7 final
  grp?: number; h: number; a: number; neutral?: boolean; hg?: number; ag?: number; /** Decided in or after extra time. */ aet?: boolean; pens?: number[]; att?: number; scorers?: { c: number; p: number; m: number }[];
}
export interface Offer { id: number; player: number; from: number; fee: number; max: number; /** Day of the season on which it lapses. */ until?: number }
/** Your bid for a player. Clubs take a day or more to answer. */
export interface Bid { player: number; club: number; fee: number; due: number; state: 'sent' | 'accepted' | 'counter' | 'rejected'; ask?: number }
export interface News { day?: number; step: number; year: number; text: string; kind: 'info' | 'deal' | 'match' | 'warn' }
export interface Ledger { gate: number; tv: number; prize: number; sales: number; buys: number; wages: number }
export interface Settings { matchMinutes: 3 | 5 | 10 | 20; names: boolean; autoSubs: boolean; sound?: boolean; audio?: Audio; /** Whether the side panel is open during a match. */ panel?: boolean; view?: '2d' | 'tv' | 'close' | 'behind' | 'top'; /** Most pictures drawn a second during a match, 0 for no limit. */ fps?: 30 | 60 | 0; showFps?: boolean }
export const FPS = 30;
/** Loudness of each kind of match sound, 0 to 100. */
export interface Audio { crowd: number; effects: number; voice: number }
export const AUDIO: Audio = { crowd: 80, effects: 80, voice: 100 };
export interface Prize { step: number; label: string; amount: number }
export interface Season { year: number; champ: number[]; userPos: number; userDiv: number; top: { name: string; goals: number; club: string }; cups?: number[]; euro?: number[]; won?: string[]; prize?: number }
export interface Game {
  version: 2; seed: number; year: number; step: number; user: number;
  /** Days since this step's date. Only transfer windows are played day by day. */
  day?: number; bids?: Bid[];
  clubs: Club[]; players: Player[]; nextId: number; fixtures: Fixture[];
  news: News[]; offers: Offer[]; talks: Record<number, { bids: number; blocked: boolean }>;
  ledger: Ledger; prizes: Prize[]; settings: Settings;
  euro: number[][];     // the 15 clubs in each continental competition this season
  nextEuro: number[][]; // who has qualified for next season, once this one ends
  history: Season[]; review: Review | null;
}
export interface Review { champs: number[]; up: number[]; down: number[]; pos: number; prize: number; total: number; won: string[]; euro: number | null; changes: { name: string; from: number; to: number }[]; retired: string[]; youth: string[] }

// ---------- countries, leagues and cups
export interface Country { name: string; league: string; rep: number; money: number }
/** rep shifts the strength of every club in the country; money scales its domestic prizes. */
export const COUNTRIES: Country[] = [
  { name: 'Albermoor', league: 'Crown League', rep: 0, money: 1 },
  { name: 'Valdora', league: 'Aurora League', rep: -1, money: .95 },
  { name: 'Costa Brisa', league: 'Coral League', rep: -1.5, money: .9 },
  { name: 'Norvik', league: 'Frost League', rep: -3, money: .8 },
  { name: 'Ostravia', league: 'Iron League', rep: -4, money: .75 },
];
/** Division numbers run country by country: 0 Crown League, 1 Crown League B, 2 Aurora League... */
export const DIVS = COUNTRIES.flatMap(c => [c.league, c.league + ' B']);
export const countryOf = (div: number) => div >> 1, tierOf = (div: number) => div & 1;
const stem = (c: number) => COUNTRIES[c].league.replace(' League', '');
export const cupName = (div: number) => stem(countryOf(div)) + ' Cup' + (tierOf(div) ? ' B' : '');
export const superName = (c: number) => stem(c) + ' Super Cup';
export const EUROS = ['Titans League', 'Meridian League', 'Pioneer League'];
export const EURO_WHO = ['the top three', '4th to 6th', '7th to 9th'];
export const CUP_ROUNDS = ['First round', 'Quarter-final', 'Semi-final', 'Final'];
export const euroRound = (rd: number) => rd < 5 ? `Group round ${rd + 1}` : CUP_ROUNDS[rd - 4];
export const compName = (f: Fixture) => f.kind === 'L' ? DIVS[f.div] : f.kind === 'C' ? cupName(f.div) : f.kind === 'S' ? superName(f.div) : EUROS[f.div];
export const roundName = (f: Fixture) => f.kind === 'L' ? `Round ${f.rd}` : f.kind === 'C' ? CUP_ROUNDS[f.rd] : f.kind === 'S' ? 'One match' : euroRound(f.rd);
export const isKnockout = (f: Fixture) => f.kind === 'C' || f.kind === 'S' || (f.kind === 'E' && f.rd >= 5);
export const winner = (f: Fixture) => f.hg === undefined ? null : f.hg !== f.ag ? (f.hg > f.ag! ? f.h : f.a) : f.pens ? (f.pens[0] > f.pens[1] ? f.h : f.a) : null;
export const scoreText = (f: Fixture) => f.hg === undefined ? 'v' : `${f.hg}–${f.ag}`;

// ---------- calendar. Weeks: s summer window, w winter window, L league, C cup, E continental, S super cup, X season end
const PLAN = 'ssssLLELCLELLELCLELELLwwwLLELCLLELLCLLLLSEX';
export const LAST_STEP = PLAN.length - 1, STEPS = LAST_STEP;
const DAYS: Date[] = [];
{
  const at = (y: number, m: number, d: number) => new Date(2000 + y, m, d); let last = at(0, 6, 4);
  [...PLAN].forEach((k, i) => {
    const p = PLAN[i - 1], add = (n: number) => new Date(last.getFullYear(), last.getMonth(), last.getDate() + n);
    last = i === 0 ? last : k === 's' ? add(9) : i === 4 ? at(0, 7, 14) : k === 'w' ? (p === 'w' ? add(9) : at(0, 11, 18)) : p === 'w' ? at(1, 0, 14) : k === 'E' || k === 'C' ? add(4) : k === 'L' && (p === 'E' || p === 'C') ? add(7) : k === 'L' ? add(9) : add(6);
    DAYS.push(last);
  });
}
export const windowOpen = (s: number) => PLAN[s] === 's' ? 'Summer' : PLAN[s] === 'w' ? 'Winter' : null;
export const kindAt = (s: number): Kind | null => 'LCSE'.includes(PLAN[s]) ? PLAN[s] as Kind : null;
/** Every date on which a kind of match is played, in order. */
export const stepsOf = (k: Kind) => [...PLAN].flatMap((c, i) => c === k ? [i] : []);
export const LEAGUE_STEPS = stepsOf('L'), CUP_STEPS = stepsOf('C'), EURO_STEPS = stepsOf('E'), SUPER_STEP = stepsOf('S')[0];
const gap = (a: number, b: number) => Math.round((DAYS[b].getTime() - DAYS[a].getTime()) / 864e5);
/** Days from one date in the calendar to the next. */
export const daysIn = (s: number) => gap(s, s + 1);
/** Days since the season began. */
export const dayNo = (g: Game) => gap(0, g.step) + (g.day ?? 0);
/** Days until the window shuts, which is the next match day. 1 means deadline day. */
export const daysLeft = (g: Game) => { let e = g.step; while (windowOpen(e)) e++; return gap(0, e) - dayNo(g); };
export const dayDate = (year: number, s: number, day = 0) => { const d = DAYS[s]; return new Date(year + d.getFullYear() - 2000, d.getMonth(), d.getDate() + day); };
export function dateOf(g: Game, s?: number) { return dayDate(g.year, s ?? g.step, s === undefined ? g.day : 0).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
export const money = (n: number) => {
  const a = Math.abs(n), s = n < 0 ? '−' : '';
  return s + '£' + (a >= 1e6 ? (a / 1e6).toFixed(a >= 1e8 ? 0 : 1) + 'M' : a >= 1000 ? (a / 1000).toFixed(a >= 1e5 ? 0 : 1).replace('.0', '') + 'K' : Math.round(a));
};
