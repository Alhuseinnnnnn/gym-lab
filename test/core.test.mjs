import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, judgeAuto, evidence, words, Lab, act, fingerprint, LENGTHS, LONGEST, SAME, MYTHS, myth, ruling, tooHeavy, catches, hold } from '../public/core.js';
import { PretendHevy } from '../public/sample.js';

const start = async (id, { n, plan = 0, vote = true, seed = 5, inPlace, lifts, sets, auto, rest, ...o } = {}) => {
  const H = new PretendHevy({ seed, ...o }), lab = new Lab({}, (...a) => H.request(...a), () => {}, () => H.clock);
  await lab.connect({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
  const p = lab.view().plans[plan]; await lab.seal({ myth: id, plan: p.id, title: p.title, lifts: lifts || p.lifts, n: n || (id === 'morning' ? 12 : 4), vote, inPlace, sets, auto, rest });
  return { H, lab };
};
const finish = async ({ H, lab }) => { let k = 0; while (!lab.done()) { await lab.toss(); H.train(lab.s.test.routine, lab.s.test.cur.sides.all ?? 1); await lab.sync(); assert.ok(++k < 20); if (lab.s.test.ask) await lab.follow({ no: [] }); } await lab.open(); return lab.s.rules[0]; };

const flips = n => Array.from({ length: n / 2 }, () => Math.random() < .5 ? [0, 1] : [1, 0]).flat(), bell = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
test('the maths matches a hand count', () => {
  // Six pairs, red better in all of them. Swapping inside pairs gives 2^6 = 64 orders, and only this one and its mirror are as extreme.
  const r = judge([{ side: [0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0], val: [20, 25, 26, 21, 19, 24, 25, 20, 22, 27, 24, 19] }]);
  assert.deepEqual([r.gap, r.pairs, r.hit, r.all, r.winner, r.level], [5, 6, 2, 64, 1, 'signal']); assert.ok(r.lo > 0 && r.lo <= 5 && r.hi >= 5);
});
test('luck is only ever measured inside pairs', () => {
  // Two pairs in each of 3 exercises: 2^6 orders. Shuffling freely would give 6^3 = 216, which is the wrong comparison.
  assert.equal(judge(Array.from({ length: 3 }, () => ({ side: [0, 1, 1, 0], val: [1, 2, 3, 1] }))).all, 64);
});
test('a workout without its partner is left out', () => {
  const g = { side: [0, 1, 1, 0], val: [20, 24, 25, 20] }, more = { side: [0, 1, 1, 0, 1], val: [20, 24, 25, 20, 99] }; assert.deepEqual(judge([g, g, g]), judge([more, more, more]));
});
test('no effect means a false alarm at most 1 time in 20, even while someone gets stronger and has good and bad days', () => {
  let bad = 0; const N = 1500;
  for (let k = 0; k < N; k++) { let mood = 0; const day = Array.from({ length: 4 }, (_, i) => (mood = .6 * mood + bell()) + i * 1.5); bad += judge(Array.from({ length: 5 }, () => ({ side: flips(4), val: day.map(d => Math.round(24 + d + bell())) })), 2000).winner != null; }
  assert.ok(bad / N < .065, `${bad / N}`);
});
test('steady progress can be taken out', () => {
  const side = [0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1], r = judge([{ side, val: side.map((s, i) => 20 + 2 * i + 3 * s) }]); assert.ok(Math.abs(r.steady - 3) < 1e-9); assert.ok(r.gap > 3.5);
});
test('the longest test is judged fast enough', () => {
  const t = Date.now(), r = judge(Array.from({ length: 12 }, (_, k) => ({ side: flips(16), val: Array.from({ length: 16 }, (_, i) => 20 + (i * 7 + k) % 5) }))); assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`); assert.equal(r.exact, false); assert.ok(r.lo <= r.gap && r.gap <= r.hi);
});
test('too few pairs never claim a winner, and two workouts are always just a hint', () => {
  const g = (L, n) => Array.from({ length: L }, () => ({ side: Array.from({ length: n }, (_, i) => i % 2), val: Array.from({ length: n }, (_, i) => 20 + 5 * (i % 2)) }));
  assert.deepEqual([judge(g(12, 2)).level, judge(g(12, 2)).winner, judge(g(2, 4)).level, judge(g(3, 4)).level], ['hint', null, 'hint', 'signal']);
  for (const L of [1, 3, 6, 12]) for (const n of LENGTHS) assert.equal(!catches(L, n), judge(g(L, n)).short, `${L}x${n}`);
});
for (const kind of ['three', 'one', 'morning']) test(`${kind}: runs to an answer with equal sides`, async () => {
  const x = await start(kind), units = x.lab.s.test.units;
  const r = await finish(x);
  for (const u of units) for (let i = 0; i < u.plan.length; i += 2) assert.equal(u.plan[i] + u.plan[i + 1], 1); // one of each in every pair
  assert.ok(r.lo <= r.gap && r.gap <= r.hi); assert.equal(r.rows.length, 9); assert.ok(r.rows.every(x => x.avg.every(v => v > 0)));
});
test('coming flips and scores never reach the browser before the end', async () => {
  const { H, lab } = await start('three'); await lab.toss(); H.train(lab.s.test.routine); await lab.sync();
  const seen = JSON.stringify(lab.view());
  assert.ok(!seen.includes('"plan"') && !seen.includes('secret') && !seen.includes('"got"'));
  await assert.rejects(lab.open(), { code: 'early' });
});
test('the bet is locked and its fingerprint checks out', async () => {
  const x = await start('three', { vote: false }), print = x.lab.s.test.print;
  await assert.rejects(x.lab.seal({ myth: 'three', plan: 'routine-0001', lifts: [], n: 4, vote: true }), { code: 'busy' });
  const r = await finish(x); assert.equal((await fingerprint(r.secret)).slice(0, 8), print); assert.equal(JSON.parse(r.secret).vote, 'false'); assert.equal(JSON.parse(r.secret).myth, MYTHS.three.say); assert.equal(JSON.parse(r.secret).counts, 'all 3 sets');
});
test('throwing twice changes nothing', async () => { const { lab } = await start('three'); await lab.toss(); const a = JSON.stringify(lab.s.test.cur); await lab.toss(); assert.equal(JSON.stringify(lab.s.test.cur), a); });
test('a different weight does not count and the same side comes back', async () => {
  const { H, lab } = await start('three'); await lab.toss(); const before = { ...lab.s.test.cur.sides };
  H.train(lab.s.test.routine); const e = H.workouts.at(-1).exercises[0]; e.sets.forEach(s => s.weight_kg += 5);
  const { news } = await lab.sync(); assert.equal(news.lost.length, 1); assert.equal(lab.s.test.voids, 1);
  await lab.toss(); assert.equal(lab.s.test.cur.sides[e.exercise_template_id], before[e.exercise_template_id]);
});
test('the timer and weights land in the routine, and the original is untouched', async () => {
  const H0 = new PretendHevy({ seed: 5 }), original = JSON.stringify(H0.routines[0]);
  const { H, lab } = await start('three'); await lab.toss(); const t = lab.s.test, r = H.routines.find(x => x.id === t.routine);
  for (const e of r.exercises) { assert.equal(e.rest_seconds, t.cur.sides[e.exercise_template_id] ? 180 : 120); assert.equal(e.sets.filter(s => s.type === 'normal').length, 3); }
  assert.equal(JSON.stringify(H.routines[0]), original); assert.equal(r.title, 'Upper Day (Gym Lab)');
});
test('a full free account can lend its own routine and gets it back', async () => {
  await assert.rejects(start('three', { full: true }), { code: 'full' });
  const x = await start('three', { full: true, inPlace: true }), was = new PretendHevy({ seed: 5 }).routines[0];
  await x.lab.toss(); assert.notEqual(x.H.routines[0].exercises[0].rest_seconds, 150); await x.lab.quit();
  assert.deepEqual(x.H.routines[0].exercises.map(e => [e.rest_seconds, e.sets.length, e.sets[1].reps]), was.exercises.map(e => [e.rest_seconds, e.sets.length, e.sets[1].reps]));
});
test('a proven rest time only changes the rest time', async () => {
  const x = await start('three'), r = await finish(x); r.winner = null; r.level = 'hint'; await assert.rejects(x.lab.apply({ i: 0, yes: true }), { code: 'bad' }); // nothing proven, nothing to write
  r.winner = 1; const p = await x.lab.apply({ i: 0 });
  assert.equal(p.change.length, 9); assert.equal(x.H.routines[0].exercises[0].rest_seconds, 150);
  await x.lab.apply({ i: 0, yes: true }); assert.equal(x.H.routines[0].exercises[0].rest_seconds, 180); assert.equal(x.H.routines[0].exercises[0].sets.length, 4);
});
test('an empty account and a thin log do not break', async () => {
  const H = new PretendHevy({ empty: true }), lab = new Lab({}, (...a) => H.request(...a)); await lab.connect({ tz: 'nonsense' });
  assert.equal(lab.view().count, 0); assert.deepEqual(lab.view().logged, []); assert.deepEqual(lab.view().plans, []);
  await assert.rejects(act(lab, 'wipe'), { code: 'bad' });
});

test('a practice run uses your own lifts, not your Hevy', async () => {
  const H = new PretendHevy({ empty: true, seed: 5 }), p = { id: 'mine', title: 'My Day', lifts: [{ id: 'A', name: 'Dip (Weighted)', kg: 22.5 }, { id: 'B', name: 'Hack Squat', kg: 100 }, { id: 'C', name: 'Row', kg: 50 }] }; H.copy(p);
  const lab = new Lab({ user: { unit: 'kg' }, tz: 'UTC', study: { hints: {}, logged: [], plans: [p] } }, (...a) => H.request(...a), () => {}, () => H.clock);
  await lab.seal({ myth: 'one', vote: true, plan: 'mine', lifts: p.lifts, n: 6 }); await finish({ H, lab }); assert.deepEqual(lab.s.rules[0].rows.map(r => r.name), ['Dip (Weighted)', 'Hack Squat', 'Row']); assert.equal(lab.s.rules[0].n, 6);
});

test('any exercise and any weight can be tested, with no routine at all', async () => {
  const H = new PretendHevy({ seed: 3 }), lab = new Lab({}, (...a) => H.request(...a), () => {}, () => H.clock); await lab.connect({ tz: 'UTC' });
  const { list } = await lab.library(); assert.ok(list.length > 70 && list.some(e => e[1].startsWith('Pec Fly'))); assert.ok(new Set(list.map(e => e[0])).size === list.length);
  const lifts = ['pec-fly', 'pull-up', 'hack-squat'].map((id, i) => ({ id, name: list.find(e => e[0] === id)[1], kg: [57.5, 0, 82.5][i] }));
  await lab.seal({ myth: 'three', vote: false, plan: null, title: 'Mine', lifts, n: 4 }); await lab.toss();
  const r = H.routines.at(-1); assert.equal(r.title, 'Mine (Gym Lab)'); assert.deepEqual(r.exercises.map(e => e.sets.map(s => s.weight_kg)), [[57.5, 57.5, 57.5], [null, null, null], [82.5, 82.5, 82.5]]); assert.ok(r.exercises.every(e => [120, 180].includes(e.rest_seconds)));
  await finish({ H, lab }); assert.deepEqual(lab.s.rules[0].rows.map(x => x.name), lifts.map(l => l.name));
});
test('changing the weight changes the sample lifter’s reps', async () => {
  const H = new PretendHevy(), at = kg => H.reps('79D0BB3A', kg); assert.ok(Math.abs(at(72.5) - 9) < .01); assert.ok(at(60) > 14 && at(85) < 4);
});
test('bad workouts are refused', async () => {
  const H = new PretendHevy(), lab = new Lab({}, (...a) => H.request(...a)); await lab.connect({ tz: 'UTC' }); const ok = { id: 'pec-fly', name: 'Pec Fly', kg: 50 }, L = [ok, { ...ok, id: 'b' }, { ...ok, id: 'c' }], a = { myth: 'three', vote: true, title: 'x', n: 4, lifts: L }; await lab.seal(a); await lab.quit();
  for (const x of [{ lifts: [] }, { lifts: L.slice(1) }, { lifts: Array.from({ length: 13 }, (_, i) => ({ ...ok, id: 'e' + i })) }, { lifts: [ok, ok, ok] }, { lifts: [...L, { ...ok, id: 'd', kg: -5 }] }, { lifts: [...L, { ...ok, id: 'd', kg: '50' }] }, { lifts: [...L, { ...ok, id: '../x' }] }, { n: 5 }, { n: 2 }, { sets: 1 }, { sets: '3' }, { inPlace: true }, { vote: 1 }, { vote: null }, { myth: 'nope' }, { myth: 'toString' }, { myth: 'morning', n: 8 }, { myth: 'own' }]) await assert.rejects(lab.seal({ ...a, ...x }), { code: 'bad' }, JSON.stringify(x));
});
test('skipping one exercise still counts a morning or evening workout', async () => {
  const x = await start('morning'), t = x.lab.s.test; await x.lab.toss(); x.H.train(t.routine, t.cur.sides.all); x.H.workouts.at(-1).exercises.pop();
  const { news } = await x.lab.sync(); assert.deepEqual([news.kept, news.lost.length], [1, 1]); const r = await finish(x); assert.equal(r.rows.length, 9);
});
test('the number of sets is locked with the guess and decides what counts', async () => {
  const { H, lab } = await start('three', { sets: 2 }); await lab.toss(); const t = lab.s.test, r = H.routines.find(x => x.id === t.routine); assert.ok(r.exercises.every(e => e.sets.filter(s => s.type === 'normal').length === 2));
  H.train(t.routine); const w = H.workouts.at(-1), work = w.exercises[0].sets.filter(s => s.type === 'normal'); w.exercises[0].sets.push({ ...work[0], reps: 50 }); w.exercises[1].sets.pop(); // one set too many, one too few
  const { news } = await lab.sync(); assert.equal(news.lost.length, 1); assert.equal(t.units[0].got[0], work[0].reps + work[1].reps); assert.equal(JSON.parse(t.secret).counts, 'all 2 sets');
  await assert.rejects(lab.seal({ myth: 'three', plan: t.planId, lifts: t.lifts, n: 4, sets: 5, vote: true }), { code: 'busy' }); // no changing the rules half way
});
test('the timer question is asked once, and both views of the result are kept', async () => {
  const x = await start('three', { n: 4 }), { H, lab } = x, first = lab.s.test.lifts[0].id; let k = 0;
  while (!lab.done()) { await lab.toss(); H.train(lab.s.test.routine); await lab.sync(); assert.equal(lab.view().test.ask.length, 9); await assert.rejects(lab.follow({ no: ['nope'] }), { code: 'bad' }); await lab.follow({ no: k++ ? [] : [first] }); await assert.rejects(lab.follow({ no: [] }), { code: 'none' }); }
  await lab.open(); const r = lab.s.rules[0]; assert.equal(r.pairs, 18); assert.equal(r.follow.pairs, 17); assert.notEqual(r.follow.gap, r.gap);
});
test('not answering the timer question is never counted as following them', async () => {
  const { H, lab } = await start('three'); while (!lab.done()) { await lab.toss(); H.train(lab.s.test.routine); await lab.sync(); } await lab.open(); assert.equal(lab.s.rules[0].follow, null);
});
test('the real routine only changes when the timers were mostly followed', () => {
  const r = { myth: 'three', rest: [120, 180], kind: 'rest', winner: 1, source: 'x', pairs: 18 }; assert.equal(hold({ ...r, follow: { pairs: 17 } }), ''); assert.match(hold({ ...r, follow: { pairs: 8 } }), /8 of 18/); assert.match(hold({ ...r, follow: null }), /didn’t say/); assert.equal(hold({ ...r, winner: null }), null); assert.equal(hold({ ...r, kind: 'time' }), null);
});
const pretend = (L, n, gap, sd = 1.7) => Array.from({ length: L }, () => { const side = flips(n); return { side, val: side.map(x => Math.round(24 + gap * x + sd * bell())) }; }), cut = (g, n) => g.map(u => ({ side: u.side.slice(0, n), val: u.val.slice(0, n) }));
const firstStop = g => { for (let n = 4; n <= g[0].val.length; n++) { const r = judgeAuto(cut(g, n)); if (r.winner != null) return { n, r }; } return null; };
test('the bets are fair: with no difference the score averages 1', () => {
  // Every way three pairs can fall, for a few gaps. The average has to be exactly 1.
  for (const d of [[1, 2, 5], [0, 3, 3], [7, 1, 4]]) { let s = 0; for (let i = 0; i < 8; i++) s += evidence([{ side: d.flatMap((_, j) => i >> j & 1 ? [0, 1] : [1, 0]), val: d.flatMap(x => [20, 20 + x]) }]); assert.ok(Math.abs(s / 8 - 1) < 1e-9); }
});
test('looking after every workout still gives a false alarm less than 1 time in 20', () => {
  let bad = 0; const N = 1200; for (let k = 0; k < N; k++) bad += firstStop(pretend(6, LONGEST, 0)) != null; assert.ok(bad / N < .04, `${bad / N}`);
});
test('a clear difference stops the test early, on the right side, with a range that leaves out zero', () => {
  let n = 0, early = 0; for (let k = 0; k < 200; k++) { const x = firstStop(pretend(9, LONGEST, 3)); if (!x) continue; n++; early += x.n < 9; assert.equal(x.r.winner, 1); assert.ok(x.r.lo > 0 && x.r.lo <= x.r.gap && x.r.hi >= x.r.gap && x.r.odds >= 20); } assert.ok(n > 190 && early > 180, `${n} ${early}`);
});
test('it never stops before 4 workouts and never claims a winner from a tiny workout', () => {
  assert.equal(judgeAuto(pretend(12, 2, 30)).winner, null); assert.equal(judgeAuto(pretend(1, 4, 30)).winner, null);
});
test('the self-stopping test runs on real routines, says when it is sure and hides the score', async () => {
  const x = await start('three', { auto: true }), { H, lab } = x; let k = 0;
  assert.equal(lab.s.test.units[0].plan.length, LONGEST); assert.match(JSON.parse(lab.s.test.secret).length, /stops when it is sure/);
  while (!lab.done()) { await lab.toss(); H.train(lab.s.test.routine); await lab.sync(); await lab.follow({ no: [] }); k++; const v = JSON.stringify(lab.view()); assert.ok(!/"(plan|secret|got|odds|gap)"/.test(v)); if (k < 4) assert.equal(lab.view().test.sure, false); }
  assert.ok(k >= 4 && k <= LONGEST); await lab.open(); const r = lab.s.rules[0]; assert.equal(r.auto, true); assert.equal(r.n, k - k % 2); if (k < LONGEST) assert.ok(['signal', 'same'].includes(r.level)); assert.equal(r.follow.pairs, r.pairs);
});
test('a workout still waiting for its partner is left out when the test stops', async () => {
  const { H, lab } = await start('three', { auto: true }); for (let i = 0; i < 5; i++) { if (lab.done()) break; await lab.toss(); H.train(lab.s.test.routine); await lab.sync(); }
  const t = lab.s.test; for (const u of t.units) { u.plan = u.plan.map((_, i) => i % 2); u.got = [20, 25, 20, 25, 99]; u.ok = [1, 1, 1, 1, 1]; } t.sure = true; await lab.open(); const r = lab.s.rules[0]; assert.deepEqual([r.gap, r.n, r.pairs, r.rows[0].avg], [5, 4, 18, [20, 25]]);
});
test('own rest times go into the routine, the words and the real routine', async () => {
  const x = await start('own', { rest: [90, 240], vote: false }); await x.lab.toss(); const t = x.lab.s.test, r = x.H.routines.find(q => q.id === t.routine); for (const e of r.exercises) assert.equal(e.rest_seconds, t.cur.sides[e.exercise_template_id] ? 240 : 90);
  assert.deepEqual(words({ kind: 'rest', rest: [60, 90] }).sides, ['1 minute', '1½ minutes']); assert.deepEqual(words({ kind: 'rest', rest: [120, 180] }), words({ kind: 'rest' })); assert.equal(JSON.parse(t.secret).myth, 'You need 4 minutes of rest, not 1½.');
  x.H.train(t.routine); await x.lab.sync(); await x.lab.follow({ no: [] }); const res = await finish(x); res.winner = 1; assert.equal((await x.lab.apply({ i: 0 })).change[0].to, 240);
});
test('settings that make no sense are refused', async () => {
  const H = new PretendHevy(), lab = new Lab({}, (...a) => H.request(...a)); await lab.connect({ tz: 'UTC' }); const L = ['pec-fly', 'pull-up', 'hack-squat'].map(id => ({ id, name: id, kg: 50 })), a = { myth: 'own', rest: [60, 90], vote: true, title: 'x', n: 4, lifts: L };
  for (const x of [{ rest: [180, 120] }, { rest: [120, 120] }, { rest: [120, 121] }, { rest: [120] }, { rest: 'no' }, { auto: true, lifts: L.slice(1) }, { auto: true, myth: 'morning' }]) await assert.rejects(lab.seal({ ...a, ...x }), { code: 'bad' });
});

test('a test with no real difference can end with "the same", and hardly ever when the gap is 2 reps or more', () => {
  const stop = gap => { const g = pretend(9, LONGEST, gap); for (let n = 4; n <= LONGEST; n += 2) { const r = judgeAuto(cut(g, n)); if (['signal', 'same'].includes(r.level)) return r.level + (r.winner ?? ''); } return 'open'; }, many = (gap, N = 250) => Array.from({ length: N }, () => stop(gap)).reduce((a, x) => (a[x] = (a[x] || 0) + 1 / N, a), {});
  const none = many(0), two = many(2), three = many(3); assert.ok(none.same > .9, JSON.stringify(none)); assert.ok((two.same || 0) < .06, JSON.stringify(two)); assert.ok(three.signal1 > .97 && !three.same, JSON.stringify(three));
});
test('a verdict is true, false or open, and fits the myth', () => {
  const r = (id, x) => ruling({ myth: id, ...x }); assert.deepEqual([r('three', { winner: 1 }), r('three', { winner: 0 }), r('three', { winner: null, level: 'same' }), r('three', { winner: null, level: 'hint' })], [true, false, false, null]);
  assert.deepEqual([r('one', { winner: 1 }), r('one', { winner: 0 }), r('one', { winner: null, level: 'same' })], [false, true, true]); assert.deepEqual([r('morning', { winner: 1 }), r('morning', { winner: null, level: 'same' })], [true, false]);
  assert.equal(r('own', { rest: [120, 240], winner: 1 }), true); assert.equal(myth({ rest: [120, 300] }).science, null);
});
test('the same reps both ways: the shorter rest goes into the routine', async () => {
  const x = await start('three'), r = await finish(x); r.winner = null; r.level = 'same'; assert.equal(hold(r), ''); assert.equal((await x.lab.apply({ i: 0 })).change[0].to, 120);
});
test('weights far too heavy are noticed, normal ones are not', () => {
  assert.ok(tooHeavy({ name: 'Around The World', kg: 60 })); assert.ok(tooHeavy({ name: 'Bench Press (Barbell)', kg: 100 }, 60)); assert.ok(!tooHeavy({ name: 'Bench Press (Barbell)', kg: 62.5 }, 60)); assert.ok(tooHeavy({ name: 'Shoulder Press (Dumbbell)', kg: 80 }));
  for (const [name, kg] of [['Squat (Barbell)', 140], ['Leg Press (Machine)', 220], ['Lateral Raise (Dumbbell)', 12], ['Leg Extension (Machine)', 90], ['Bench Press (Barbell)', 120], ['Triceps Pushdown', 45], ['Deadlift (Barbell)', 200]]) assert.ok(!tooHeavy({ name, kg }), name);
});
test('what was read from Hevy is shown, with the reason when it does not count', async () => {
  const { H, lab } = await start('three'); await lab.toss(); H.train(lab.s.test.routine); const w = H.workouts.at(-1); w.exercises[0].sets.forEach(s => s.weight_kg += 5); w.exercises[1].sets.pop(); w.exercises.pop(); await lab.sync();
  const seen = lab.view().test.last; assert.deepEqual([seen[0].ok, seen[1].ok, seen[2].ok, seen.at(-1).ok], [false, false, true, false]); assert.equal(seen[0].kg, 77.5); assert.equal(seen[1].reps.length, 2); assert.equal(seen[2].reps.length, 3); assert.equal(seen.at(-1).reps.length, 0);
});
test('a test from before the myths is dropped, and an old log is read again', async () => {
  const lab = new Lab({ test: { kind: 'load' }, rules: [{ kind: 'load' }, { myth: 'one' }] }, () => {}); assert.equal(lab.s.test, null); assert.equal(lab.s.rules.length, 1); assert.equal((await start('three')).lab.view().old, false);
  const x = await start('three'); x.H.clock += 864e5; assert.equal(x.lab.view().old, true);
});
test('a small but proven difference counts for "weaker", not for "need"', () => {
  const g = Array.from({ length: 1 }, () => ({ side: [0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0], val: [20, 21, 21.2, 20, 20, 21.1, 21, 20, 20.1, 21, 21, 20] })); assert.equal(judge(g).level, 'same'); assert.deepEqual([judge(g, 20000, true).level, judge(g, 20000, true).winner], ['signal', 1]);
});
test('no finished workout: it says what Hevy does have, and why it does not count', async () => {
  const { H, lab } = await start('three'), t = lab.s.test; await lab.toss(); const name = lab.view().test.hevy;
  let r = await lab.sync(); assert.equal(r.news, 'none'); assert.equal(r.newest.early, false); assert.ok(r.newest.title && Date.parse(r.newest.at)); assert.ok(lab.view().test.cur);
  H.train(t.routine); const w = H.workouts.at(-1), right = w.start_time; w.start_time = new Date(t.cur.at - 36e5).toISOString(); r = await lab.sync(); assert.deepEqual([r.news, r.newest.early], ['none', true]); // before the flip
  w.start_time = right; w.routine_id = 'another'; w.title = name; assert.equal((await lab.sync()).news, 'none'); // another routine with the same name
  w.routine_id = null; assert.ok((await lab.sync()).news.kept); // Hevy may leave the routine out, then the name decides
});
test('the link opens this test’s own routine in Hevy', async () => { const { H, lab } = await start('one'), v = lab.view().test; assert.equal(H.routines.find(r => r.id === v.link).title, v.hevy); });
