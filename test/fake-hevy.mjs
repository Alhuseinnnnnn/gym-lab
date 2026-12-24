// A pretend Hevy over HTTP, with login, single-use codes and refresh tokens, so the real server can be tested without keys.
import http from 'node:http';
import { PretendHevy } from '../public/sample.js';
export function fakeHevy({ life = 3600 } = {}) {
  const f = { people: {}, codes: new Map(), access: new Map(), refresh: new Map(), deny: false, busy: 0, wait: 0, down: false, renewals: 0, calls: 0, life };
  let n = 0; const id = p => `${p}-${++n}-${Math.random().toString(36).slice(2)}`;
  const give = user => { const a = id('a'), r = id('r'); f.access.set(a, { user, until: Date.now() + f.life * 1000 }); f.refresh.set(r, user); return { access_token: a, token_type: 'Bearer', expires_in: f.life, refresh_token: r, user_id: user, username: user, profile_pic: null }; };
  f.join = (user, o) => (f.people[user] = new PretendHevy(o)); f.who = 'jane';
  f.server = http.createServer(async (q, s) => {
    const u = new URL(q.url, 'http://x'), send = (c, b, h = {}) => { s.writeHead(c, { 'content-type': 'application/json', ...h }); s.end(b === undefined ? '' : JSON.stringify(b)); };
    let raw = ''; for await (const c of q) raw += c;
    if (u.pathname === '/oauth/authorize') { const to = new URL(u.searchParams.get('redirect_uri')); to.searchParams.set('state', u.searchParams.get('state')); if (f.deny) to.searchParams.set('error', 'access_denied'); else { const c = id('c'); f.codes.set(c, f.who); to.searchParams.set('code', c); } return send(302, undefined, { location: to.href }); }
    if (u.pathname === '/api/token') {
      const b = new URLSearchParams(raw); if (b.get('client_secret') !== 'test-secret') return send(401, { error: 'invalid_client' });
      const map = b.get('grant_type') === 'refresh_token' ? f.refresh : f.codes, k = b.get('refresh_token') || b.get('code'), user = map.get(k); map.delete(k); if (map === f.refresh) f.renewals++;
      return user ? send(200, give(user)) : send(400, { error: 'invalid_grant' });
    }
    f.calls++; if (f.wait) await new Promise(r => setTimeout(r, f.wait)); if (f.down) return send(500, {}); if (f.busy-- > 0) return send(429); f.busy = Math.max(0, f.busy);
    const t = f.access.get((q.headers.authorization || '').slice(7)); if (!t || Date.now() > t.until) return send(401, { error: 'unauthorized' });
    try { send(200, await f.people[t.user].request(q.method, q.url, raw ? JSON.parse(raw) : undefined)); } catch (e) { send(e.status || 500, { error: e.message }); }
  });
  f.start = () => new Promise(r => f.server.listen(0, () => { f.url = `http://127.0.0.1:${f.server.address().port}`; r(f); })); return f;
}
