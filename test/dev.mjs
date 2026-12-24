// Runs the real server against the pretend Hevy. Open http://localhost:8787 and press Connect Hevy.
import { unstable_startWorker } from 'wrangler';
import { fakeHevy } from './fake-hevy.mjs';
const f = await fakeHevy().start(), text = value => ({ type: 'plain_text', value }); f.join('jane'); f.who = process.argv[2] || 'jane'; if (f.who === 'new') f.join('new', { empty: true }); if (f.who === 'free') f.join('free', { full: true, unit: 'lb' });
const w = await unstable_startWorker({ config: 'wrangler.toml', bindings: { HEVY_SITE: text(f.url), HEVY_API: text(f.url), HEVY_CLIENT_ID: text('test-id'), HEVY_CLIENT_SECRET: text('test-secret'), SESSION_SECRET: text('only for tests') }, dev: { server: { port: 8787 }, inspector: false, persist: false } });
// Type "train" (or "train am" for a morning one) and press Enter to make the pretend lifter do today's Gym Lab workout. "down" and "up" break and fix Hevy.
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, async () => { await w.dispose(); process.exit(); });
process.stdin.on('data', d => { const H = f.people[f.who], c = String(d).trim(); if (c === 'train' || c === 'train am') { H.train((H.routines.findLast(r => r.exercises.some(e => e.notes?.startsWith('Gym Lab'))) || H.routines.at(-1)).id, c === 'train' ? 1 : 0); console.log('trained'); } if (c === 'down') f.down = true; if (c === 'up') f.down = false; });
console.log('ready', (await w.url).origin);
