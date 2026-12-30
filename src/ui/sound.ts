// Match sounds, all made in the browser: a crowd that follows the home team's fortunes, whistles, kicks and the net.
import { DT, PL, PW, type Act, type MP, type Match } from '../engine';
import { AUDIO, type Audio } from '../model';
import { Voice } from './voice';

type Ctx = BaseAudioContext;
const rnd = (a: number, b: number) => a + Math.random() * (b - a), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
function buffer(c: Ctx, sec: number, fill: (l: Float32Array, r: Float32Array, sr: number) => void, sr = 44100) { const b = c.createBuffer(2, Math.floor(sec * sr), sr); fill(b.getChannelData(0), b.getChannelData(1), sr); return b; }
/** Many voices at once: noise shaped into syllables. The ends are blended so it loops without a click. */
function murmur(c: Ctx, sec: number, voices: number, lo: number, hi: number, breath: number) {
  return buffer(c, sec, (l, r, sr) => {
    const n = l.length, W = 1024, waves = Array.from({ length: 12 }, () => { const a = rnd(.3, .9), b = rnd(.1, .6), d = rnd(.05, .35); return Float32Array.from({ length: W }, (_, i) => { const x = i / W * 6.2832; return Math.sin(x) * .6 + Math.sin(x * 2) * a + Math.sin(x * 3) * b + Math.sin(x * 4) * d; }); });
    for (let v = 0; v < voices; v++) {
      const f0 = rnd(lo, hi), pan = Math.random(), gl = Math.cos(pan * 1.57), gr = Math.sin(pan * 1.57); let at = Math.floor(rnd(0, n));
      for (let left = n; left > 0;) { // one voice: a run of short vowels with gaps
        const len = Math.floor(rnd(.12, .5) * sr * breath), g = rnd(.3, 1), f = f0 * rnd(.85, 1.2), bend = rnd(-.15, .15), wave = waves[Math.floor(Math.random() * 12)]; let ph = Math.random() * W, k = at % n;
        const inc = f * W / sr, slide = inc * bend / len; for (let i = 0; i < len; i++) { const u = i / len, e = 4 * u * (1 - u) * g; ph += inc + slide * i; const s = e * wave[ph & 1023]; l[k] += s * gl; r[k] += s * gr; if (++k === n) k = 0; }
        const gap = len + Math.floor(rnd(.02, .35) * sr); at += gap; left -= gap;
      }
    }
    level(l, r, .16);
  }, 16000);
}
function hiss(c: Ctx, sec: number) { return buffer(c, sec, (l, r) => { for (const d of [l, r]) { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; a = .985 * a + .015 * w; b = .8 * b + .2 * w; d[i] = a * 5 + b * .5; } const x = Math.floor(d.length * .1); for (let i = 0; i < x; i++) { const u = i / x; d[i] = d[i] * Math.sqrt(u) + d[d.length - x + i] * Math.sqrt(1 - u); } } level(l, r, .16); }); }
/** A stand clapping in time: clap, clap, clap-clap-clap. */
function claps(c: Ctx) {
  return buffer(c, 4, (l, r, sr) => { for (const beat of [0, .5, 1, 1.25, 1.5, 2, 2.5, 3, 3.25, 3.5]) for (let k = 0; k < 70; k++) { const at = Math.floor((beat + .06 + rnd(-.035, .035)) * sr), pan = Math.random(), g = rnd(.2, 1), len = Math.floor(rnd(.008, .02) * sr); let p = 0; for (let i = 0; i < len * 4; i++) { const w = Math.random() * 2 - 1, s = (w - p * .6) * g * Math.exp(-i / len); p = w; const q = (at + i) % l.length; l[q] += s * (1 - pan); r[q] += s * pan; } } level(l, r, .13); });
}
function level(l: Float32Array, r: Float32Array, want: number) { let s = 0; for (let i = 0; i < l.length; i++) s += l[i] * l[i] + r[i] * r[i]; const k = want / Math.sqrt(s / l.length / 2); for (let i = 0; i < l.length; i++) { l[i] = Math.tanh(l[i] * k); r[i] = Math.tanh(r[i] * k); } }

