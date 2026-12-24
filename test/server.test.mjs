import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { unstable_startWorker } from 'wrangler';
import { fakeHevy } from './fake-hevy.mjs';

let f, w, base;
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
before(async () => {
  f = await fakeHevy().start(); f.join('jane'); f.join('new', { empty: true }); f.join('free', { full: true });
  const text = value => ({ type: 'plain_text', value });
  w = await unstable_startWorker({ config: 'wrangler.toml', bindings: { HEVY_SITE: text(f.url), HEVY_API: text(f.url), HEVY_CLIENT_ID: text('test-id'), HEVY_CLIENT_SECRET: text('test-secret'), SESSION_SECRET: text('only for tests') }, dev: { server: { port: 0 }, inspector: false, persist: false, logLevel: 'error' } });
  base = (await w.url).origin;
});
after(async () => { await w.dispose(); f.server.close(); });

class Person {
  jar = {};
  async get(path, o = {}) {
    const r = await fetch(path.startsWith('http') ? path : base + path, { redirect: 'manual', ...o, headers: { cookie: Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join('; '), ...o.headers } });
    for (const c of r.headers.getSetCookie()) { const [, k, v] = c.match(/^([^=]+)=([^;]*)/); if (v) this.jar[k] = v; else delete this.jar[k]; } return r;
  }
  async login(who) { f.who = who; const a = await this.get('/login'), b = await fetch(a.headers.get('location'), { redirect: 'manual' }); return this.get(b.headers.get('location')); }
  async api(name, body) { const r = await this.get('/api/' + name, name === 'me' ? { headers: { 'x-gym-lab': '1' } } : { method: 'POST', headers: { 'x-gym-lab': '1' }, body: JSON.stringify(body || {}) }); return { status: r.status, ...(await r.json()) }; }
}
const wk = c => { const p = c.view.plans[0]; return { plan: p.id, title: p.title, lifts: p.lifts }; };
const hook = (userId, secret = 'test-secret') => { const body = JSON.stringify({ type: 'workout.created', workoutId: 'x', userId }); return fetch(base + '/hook', { method: 'POST', body, headers: { 'hevy-signature': 'sha256=' + createHmac('sha256', secret).update(body).digest('hex') } }); };

