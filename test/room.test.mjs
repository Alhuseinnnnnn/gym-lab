// The daily check, without a cloud: a plain object plays the storage and fetch plays Hevy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (id, ctx, next) => id === 'cloudflare:workers' ? { url: 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }', shortCircuit: true } : next(id, ctx) });
const { Room } = await import('../worker.js'), DAY = 864e5;
const open = async (seen, hevy) => {
  const m = new Map([['auth', { access: 'a', refresh: 'r', until: Date.now() + 1e6 }], ['state', { rules: [{ myth: 'one' }] }], ['seen', seen]]), box = { alarm: null, m };
  const storage = { get: async k => m.get(k), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k), deleteAll: async () => m.clear(), setAlarm: async t => { box.alarm = t; }, deleteAlarm: async () => { box.alarm = null; } };
  globalThis.fetch = async url => { const [status, body] = hevy(String(url)); return new Response(JSON.stringify(body || {}), { status }); };
  let ready; box.room = new Room({ storage, blockConcurrencyWhile: f => { ready = f(); } }, { HEVY_API: 'https://api', HEVY_SITE: 'https://site' }); await ready; return box;
};
test('still connected: nothing changes and it looks again tomorrow', async () => { const b = await open(Date.now() - 9 * DAY, () => [200]); await b.room.alarm(); assert.equal(b.m.get('state').rules.length, 1); assert.ok(b.alarm > Date.now() + DAY - 5000); });
test('removed in Hevy: everything is deleted at the next daily check', async () => { const b = await open(Date.now(), u => u.includes('/api/token') ? [400, { error: 'invalid_grant' }] : [401]); await b.room.alarm(); assert.equal(b.m.size, 0); assert.equal(b.alarm, null); });
test('an unclear refusal deletes after three days, Hevy being down never does', async () => {
  const b = await open(Date.now(), u => u.includes('/api/token') ? [401, { error: 'invalid_client' }] : [401]); await b.room.alarm(); await b.room.alarm(); assert.equal(b.m.has('state'), true); await b.room.alarm(); assert.equal(b.m.size, 0);
  const c = await open(Date.now(), () => [503]); for (let i = 0; i < 5; i++) await c.room.alarm(); assert.equal(c.m.has('state'), true);
});
test('180 days without a visit deletes everything', async () => { const b = await open(Date.now() - 181 * DAY, () => [200]); await b.room.alarm(); assert.equal(b.m.size, 0); });
