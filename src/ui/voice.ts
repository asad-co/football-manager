// The commentator. Lines are short recordings joined together: a player's name, then what they did.
// All of them live in one file (see scripts/voice), so it works offline and in any browser.
import { DT, type Cue, type MP, type Match } from '../engine';
import { LINES, scoreKey, surname, type Line } from './lines';

/** Recordings are kept between matches. */
let pack: Promise<{ at: Record<string, [number, number]>; data: ArrayBuffer }> | null = null;
const fetchPack = () => pack ??= Promise.all([fetch('voice/index.json').then(r => r.json()), fetch('voice/clips.bin').then(r => r.arrayBuffer())]).then(([at, data]) => ({ at, data }));
/** A line waiting to be said: more important ones replace others, and it is dropped if it can't start by `by`. */
interface Say { keys: string[]; rank: number; from: number; by: number }

export class Voice {
  private gain: GainNode; private clips = new Map<string, AudioBuffer | null>(); private ready = false; private dead = false;
  private wait: Say | null = null; private until = 0; private rank = 0; private playing: AudioBufferSourceNode[] = []; private cut: GainNode | null = null; private talking = false;
  private seen = 0; private half = 1; private started = false; private owner: MP | null = null; private lastSaid: MP | null = null; private chat = 0; private filler = 0; private used = new Map<string, number>();
  constructor(private c: AudioContext, out: AudioNode, private duck: (on: boolean) => void) { this.gain = c.createGain(); this.gain.connect(out); void this.load(); }
  level(v: number) { this.gain.gain.setTargetAtTime(v * 1.25, this.c.currentTime, .05); }
  private async load() { try { const p = await fetchPack(); if (this.dead) return; this.pack = p; this.ready = true; } catch (e) { pack = null; console.warn('No commentary', e); } }
  private pack: { at: Record<string, [number, number]>; data: ArrayBuffer } | null = null;
  /** Unpack a recording ahead of time. */
  private get(k: string) {
    const c = this.clips.get(k); if (c !== undefined) return c; const e = this.pack?.at[k]; this.clips.set(k, null);
    if (e) this.c.decodeAudioData(this.pack!.data.slice(e[0], e[0] + e[1])).then(b => this.clips.set(k, b), () => {}); return null;
  }
  private prepared = false;
  private prepare(m: Match) {
    if (this.prepared) return; this.prepared = true;
    for (const t of m.teams) for (const p of [...t.xi, ...t.bench]) { this.get('n:' + surname(p.name)); this.get('N:' + surname(p.name)); }
    for (const t of m.teams) this.get('t:' + t.name); for (const k in this.pack!.at) if (!/^[nNt]:/.test(k)) this.get(k);
  }
  /** One of the versions of a line, avoiding the one used last. */
  private line(l: Line) { const n = LINES[l].length, was = this.used.get(l) ?? -1; let i = Math.floor(Math.random() * n); if (i === was) i = (i + 1) % n; this.used.set(l, i); return `${l}.${i}`; }
  private name(q: MP, loud = false) { return (loud ? 'N:' : 'n:') + surname(q.p.name); }
  private score(m: Match) { return 's:' + scoreKey(m.score[0], m.score[1]); }
  /** Ask for a line. Rank 0 is chatter, 1 a comment, 2 something that matters, 3 a goal or a whistle. */
  private say(rank: number, from: number, patience: number, ...keys: string[]) {
    const w = this.wait; if (w && w.rank > rank && w.by > from) return; if (from < this.until && this.rank > rank && this.until > from + patience) return;
    this.wait = { keys, rank, from, by: from + patience };
  }
  private play(s: Say, now: number) {
    const bufs = s.keys.map(k => this.get(k)).filter((b): b is AudioBuffer => !!b); if (!bufs.length) return; this.silence(now);
    const g = this.cut = this.c.createGain(); g.connect(this.gain); let t = now + .02;
    for (const b of bufs) { const n = this.c.createBufferSource(); n.buffer = b; n.connect(g); n.start(t); this.playing.push(n); t += b.duration + .05; }
    this.until = t; this.rank = s.rank; if (!this.talking) { this.talking = true; this.duck(true); }
  }
  private silence(now: number) { if (this.cut && this.until > now) { this.cut.gain.setTargetAtTime(0, now, .025); for (const n of this.playing) n.stop(now + .15); } this.playing = []; this.until = 0; }
  hush() { this.wait = null; this.silence(this.c.currentTime); if (this.talking) { this.talking = false; this.duck(false); } }
  /** Say something so the volume can be judged. */
  sample() { if (this.ready) this.play({ keys: [this.line('finish')], rank: 1, from: 0, by: 0 }, this.c.currentTime); }
  stop() { this.dead = true; this.hush(); }
  /** After skipping to the end: just the result. */
  skip(m: Match) { this.hush(); const end = [...m.cues].reverse().find(c => c.k === 'end'); this.seen = end ? m.cues.indexOf(end) : m.cues.length; }
  /** Call once a frame. `t` is when things happening in the match now will be seen. */
  update(m: Match, t: number) {
    if (!this.ready) return; this.prepare(m); const now = this.c.currentTime, L = (l: Line) => this.line(l);
    if (!this.started) { this.started = true; this.filler = this.chat = now + 6; if (m.clock < 60) { this.seen = m.cues.length; this.say(3, now + .5, 5, L('welcome'), 't:' + m.teams[0].name, 'against.0', 't:' + m.teams[1].name); } }
    for (; this.seen < m.cues.length; this.seen++) if ((m.clock - m.cues[this.seen].at) * DT < 2 || m.finished) this.call(m, m.cues[this.seen], t - (m.finished ? 0 : (m.clock - m.cues[this.seen].at) * DT));
    if (m.half !== this.half && !m.restart && !m.halfTime) { this.half = m.half; if (m.half > 1) this.say(2, t, 2, m.half === 2 ? L('second') : m.half === 3 ? L('extra') : 'extra2.0'); }
    this.chatter(m, t);
    const w = this.wait; if (w && now > w.by) this.wait = null; else if (w && now >= w.from && (now >= this.until || w.rank > this.rank)) { this.wait = null; this.play(w, now); }
    if (this.talking && now > this.until + .15) { this.talking = false; this.duck(false); }
  }
  /** Names as the ball moves around, with a remark now and then. */
  private chatter(m: Match, t: number) {
    const o = m.owner; if (m.restart || m.so || m.finished || t < this.until + .5 || this.wait) return;
    if (o && o !== this.owner) {
      this.owner = o; if (t < this.chat || o === this.lastSaid) return; this.lastSaid = o; const more = Math.random() < .25 && o.slot; this.chat = t + 1.6 + Math.random() * 2.4;
      this.say(0, t + .05, .5, this.name(o), ...(more ? [this.line('onball')] : [])); return;
    }
    if (t > this.filler + 34) {
      this.filler = t; const [a, b] = m.score, up = a > b ? 0 : 1, p = m.stats[0].poss / (m.stats[0].poss + m.stats[1].poss || 1), min = m.minute, T = (i: number) => 't:' + m.teams[i].name;
      const say = min > 80 && min < 90 ? [this.line('late')] : a !== b && min > 60 && Math.random() < .5 ? [T(1 - up), 'need.0'] : a !== b && Math.random() < .6 ? [T(up), this.line('lead'), this.score(m)] : p > .57 || p < .43 ? [T(p > .5 ? 0 : 1), this.line('pressure')] : a + b === 0 && min > 20 ? [this.line('level')] : null;
      if (say) this.say(1, t, 1, ...say);
    }
  }
  private call(m: Match, c: Cue, t: number) {
    const L = (l: Line) => this.line(l), T = 't:' + m.teams[c.team].name, n = c.who ? this.name(c.who) : '', N = c.who ? this.name(c.who, true) : '', half = Math.random() < .5;
    switch (c.k) {
      case 'start': break;
      case 'shot': this.say(2, t, .45, ...(c.who === this.lastSaid && t - this.until < 1.5 ? [] : [N]), L((c.v ?? 0) > 24 ? 'long' : 'shot')); break;
      case 'goal': this.filler = t + 5; this.say(3, t + .1, 2, L('goal'), N, L('finish'), ...(c.by && half ? ['setup.0', this.name(c.by)] : []), this.score(m), ...(m.score[0] !== m.score[1] ? ['t:' + m.teams[m.score[0] > m.score[1] ? 0 : 1].name, 'lead.0'] : [])); break;
      case 'save': this.say(2, t, 1.6, L('save'), ...(half ? [n, L('saveby')] : [])); break;
      case 'wide': this.say(2, t, 1.4, L((c.v ?? 0) > .3 ? 'sitter' : 'wide')); break;
      case 'block': this.say(1, t, .9, L('block')); break;
      case 'corner': this.say(1, t + .5, 2, L('corner'), ...(half ? [T] : [])); break;
      case 'goalkick': if (Math.random() < .35) this.say(0, t + .8, 1.5, L('goalkick')); break;
      case 'offside': this.say(1, t + .3, 2, L('offside'), ...(half ? [n] : [])); break;
      case 'free': { const r = m.restart; this.say(1, t + .4, 2, L(r && Math.abs(r.x - (m.dir(c.team) > 0 ? 105 : 0)) < 30 ? 'freekick' : 'foul')); break; }
      case 'pen': this.say(3, t + .2, 2.5, L('pen')); break;
      case 'yellow': this.say(2, t + 1.8, 2.5, L('yellow'), n); break;
      case 'second': this.say(3, t + 1.8, 3, 'second_yellow.0', n); break;
      case 'red': this.say(3, t + 1.6, 3, L('red'), N); break;
      case 'hurt': this.say(2, t + 2.2, 4, n, L('hurt')); break;
      case 'knock': this.say(1, t + 2.4, 4, n, L('knock')); break;
      case 'sub': this.say(1, t + .1, 3, L('sub'), n, 'comeson.0'); break;
      case 'tackle': if (Math.random() < .3) this.say(1, t + .1, .6, ...(half ? [n, L('wins')] : [L('tackle')])); break;
      case 'break': this.say(3, t + .8, 6, ...(c.v === 1 ? [L('half'), this.score(m)] : c.v === 2 ? ['toextra.0'] : ['extrahalf.0'])); break;
      case 'end': if (!m.pens) this.say(3, t + 1, 6, L('full'), this.score(m), ...(m.score[0] === m.score[1] ? [L('drawn')] : ['t:' + m.teams[m.score[0] > m.score[1] ? 0 : 1].name, L('winit')])); break;
      case 'shootout': this.say(3, t + .3, 4, 'shootout.0'); break;
      case 'step': this.say(2, t, 1.2, n, L('steps')); break;
      case 'scored': case 'saved': case 'missed': this.say(3, t, 1, L(c.k)); break;
      case 'won': this.say(3, t + 1.3, 4, T, 'wonpens.0'); break;
    }
    if (c.k === 'shot') this.lastSaid = c.who ?? null;
  }
}
