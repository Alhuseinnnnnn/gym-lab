// Gym Lab core. Runs on the server for real accounts and in the browser for the sample lifter.
// Side 0 is the blue face of the plate, side 1 is the red face.
export const KINDS = {
  rest: { ask: '2 or 3 minutes of rest?', name: 'Rest time', big: ['2', '3'], faces: ['2 MIN', '3 MIN'], sides: ['2 minutes', '3 minutes'], tag: ['2 min', '3 min'] },
  time: { ask: 'Morning or evening?', name: 'Morning or evening', big: ['AM', 'PM'], faces: ['BEFORE NOON', 'AFTER 5 PM'], sides: ['before noon', 'after 5 pm'], tag: ['before noon', 'after 5 pm'] },
  load: { ask: 'Heavy or light sets?', name: 'Heavy or light', big: ['12', '5'], faces: ['12 LIGHT', '5 HEAVY'], sides: ['light sets', 'heavy sets'], tag: ['sets of 12', 'sets of 5'] }
};
// Rest times people can compare, in seconds. The words on the plates follow what they picked.
export const RESTS = [60, 90, 120, 180, 240, 300];
const mins = s => s === 90 ? '1½' : String(s / 60), long = s => `${mins(s)} ${s === 60 ? 'minute' : 'minutes'}`;
export const words = ({ kind, rest }) => kind !== 'rest' || !rest ? KINDS[kind] : { ask: `${mins(rest[0])} or ${long(rest[1])} of rest?`, name: 'Rest time', big: rest.map(mins), faces: rest.map(s => mins(s) + ' MIN'), sides: rest.map(long), tag: rest.map(s => mins(s) + ' min') };
const sum = a => a.reduce((x, y) => x + y, 0), mean = a => sum(a) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / (a.length - 1)); };
const fail = (code, message) => { throw Object.assign(new Error(message || code), { code }); };