test('a whole test with a real login, routine writes, the webhook and the reveal', async () => {
  const p = new Person(); assert.equal((await p.login('jane')).headers.get('location'), '/');
  const c = await p.api('connect', { tz }); assert.equal(c.view.count, 214); assert.equal(c.view.plans[0].lifts.length, 9); assert.ok((await p.api('library')).list.length > 70);
  const s = await p.api('seal', { myth: 'three', ...wk(c), n: 8, vote: true }); assert.equal(s.status, 200); // 8 sessions, so the answer is never a coin toss
  const H = f.people.jane; let v = s.view, k = 0;
  while (!v.test.done && ++k < 12) {
    v = (await p.api('toss')).view; const r = H.routines.at(-1); H.train(r.id);
    if (k % 2) { assert.equal((await hook('jane')).status, 200); v = (await p.api('me')).view; } else v = (await p.api('sync')).view;
    if (v.test.ask) v = (await p.api('follow', { no: [] })).view;
    const seen = JSON.stringify(v); assert.ok(!seen.includes('secret') && !seen.includes('"plan"'));
  }
  assert.equal(k, 8); const o = await p.api('open'); assert.equal(o.view.rules.length, 1); assert.equal(o.view.test, null);
  const a = await p.api('apply', { i: 0 }); assert.equal(a.change[0].from, 150); await p.api('apply', { i: 0, yes: true }); assert.notEqual(H.routines[0].exercises[0].rest_seconds, 150);
});
test('an expired login renews once, even with many requests at the same time', async () => {
  f.join('slow'); const p = new Person(); f.life = 30; await p.login('slow'); f.life = 3600; const n = f.renewals; // 30 seconds counts as expired already
  assert.equal((await p.api('connect', { tz })).status, 200); assert.equal(f.renewals, n + 1);
});
test('removing Gym Lab in Hevy deletes everything here', async () => {
  f.join('gone'); const p = new Person(); await p.login('gone'); const c = await p.api('connect', { tz }); await p.api('seal', { myth: 'three', ...wk(c), n: 4, vote: true });
  f.access.clear(); f.refresh.clear(); assert.deepEqual((({ status, code }) => ({ status, code }))(await p.api('toss')), { status: 401, code: 'login' });
  assert.equal((await p.api('me')).view, null); await p.login('gone'); const now = (await p.api('me')).view; assert.deepEqual([now.test, now.user, now.rules.length], [undefined, undefined, 0]);
});
test('saying no at Hevy, a wrong state and a used code all end safely', async () => {
  const p = new Person(); f.deny = true; assert.equal((await p.login('jane')).headers.get('location'), '/?error=1'); f.deny = false;
  await p.get('/login'); assert.equal((await p.get('/oauth/callback?code=x&state=wrong')).headers.get('location'), '/?error=1');
  await p.get('/login'); assert.equal((await p.get('/oauth/callback?code=used&state=' + p.jar.state)).headers.get('location'), '/?error=1');
  assert.equal((await p.api('me')).view, null);
});
test('nobody can fake a cookie, a header or a webhook', async () => {
  const p = new Person(); p.jar.lab = 'jane.forged'; assert.equal((await p.api('me')).view, null);
  assert.equal((await fetch(base + '/api/me')).status, 400); assert.equal((await hook('jane', 'wrong')).status, 401);
  assert.equal((await fetch(base + '/hook', { method: 'POST', body: '{}' })).status, 401);
});
test('a busy or broken Hevy gives a clear answer and changes nothing', async () => {
  f.join('b'); const p = new Person(); await p.login('b'); const c = await p.api('connect', { tz }); await p.api('seal', { myth: 'three', ...wk(c), n: 4, vote: true });
  f.busy = 1; assert.equal((await p.api('toss')).code, 'limit'); f.down = true; assert.equal((await p.api('toss')).code, 'hevy'); f.down = false;
  assert.equal((await p.api('me')).view.test.cur, null); assert.equal((await p.api('toss')).status, 200);
});
test('two throws at once give one answer', async () => {
  f.join('two'); const p = new Person(); await p.login('two'); const c = await p.api('connect', { tz }); await p.api('seal', { myth: 'one', ...wk(c), n: 4, vote: false });
  const [a, b] = await Promise.all([p.api('toss'), p.api('toss')]); assert.deepEqual(a.view.test.cur, b.view.test.cur);
});
test('an empty account and a full free account', async () => {
  const p = new Person(); await p.login('new'); const c = await p.api('connect', { tz }); assert.equal(c.view.count, 0); assert.deepEqual(c.view.plans, []);
  const q = new Person(); await q.login('free'); const d = await q.api('connect', { tz }), t = { myth: 'three', ...wk(d), n: 4, vote: true };
  assert.equal((await q.api('seal', t)).code, 'full'); assert.equal((await q.api('seal', { ...t, inPlace: true })).status, 200);
});
test('deleting removes everything and logs out', async () => {
  f.join('bye'); const p = new Person(); await p.login('bye'); await p.api('connect', { tz }); const old = { ...p.jar }; await p.api('wipe'); assert.equal(p.jar.lab, undefined);
  p.jar = old; assert.equal((await p.api('me')).view, null);
});
test('the same webhook twice counts one workout', async () => {
  f.join('dup'); const p = new Person(); await p.login('dup'); const c = await p.api('connect', { tz }); await p.api('seal', { myth: 'three', ...wk(c), n: 4, vote: true }); await p.api('toss'); const H = f.people.dup; H.train(H.routines.at(-1).id);
  await hook('dup'); await hook('dup'); await p.api('sync'); assert.ok((await p.api('me')).view.test.rows.every(r => r.sides.length === 1));
});
test('Hevy gets its answer in under 5 seconds even when reading is slow', async () => {
  f.join('late'); const p = new Person(); await p.login('late'); const c = await p.api('connect', { tz }); await p.api('seal', { myth: 'three', ...wk(c), n: 4, vote: true }); await p.api('toss');
  f.wait = 6000; const t = Date.now(); assert.equal((await hook('late')).status, 200); assert.ok(Date.now() - t < 5000); f.wait = 0;
});
