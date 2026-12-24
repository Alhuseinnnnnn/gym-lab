// The server: Hevy login, one private room per person, and the workout webhook.
import { DurableObject } from 'cloudflare:workers';
import { Lab, act } from './public/core.js';

const enc = new TextEncoder(), b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' })[c]);
const key = secret => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const sign = async (secret, text) => crypto.subtle.sign('HMAC', await key(secret), enc.encode(text));
const cookie = (req, name) => req.headers.get('cookie')?.match(new RegExp(`(?:^|; )${name}=([^;]*)`))?.[1];
const setCookie = (name, value, age) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
const json = (data, status = 200) => Response.json(data, { status, headers: { 'x-gym-lab': '1', 'cache-control': 'no-store' } });
const go = (to, ...cookies) => { const h = new Headers({ location: to, 'cache-control': 'no-store' }); cookies.forEach(c => h.append('set-cookie', c)); return new Response(null, { status: 302, headers: h }); };
const room = (env, user) => env.ROOMS.get(env.ROOMS.idFromName(user));

// The session cookie is the Hevy user id plus a signature only this server can make.
const session = async (env, user) => `${user}.${b64(await sign(env.SESSION_SECRET, 'session:' + user))}`;
async function whoIs(req, env) { const v = cookie(req, 'lab'); const user = v?.slice(0, v.lastIndexOf('.')); return user && await same(v, await session(env, user)) ? user : null; }
async function same(a, b) { const k = crypto.randomUUID(); return b64(await sign(k, a)) === b64(await sign(k, b)); }

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), { pathname: p } = url, back = url.origin + '/oauth/callback';
    if (p === '/login') {
      const state = b64(crypto.getRandomValues(new Uint8Array(18)));
      return go(`${env.HEVY_SITE}/oauth/authorize?${new URLSearchParams({ client_id: env.HEVY_CLIENT_ID, redirect_uri: back, state })}`, setCookie('state', state, 600));
    }
    if (p === '/oauth/callback') {
      const state = cookie(req, 'state'), code = url.searchParams.get('code'), clear = setCookie('state', '', 0);
      if (!state || state !== url.searchParams.get('state') || !code) return go('/?error=1', clear);
      const t = await tokens(env, { grant_type: 'authorization_code', code }); if (!t.access_token) return go('/?error=1', clear);
      await room(env, t.user_id).enter(t); return go('/', clear, setCookie('lab', await session(env, t.user_id), 180 * 86400));
    }
    if (p === '/hook' && req.method === 'POST') {
      if (!env.HEVY_CLIENT_SECRET) return new Response('not set up yet', { status: 503 });
      const raw = await req.text(), given = (req.headers.get('hevy-signature') || '').replace('sha256=', '');
      const bytes = new Uint8Array((given.match(/../g) || []).map(h => parseInt(h, 16)));
      if (!await crypto.subtle.verify('HMAC', await key(env.HEVY_CLIENT_SECRET), bytes, enc.encode(raw))) return new Response('bad signature', { status: 401 });
      const { type, userId } = JSON.parse(raw); if (type === 'workout.created' && userId) {
        const job = room(env, userId).nudge(); ctx.waitUntil(job);
        await Promise.race([job, new Promise(r => setTimeout(r, 3500))]); // Hevy wants an answer within 5 seconds, the reading can finish after it
      }
      return new Response('ok');
    }
    if (p.startsWith('/api/')) {
      if (req.headers.get('x-gym-lab') !== '1') return json({ code: 'bad' }, 400); // other sites can't send this header
      const user = await whoIs(req, env);
      if (p === '/api/me') return json({ open: !!env.HEVY_CLIENT_ID, view: user ? await room(env, user).look() : null }); // open: can people connect yet?
      if (!user) return json({ code: 'login' }, 401);
      if (req.method !== 'POST') return json({ code: 'bad' }, 405);
      if (p === '/api/wipe') { await room(env, user).wipe(); const r = json({ ok: true }); r.headers.append('set-cookie', setCookie('lab', '', 0)); return r; }
      const r = await room(env, user).act(p.slice(5), await req.json().catch(() => ({}))); return json(r.body, r.status);
    }
    return new Response('Not found', { status: 404 });
  }
};
async function tokens(env, fields) {
  const r = await fetch(env.HEVY_SITE + '/api/token', { method: 'POST', body: new URLSearchParams({ ...fields, client_id: env.HEVY_CLIENT_ID, client_secret: env.HEVY_CLIENT_SECRET }) });
  return r.ok ? r.json() : { status: r.status, error: (await r.json().catch(() => ({}))).error };
}