// ---------------------------------------------------------------- the maths
// Workouts come in pairs, one blue and one red, so getting stronger over the weeks can't favour a side.
// groups: [{ side: [0,1,1,0,...], val: [reps,...] }] in the order they were done. A workout left without its partner is ignored.
const pairs = ({ side, val }) => Array.from({ length: Math.floor(val.length / 2) }, (_, j) => { const [a, b] = [2 * j, 2 * j + 1]; return { gap: side[b] ? val[b] - val[a] : val[a] - val[b], later: side[b] ? 1 : -1 }; });
// Luck can only swap red and blue inside a pair, so that's all we shuffle: every way when there are up to 2^14, or 20,000 random ones.
export function judge(groups, max = 20000) {
  const all = groups.flatMap(pairs), m = all.length, d = all.map(p => p.gap), gap = mean(d), exact = m <= 14 && 2 ** m <= max, N = exact ? 2 ** m : max, D = new Float64Array(N), C = new Float64Array(N);
  let seed = 9; const coin = () => (seed = (seed * 1664525 + 1013904223) >>> 0) >= 2 ** 31;
  for (let i = 0; i < N; i++) { let x = 0, c = 0; for (let j = 0; j < m; j++) if (exact ? i >> j & 1 : coin()) { x += d[j]; c++; } else { x -= d[j]; c--; } D[i] = x / m; C[i] = c / m; }
  const count = shift => { let hit = 0; const seen = Math.abs(gap - shift) - 1e-9; for (let i = 0; i < N; i++) if (Math.abs(D[i] - shift * C[i]) >= seen) hit++; return hit; }, p = shift => exact ? count(shift) / N : (count(shift) + 1) / (N + 1);
  // Two workouts, or too few pairs to ever beat 1 in 20, can only give a hint.
  const short = 2 / 2 ** m > .05 || Math.min(...groups.map(g => Math.floor(g.val.length / 2))) < 2;
  const edge = dir => { if (short || max < 5000) return null; let x = gap; for (const step of [2, .5, .1]) while (Math.abs(x - gap) < 40 && p(x + dir * step) > .05) x += dir * step; return x; };
  // The same gap with steady progress taken out: does the later workout of a pair do better whichever side it is?
  const o = all.map(q => q.later), v = sum(o.map(x => (x - mean(o)) ** 2)), slope = v ? sum(o.map((x, i) => (x - mean(o)) * (d[i] - gap))) / v : null;
  const luck = p(0), winner = !short && luck <= .05 ? +(gap > 0) : null;
  return { gap, steady: slope == null ? null : gap - slope * mean(o), hit: count(0), all: N, exact, pairs: m, short, lo: edge(-1), hi: edge(1), winner, level: winner != null ? 'signal' : short || luck < .2 ? 'hint' : 'none' };
}
// The test that stops itself. Every pair of workouts bets on red and on blue, at five strengths, before it counts.
// If there is no real difference the average bet can't be expected to grow, so it passes 20 by luck at most 1 time in 20, however often we look.
// Idea: anytime-valid inference in N-of-1 trials, https://arxiv.org/abs/2309.07353
const BETS = [.1, .2, .35, .6, 1].flatMap(b => [b, -b]), PROOF = 20;
export const LONGEST = 16, AUTO_MIN = 3; // it can't stop before 4 workouts, and with under 3 exercises it would almost never finish
export const evidence = (groups, shift = 0, side = 0) => { const d = groups.flatMap(pairs).map(p => p.gap - shift); return mean(BETS.filter(b => b * side >= 0).map(b => Math.exp(sum(d.map(x => b * x - Math.log(Math.cosh(b * x))))))); };
export function judgeAuto(groups) {
  const r = judge(groups, 512), e = evidence(groups), enough = !r.short && Math.min(...groups.map(g => Math.floor(g.val.length / 2))) > 1, lean = +(evidence(groups, 0, 1) > evidence(groups, 0, -1)), winner = enough && e >= PROOF && lean === +(r.gap > 0) ? lean : null;
  const edge = dir => { let x = r.gap; for (const step of [2, .5, .1]) while (Math.abs(x - r.gap) < 40 && evidence(groups, x + dir * step) < PROOF) x += dir * step; return x; };
  return { gap: r.gap, steady: r.steady, pairs: r.pairs, short: !enough, auto: true, odds: Math.floor(e), lo: edge(-1), hi: edge(1), winner, level: winner != null ? 'signal' : e >= 5 ? 'hint' : 'none' };
}
// Workouts the self-stopping test usually needs when the real difference is 2 reps, for 3 to 12 exercises. From 20,000 simulated tests each.
const USUAL = [12, 10, 8, 8, 6, 6, 6, 4, 4, 4];
export const usual = lifts => USUAL[lifts - AUTO_MIN];
// Smallest gap a test catches 8 times in 10, in units of the day-to-day swing. One row for each number of exercises. Made by test/power.mjs.
const CATCH = [[0,0,0,0,2.51,1.66],[0,0,2.55,1.63,1.24,1.06],[0,2.49,1.59,1.29,0.96,0.85],[0,1.66,1.22,1.08,0.85,0.73],[0,1.4,1.08,0.94,0.73,0.66],[0,1.29,1.03,0.85,0.66,0.62],[0,1.15,0.9,0.76,0.62,0.55],[0,1.01,0.87,0.73,0.57,0.53],[0,1.01,0.78,0.71,0.55,0.48],[0,0.92,0.71,0.64,0.53,0.46],[0,0.9,0.76,0.64,0.5,0.43],[0,0.8,0.66,0.62,0.48,0.41]];
export const LENGTHS = [2, 4, 6, 8, 12, 16], SETS = [2, 3, 4, 5];
export const catches = (lifts, n) => CATCH[lifts - 1]?.[LENGTHS.indexOf(n)] || null;

// ---------------------------------------------------------------- reading the log
const e1rm = s => s.kg * (1 + Math.min(s.reps, 12) / 30);
function hourIn(iso, tz) {
  try { return +new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: tz }).format(new Date(iso)); }
  catch { return new Date(iso).getUTCHours(); }
}
const partOfDay = h => h < 12 ? 0 : h >= 17 ? 1 : null;
const workSets = ex => ex.sets.filter(s => s.type === 'normal' && s.reps > 0).map(s => ({ kg: s.weight_kg || 0, reps: s.reps }));
const same = (a, b) => Math.abs(a - b) <= .01 * b + .05;

