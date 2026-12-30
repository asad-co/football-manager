import { DT, Match, PL, PW } from '../engine';
import * as M from '../model';
import type { Fixture, Game } from '../model';
import type { Cam, Pitch3D } from './pitch3d';
import { Officials } from './officials';
import { Sound } from './sound';
import { crest, fitBar, ink, kits, posTag, sliders, SLIDERS } from './bits';

const VIEWS: [Cam | '2d', string][] = [['tv', '3D: TV camera'], ['close', '3D: Close up'], ['behind', '3D: Behind your team'], ['top', '3D: From above'], ['2d', '2D: Flat pitch']];

export class MatchView {
  m: Match; side: 0 | 1; paused = false; speed = 1; tab: 'feed' | 'tactics' | 'subs' | 'stats' | 'pens' = 'feed';
  private kick = 0; private kickT = 0; // penalties shown so far in a shoot-out
  private raf = 0; private acc = 0; private last = 0; private shown = -1; private kit: [string, string]; private out = 0; private ro: ResizeObserver; private ended = false;
  private p3: Pitch3D | null = null; private from = 0; private note = '';
  private refs: Officials; private snd: Sound; private lag = 0; private capKey = ''; private capAt = 0;
  constructor(private g: Game, private f: Fixture, m: Match, private root: HTMLElement, private done: () => void) {
    this.refs = new Officials(m); this.snd = new Sound(!!f.neutral, g.settings.sound !== false);
    this.m = m; this.side = f.h === g.user ? 0 : 1;
    const h = g.clubs[f.h], a = g.clubs[f.a]; this.kit = kits(h, a);
    root.innerHTML = `<div class="match">
      <header class="score"><div class="t">${crest(h, 34)}<b>${h.short}</b><i style="background:${this.kit[0]}"></i></div><div class="s"><strong id="sc">0–0</strong><span id="clk">1'</span></div><div class="t r"><i style="background:${this.kit[1]}"></i><b>${a.short}</b>${crest(a, 34)}</div></header>
      <div class="mbody"><div class="field"><canvas id="cv"></canvas><canvas id="c3" hidden></canvas><div class="flash" id="fl" hidden>GOAL</div><div class="views"><label>View <select id="vw">${VIEWS.map(([k, n]) => `<option value="${k}" ${k === this.view ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button data-m="sound" id="snd" aria-pressed="${g.settings.sound !== false}">${g.settings.sound !== false ? 'Sound on' : 'Sound off'}</button></div><div class="cap" id="cap" hidden></div><div class="ctl"><button data-m="pause" id="pp">Pause</button>${[1, 2, 4].map(s => `<button data-m="speed" data-v="${s}" aria-pressed="${s === 1}">${s}×</button>`).join('')}<button data-m="skip">Skip to full-time</button><span class="ticker" id="tick"></span></div></div>
      <aside><nav class="tabs">${[['feed', 'Commentary'], ['tactics', 'Tactics'], ['subs', 'Subs'], ['stats', 'Stats']].map(([k, n]) => `<button data-m="tab" data-v="${k}">${n}</button>`).join('')}</nav><div id="mp"></div></aside></div></div>`;
    root.onclick = e => this.click(e); root.oninput = e => this.input(e); root.onchange = e => { const s = e.target as HTMLSelectElement; if (s.id === 'vw') { g.settings.view = s.value as Cam; s.blur(); void this.setView(); } };
    this.ro = new ResizeObserver(() => { this.p3?.resize(); this.draw(1); }); this.ro.observe(root.querySelector('.field')!);
    this.panel(); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); void this.setView();
  }
  private get view() { return this.g.settings.view ?? 'tv'; }
  /** Switch between the flat pitch and the 3D cameras. Falls back to 2D if the browser can't do 3D. */
  private async setView() {
    if (this.view !== '2d' && !this.p3 && !this.note) try {
      const { Pitch3D, LAG } = await import('./pitch3d'); this.lag = LAG * DT; await document.fonts.load('600 32px "Barlow Condensed"'); await document.fonts.load('700 32px "Barlow Condensed"');
      if (this.gone) return; const g = this.g, f = this.f;
      if (!this.p3) this.p3 = new Pitch3D(this.$('c3') as HTMLCanvasElement, { home: g.clubs[f.h], away: g.clubs[f.a], kit: this.kit, night: f.kind !== 'L', comp: M.compName(f), side: this.side, names: g.settings.names, officials: this.refs });
    } catch (e) { console.warn('3D view unavailable', e); this.note = "3D isn't available in this browser, so this is the 2D view."; const v = this.$('vw') as HTMLSelectElement; v.disabled = true; v.value = '2d'; v.title = this.note; }
    const on = this.view !== '2d' && !!this.p3; this.$('cv').hidden = on; this.$('c3').hidden = !on;
    if (on) { this.p3!.setCam(this.view as Cam); this.p3!.resize(); }
    this.draw(1);
  }
  private gone = false;
  destroy() { this.gone = true; this.snd.destroy(); this.root.onchange = null; this.p3?.destroy(); this.p3 = null; cancelAnimationFrame(this.raf); clearInterval(this.kickT); this.ro.disconnect(); this.root.onclick = null; this.root.oninput = null; }
  private loop = (now: number) => {
    const dt = Math.min(.1, (now - this.last) / 1000); this.last = now;
    if (!this.paused && !this.m.finished) {
      this.acc += dt * this.speed;
      while (this.acc >= DT && !this.m.finished) {
        this.acc -= DT; this.m.tick(); this.refs.step(this.m); this.p3?.record(this.m);
        if (this.m.halfTime) { this.pause(true, 'Start second half'); this.acc = 0; break; }
      }
    }
    this.draw(Math.min(1, this.acc / DT)); this.hud(); this.snd.update(this.m, this.p3 && this.view !== '2d' ? this.lag / this.speed : 0); this.caption();
    if (this.m.finished) this.end(); else this.raf = requestAnimationFrame(this.loop);
  };
  private $(id: string) { return this.root.querySelector<HTMLElement>('#' + id)!; }
  /** Who is being booked or substituted, over the picture. */
  private caption() {
    const m = this.m, el = this.$('cap'), b = m.booking, on = m.changes.filter(c => c.on), nm = (q: { num: number; p: M.Player }) => `${q.num} ${q.p.name}`;
    const html = b ? `<p>${b.second ? '<i class="yc"></i>' : ''}<i class="${b.red ? 'rc' : 'yc'}"></i><span>${nm(b.who)}<small>${m.teams[b.who.team].name}${b.second ? ', second yellow card' : b.red ? ', sent off' : ', yellow card'}</small></span></p>` : on.map(c => `<p>${crest(this.g.clubs[m.teams[c.team].club], 26)}<span><b class="on">▲ ${nm(c.n)}</b><b class="off">▼ ${nm(c.out)}</b></span></p>`).join('');
    const now = performance.now(); if (html) this.capAt = now; if (html ? html !== this.capKey : this.capKey && now - this.capAt > 900) { this.capKey = html; el.innerHTML = html; el.hidden = !html; }
    const n = m.changes.map(c => c.out.p.id + (c.on ? '+' : '')).join(); if (n !== this.queued) { this.queued = n; if (this.tab === 'subs') this.panel(); }
  }
  private queued = '';
  private pause(p: boolean, label = 'Play') { this.snd.pause(p, this.m.linedUp); this.paused = p; const b = this.$('pp'); b.textContent = p ? label : 'Pause'; b.classList.toggle('go', p); if (this.tab === 'tactics') this.panel(); }
  private end() {
    if (this.ended) return; this.ended = true; cancelAnimationFrame(this.raf);
    if (this.m.pens) {
      this.root.querySelector('.tabs')!.insertAdjacentHTML('beforeend', '<button data-m="tab" data-v="pens">Penalties</button>');
      this.tab = 'pens'; this.hud(); this.panel(); this.root.querySelector('.ctl')!.innerHTML = '<button data-m="pens">Skip to the end of the shoot-out</button>';
      this.kickT = window.setInterval(() => { { const k = this.m.kicks[this.kick]; if (k) this.snd.penalty(k.team === 0, k.ok); } this.kick++; this.panel(); this.hud(); if (this.kick >= this.m.kicks.length) this.wrap(); }, 1100); return;
    }
    this.wrap();
  }
  private wrap() {
    clearInterval(this.kickT); this.kick = this.m.kicks.length; this.tab = this.m.pens ? 'pens' : 'stats'; this.hud(); this.panel();
    this.root.querySelector('.ctl')!.innerHTML = '<button class="go" data-m="finish">Continue to results</button>';
  }
  private hud() {
    const m = this.m; this.$('sc').textContent = `${m.score[0]}–${m.score[1]}`; this.$('clk').textContent = m.pens ? (this.kick < m.kicks.length ? 'Penalties' : `${m.pens[0]}–${m.pens[1]} on penalties`) : m.finished ? 'Full-time' : m.half === 2 && this.paused && m.time < m.length / 2 + .1 ? 'Half-time' : `${m.minute}'`;
    if (m.events.length !== this.shown) { this.shown = m.events.length; const e = m.events[m.events.length - 1], t = this.root.querySelector('#tick'); if (t) t.textContent = e.text; if (this.tab === 'feed' || e.kind === 'sub' || e.kind === 'injury') this.panel(); }
    if (this.tab === 'stats' && !m.finished && Math.random() < .03) this.panel();
  }
  private click(ev: Event) {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-m]'); if (!b) return; const v = b.dataset.v!;
    switch (b.dataset.m) {
      case 'pause': this.pause(!this.paused); break;
      case 'speed': this.speed = +v; this.root.querySelectorAll<HTMLElement>('[data-m=speed]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); break;
      case 'skip': this.paused = false; this.snd.pause(false); this.m.runToEnd(); this.snd.skip(this.m); this.caption(); this.refs.reset(this.m); this.p3?.reset(); this.draw(1); this.end(); break;
      case 'pens': this.wrap(); break;
      case 'sound': { const on = !this.snd.enabled; this.g.settings.sound = on; this.snd.toggle(on); b.textContent = on ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', String(on)); break; }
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
    const i = ev.target as HTMLInputElement, k = i.dataset.live as keyof M.Sliders; if (!k) return;
    this.m.setSliders(this.side, { [k]: +i.value }); i.parentElement!.querySelector('output')!.textContent = SLIDERS.find(s => s[0] === k)![2][+i.value - 1];
  }
  private panel() {
    this.root.querySelectorAll<HTMLElement>('[data-m=tab]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === this.tab)));
    const m = this.m, el = this.$('mp'), t = m.teams[this.side].tactic;
    if (this.tab === 'feed') el.innerHTML = `<ol class="feed">${(m.pens && this.kick < m.kicks.length ? m.events.slice(0, -1) : [...m.events]).reverse().map(e => `<li class="${e.kind}"><b>${e.min}'</b><span>${e.text}</span></li>`).join('')}</ol>`;
    if (this.tab === 'tactics') el.innerHTML = `<p class="hint">Changes are for this match only.${this.paused && !m.linedUp ? ' Players move into the new shape when you press Play.' : ''}</p><h4>Style</h4><div class="chips">${M.STYLES.map(s => `<button data-m="style" data-v="${s.name}" title="${s.blurb}" aria-pressed="${SLIDERS.every(([k]) => s.s[k] === t[k])}">${s.name}</button>`).join('')}</div>${sliders(t, 'live')}<h4>Formation</h4><div class="chips">${M.FORMATIONS.map(f => `<button data-m="form" data-v="${f}" aria-pressed="${f === t.formation}">${f}</button>`).join('')}</div>`;
    if (this.tab === 'pens') {
      const seen = m.kicks.slice(0, this.kick), n = (t: number) => seen.filter(k => k.team === t && k.ok).length;
      el.innerHTML = `<h3>Penalty shoot-out</h3>${[0, 1].map(t => `<div class="so"><b>${m.teams[t].name}</b><strong>${n(t)}</strong><p>${seen.filter(k => k.team === t).map(k => `<i class="${k.ok ? 'in' : 'out'}" title="${k.p.name}">${k.ok ? '✓' : '✕'}</i>`).join('')}</p></div>`).join('')}<ol class="feed">${[...seen].reverse().map(k => `<li><b>${k.ok ? '✓' : '✕'}</b><span>${k.p.name} (${m.teams[k.team].name}) ${k.ok ? 'scores' : 'misses'}.</span></li>`).join('') || '<li><span></span><span>The first taker walks up.</span></li>'}</ol>`;
    }
    if (this.tab === 'subs') el.innerHTML = `<p class="hint">${m.left(this.side)} substitutions left. ${this.out ? 'Now choose who comes on.' : 'Choose who comes off.'}${m.linedUp ? '' : ' Changes are made the next time play stops.'}</p>${m.changes.filter(c => c.team === this.side).map(c => `<div class="wait"><span><b class="on">▲ ${c.in.name}</b><b class="off">▼ ${c.out.p.name}</b></span>${c.on || c.out.hurt ? '<small>Coming on now</small>' : `<button data-m="undo" data-v="${c.out.p.id}">Cancel</button>`}</div>`).join('')}
      <div class="plist">${m.on[this.side].filter(q => !m.leaving(q)).sort((a, b) => a.slot - b.slot).map(q => `<button data-m="out" data-v="${q.p.id}" aria-pressed="${this.out === q.p.id}">${posTag(q.pos)}<span>${q.p.name}${q.yellow ? ' <i class="yc"></i>' : ''}</span>${fitBar(q.energy)}<b>${q.rating.toFixed(1)}</b></button>`).join('')}</div>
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
    const box = cv.parentElement!, w = box.clientWidth, h = Math.min(w * 74 / 112, box.clientHeight - 56), W = h * 112 / 74, dpr = devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(h * dpr); cv.style.width = W + 'px'; cv.style.height = h + 'px'; }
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
