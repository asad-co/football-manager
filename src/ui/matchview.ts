import { DT, Match, PL, PW } from '../engine';
import * as M from '../model';
import type { Fixture, Game } from '../model';
import type { Cam, Pitch3D } from './pitch3d';
import { Officials } from './officials';
import { Sound } from './sound';
import { venue } from './pages';
import { audioInput, audioPanel, crest, fitBar, fullScreen, graphicsPanel, ink, kits, posTag, sliders, SLIDERS } from './bits';

const VIEWS: [Cam | '2d', string][] = [['tv', 'TV'], ['close', 'Close up'], ['behind', 'Behind your team'], ['top', 'From above'], ['2d', 'Flat 2D']];

/** Anything that could change a paused picture. */
const WAKE = ['pointerdown', 'click', 'keydown', 'wheel', 'input'];

export class MatchView {
  m: Match; side: 0 | 1; paused = false; speed = 1; tab: 'feed' | 'tactics' | 'subs' | 'stats' | 'pens' = 'feed';
  private raf = 0; private acc = 0; private last = 0; private shown = -1; private kit: [string, string]; private out = 0; private ro: ResizeObserver; private ended = false;
  private p3: Pitch3D | null = null; private from = 0; private note = '';
  private refs: Officials; private snd: Sound; private lag = 0; private capKey = ''; private capAt = 0;
  constructor(private g: Game, private f: Fixture, m: Match, private root: HTMLElement, private done: () => void) {
    this.refs = new Officials(m); this.snd = new Sound(!!f.neutral, g.settings.sound !== false, g.settings.audio);
    this.m = m; this.side = f.h === g.user ? 0 : 1;
    const h = g.clubs[f.h], a = g.clubs[f.a]; this.kit = kits(h, a); const key = (k: string) => `<kbd>${k}</kbd>`, own = f.neutral ? 'You play on neutral ground' : venue(g, f) === 'Home' ? 'You play at home' : 'You play away';
    root.innerHTML = `<div class="match"><div class="field"><canvas id="cv"></canvas><canvas id="c3" hidden></canvas><div class="flash" id="fl" hidden>GOAL</div></div>
      <header class="score"><div class="bug"><span id="clk">1'</span><em id="add" title="Added time" hidden></em><i style="background:${this.kit[0]}"></i><b>${h.short}</b><strong id="sc">0–0</strong><b>${a.short}</b><i style="background:${this.kit[1]}"></i></div><div class="sub" id="ps" hidden></div><small>${own}</small><small class="rival" id="rv"></small></header>
      <div class="cap" id="cap" hidden></div><div class="note" id="nt" role="status"></div><div class="fps" id="fps" hidden></div>
      <div class="ctl"><button data-m="pause"><span id="pp">Pause</span>${key('Space')}</button><button data-m="menu"><span id="mn">Menu</span>${key('Esc')}</button></div><p class="ticker" id="tick"></p>
      <button class="show" data-m="panel">Commentary and tactics${key('T')}</button>
      <aside><button class="hide" data-m="panel">Hide panel${key('T')}</button><nav class="tabs">${[['feed', 'Commentary'], ['tactics', 'Tactics'], ['subs', 'Subs'], ['stats', 'Stats']].map(([k, n]) => `<button data-m="tab" data-v="${k}">${n}</button>`).join('')}</nav><div id="mp"></div></aside>
      <div class="mveil" id="mv" data-m="shade" hidden></div></div>`;
    this.showPanel(g.settings.panel !== false); document.addEventListener('keydown', this.key); document.addEventListener('keyup', this.keyUp);
    root.onclick = e => this.click(e); root.oninput = e => this.input(e); root.onchange = e => { const k = (e.target as HTMLElement).dataset.snd; if (k) this.snd.sample(k); };
    for (const e of WAKE) document.addEventListener(e, this.wake, { passive: true });
    this.ro = new ResizeObserver(() => { this.wake(); this.p3?.setInset(this.inset()); this.p3?.resize(); this.draw(1); }); this.ro.observe(root.querySelector('.field')!);
    this.panel(); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); void this.setView();
  }
  private get view() { return this.g.settings.view ?? 'tv'; }
  /** Switch between the flat pitch and the 3D cameras. Falls back to 2D if the browser can't do 3D. */
  private async setView() {
    if (this.view !== '2d' && !this.p3 && !this.note) try {
      const { Pitch3D, LAG } = await import('./pitch3d'); this.lag = LAG * DT; await document.fonts.load('600 32px "Barlow Condensed"'); await document.fonts.load('700 32px "Barlow Condensed"');
      if (this.gone) return; const g = this.g, f = this.f;
      if (!this.p3) this.p3 = new Pitch3D(this.$('c3') as HTMLCanvasElement, { home: g.clubs[f.h], away: g.clubs[f.a], kit: this.kit, night: f.kind !== 'L', comp: M.compName(f), side: this.side, names: g.settings.names, officials: this.refs });
    } catch (e) { console.warn('3D view unavailable', e); this.note = "3D isn't available in this browser, so this is the 2D view."; if (this.menu) this.drawMenu(); else this.say(this.note); }
    const on = this.view !== '2d' && !!this.p3; this.$('cv').hidden = on; this.$('c3').hidden = !on;
    if (on) { this.p3!.setCam(this.view as Cam); this.p3!.setInset(this.inset()); this.p3!.resize(); }
    this.wake(); this.draw(1);
  }
  // ---------- keys, menu and side panel
  private menu = false; private resume = false; private open = false; private noteT = 0;
  private key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), box = document.activeElement as HTMLInputElement | null;
    if (k === ' ') { // always pause or continue, whichever button was used last. A tick box reached with the Tab key still works
      if (box?.type === 'checkbox' && box.matches(':focus-visible')) return; e.preventDefault(); if (e.repeat || this.ended) return; if (this.menu) this.setMenu(false, true); else this.pause(!this.paused);
    } else if (e.repeat || this.ended) { if (k === 't' && !e.repeat) this.togglePanel(); }
    else if (k === 'escape') { e.preventDefault(); this.setMenu(!this.menu); }
    else if (k === 'c') this.nextCam();
    else if (k === 'arrowleft' || k === 'arrowright') { if (this.menu || this.m.so || box?.type === 'range') return; e.preventDefault(); this.nextStyle(k === 'arrowright' ? 1 : -1); } // a slider in use keeps its arrow keys
    else if (k === 'arrowup' || k === 'arrowdown') { if (this.menu || this.m.so || box?.type === 'range') return; e.preventDefault(); this.nextFormation(k === 'arrowdown' ? 1 : -1); }
    else if (k === 't') this.togglePanel();
  };
  private keyUp = (e: KeyboardEvent) => { if (e.key === ' ' && (document.activeElement as HTMLElement | null)?.tagName === 'BUTTON') e.preventDefault(); }; // some browsers press the button here
  private cams() { return this.note ? VIEWS.slice(-1) : VIEWS; }
  private setCam(v: Cam | '2d') { this.g.settings.view = v; void this.setView(); if (this.menu) this.drawMenu(); }
  private nextCam() { const l = this.cams(), i = l.findIndex(v => v[0] === this.view), n = l[(i + 1) % l.length]; this.setCam(n[0]); if (!this.menu) this.say(this.note || `Camera: ${n[1]}`); }
  private styleNow() { const t = this.m.teams[this.side].tactic; return M.STYLES.findIndex(s => SLIDERS.every(([k]) => s.s[k] === t[k])); }
  /** Step through the team styles, in the order the Tactics panel lists them, and show where we are. */
  private nextStyle(d: 1 | -1) {
    const n = M.STYLES.length, i = this.styleNow(), to = i < 0 ? (d > 0 ? 0 : n - 1) : (i + d + n) % n; this.m.setSliders(this.side, M.STYLES[to].s); if (this.tab === 'tactics') this.panel();
    this.say(this.strip(M.STYLES.map(s => s.name), to) + `<small>${M.STYLES[to].blurb}</small>`);
  }
  /** The same for formations. */
  private nextFormation(d: 1 | -1) {
    const l = M.FORMATIONS, n = l.length, i = l.indexOf(this.m.teams[this.side].tactic.formation), to = i < 0 ? (d > 0 ? 0 : n - 1) : (i + d + n) % n; this.m.setSlots(this.side, l[to], M.formationSlots(l[to])); if (this.tab === 'tactics') this.panel();
    this.say(this.strip(l, to));
  }
  private strip(names: string[], now: number) { return `<span class="styles">${names.map((s, j) => `<span class="${j === now ? 'now' : ''}">${s}</span>`).join('')}</span>`; }
  /** A short message near the bottom of the picture. */
  private say(html: string) { const n = this.$('nt'); n.innerHTML = html; n.classList.add('on'); clearTimeout(this.noteT); this.noteT = window.setTimeout(() => n.classList.remove('on'), 1600); }
  private togglePanel() { this.g.settings.panel = !this.open; this.showPanel(!this.open); }
  private showPanel(on: boolean) { this.open = on; this.root.querySelector('.match')!.classList.toggle('open', on); this.p3?.setInset(this.inset()); if (on) this.panel(); }
  /** Width the open panel takes from the picture. On a small window it simply covers it. */
  private inset() { const w = this.root.clientWidth; return this.open && w > 900 ? 340 : 0; }
  /** The match waits while the menu is open, then carries on if it was playing. */
  private setMenu(on: boolean, play = false) {
    if (on === this.menu) return; const el = this.$('mv'); this.menu = on; el.hidden = !on;
    if (on) { this.resume = !this.paused; this.paused = true; this.snd.pause(true, this.m.linedUp, true); this.drawMenu(); el.querySelector<HTMLElement>('[data-m=close]')!.focus({ preventScroll: true }); }
    else { el.innerHTML = ''; this.paused = !(this.resume || play); this.pause(this.paused, this.label); }
  }
  private drawMenu() {
    const s = this.g.settings; this.$('mv').innerHTML = `<div class="menu" role="dialog" aria-label="Match menu"><h2>Match menu</h2><button class="go big" data-m="close">Back to the match</button>
      <h4>Speed</h4><div class="chips">${[1, 2, 3, 4].map(v => `<button data-m="speed" data-v="${v}" aria-pressed="${v === this.speed}">${v}×</button>`).join('')}</div>
      <h4>Camera <kbd>C</kbd></h4><div class="chips">${this.cams().map(([k, n]) => `<button data-m="cam" data-v="${k}" aria-pressed="${k === this.view || !!this.note}">${n}</button>`).join('')}</div>${this.note ? `<p class="hint">${this.note}</p>` : ''}
      <h4>Sound</h4>${audioPanel(s)}${graphicsPanel(s, 'm')}<button data-m="full">Full screen <kbd>F</kbd></button><button data-m="skip">Skip to the end of the match</button></div>`;
  }

  private gone = false;
  destroy() { this.gone = true; clearTimeout(this.nap); for (const e of WAKE) document.removeEventListener(e, this.wake); document.removeEventListener('keydown', this.key); document.removeEventListener('keyup', this.keyUp); clearTimeout(this.noteT); this.snd.destroy(); this.root.onchange = null; this.p3?.destroy(); this.p3 = null; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.root.onclick = null; this.root.oninput = null; }
  private due = 0; private nap = 0; private lively = 0; private frames = 0; private counted = 0;
  /** Draw for a moment longer, even when paused, so the picture can catch up with a change. */
  private wake = () => { if (this.gone || this.ended) return; const now = performance.now(); this.lively = now + 1500; if (this.nap) { clearTimeout(this.nap); this.nap = 0; this.last = this.from = now; this.raf = requestAnimationFrame(this.loop); } };
  /** Pictures drawn in the last half second or so, in the corner. */
  private count(now: number, drew: boolean) {
    if (drew) this.frames++; const t = now - this.counted; if (t < 500) return; const el = this.$('fps'), on = !!this.g.settings.showFps, text = `${Math.round(this.frames * 1000 / t)} FPS`; this.frames = 0; this.counted = now;
    if (el.hidden === on) el.hidden = !on; if (on && el.textContent !== text) el.textContent = text;
  }
  private loop = (now: number) => {
    const limit = this.g.settings.fps ?? M.FPS, still = this.paused && !this.m.finished && now > this.lively; if (this.p3) this.p3.limit = limit;
    if (limit && !still) { if (now < this.due - 2) { this.raf = requestAnimationFrame(this.loop); return; } const gap = 1000 / limit; this.due = now - this.due > gap ? now + gap : this.due + gap; }
    const dt = Math.min(.1, (now - this.last) / 1000); this.last = now;
    if (!this.paused && !this.m.finished) {
      this.acc += dt * this.speed;
      while (this.acc >= DT && !this.m.finished) {
        this.acc -= DT; this.m.tick(); this.refs.step(this.m); this.p3?.record(this.m);
        if (this.m.halfTime) { this.pause(true, ['', '', 'Start second half', 'Start extra time', 'Start last 15 minutes'][this.m.half]); this.acc = 0; break; }
      }
    }
    if (!still) this.draw(Math.min(1, this.acc / DT)); this.count(now, !still); this.hud(); this.snd.update(this.m, this.p3 && this.view !== '2d' ? this.lag / this.speed : 0); this.caption();
    if (this.m.finished) this.end(); else if (still) this.nap = window.setTimeout(() => { this.nap = 0; this.raf = requestAnimationFrame(this.loop); }, 100); // nothing moves, but the crowd and commentator may still be talking
    else this.raf = requestAnimationFrame(this.loop);
  };
  private $(id: string) { return this.root.querySelector<HTMLElement>('#' + id)!; }
  /** Who is being booked or substituted, over the picture. */
  private caption() {
    const m = this.m, el = this.$('cap'), b = m.booking, on = m.changes.filter(c => c.on), nm = (q: { num: number; p: M.Player }) => `${q.num} ${q.p.name}`;
    const html = b ? `<p>${b.second ? '<i class="yc"></i>' : ''}<i class="${b.red ? 'rc' : 'yc'}"></i><span>${nm(b.who)}<small>${m.teams[b.who.team].name}${b.second ? ', second yellow card' : b.red ? ', sent off' : ', yellow card'}</small></span></p>` : on.map(c => `<p>${crest(this.g.clubs[m.teams[c.team].club], 26)}<span><b class="on">▲ ${nm(c.n)}</b><b class="off">▼ ${nm(c.out)}</b></span></p>`).join('');
    const now = performance.now(); if (html) this.capAt = now; if (html ? html !== this.capKey : this.capKey && now - this.capAt > 900) { this.capKey = html; el.innerHTML = html; el.hidden = !html; }
    const n = m.changes.map(c => c.out.p.id + (c.on ? '+' : '')).join(); if (n !== this.queued) { this.queued = n; if (this.tab === 'subs') this.panel(); }
  }
  private queued = ''; private kicks = -1;
  /** Open the shoot-out panel when penalties begin, and keep it up to date. */
  private shootout() {
    const m = this.m; if (!m.so || this.kicks === m.kicks.length) return;
    const ps = this.$('ps'); ps.hidden = false; ps.innerHTML = [0, 1].map(t => `<div><b>${this.g.clubs[t ? this.f.a : this.f.h].code}</b><span>${m.kicks.filter(k => k.team === t).slice(-7).map(k => `<i class="${k.ok ? 'in' : 'out'}">${k.ok ? '✓' : '✕'}</i>`).join('')}</span><strong>${m.so!.s[t]}</strong></div>`).join('');
    if (this.kicks < 0) { this.root.querySelector('.tabs')!.insertAdjacentHTML('beforeend', '<button data-m="tab" data-v="pens">Penalties</button>'); this.tab = 'pens'; this.kicks = m.kicks.length; this.panel(); }
    else { this.kicks = m.kicks.length; if (this.tab === 'pens') this.panel(); }
  }
  private label = 'Continue';
  private pause(p: boolean, label = 'Continue') { this.label = label; this.snd.pause(p, this.m.linedUp); this.paused = p; const b = this.$('pp'); b.textContent = p ? label : 'Pause'; b.parentElement!.classList.toggle('go', p); if (this.tab === 'tactics') this.panel(); }
  private end() {
    if (this.ended) return; this.ended = true; cancelAnimationFrame(this.raf); clearTimeout(this.nap); this.nap = 0; this.$('fps').hidden = true;
    this.wrap();
  }
  private wrap() {
    this.shootout(); this.tab = this.m.pens ? 'pens' : 'stats'; this.hud(); this.showPanel(true);
    this.root.querySelector('.ctl')!.innerHTML = '<button class="go" data-m="finish">Continue to results</button>';
  }
  private tickAt = 0;
  private hud() {
    const m = this.m, rival = m.teams[1 - this.side]; this.shootout(); { const el = this.$('rv'), t = `${rival.name}: ${rival.tactic.formation}, ${M.styleName(rival.tactic)}`; if (el.textContent !== t) { if (el.textContent) { el.classList.remove('new'); void el.offsetWidth; el.classList.add('new'); } el.textContent = t; if (this.tab === 'tactics') this.panel(); } } this.$('sc').textContent = `${m.score[0]}–${m.score[1]}`; this.$('clk').textContent = m.so ? 'Pens' : m.finished ? (m.extra ? 'AET' : 'FT') : m.halfTime || (this.paused && m.linedUp && m.half > 1) ? (m.half === 3 ? 'FT' : 'HT') : `${m.extra ? 'ET ' : ''}${m.minute}${m.plus ? `+${m.plus}` : ''}'`;
    const add = this.$('add'); add.hidden = m.added === null || m.finished || !!m.so; if (!add.hidden) add.textContent = `+${m.added}`;
    if (m.events.length !== this.shown) { this.shown = m.events.length; const e = m.events[m.events.length - 1], t = this.root.querySelector('#tick'); if (t) { t.textContent = e.text; this.tickAt = performance.now(); } if (this.tab === 'feed' || e.kind === 'sub' || e.kind === 'injury') this.panel(); }
    this.$('tick').classList.toggle('on', performance.now() - this.tickAt < 6000);
    if (this.tab === 'stats' && !m.finished && Math.random() < .03) this.panel();
  }
  private click(ev: Event) {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-m]'); if (!b) return; const v = b.dataset.v!;
    switch (b.dataset.m) {
      case 'pause': this.pause(!this.paused); break;
      case 'menu': this.setMenu(true); break;
      case 'close': this.setMenu(false); break;
      case 'full': void fullScreen(); break;
      case 'fps': this.g.settings.fps = +v as 30; this.drawMenu(); break;
      case 'shade': if (ev.target === b) this.setMenu(false); break;
      case 'panel': this.togglePanel(); break;
      case 'cam': this.setCam(v as Cam); break;
      case 'speed': this.speed = +v; this.$('mn').textContent = this.speed > 1 ? `Menu, ${this.speed}× speed` : 'Menu'; this.drawMenu(); break;
      case 'skip': this.menu = false; this.$('mv').hidden = true; this.$('mv').innerHTML = ''; this.paused = false; this.snd.pause(false); this.m.runToEnd(); this.snd.skip(this.m); this.caption(); this.refs.reset(this.m); this.p3?.reset(); this.draw(1); this.end(); break;
      case 'undo': this.m.cancelSub(+v); this.panel(); break;
      case 'tab': this.tab = v as typeof this.tab; this.panel(); break;
      case 'out': this.out = this.out === +v ? 0 : +v; this.panel(); break;
      case 'in': if (this.out && this.m.sub(this.side, this.out, +v)) { this.out = 0; this.panel(); } break;
      case 'style': this.m.setSliders(this.side, M.STYLES.find(s => s.name === v)!.s); this.panel(); break;
      case 'form': this.m.setSlots(this.side, v, M.formationSlots(v)); this.panel(); break;
      case 'finish': this.destroy(); this.done(); break;
    }
  }
  private input(ev: Event) {
    const i = ev.target as HTMLInputElement; if (i.dataset.set === 'showFps') { this.g.settings.showFps = i.checked; this.counted = 0; return; } if (audioInput(this.g.settings, i)) { if (i.dataset.snd === 'all') this.snd.toggle(i.checked); this.snd.levels(this.g.settings.audio ?? M.AUDIO); return; } const k = i.dataset.live as keyof M.Sliders; if (!k) return;
    this.m.setSliders(this.side, { [k]: +i.value }); i.parentElement!.querySelector('output')!.textContent = SLIDERS.find(s => s[0] === k)![2][+i.value - 1];
  }
  private panel() {
    if (!this.open) return;
    this.root.querySelectorAll<HTMLElement>('[data-m=tab]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === this.tab)));
    const m = this.m, el = this.$('mp'), t = m.teams[this.side].tactic;
    if (this.tab === 'feed') el.innerHTML = `<ol class="feed">${[...m.events].reverse().map(e => `<li class="${e.kind}"><b>${e.min}${e.plus ? `+${e.plus}` : ''}'</b><span>${e.text}</span></li>`).join('')}</ol>`;
    if (this.tab === 'tactics') el.innerHTML = `<p class="hint">Changes are for this match only.${this.paused && !m.linedUp ? ' Players move into the new shape when you continue.' : ''}</p><p><b>Opponent:</b> ${m.teams[1 - this.side].tactic.formation}, ${M.styleName(m.teams[1 - this.side].tactic)}</p><h4>Style <kbd>←</kbd> <kbd>→</kbd></h4><div class="chips">${M.STYLES.map(s => `<button data-m="style" data-v="${s.name}" title="${s.blurb}" aria-pressed="${SLIDERS.every(([k]) => s.s[k] === t[k])}">${s.name}</button>`).join('')}</div>${sliders(t, 'live')}<h4>Formation <kbd>↑</kbd> <kbd>↓</kbd></h4><div class="chips">${M.FORMATIONS.map(f => `<button data-m="form" data-v="${f}" aria-pressed="${f === t.formation}">${f}</button>`).join('')}</div>`;
    if (this.tab === 'pens') {
      const seen = m.kicks, n = (t: number) => seen.filter(k => k.team === t && k.ok).length;
      el.innerHTML = `<h3>Penalty shoot-out</h3>${[0, 1].map(t => `<div class="so"><b>${m.teams[t].name}</b><strong>${n(t)}</strong><p>${seen.filter(k => k.team === t).map(k => `<i class="${k.ok ? 'in' : 'out'}" title="${k.p.name}">${k.ok ? '✓' : '✕'}</i>`).join('')}</p></div>`).join('')}<ol class="feed">${[...seen].reverse().map(k => `<li><b>${k.ok ? '✓' : '✕'}</b><span>${k.p.name} (${m.teams[k.team].name}) ${k.ok ? 'scores' : 'misses'}.</span></li>`).join('') || '<li><span></span><span>The first taker walks up.</span></li>'}</ol>`;
    }
    if (this.tab === 'subs') el.innerHTML = `<p class="hint">${m.left(this.side)} substitutions left. ${this.out ? 'Now choose who comes on.' : 'Choose who comes off.'}${m.linedUp ? '' : ' Changes are made the next time play stops.'}</p>${m.changes.filter(c => c.team === this.side).map(c => `<div class="wait"><span><b class="on">▲ ${c.in.name}</b><b class="off">▼ ${c.out.p.name}</b></span>${c.on || c.out.hurt ? '<small>Coming on now</small>' : `<button data-m="undo" data-v="${c.out.p.id}">Cancel</button>`}</div>`).join('')}
      <div class="plist">${m.on[this.side].filter(q => !m.leaving(q)).sort((a, b) => a.slot - b.slot).map(q => `<button data-m="out" data-v="${q.p.id}" aria-pressed="${this.out === q.p.id}">${posTag(q.pos)}<span>${q.p.name}${q.yellow ? ' <i class="yc"></i>' : ''}${q.knock ? ' <i class="hx" title="Carrying a knock"></i>' : ''}</span>${fitBar(q.energy)}<b>${q.rating.toFixed(1)}</b></button>`).join('')}</div>
      <h4>Bench</h4><div class="plist">${m.bench[this.side].filter(p => !m.changes.some(c => c.in === p)).map(p => `<button data-m="in" data-v="${p.id}" ${this.out && m.left(this.side) > 0 ? '' : 'disabled'}>${posTag(p.pos)}<span>${p.name}<small>${p.type}</small></span>${fitBar(p.fit)}<b>${M.ovr(p)}</b></button>`).join('') || '<p class="hint">Nobody left on the bench.</p>'}</div>`;
    if (this.tab === 'stats') {
      const [a, b] = m.stats, tp = a.poss + b.poss || 1, pc = (s: typeof a) => s.pass ? Math.round(100 * s.ok / s.pass) : 0;
      const row = (n: string, x: number, y: number, f = (v: number) => String(v)) => `<div class="stat"><b>${f(x)}</b><span>${n}</span><b>${f(y)}</b><i><u style="width:${x + y ? 100 * x / (x + y) : 50}%;background:${this.kit[0]}"></u><u style="flex:1;background:${this.kit[1]}"></u></i></div>`;
      const top = m.everyone().filter(q => q.mins > 20 || !m.finished).sort((x, y) => y.rating - x.rating).slice(0, 5);
      el.innerHTML = row('Possession', a.poss / tp * 100, b.poss / tp * 100, v => Math.round(v) + '%') + row('Shots', a.shots, b.shots) + row('On target', a.on, b.on) + row('Saves', Math.max(0, b.on - m.score[1]), Math.max(0, a.on - m.score[0])) + row('Expected goals', a.xg, b.xg, v => v.toFixed(1)) + row('Pass accuracy', pc(a), pc(b), v => v + '%') + row('Tackles won', a.tackles, b.tackles) + row('Corners', a.corners, b.corners) + row('Fouls', a.fouls, b.fouls) +
        `<h4>Best players</h4><div class="plist">${top.map(q => `<div>${posTag(q.pos)}<span>${q.p.name}<small>${m.teams[q.team].name}${q.goals ? `, ${q.goals} goal${q.goals > 1 ? 's' : ''}` : ''}</small></span><b>${Math.min(10, q.rating).toFixed(1)}</b></div>`).join('')}</div>`;
    }
  }
  private draw(k: number) {
    const fl = this.root.querySelector<HTMLElement>('#fl');
    if (this.p3 && this.view !== '2d') {
      const now = performance.now(), real = Math.min(1, (now - this.from) / 1000); this.from = now;
      const flash = this.p3.draw(this.m, k, real, this.g.settings.names); if (fl) { fl.hidden = flash <= 0; fl.style.opacity = String(Math.min(1, flash)); } return;
    }
    if (fl) fl.hidden = true;
    const cv = this.root.querySelector<HTMLCanvasElement>('#cv'); if (!cv) return;
    const box = cv.parentElement!, w = box.clientWidth - this.inset(), h = Math.min(w * 74 / 112, box.clientHeight - 128), W = h * 112 / 74, dpr = devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(h * dpr); cv.style.width = W + 'px'; cv.style.height = h + 'px'; } cv.style.marginRight = this.inset() + 'px';
    const c = cv.getContext('2d')!, s = cv.width / 112, X = (x: number) => (x + 3.5) * s, Y = (y: number) => (y + 3) * s, m = this.m, L = (a: number, b: number) => a + (b - a) * k;
    c.fillStyle = '#337a3d'; c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = '#3b8a45'; for (let i = 0; i < 12; i += 2) c.fillRect(X(i * 8.75), Y(0), 8.75 * s, PW * s);
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = Math.max(1, .14 * s); const R = (x: number, y: number, a: number, b: number) => c.strokeRect(X(x), Y(y), a * s, b * s), A = (x: number, y: number, r: number, p = 0, q = 6.2832) => { c.beginPath(); c.arc(X(x), Y(y), r * s, p, q); c.stroke(); };
    R(0, 0, PL, PW); R(0, 13.84, 16.5, 40.32); R(PL - 16.5, 13.84, 16.5, 40.32); R(0, 24.84, 5.5, 18.32); R(PL - 5.5, 24.84, 5.5, 18.32); R(-2, 30.34, 2, 7.32); R(PL, 30.34, 2, 7.32);
    c.beginPath(); c.moveTo(X(PL / 2), Y(0)); c.lineTo(X(PL / 2), Y(PW)); c.stroke(); A(PL / 2, PW / 2, 9.15); A(11, PW / 2, 9.15, -.925, .925); A(PL - 11, PW / 2, 9.15, Math.PI - .925, Math.PI + .925);
    c.textAlign = 'center'; const rad = 1.25 * s, b = m.ball;
    for (const q of m.all()) {
      const x = X(L(q.px, q.x)), y = Y(L(q.py, q.y)), gk = q.slot === 0, col = gk ? (q.team ? '#f7a8d0' : '#d7f24a') : this.kit[q.team];
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x + rad * .25, y + rad * .35, rad, rad * .9, 0, 0, 7); c.fill();
      c.fillStyle = col; c.beginPath(); if (q.dive > 0) c.ellipse(x, y, rad * .8, rad * 1.7, 0, 0, 7); else c.arc(x, y, rad, 0, 7); c.fill();
      c.lineWidth = Math.max(1, s * .16); c.strokeStyle = m.owner === q ? '#fff36b' : 'rgba(0,0,0,.55)'; c.stroke();
      c.fillStyle = ink(col); c.font = `600 ${1.45 * s}px "Barlow Condensed"`; c.textBaseline = 'middle'; c.fillText(String(q.num), x, y + s * .06);
      if (this.g.settings.names) { c.font = `500 ${1.5 * s}px "Barlow Condensed"`; c.fillStyle = q.team === this.side ? '#fff' : 'rgba(255,255,255,.7)'; c.textBaseline = 'top'; c.fillText(q.p.name.split(' ').slice(1).join(' '), x, y + rad * 1.2); }
      if (q.yellow) { c.fillStyle = '#ffd800'; c.fillRect(x + rad * .75, y - rad * 1.5, .8 * s, 1.15 * s); }
      if (q.knock || q.hurt) { c.fillStyle = '#fff'; c.fillRect(x - rad * 1.7, y - rad * 1.5, 1.3 * s, 1.3 * s); c.fillStyle = '#e3131f'; c.fillRect(x - rad * 1.7 + .5 * s, y - rad * 1.5 + .15 * s, .3 * s, s); c.fillRect(x - rad * 1.7 + .15 * s, y - rad * 1.5 + .5 * s, s, .3 * s); }
    }
    if (m.spare) { c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.arc(X(m.spare.x), Y(m.spare.y), .5 * s, 0, 7); c.fill(); }
    for (const q of m.changes) if (q.on) { c.fillStyle = this.kit[q.team]; c.strokeStyle = '#7dff9b'; c.lineWidth = s * .22; c.beginPath(); c.arc(X(q.x), Y(Math.min(q.y, PW + 1.8)), rad, 0, 7); c.fill(); c.stroke(); c.fillStyle = ink(this.kit[q.team]); c.font = `600 ${1.45 * s}px "Barlow Condensed"`; c.textBaseline = 'middle'; c.fillText(String(q.n.num), X(q.x), Y(Math.min(q.y, PW + 1.8)) + s * .06); }
    this.refs.all.slice(0, 3).forEach((o, i) => {
      const x = X(o.x), y = Y(o.y); c.fillStyle = '#14171b'; c.strokeStyle = '#ffe66b'; c.lineWidth = Math.max(1, s * .16); c.beginPath(); c.arc(x, y, rad * .8, 0, 7); c.fill(); c.stroke();
      if (o.sign === 'yellow' || o.sign === 'red') { c.fillStyle = o.sign === 'red' ? '#e3131f' : '#ffd800'; c.fillRect(x + rad * .6, y - rad * 2.4, 1.3 * s, 1.9 * s); }
      if (i && o.sign) { c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - rad * 2); c.stroke(); c.fillStyle = '#ff8a1f'; c.fillRect(x, y - rad * 2.2, 1.5 * s, 1.1 * s); }
    });
    const bx = X(L(b.px, b.x)), by = Y(L(b.py, b.y)), z = L(b.pz, b.z);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(bx + z * s * .2, by + z * s * .25, .5 * s, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.strokeStyle = '#111'; c.lineWidth = Math.max(1, s * .1); c.beginPath(); c.arc(bx, by - z * s * .35, (.58 + z * .05) * s, 0, 7); c.fill(); c.stroke();
    if (m.goalFlash > 0) { c.fillStyle = `rgba(0,0,0,${.45 * Math.min(1, m.goalFlash)})`; c.fillRect(0, Y(PW - 9) - 6 * s, cv.width, 12 * s); c.fillStyle = `rgba(255,255,255,${Math.min(1, m.goalFlash)})`; c.font = `700 ${9 * s}px "Barlow Condensed"`; c.textBaseline = 'middle'; c.fillText('GOAL', cv.width / 2, Y(PW - 9) + s * .6); }
  }
}