export function study(raw, routines, tz) {
  const log = raw.map(w => ({
    at: Date.parse(w.start_time), mins: (Date.parse(w.end_time) - Date.parse(w.start_time)) / 6e4, part: partOfDay(hourIn(w.start_time, tz)), routine: w.routine_id,
    lifts: w.exercises.map(e => ({ id: e.exercise_template_id, name: e.title, sets: workSets(e) })).filter(e => e.sets.length)
  })).filter(w => w.lifts.length).sort((a, b) => a.at - b.at);
  log.forEach((w, i) => { w.off = i ? (w.at - log[i - 1].at) / 864e5 : null; });
  const by = {};
  for (const w of log) for (const l of w.lifts) (by[l.id] ||= []).push({ ...l, w, best: Math.max(...l.sets.map(e1rm)) });

  // Time of day: each session against the three before and after it, so slow progress cancels out.
  const score = new Map();
  for (const s of Object.values(by).map(s => s.filter(x => x.best > 0))) if (s.length >= 6) s.forEach((x, i) => {
    const near = s.slice(Math.max(0, i - 3), i + 4).filter(y => y !== x);
    if (!score.has(x.w)) score.set(x.w, []);
    score.get(x.w).push(100 * (x.best / mean(near.map(y => y.best)) - 1));
  });
  const parts = [0, 1].map(p => [...score.keys()].filter(w => w.part === p));
  const time = { n: parts.map(p => p.length) };
  if (time.n.every(n => n >= 6)) {
    time.pct = mean(parts[1].map(w => mean(score.get(w)))) - mean(parts[0].map(w => mean(score.get(w))));
    // What else was different on those days?
    const other = [['off', w => w.off], ['mins', w => w.mins]].map(([key, get]) => {
      const v = parts.map(p => p.map(get).filter(x => x != null && x < 14 * 60)), m = v.map(mean);
      return { key, m, size: Math.abs(m[1] - m[0]) / (sd(v.flat()) || 1) };
    }).sort((a, b) => b.size - a.size)[0];
    if (other.size > .25) time.other = { key: other.key, m: other.m };
  }
  // Rest: how many reps fade between set 1 and set 3 at one weight.
  const fades = Object.values(by).flat().filter(x => x.sets.length >= 3 && same(x.sets[1].kg, x.sets[0].kg) && same(x.sets[2].kg, x.sets[0].kg)).map(x => x.sets[0].reps - x.sets[2].reps);
  const rest = fades.length >= 6 ? { n: fades.length, fade: mean(fades) } : {};
  const all = log.flatMap(w => w.lifts).flatMap(l => l.sets);
  const load = all.length >= 30 ? { n: all.length, heavy: 100 * all.filter(s => s.reps <= 6).length / all.length } : {};

  // Day-to-day swing: how much three sets at one weight change from one session to the next.
  const jumps = [], days = new Map();
  for (const s of Object.values(by)) {
    const tot = s.map(x => x.sets.length >= 3 && x.sets.slice(0, 3).every(y => same(y.kg, x.sets[0].kg)) ? { kg: x.sets[0].kg, reps: sum(x.sets.slice(0, 3).map(y => y.reps)), w: x.w } : null);
    tot.forEach((x, i) => { const y = tot[i - 1]; if (x && y && same(x.kg, y.kg)) { jumps.push(x.reps - y.reps); days.set(x.w, [...(days.get(x.w) || []), x.reps - y.reps]); } });
  }
  const daily = [...days.values()].map(mean), swing = jumps.length >= 6 ? { lift: Math.max(.5, sd(jumps) / Math.SQRT2), day: Math.max(.3, sd(daily) / Math.SQRT2) } : null;
  const usual = sets => sets.map(x => x.kg).sort((a, b) => sets.filter(x => x.kg === b).length - sets.filter(x => x.kg === a).length || b - a)[0];
  const logged = Object.entries(by).map(([id, s]) => ({ id, name: s.at(-1).name, kg: usual(s.at(-1).sets), best: Math.max(...s.slice(-6).map(x => x.best)), n: s.length })).sort((a, b) => b.n - a.n);
  const plans = routines.filter(r => !/\(Gym Lab\)$/.test(r.title)).map(r => ({
    id: r.id, title: r.title, used: log.filter(w => w.routine === r.id).length,
    lifts: r.exercises.filter(e => e.sets.some(s => s.type === 'normal' && s.duration_seconds == null && s.distance_meters == null)).map(e => { const l = logged.find(x => x.id === e.exercise_template_id); return { id: e.exercise_template_id, name: e.title, kg: l ? l.kg : e.sets.find(s => s.type === 'normal')?.weight_kg || 0 }; }).filter((l, i, a) => a.findIndex(x => x.id === l.id) === i).slice(0, 12)
  })).filter(p => p.lifts.length).sort((a, b) => b.used - a.used);
  return { read: log.length, hints: { time, rest, load }, swing, logged, plans };
}

