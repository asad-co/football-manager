// Runs a script's jobs across CPU cores: re-spawns the same file with JOB=i and collects one JSON line from each.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
export async function pool<T>(file: string, jobs: number): Promise<T[]> {
  const out: T[] = []; let next = 0;
  const run = (i: number) => new Promise<void>((ok, bad) => {
    const c = spawn(process.execPath, ['--import', 'tsx', file], { env: { ...process.env, JOB: String(i) }, stdio: ['ignore', 'pipe', 'inherit'] });
    let s = ''; c.stdout.on('data', d => (s += d));
    c.on('close', code => { if (code) bad(new Error(`job ${i} exited ${code}`)); else { out[i] = JSON.parse(s); ok(); } });
  });
  const lanes = Math.max(1, Math.min(jobs, Number(process.env.LANES ?? availableParallelism() - 2), 8));
  await Promise.all(Array.from({ length: lanes }, async () => { while (next < jobs) await run(next++); }));
  return out;
}
