// Makes the commentator's recordings with the Kokoro voice model (Apache 2.0). Only needed if you change src/ui/lines.ts or the names.
//
//   npx tsx scripts/voice/list.ts > /tmp/list.json
//   mkdir /tmp/voice && cd /tmp/voice && npm init -y && npm i kokoro-js @breezystack/lamejs   # kept out of the game: they are large
//   cp <game>/scripts/voice/make.mjs . && node make.mjs /tmp/list.json <game>/public/voice
//
// The first run downloads the model (about 330 MB). LANES sets how many copies work at once, VOICE the speaker.
import { fork } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const SR = 24000, [list, out] = process.argv.slice(2), jobs = Object.entries(JSON.parse(readFileSync(list, 'utf8'))), LANES = Number(process.env.LANES ?? 3);

/** Cut the silence at both ends, with short fades. */
function trim(a) {
  const W = 240, e = []; for (let i = 0; i + W <= a.length; i += W) { let s = 0; for (let k = 0; k < W; k++) s += a[i + k] ** 2; e.push(Math.sqrt(s / W)); }
  const lim = Math.max(.006, Math.max(...e) * .03), p = e.findIndex(v => v > lim), q = e.length - 1 - [...e].reverse().findIndex(v => v > lim);
  const b = a.slice(Math.max(0, p * W - 360), Math.min(a.length, (q + 1) * W + 900)), n = Math.min(200, b.length >> 2); for (let i = 0; i < n; i++) { b[i] *= i / n; b[b.length - 1 - i] *= i / n; } return b;
}
/** Even out the volume. Lines shouted by the commentator are also a little higher and harder. */
function finish(a, loud) {
  let b = trim(a); if (loud) { const k = 1.07, c = new Float32Array(Math.floor(b.length / k)); for (let i = 0; i < c.length; i++) { const x = i * k, j = Math.floor(x); c[i] = b[j] + ((b[j + 1] ?? 0) - b[j]) * (x - j); } b = c; }
  let s = 0; for (const v of b) s += v * v; const g = (loud ? .17 : .12) / Math.sqrt(s / b.length); return b.map(v => Math.tanh(v * g * 1.05));
}
if (process.env.LANE !== undefined) {
  const { KokoroTTS, env } = await import('kokoro-js'), { Mp3Encoder } = await import('@breezystack/lamejs'); if (process.env.MODELS) { const t = await import('@huggingface/transformers'); t.env.localModelPath = process.env.MODELS; t.env.allowLocalModels = true; } void env;
  const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu', session_options: { intraOpNumThreads: 2 } });
  for (let i = Number(process.env.LANE); i < jobs.length; i += LANES) {
    const [key, [text, loud]] = jobs[i], a = finish((await tts.generate(text, { voice: process.env.VOICE ?? 'bm_george', speed: /^[nN]:/.test(key) ? 1.25 : key.startsWith('goal.') ? .85 : loud ? 1.12 : 1.1 })).audio, loud);
    const enc = new Mp3Encoder(1, SR, 48), pcm = Int16Array.from(a, v => v * 32000), mp3 = Buffer.concat([enc.encodeBuffer(pcm), enc.flush()].map(x => Buffer.from(x))); process.send({ key, mp3: mp3.toString('base64'), sec: a.length / SR });
  }
  process.exit(0);
}
const got = new Map(); let sec = 0;
await Promise.all(Array.from({ length: LANES }, (_, i) => new Promise((ok, bad) => { const c = fork(fileURLToPath(import.meta.url), [list, out], { env: { ...process.env, LANE: i } }); c.on('message', m => { got.set(m.key, Buffer.from(m.mp3, 'base64')); sec += m.sec; if (got.size % 200 === 0) console.log(got.size, 'of', jobs.length); }); c.on('exit', e => e ? bad(new Error('A copy stopped: ' + e)) : ok()); })));
const at = {}, parts = []; let n = 0; for (const [k] of jobs) { const b = got.get(k); at[k] = [n, b.length]; n += b.length; parts.push(b); }
mkdirSync(out, { recursive: true }); writeFileSync(out + '/clips.bin', Buffer.concat(parts)); writeFileSync(out + '/index.json', JSON.stringify(at)); console.log(jobs.length, 'recordings,', Math.round(sec), 'seconds,', (n / 1e6).toFixed(1), 'MB');