// ---------------------------------------------------------------- what goes into Hevy
const cleanSet = s => ({ type: s.type || 'normal', weight_kg: s.weight_kg ?? null, reps: s.reps ?? null, distance_meters: s.distance_meters ?? null, duration_seconds: s.duration_seconds ?? null, custom_metric: s.custom_metric ?? null, ...(s.rep_range ? { rep_range: s.rep_range } : {}) });
const cleanExercise = e => ({ exercise_template_id: e.exercise_template_id, superset_id: e.superset_id ?? e.supersets_id ?? null, rest_seconds: e.rest_seconds == null ? null : +e.rest_seconds, notes: e.notes || null, ...(e.pinned_notes ? { pinned_notes: e.pinned_notes } : {}), sets: e.sets.map(cleanSet) });
const NOTE = 'Gym Lab: use this exact weight. Stop each set when you have one clean rep left.';
export function write(test, sides) {
  const sets = (n, kg, range) => Array.from({ length: n }, () => ({ type: 'normal', weight_kg: kg || null, reps: null, distance_meters: null, duration_seconds: null, custom_metric: null, ...(range ? { rep_range: { start: range, end: range } } : {}) }));
  const exercises = test.lifts.map(l => {
    const raw = test.source.exercises.find(x => x.exercise_template_id === l.id), e = { ...(raw ? cleanExercise(raw) : { exercise_template_id: l.id, rest_seconds: 120, sets: [] }), superset_id: null };
    const side = sides?.[l.id], warm = e.sets.filter(s => s.type === 'warmup');
    if (test.kind === 'load') {
      const main = side == null ? [] : side ? sets(test.sets, l.heavy, 5) : sets(test.sets, l.light, 12);
      return { ...e, notes: 'Gym Lab: do as many good reps as you can on the first set, and stop with one left.' + (main.length ? ` Then ${test.sets} sets of ${side ? 5 : 12}.` : ''), sets: [...warm, ...sets(1, l.kg), ...main] };
    }
    return { ...e, notes: NOTE, ...(test.kind === 'rest' && side != null ? { rest_seconds: test.rest[side] } : {}), sets: [...warm, ...sets(test.sets, l.kg)] };
  });
  return { title: test.inPlace ? test.source.title : test.source.title + ' (Gym Lab)', notes: test.source.notes || '', exercises };
}

// ---------------------------------------------------------------- one person's lab
const randomBits = () => { const a = new Uint32Array(1); return max => { do crypto.getRandomValues(a); while (a[0] >= Math.floor(2 ** 32 / max) * max); return a[0] % max; }; };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const fingerprint = async text => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