/** How loud each part of the crowd is, given the score. On neutral ground each side has half the seats. */
export function mood(home: number, away: number, neutral: boolean) {
  const d = home - away;
  if (neutral) return { talk: .5, sing: d ? .22 : .1, clap: d ? .18 : 0 };
  return d > 0 ? { talk: .85, sing: Math.min(.75, .5 + d * .1), clap: .5 } : d < 0 ? { talk: Math.max(.05, .16 - (-d - 1) * .05), sing: 0, clap: 0 } : { talk: .62, sing: .16, clap: 0 };
}

/** The recordings take a moment to make, so they are kept for the next match. */
let tapes: { people: AudioBuffer; shout: AudioBuffer; claps: AudioBuffer; hiss: AudioBuffer } | null = null;

export class Sound {
  private c: AudioContext | null = null; private out!: GainNode; private fx!: GainNode; private master!: GainNode; private bus!: Record<'talk' | 'hush' | 'sing' | 'clap' | 'roar' | 'away', GainNode>; private noise!: AudioBuffer;
  private seen = new WeakSet<Act>(); private was: { r: Match['restart']; flash: number; score: number; half: boolean; done: boolean; net: number; so: string; kicks: number; wood: number; half2: number; shot: Match['shot'] } | null = null; private quiet = 0; private hidden = () => this.vol();
  private duck!: GainNode; private talk = false;
  /** The crowd drops back at half-time and a little under the commentator. */
  private dip() { if (this.c) this.duck.gain.setTargetAtTime((this.talk ? .62 : 1) * (this.paused && this.low ? .4 : 1), this.c.currentTime, .12); }
  private paused = false; private low = false; private next = 0;
  private voice: Voice | null = null; private tail = 0; private menu = false;
  /** Let the player hear a volume they have just changed in the menu. The crowd can be heard already. */
  sample(k: string) { if (!this.c || !this.on) return; if (k === 'effects') this.whistle(this.c.currentTime + .03, .35); if (k === 'voice') this.voice?.sample(); }
  constructor(private neutral: boolean, private on: boolean, private mix: Audio = AUDIO) { if (on) this.start(); document.addEventListener('visibilitychange', this.hidden); }
  get enabled() { return this.on; }
  levels(mix: Audio) { this.mix = mix; if (!this.c) return; const t = this.c.currentTime; this.out.gain.setTargetAtTime(mix.crowd / 80, t, .05); this.fx.gain.setTargetAtTime(mix.effects / 80, t, .05); this.voice?.level(mix.voice / 100); }
  toggle(on: boolean) { this.on = on; if (on && !this.c) this.start(); this.vol(); }
  /** Half-time keeps some crowd noise; pausing stops everything. */
  pause(p: boolean, half = false, menu = false) { this.menu = menu; if (menu) this.voice?.hush(); this.paused = p; this.low = half || menu; if (p && !half) this.voice?.hush(); this.vol(); }
  private vol() { if (!this.c) return; const v = !this.on || document.hidden || (this.paused && !this.low) ? 0 : 1; this.dip(); this.master.gain.setTargetAtTime(v, this.c.currentTime, .08); if (v) void this.c.resume(); }
  private start() { try { const c = this.c = new AudioContext(); this.build(c); this.voice = new Voice(c, this.master, d => { this.talk = d; this.dip(); }); this.levels(this.mix); void c.resume(); this.vol(); } catch (e) { console.warn('No sound', e); this.c = null; } }
  /** Also used by the sound check, which renders to a file instead of the speakers. */
  build(c: Ctx) {
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; const trim = c.createGain(); trim.gain.value = .8; lim.connect(trim); trim.connect(c.destination); this.master = c.createGain(); this.master.gain.value = 1; this.master.connect(lim); this.duck = c.createGain(); this.duck.connect(this.master); this.out = c.createGain(); this.out.connect(this.duck); this.fx = c.createGain(); this.fx.connect(this.master); tapes ??= { people: murmur(c, 7, 70, 110, 330, 1), shout: murmur(c, 5, 90, 190, 480, 2.6), claps: claps(c), hiss: hiss(c, 5) }; const { people, shout } = tapes; this.noise = tapes.hiss;
    const loop = (buf: AudioBuffer, type: BiquadFilterType, f: number, q: number, rate = 1) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(this.out); s.start(0, Math.random() * 3); return g; };
    this.bus = { talk: loop(people, 'lowpass', 1100, .4), hush: loop(this.noise, 'bandpass', 700, .5), sing: loop(shout, 'bandpass', 620, .7, .72), clap: loop(tapes.claps, 'bandpass', 1500, .5), roar: loop(shout, 'lowpass', 2300, .3, 1.05), away: loop(shout, 'bandpass', 900, .8, .95) };
  }
  private set(k: keyof Sound['bus'], v: number, t: number, tc: number) { this.bus[k].gain.setTargetAtTime(v, t, tc); }
  private clear(t: number) { for (const g of Object.values(this.bus)) g.gain.cancelScheduledValues(t); }
  /** Follow the score, slowly. `lift` from 0 to 1 is how close the home side is to scoring. */
  crowd(home: number, away: number, lift: number, t: number) {
    if (t < this.quiet || t < this.next && t > this.next - 1) return; this.next = t + .2;
    const m = mood(home, away, this.neutral); this.set('talk', m.talk * (.5 + .5 * lift), t, .8); this.set('hush', m.talk * (.22 + .4 * lift), t, .7);
    this.set('sing', m.sing * .5, t, 2); this.set('clap', m.clap * .4, t, 2); this.set('roar', lift * lift * m.talk * .3, t, .4); this.set('away', !this.neutral && away > home ? .05 : 0, t, 2);
  }
  /** A goal. The home crowd erupts for its own and falls silent for the visitors, apart from a few away fans. */
  goal(byHome: boolean, t: number) {
    const loud = this.neutral ? .5 : byHome ? 1 : 0; this.quiet = t + (loud ? 6 : 4); this.clear(t);
    if (loud) { this.set('roar', 1.5 * loud, t, .1); this.set('hush', .8 * loud, t, .12); this.set('roar', .9 * loud, t + 2.2, .9); this.set('roar', .15 * loud, t + 4.6, 1.1); this.set('clap', .5 * loud, t + 3, .8); }
    else { for (const k of ['talk', 'hush', 'sing', 'clap', 'roar'] as const) this.set(k, k === 'talk' ? .04 : 0, t, .12); this.set('away', .28, t + .15, .15); this.set('away', .05, t + 3.4, .7); }
  }
  /** A near miss or a save: a short swell. */
  ooh(byHome: boolean, t: number) { if (t < this.quiet) return; const v = this.neutral ? .35 : byHome ? .7 : .12; this.quiet = t + 1.6; this.clear(t); this.set('roar', v, t, .09); this.set('roar', .02, t + .55, .35); }
  /** A referee's whistle: two close notes with a rattling pea. */
  whistle(t: number, len: number, vol = .3) {
    const c = this.master.context, g = c.createGain(), am = c.createGain(), lfo = c.createOscillator(), depth = c.createGain(); lfo.frequency.value = 38; depth.gain.value = .4; am.gain.value = .6; lfo.connect(depth); depth.connect(am.gain); am.connect(g); g.connect(this.fx);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .015); g.gain.setValueAtTime(vol, t + Math.max(.03, len - .04)); g.gain.linearRampToValueAtTime(0, t + len);
    for (const [f, v] of [[2750, .5], [2960, .4], [5700, .06]]) { const o = c.createOscillator(), q = c.createGain(); o.frequency.setValueAtTime(f * .93, t); o.frequency.exponentialRampToValueAtTime(f, t + .03); q.gain.value = v; o.connect(q); q.connect(am); o.start(t); o.stop(t + len + .02); } lfo.start(t); lfo.stop(t + len + .02);
  }
  /** Boot on ball, scaled by how hard it was hit and how far away it is. */
  thump(t: number, pw: number, x: number) {
    const c = this.master.context, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); p.pan.value = clamp((x - PL / 2) / PL, -.5, .5); o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(65, t + .07); g.gain.setValueAtTime(.12 + .4 * pw, t); g.gain.exponentialRampToValueAtTime(.001, t + .11); o.connect(g); g.connect(p); p.connect(this.fx); o.start(t); o.stop(t + .13); this.puff(t, .03, 1800, .05 + .14 * pw);
  }
  private puff(t: number, len: number, f: number, vol: number) { const c = this.master.context, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = .8; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(b); b.connect(g); g.connect(this.fx); s.start(t, Math.random() * 4, len + .02); }
  /** The ring of a post. */
  private clang(t: number) { const c = this.master.context; for (const [f, v] of [[430, .3], [1130, .22], [2210, .1]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .45); o.connect(g); g.connect(this.fx); o.start(t); o.stop(t + .5); } }
  /** Call once a frame. `lag` is how far, in seconds, the picture runs behind the match. */
  update(m: Match, lag: number) {
    const w = this.was, r = m.restart, now = { r, flash: m.goalFlash, score: m.score[0] + m.score[1], half: m.halfTime, half2: m.half, done: m.finished, net: m.net?.at ?? 0, shot: m.shot, so: m.so?.phase ?? '', kicks: m.kicks.length, wood: m.wood }; this.was = now;
    const live = !!this.c && this.on && this.c.state === 'running', acts: [MP, Act][] = []; for (const q of m.all()) for (const a of q.acts) if (!this.seen.has(a)) { this.seen.add(a); acts.push([q, a]); }
    if (m.finished && !this.tail) this.tail = window.setInterval(() => { if (this.c?.state === 'running' && this.on) this.voice?.update(m, this.c.currentTime); }, 100); // the picture stops at the final whistle, but the commentator has the last word
    if (!live || this.menu) return; const t = this.c!.currentTime + .01 + lag; if (!w) { this.voice?.update(m, t); return; }
    for (const [q, a] of acts) if ((a.k === 'kick' || a.k === 'head') && (m.clock - a.at) * DT < .5) this.thump(t, a.k === 'head' ? a.pw * .4 : a.pw, q.x);
    if (now.net !== w.net) this.puff(t, .3, 3200, .3);
    if (now.score > w.score) { this.goal(m.lastGoal === 0, t); this.whistle(t + .9, .5, .16); }
    else if (w.shot && !m.shot && w.shot.xg > .05) this.ooh(w.shot.by.team === 0, t);
    if (r !== w.r && r && (r.type === 'free' || r.type === 'pen') && now.score === w.score) this.whistle(t, r.type === 'pen' ? .75 : .32);
    if (!r && w.r && (w.r.type === 'kickoff' || w.r.type === 'pen') && !m.finished) this.whistle(t - lag, .45);
    if (now.kicks > w.kicks) { const k = m.kicks[m.kicks.length - 1], home = k.team === 0; if (k.ok) { this.goal(home, t); this.quiet = t + 2.5; } else this.ooh(!home, t); }
    if (now.so === 'set' && w.so !== 'set') this.whistle(t + .5, .4); if (now.wood !== w.wood) this.clang(t);
    if (now.half2 !== w.half2) { this.whistle(t, .35); this.whistle(t + .5, .9); }
    if (now.done && !w.done) this.full(t);
    this.voice?.update(m, t);
    const b = m.ball, dir = m.dir(0), deep = dir > 0 ? b.x : PL - b.x, lift = r || m.owner?.team === 1 ? 0 : clamp((deep - 68) / 30, 0, 1) * (1 - Math.abs(b.y - PW / 2) / PW); this.crowd(m.score[0], m.score[1], m.shot?.by.team === 0 ? 1 : lift, t);
  }
  private full(t: number) { this.whistle(t, .3); this.whistle(t + .45, .3); this.whistle(t + .9, 1.1); }
  /** After skipping ahead: just the final whistle, and the crowd's mood at the end. */
  skip(m: Match) { this.was = null; this.voice?.skip(m); this.update(m, 0); if (this.c && this.on) { const t = this.c.currentTime + .05; this.quiet = 0; this.full(t); this.crowd(m.score[0], m.score[1], 0, t); } }
  destroy() { document.removeEventListener('visibilitychange', this.hidden); const c = this.c; this.c = null; this.voice?.stop(); clearInterval(this.tail); if (c) { this.master.gain.setTargetAtTime(0, c.currentTime, .25); setTimeout(() => void c.close(), 1200); } }
}
