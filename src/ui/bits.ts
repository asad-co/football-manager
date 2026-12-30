import * as M from '../model';
import type { Club, Player } from '../model';
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const lum = (h: string) => { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= .04 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
export const ink = (h: string) => lum(h) > .3 ? '#10171c' : '#ffffff';
export const far = (a: string, b: string) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
/** Club colour dark enough to read as text on a white panel. */
export const onWhite = (h: string) => { let c = rgb(h); const hex = () => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''); while (lum(hex()) > .16) c = c.map(v => v * .88); return hex(); };
export function kits(h: Club, a: Club): [string, string] {
  const grass = '#3b8a45';
  const home = far(h.c1, grass) > 70 ? h.c1 : h.c2;
  const away = [a.c1, a.c2, '#ffffff', '#15181c'].find(c => far(c, home) > 150 && far(c, grass) > 70)!;
  return [home, away];
}
export function crest(c: Club, size = 28) {
  const p = [`<path d="M16 2v28" stroke="${c.c2}" stroke-width="8"/>`, `<path d="M2 11h28" stroke="${c.c2}" stroke-width="7"/>`, `<path d="M3 3l26 24" stroke="${c.c2}" stroke-width="7"/>`, `<path d="M16 2h14v28H16z" fill="${c.c2}"/>`][c.crest];
  return `<svg class="crest" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><defs><clipPath id="k${c.id}"><path d="M3 2h26v15c0 7-7 11-13 13C10 28 3 24 3 17z"/></clipPath></defs><g clip-path="url(#k${c.id})"><rect width="32" height="32" fill="${c.c1}"/>${p}</g><path d="M3 2h26v15c0 7-7 11-13 13C10 28 3 24 3 17z" fill="none" stroke="#10171c" stroke-opacity=".45"/></svg>`;
}
export const grade = (v: number) => v >= 80 ? 'g5' : v >= 70 ? 'g4' : v >= 60 ? 'g3' : v >= 50 ? 'g2' : 'g1';
export const num = (v: number) => `<b class="num ${grade(v)}">${Math.round(v)}</b>`;
export const posTag = (p: M.Pos) => `<span class="pos p-${p}" title="${M.POS_NAME[p]}">${p}</span>`;
/** Potential is only a scouting estimate for other clubs' players. */
export function potText(p: Player, mine: boolean) {
  const o = M.ovr(p); if (p.age >= 28) return `${o}`; if (mine) return `${p.pot}`;
  const e = (p.id * 31) % 5 - 2, lo = Math.max(o, p.pot + e - 3), hi = Math.min(97, Math.max(lo + 2, p.pot + e + 3)); return `${lo}–${hi}`;
}
export const status = (p: Player) => p.inj > 0 ? `<span class="tag bad">Injured, ${p.inj}</span>` : p.ban > 0 ? `<span class="tag bad">Banned, ${p.ban}</span>` : p.listed ? '<span class="tag">For sale</span>' : '';
export const fitBar = (v: number) => `<span class="fit" title="Fitness ${Math.round(v)}%"><i class="${v < 60 ? 'low' : v < 80 ? 'mid' : ''}" style="width:${v}%"></i></span>`;
export const ord = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
export const SLIDERS: [keyof M.Sliders, string, string[]][] = [
  ['mentality', 'Mentality', ['Very defensive', 'Defensive', 'Balanced', 'Attacking', 'All-out attack']],
  ['press', 'Pressing', ['Stand off', 'Light', 'Normal', 'High', 'Relentless']],
  ['tempo', 'Tempo', ['Very slow', 'Slow', 'Normal', 'Fast', 'Frantic']],
  ['width', 'Width', ['Very narrow', 'Narrow', 'Normal', 'Wide', 'Very wide']],
  ['line', 'Defensive line', ['Very deep', 'Deep', 'Normal', 'High', 'Very high']],
  ['passing', 'Passing', ['Very short', 'Short', 'Mixed', 'Direct', 'Very direct']],
];
export const sliders = (t: M.Sliders, act: string) => SLIDERS.map(([k, n, l]) => `<label class="slider"><span>${n}</span><output>${l[t[k] - 1]}</output><input type="range" min="1" max="5" value="${t[k]}" data-${act}="${k}"></label>`).join('');
const PARTS: [keyof M.Audio, string][] = [['crowd', 'Crowd'], ['effects', 'Whistles and kicks'], ['voice', 'Commentary']];
const loud = (v: number) => v ? v + '%' : 'Off';
/** The sound switch and the three volume sliders, used in Settings and during a match. */
export const audioPanel = (s: M.Settings) => `<div class="audio"><label class="chk"><input type="checkbox" data-snd="all" ${s.sound !== false ? 'checked' : ''}> Match sound</label>${PARTS.map(([k, n]) => `<label class="slider"><span>${n}</span><output>${loud((s.audio ?? M.AUDIO)[k])}</output><input type="range" min="0" max="100" step="5" value="${(s.audio ?? M.AUDIO)[k]}" data-snd="${k}" ${s.sound !== false ? '' : 'disabled'}></label>`).join('')}</div>`;
/** Handle a change in that panel. Returns false if it was something else. */
export function audioInput(s: M.Settings, i: HTMLInputElement) {
  const k = i.dataset.snd; if (!k) return false;
  if (k === 'all') { s.sound = i.checked; i.closest('.audio')!.querySelectorAll<HTMLInputElement>('[type=range]').forEach(r => (r.disabled = !i.checked)); }
  else { s.audio = { ...(s.audio ?? M.AUDIO), [k]: +i.value }; i.parentElement!.querySelector('output')!.textContent = loud(+i.value); }
  return true;
}
/** Frame rate settings, used in Settings (`act`) and during a match (`m`). */
export const graphicsPanel = (s: M.Settings, act: 'act' | 'm') => `<h4>Frame rate limit</h4><div class="chips">${([[30, '30 FPS'], [60, '60 FPS'], [0, 'No limit']] as const).map(([v, n]) => `<button data-${act}="fps" data-v="${v}" aria-pressed="${v === (s.fps ?? M.FPS)}">${n}</button>`).join('')}</div><p class="hint">Lower keeps the computer cooler, higher looks smoother. The match runs at the same speed either way.</p><label class="chk"><input type="checkbox" data-set="showFps" ${s.showFps ? 'checked' : ''}> Show FPS during matches</label>`;
/** Fill the screen, or go back to the window. Where the browser allows it, Esc still opens the match menu, and holding Esc leaves full screen. */
export async function fullScreen() {
  const keys = (navigator as { keyboard?: { lock?: (k: string[]) => Promise<void> } }).keyboard;
  try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); await keys?.lock?.(['Escape']); } } catch (e) { console.warn('Full screen unavailable', e); }
}