// Why a result can't go into the real routine yet. '' means it can, null means it never could.
export function hold(r) {
  if (r.kind !== 'rest' || r.winner == null || !r.source) return null;
  if (!r.follow) return 'You didn’t say if you followed the timers, so we won’t change your routine.';
  return r.follow.pairs / r.pairs >= .75 ? '' : `You followed the timers in ${r.follow.pairs} of ${r.pairs} pairs. That’s too few to change your routine.`;
}
// The next test, picked by fixed rules: finish a hint first, then what's untested, then the same question on another routine.
export function suggest({ study: st, rules = [] }) {
  if (!st) return null; const last = Object.fromEntries(Object.keys(KINDS).map(k => [k, rules.find(r => r.kind === k)])), { rest, time } = st.hints, r1 = x => +Math.abs(x).toFixed(1);
  for (const [kind, r] of Object.entries(last)) if (r?.level === 'hint') { const n = LENGTHS.find(x => x > r.n && (kind !== 'time' || x >= 12)), auto = kind !== 'time' && r.lifts?.length >= AUTO_MIN; if (n) return { kind, n, auto, rest: r.rest, plan: r.source, why: `Last time you only got a hint. ${auto ? 'This time, keep going until it’s sure.' : `${n} workouts can settle it.`}` }; }
  const both = Math.min(...(time.n || [0])) > 0, open = [];
  if (!last.rest) open.push([rest.fade || 0, { kind: 'rest', n: 4, why: rest.n ? `You lose ${r1(rest.fade)} reps by your third set. More rest might save them.` : 'It’s the quickest test, 4 workouts.' }]);
  if (!last.time) open.push([both ? Math.abs(time.pct || 0) / 2 : -1, { kind: 'time', n: 12, why: Math.abs(time.pct) >= .5 ? `You lift ${r1(time.pct)}% more in the ${time.pct > 0 ? 'evening' : 'morning'}, but your log can’t say why.` : 'You haven’t tested when you train.' }]);
  if (!last.load) open.push([.1, { kind: 'load', n: 4, why: 'You don’t know yet which one you recover from faster.' }]);
  if (open.length) return open.sort((a, b) => b[0] - a[0])[0][1];
  const tested = rules.filter(r => r.kind === 'rest').map(r => r.source), p = st.plans.find(p => !tested.includes(p.id));
  return p ? { kind: 'rest', n: 4, plan: p.id, why: `You tested rest on ${last.rest.title}. ${p.title} could be different.` } : null;
}

export class Lab {
  // hevy(method, path, body) talks to Hevy. save(state) keeps the state. Both can be swapped for tests.
  constructor(state, hevy, save = () => {}, now = Date.now) { Object.assign(this, { s: state, hevy, save, now, pick: randomBits() }); this.s.rules ||= []; }

  async connect({ tz } = {}) {
    if (tz) this.s.tz = tz;
    const [info, { workout_count }] = await Promise.all([this.hevy('GET', '/v1/user/info'), this.hevy('GET', '/v1/workouts/count')]);
    const u = info.data || info;
    this.s.user = { name: u.username || u.name, unit: u.weight_unit === 'lbs' ? 'lb' : 'kg' }; this.s.count = workout_count;
    const pages = Math.min(10, Math.ceil(workout_count / 10));
    const [work, routines] = await Promise.all([
      Promise.all(Array.from({ length: pages }, (_, i) => this.hevy('GET', `/v1/workouts?page=${i + 1}&pageSize=10`))), this.routines()]);
    this.s.study = study(work.flatMap(p => p.workouts), routines, this.s.tz);
    await this.save(this.s);
  }
  async routines() {
    const first = await this.hevy('GET', '/v1/routines?page=1&pageSize=10'), more = Math.min(first.page_count || 1, 4);
    const rest = await Promise.all(Array.from({ length: more - 1 }, (_, i) => this.hevy('GET', `/v1/routines?page=${i + 2}&pageSize=10`)));
    return [first, ...rest].flatMap(p => p.routines || []);
  }
  async routine(id) { const r = await this.hevy('GET', '/v1/routines/' + id); return r.routine || r; }

