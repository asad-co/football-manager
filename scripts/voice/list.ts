// Lists every recording the commentator needs, as JSON for make.mjs: key -> [text, read with energy].
import { clubsOf, surnames } from '../../src/names';
import { LINES, LOUD, scoreLines, type Line } from '../../src/ui/lines';
/** Spellings that make an English voice say the invented foreign names properly. */
const SAY: [RegExp, string][] = [[/vuk/gi, 'Vook'], [/covic$/i, 'kovitch'], [/avic$/i, 'avitch'], [/fjell/gi, 'Fyell'], [/bjerk/gi, 'Byerk'], [/gaard/gi, 'gord'], [/acci$/i, 'atchi'], [/anhas$/i, 'anyas'], [/ilho$/i, 'eelyo'], [/^jas/i, 'Yass'], [/^kralj/i, 'Kraly'], [/^nke/i, 'Enkay'], [/ström/gi, 'strum'], [/^peña/i, 'Penya'], [/^skog/i, 'Skoog']];
const say = (n: string) => { const t = SAY.reduce((x, [a, b]) => x.replace(a, b), n); return t[0].toUpperCase() + t.slice(1); };
const out: Record<string, [string, boolean]> = {};
for (const [k, v] of Object.entries(LINES)) v.forEach((t, i) => (out[`${k}.${i}`] = [t, LOUD.includes(k as Line)]));
for (const [k, t] of Object.entries(scoreLines())) out['s:' + k] = [t[0].toUpperCase() + t.slice(1), false];
for (let c = 0; c < 5; c++) for (const r of clubsOf(c, 0)) out['t:' + r[1]] = [say(r[1]) + ',', false];
for (const n of surnames()) { out['n:' + n] = [say(n) + '.', false]; out['N:' + n] = [say(n) + '!', true]; }
console.log(JSON.stringify(out));