const DAY = 864e5, KEEP = 180 * DAY; // everything is deleted after 180 days without a visit, or when Hevy access ends
export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.queue = Promise.resolve(); ctx.blockConcurrencyWhile(async () => { this.auth = await ctx.storage.get('auth'); this.state = await ctx.storage.get('state') || {}; }); }
  // One thing at a time, so two tabs can't throw twice or spend the same refresh token.
  turn(fn) { const r = this.queue.then(fn); this.queue = r.catch(() => {}); return r; }
  lab() { return new Lab(this.state, (...a) => this.hevy(...a), s => this.ctx.storage.put('state', s)); }
  async setAuth(t) { this.auth = { access: t.access_token, refresh: t.refresh_token, until: Date.now() + (t.expires_in - 60) * 1000 }; await this.ctx.storage.put('auth', this.auth); }
  enter(t) { return this.turn(async () => { await this.setAuth(t); await this.stay(); }); }
  async stay() { await this.ctx.storage.put('seen', Date.now()); await this.ctx.storage.setAlarm(Date.now() + DAY); }
  // Once a day: is this person still connected? If they removed Gym Lab in Hevy, their data goes.
  alarm() {
    return this.turn(async () => {
      if (!this.auth || Date.now() - (await this.ctx.storage.get('seen') || 0) > KEEP) return this.erase();
      await this.hevy('GET', '/v1/user/info').catch(() => {}); if (this.auth) await this.ctx.storage.setAlarm(Date.now() + DAY);
    });
  }
  look() { return this.turn(async () => { if (!this.auth) return null; await this.stay(); return this.lab().view(); }); }
  act(name, args) {
    return this.turn(async () => {
      try { return { status: 200, body: await act(this.lab(), name, args) }; }
      catch (e) { if (!e.code) console.error(name, e.message); const code = e.code || 'server'; return { status: { login: 401, bad: 400, limit: 503, hevy: 502, server: 500 }[code] || 409, body: { code } }; }
    });
  }
  nudge() { return this.turn(async () => { if (this.auth && this.state.test?.cur) await this.lab().sync().catch(e => console.error('hook', e.code || e.message)); }); }
  wipe() { return this.turn(async () => { await this.lab().putBack().catch(() => {}); await this.erase(); }); }
  async erase() { this.auth = null; this.state = {}; await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }

  async hevy(method, path, body, again) {
    const fail = (code, status) => { throw Object.assign(new Error(`${code} ${status} ${method} ${path.split('?')[0]}`), { code, status }); };
    if (!this.auth) fail('login'); if (Date.now() > this.auth.until) await this.renew(fail);
    const r = await fetch(this.env.HEVY_API + path, { method, headers: { authorization: 'Bearer ' + this.auth.access, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000) }).catch(() => fail('hevy', 0));
    if (r.ok) return r.json().catch(() => ({}));
    if (r.status === 401 && !again) { await this.renew(fail); return this.hevy(method, path, body, true); }
    if (r.status === 401) fail('login', 401); if (r.status === 429) fail('limit', 429); if (r.status === 404 && path.startsWith('/v1/routines/')) fail('gone', 404);
    if (r.status === 403) throw Object.assign(new Error('403'), { status: 403, code: 'hevy' }); fail('hevy', r.status);
  }
  // A refresh token works once, so parallel requests share one renewal and the new pair is saved first.
  // TODO(VERIFY_HEVY_DOCS): the docs don't say what a revoked token returns. invalid_grant deletes at once, any other refusal after three in a row.
  renew(fail) {
    return this.renewing ||= (async () => {
      const t = await tokens(this.env, { grant_type: 'refresh_token', refresh_token: this.auth.refresh }); if (t.access_token) return this.setAuth(t);
      if (!t.status || t.status >= 500) fail('hevy', t.status); if (t.status === 429) fail('limit', 429);
      this.auth.refused = (this.auth.refused || 0) + 1; if (t.error === 'invalid_grant' || this.auth.refused > 2) await this.erase(); else await this.ctx.storage.put('auth', this.auth);
      fail('login', 401);
    })().finally(() => { this.renewing = null; });
  }
}