  // Every exercise this person can pick from in Hevy: [id, name, muscle, counts weight].
  async library() {
    const page = i => this.hevy('GET', `/v1/exercise_templates?page=${i}&pageSize=100`), first = await page(1);
    const rest = await Promise.all(Array.from({ length: Math.min(first.page_count || 1, 12) - 1 }, (_, i) => page(i + 2)));
    return { list: [first, ...rest].flatMap(p => p.exercise_templates).filter(e => ['weight_reps', 'reps_only', 'bodyweight_reps'].includes(e.type)).map(e => [e.id, e.title, e.primary_muscle_group, e.type === 'weight_reps', ...(e.kg ? [e.kg] : [])]) };
  }
  build({ kind, n, lifts, sets = 3, auto = false, rest = [120, 180] }) {
    const ok = KINDS[kind] && (auto ? kind !== 'time' && lifts?.length >= AUTO_MIN : LENGTHS.includes(n)) && Array.isArray(rest) && rest.length === 2 && rest.every(x => RESTS.includes(x)) && rest[0] < rest[1] && SETS.includes(sets) && Array.isArray(lifts) && lifts.length > 0 && lifts.length <= 12 && new Set(lifts.map(l => l?.id)).size === lifts.length
      && lifts.every(l => /^[\w-]{1,64}$/.test(l.id) && typeof l.name === 'string' && Number.isFinite(l.kg) && l.kg >= (kind === 'load' ? 1 : 0) && l.kg <= 1000);
    if (!ok) fail('bad');
    const step = this.s.user.unit === 'lb' ? 5 / 2.20462 : 2.5, near = kg => Math.max(1, Math.round(kg / step) * step);
    return { kind, n: auto ? LONGEST : n, auto: !!auto, sets, ...(kind === 'rest' ? { rest } : {}), lifts: lifts.map(({ id, name, kg }) => {
      const log = this.s.study.logged.find(x => x.id === id), best = log?.kg ? log.best * kg / log.kg : kg * 1.3; // 1.3 times a weight you can lift about 9 times
      return { id, name: name.slice(0, 100), kg, ...(kind === 'load' ? { heavy: near(best * .8), light: near(best * .65) } : {}) };
    }) };
  }
  async seal({ bet, inPlace, plan, title, ...a }) {
    if (this.s.test) fail('busy'); if (![0, 1, null].includes(bet) || inPlace && !plan) fail('bad');
    const t = this.build(a), source = plan ? await this.routine(plan) : { title: String(title || 'My workout').slice(0, 60), exercises: [] };
    const flips = () => Array.from({ length: t.n / 2 }, () => this.pick(2) ? [1, 0] : [0, 1]).flat(); // one of each in every two workouts
    Object.assign(t, { bet, inPlace: !!inPlace, planId: plan || null, source, voids: 0, cur: null, ask: null, at: this.now(), seen: [] });
    // Time of day is one flip for the whole workout. The others are one flip for each exercise.
    t.units = t.kind === 'time' ? [{ id: 'all', name: source.title, plan: flips(), got: [] }] : t.lifts.map(l => ({ id: l.id, name: l.name, plan: flips(), got: [], ok: [], waiting: false }));
    if (inPlace) t.routine = source.id;
    else {
      const made = await this.hevy('POST', '/v1/routines', { routine: { ...write(t), folder_id: source.folder_id ?? null } }).catch(e => e.status === 403 ? fail('full') : Promise.reject(e));
      const r = [made.routine ?? made].flat()[0]; t.routine = r.id;
    }
    // The guess and the order of flips are fixed here. The fingerprint proves neither was changed later.
    t.secret = JSON.stringify({ test: t.kind, guess: bet == null ? 'no difference' : words(t).sides[bet], length: t.auto ? `stops when it is sure, 4 to ${LONGEST} workouts` : `${t.n} workouts`, counts: t.kind === 'load' ? 'first set of the next workout' : `all ${t.sets} sets`, exercises: Object.fromEntries(t.lifts.map(l => [l.name, +l.kg.toFixed(2)])), flips: Object.fromEntries(t.units.map(u => [u.name, u.plan.map(x => x ? 'red' : 'blue').join(' ')])), salt: hex(crypto.getRandomValues(new Uint8Array(8))) });
    t.print = (await fingerprint(t.secret)).slice(0, 8);
    this.s.test = t; await this.save(this.s);
  }
  next(u) { return u.plan[u.got.length + (u.waiting ? 1 : 0)]; }
  async toss() {
    const t = this.s.test || fail('none'); if (t.cur) return; if (this.done()) fail('done');
    const sides = Object.fromEntries(t.units.map(u => [u.id, this.next(u)]).filter(([, x]) => x != null));
    if (t.kind !== 'time') await this.hevy('PUT', '/v1/routines/' + t.routine, { routine: write(t, sides) });
    t.cur = { at: this.now(), sides }; t.ask = null; await this.save(this.s);
  }
  // Look for the workout that belongs to this throw.
  async sync() {
    const t = this.s.test; if (!t?.cur) return { news: null };
    const { workouts } = await this.hevy('GET', '/v1/workouts?page=1&pageSize=10');
    const w = workouts.filter(x => x.routine_id === t.routine && Date.parse(x.start_time) >= t.cur.at - 6e5 && !t.seen.includes(x.id)).sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time))[0];
    if (!w) return { news: 'none' };
    const news = this.read(w); t.seen.push(w.id); t.cur = null;
    if (t.auto && t.units.every(u => u.got.length >= 4)) if (t.sure = judgeAuto(this.sides()).winner != null) for (const u of t.units) u.waiting = false; // looking after every workout is fair here, that's what the bets are for
    await this.save(this.s); return { news };
  }
  read(w) {
    const t = this.s.test, lost = []; let kept = 0;
    const reps = l => {
      const s = w.exercises.filter(e => e.exercise_template_id === l.id).flatMap(workSets);
      if (t.kind === 'load') return s[0] && same(s[0].kg, l.kg) ? s[0].reps : null;
      return s.length >= t.sets && s.slice(0, t.sets).every(x => same(x.kg, l.kg)) ? sum(s.slice(0, t.sets).map(x => x.reps)) : null; // extra sets don't count
    };
    if (t.kind === 'time') {
      // The workout counts when it was at the right time and at least half of the exercises match.
      const u = t.units[0], all = t.lifts.map(reps), ok = partOfDay(hourIn(w.start_time, this.s.tz)) === t.cur.sides.all, missed = t.lifts.filter((_, i) => all[i] == null).map(l => l.name);
      if (ok && missed.length <= all.length / 2) { u.got.push(all); kept++; lost.push(...missed); } else { t.voids++; return { kept, lost: ok ? missed : [], late: !ok }; }
    } else for (const l of t.lifts) {
      const u = t.units.find(x => x.id === l.id), v = reps(l);
      if (t.kind === 'rest') { if (t.cur.sides[l.id] == null) continue; if (v != null) { u.got.push(v); u.ok.push(null); (t.ask ||= []).push(l.id); kept++; } else { t.voids++; lost.push(l.name); } }
      else { // Heavy or light: today's check set scores the previous session's side.
        if (v == null) { if (u.waiting) t.voids++; u.waiting = false; lost.push(l.name); continue; }
        if (u.waiting) { u.got.push(v); kept++; }
        u.waiting = t.cur.sides[l.id] != null;
      }
    }
    return { kept, lost };
  }
  // Hevy doesn't record real rest, so we ask. no: the exercises where the timer wasn't followed.
  async follow({ no }) {
    const t = this.s.test; if (!t?.ask) fail('none'); if (!Array.isArray(no) || !no.every(id => t.ask.includes(id))) fail('bad');
    for (const u of t.units) if (t.ask.includes(u.id)) u.ok[u.ok.length - 1] = no.includes(u.id) ? 0 : 1;
    t.ask = null; await this.save(this.s);
  }
  done() { const t = this.s.test; return !!t && (!!t.sure || t.units.every(u => u.got.length === u.plan.length)); }
  sides() { return this.s.test.units.map(u => ({ side: u.plan, val: u.got })); }

  async open() {
    const t = this.s.test; if (!this.done()) fail('early');
    if (t.auto) for (const u of t.units) u.got.length -= u.got.length % 2; // a workout still waiting for its partner doesn't count
    const avg = (v, plan) => [0, 1].map(s => { const x = v.filter((y, i) => y != null && plan[i] === s); return x.length ? mean(x) : null; }), time = t.kind === 'time' && t.units[0];
    const rows = t.lifts.map((l, i) => { const u = time || t.units.find(x => x.id === l.id); return { name: l.name, avg: avg(time ? time.got.map(g => g[i]) : u.got, u.plan) }; });
    // Time of day: a workout scores how far its exercises were above or below their own average.
    const usual = time && t.lifts.map((_, i) => mean(time.got.map(g => g[i]).filter(x => x != null)));
    const r = (t.auto ? judgeAuto : judge)(time ? [{ side: time.plan, val: time.got.map(g => mean(g.map((x, i) => x == null ? null : x - usual[i]).filter(x => x != null))) }] : this.sides());
    // The main result counts every pair. This second look counts only pairs where both timers were followed, and says how many that was.
    const strict = t.units.map(u => { const keep = u.got.map((_, i) => u.ok?.[i - i % 2] === 1 && u.ok[i - i % 2 + 1] === 1); return { side: u.plan.slice(0, u.got.length).filter((_, i) => keep[i]), val: u.got.filter((_, i) => keep[i]) }; }).filter(g => g.val.length);
    const follow = t.kind === 'rest' && t.units.some(u => u.ok.some(x => x != null)) ? { pairs: sum(strict.map(g => g.val.length / 2)), gap: strict.length ? judge(strict).gap : null } : null;
    await this.putBack();
    this.s.rules.unshift({ kind: t.kind, bet: t.bet, ...r, follow, sets: t.sets, rest: t.rest, rows, n: t.auto ? Math.max(...t.units.map(u => u.got.length)) : t.n, voids: t.voids, from: t.at, at: this.now(), secret: t.secret, print: t.print, title: t.source.title, source: t.planId, lifts: t.lifts.map(l => l.id), set: false });
    this.s.test = null; await this.save(this.s);
  }
  async putBack() {
    const t = this.s.test; if (!t?.inPlace) return;
    await this.hevy('PUT', '/v1/routines/' + t.routine, { routine: { title: t.source.title, notes: t.source.notes || '', exercises: t.source.exercises.map(cleanExercise) } });
  }
  // Put a proven rest time into the real routine. Nothing else in it changes.
  async apply({ i, yes }) {
    const r = this.s.rules[i]; if (!r || hold(r) !== '') fail('bad');
    const live = await this.routine(r.source), want = r.rest[r.winner];
    const change = live.exercises.filter(e => r.lifts.includes(e.exercise_template_id)).map(e => ({ name: e.title, from: e.rest_seconds == null ? null : +e.rest_seconds, to: want }));
    if (!yes) return { title: live.title, change };
    await this.hevy('PUT', '/v1/routines/' + r.source, { routine: { title: live.title, notes: live.notes || '', exercises: live.exercises.map(e => ({ ...cleanExercise(e), ...(r.lifts.includes(e.exercise_template_id) ? { rest_seconds: want } : {}) })) } });
    r.set = true; await this.save(this.s); return { done: true };
  }
  async quit() { await this.putBack(); this.s.test = null; await this.save(this.s); }

  // What the browser may see. Coming flips and running scores never leave the server.
  view() {
    const { user, count, study: st, test: t, rules } = this.s;
    return {
      user, count, read: st?.read, hints: st?.hints, swing: st?.swing, logged: st?.logged.map(({ best, ...l }) => l), plans: st?.plans, rules: rules.map(r => ({ ...r, hold: hold(r) })), next: suggest(this.s),
      test: t && {
        kind: t.kind, planId: t.planId, print: t.print, at: t.at, n: t.n, auto: t.auto, sure: !!t.sure, rest: t.rest, sets: t.sets, ask: t.ask, title: t.source.title, hevy: t.inPlace ? t.source.title : t.source.title + ' (Gym Lab)', lifts: t.lifts, voids: t.voids, done: this.done(), bet: t.bet, cur: t.cur?.sides || null,
        rows: t.lifts.map(l => { const u = t.units.find(x => x.id === l.id) || t.units[0]; return { id: l.id, name: l.name, sides: u.plan.slice(0, u.got.length + (u.waiting ? 1 : 0)) }; })
      }
    };
  }
}
export const ACTIONS = ['connect', 'library', 'seal', 'toss', 'sync', 'follow', 'open', 'apply', 'quit'];
export async function act(lab, name, args) {
  if (!ACTIONS.includes(name)) fail('bad');
  const extra = await lab[name](args || {});
  return { view: lab.view(), ...(extra || {}) };
}
