import { KINDS, LENGTHS, LONGEST, AUTO_MIN, RESTS, SETS, catches, usual, words, act, fingerprint, Lab } from './core.js';
import { play, unlock, soundOn, setSound } from './sound.js';

const $ = s => document.querySelector(s), app = $('#app'), body = document.body, sheet = $('#sheet');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(r => setTimeout(r, still() ? 0 : ms));
const say = t => { $('#live').textContent = t; };
const num = (x, d = 1) => { const v = Math.abs(x).toFixed(d); return (x < 0 && +v ? '−' : '') + v.replace(/\.0$/, ''); };
const short = n => n.replace(/ \(.*\)$/, ''), kit = n => n.match(/\((.*)\)$/)?.[1] || '', A = x => num(Math.abs(x)), cap = t => t[0].toUpperCase() + t.slice(1);
const shown = kg => V.user.unit === 'lb' ? Math.round(kg * 2.20462 * 2) / 2 : +kg.toFixed(2), kilos = v => V.user.unit === 'lb' ? v / 2.20462 : v;
const bg = x => { body.dataset.bg = x; $('meta[name=theme-color]').content = { red: '#A9112A', steel: '#C6CCD1' }[x] || '#124A94'; };
const sideBg = s => s == null ? 'steel' : s ? 'red' : 'blue';

let V = null, G = null, sample = null, real = null, server = false, at = '', turn = 0;
const pick = { kind: 'rest', bet: null, plan: null, title: '', lifts: [], n: 4, auto: true, sets: 3, rest: [120, 180], inPlace: false };
let LIB = null; // every exercise in this person's Hevy

// ---------- talking to the lab: the server for real accounts, right here for the sample ----------
async function call(name, args) {
  let r;
  if (sample) r = await act(sample.lab, name, structuredClone(args || {}));
  else {
    const res = await fetch('/api/' + name, { method: 'POST', headers: { 'content-type': 'application/json', 'x-gym-lab': '1' }, body: JSON.stringify(args || {}) }).catch(() => { throw { code: 'offline' }; });
    r = await res.json().catch(() => ({ code: 'server' })); if (!res.ok) throw r;
  }
  if (r.view) V = r.view; return r;
}
const TROUBLE = {
  offline: 'No connection. Check your internet and try again.', login: 'Hevy says we can’t reach your account any more. If you removed Gym Lab in Hevy, your data here has been deleted. Connect again to start over.', limit: 'Hevy is busy right now. Wait a few minutes and try again.',
  hevy: 'Hevy didn’t answer. Try again in a minute.', gone: 'That routine isn’t in your Hevy any more. Quit this test and start a new one.', busy: 'You already have a test running. Finish it or quit it first.', bad: 'Something in this workout can’t be tested. Check the weights and try again.'
};
const trouble = e => { console.error(e); return TROUBLE[e?.code] || 'Something went wrong. Try again.'; };
// Runs a button's work once at a time, and shows any problem next to the button.
async function work(btn, text, fn) {
  if (btn.disabled) return; const old = btn.innerHTML; btn.disabled = true; if (text) btn.textContent = text; btn.parentNode.querySelector('.warn')?.remove();
  try { return await fn(); } catch (e) { if (btn.isConnected) { const p = document.createElement('p'); p.className = 'warn small'; p.setAttribute('role', 'alert'); p.textContent = trouble(e); btn.before(p); if (e?.code === 'login') location.hash = ''; } } finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = old; } }
}

// ---------- what studies found, and how much of each one we checked ----------
const CHECKED = { verified_full_text: 'We checked the full paper.', verified_part: 'We checked part of the paper.', summary_only: 'We only read the summary.' };
const STUDIES = {
  rest: { say: 'Lifters got more total reps with 3 minutes of rest than with 2, on both heavy and light bench press. Another study found the same on five exercises, pec fly included, comparing 3 minutes with 1. With very heavy sets of 3, though, 2 and 3 minutes came out about even.', from: [['Bench press with 1, 2 or 3 minutes, 16 lifters (2006)', 'https://sponet.de/sponet/Record/4012545', 'summary_only'], ['Five upper body exercises, 1 or 3 minutes, 12 lifters (2009)', 'https://www.jssm.org/jssm-08-388.xml-Fulltext', 'verified_full_text'], ['Very heavy bench press, 1 to 5 minutes (2015)', 'https://pubmed.ncbi.nlm.nih.gov/24045632/', 'summary_only']] },
  time: { say: 'Most people are stronger in the evening. But if you train in the morning for weeks, your morning strength can catch up. Muscle and strength grow about the same either way.', from: [['Review of 11 studies on morning and evening lifting (2019)', 'https://sponet.de/sponet/Record/4053475?lng=en', 'summary_only']] },
  load: { say: 'Heavy and light sets build about the same muscle, and heavy sets build more maximum strength. Sets of many reps taken to failure left lifters weaker for up to 2 days. That’s why this test asks which one you recover from faster.', from: [['Review of heavy and light training (2017)', 'https://pubmed.ncbi.nlm.nih.gov/28834797/', 'summary_only'], ['Recovery after 10 kinds of sets, bench press and squat, 10 men (2020)', 'https://pubmed.ncbi.nlm.nih.gov/30036284/', 'summary_only']] },
  how: { say: 'Studies give the average of a group, and you might not be average. So Gym Lab runs a small trial on one person: one of each in every two workouts, in random order, and you don’t see the score until the end. If the test stops itself, it uses maths made for checking after every workout. Doctors call this an N-of-1 trial, and the Oxford evidence scale puts it at the top for decisions about one person. A medical one also hides which side you’re on. Here you always know, so this is weaker than that.', from: [['How N-of-1 trials rank as evidence (2020)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7151123', 'verified_full_text'], ['Rules for reporting N-of-1 trials, BMJ (2015)', 'https://www.bmj.com/content/350/bmj.h1793', 'verified_part'], ['Checking a one-person trial at any time (2023)', 'https://arxiv.org/abs/2309.07353', 'summary_only']] }
};
const study = k => `<p>${STUDIES[k].say}</p><ul class="from">${STUDIES[k].from.map(([t, u, c]) => `<li><a href="${u}" target="_blank" rel="noopener">${t}</a>. ${CHECKED[c]}</li>`).join('')}</ul>`;
const science = k => ask(`<p class="big" style="margin:0">What studies found</p>${k ? study(k) : Object.keys(KINDS).map(x => `<h2>${KINDS[x].ask}</h2>${study(x)}`).join('')}<h2>How the test works</h2>${study('how')}<button class="go" value="">Close</button>`);

// ---------- screens ----------
function draw(name, back, html, cls = '') {
  at = name; turn++; bg(back); app.innerHTML = `<section class="${name} ${cls}">${html}</section>`; $('#tag').hidden = !sample; $('#tag').textContent = real ? 'Made-up reps' : 'Made-up data'; scrollTo(0, 0);
  const stage = $('.stage'); if (G) { G.at(stage); if (!stage) G.hide(); } else if (stage) stage.innerHTML = '<div class="flat"></div>';
  $('h1')?.setAttribute('tabindex', '-1'); if (turn > 1) $('h1')?.focus({ preventScroll: true }); return turn;
}
const on = (s, f) => { const e = typeof s === 'string' ? $(s) : s; e?.addEventListener('click', () => { unlock(); f(e); }); };
const face = t => { const W = words(t); G?.setWords(W.faces, W.big); };
const done = t => Math.max(...t.rows.map(r => r.sides.length));

const go = {
  intro() {
    draw('intro', 'split', `<div class="text"><h1>Is 3 minutes of rest better than 2?</h1><p class="lead">Test it on your own body.</p></div><div class="stage"></div>
      <div class="dock"><ol><li>Build your workout.</li><li>A plate flip picks 2 or 3 minutes for each exercise.</li><li>The test stops when it’s sure and shows you which one won.</li></ol>
      ${server ? '<button class="go" id="login">Connect Hevy</button><button class="alt" id="try">Try it with a sample lifter</button>' : '<button class="go" id="try">Try it with a sample lifter</button>'}
      <p class="small">${server ? 'Gym Lab reads your workouts, routines, exercises and username. It adds one routine to your Hevy and asks before touching any other. Your data stays on our Cloudflare server and goes to nobody else. ' : 'Connecting your own Hevy comes next. '}Independent project, not made or endorsed by Hevy. <a href="privacy.html">Privacy</a></p></div>`, 'wide');
    face({ kind: 'rest' }); G?.solo(); dragSpin();
    on('#login', () => { location.href = '/login'; }); on('#try', b => work(b, 'Getting the sample ready', startSample));
  },
  async count() {
    const zero = !V.count, me = draw('count', 'split', `<div class="text" style="margin:auto 0"><h1 class="mega"><b id="n">0</b>${V.count === 1 ? 'workout' : 'workouts'}</h1><p class="mega" id="t" style="visibility:hidden;margin-top:.22em;max-width:none"><b>0</b>tests</p></div><div class="dock" id="d" style="visibility:hidden">
      <p class="lead">${zero ? 'Your Hevy is empty. You can still build a workout and test it.' : V.next?.kind === 'rest' && V.hints.rest.n ? `${sample ? 'This sample lifter loses' : 'You lose'} ${num(V.hints.rest.fade)} reps by the third set. Would more rest save them?` : `${sample ? 'He has' : 'You have'} never tested what works.`}</p><button class="go" id="first">${{ rest: 'Test it: 2 or 3 minutes of rest', time: 'Test morning or evening', load: 'Test heavy or light sets' }[V.next?.kind || 'rest']}</button><button class="alt" id="next">Pick another test</button></div>`);
    const n = $('#n'); if (!still()) { const t0 = performance.now(), T = 900; await new Promise(r => (function f(t) { const k = Math.min(1, (t - t0) / T); if (me !== turn) return r(); const v = Math.round(V.count * (1 - (1 - k) ** 3)); if (n.textContent !== String(v)) { n.textContent = v.toLocaleString('en'); play('tick', .5); } k < 1 ? requestAnimationFrame(f) : r(); })(t0)); }
    if (me !== turn) return; n.textContent = V.count.toLocaleString('en'); play('thud', .7); await sleep(450); if (me !== turn) return;
    $('#t').style.visibility = ''; $('#t').classList.add('slam'); await sleep(280); play('thud', 1.1); try { navigator.vibrate?.(60); } catch { /* not allowed */ }
    await sleep(300); if (me !== turn) return; $('#d').style.visibility = ''; on('#first', () => { choose(V.next || { kind: 'rest', n: 4 }); play('tick'); go.guess(); }); on('#next', () => go.ask());
  },
  ask() {
    const { time, rest } = V.hints, late = +(time.pct > 0), say = {
      rest: rest.n ? `${sample ? 'His log: he loses' : 'Your log: you lose'} ${num(rest.fade)} reps by the third set.` : 'Does an extra minute get you more reps?',
      time: Math.abs(time.pct) >= .5 ? `${sample ? 'His' : 'Your'} log: ${num(Math.abs(time.pct))}% more weight in the ${['morning', 'evening'][late]}.` : 'Are you stronger early or late?',
      load: 'Which one do you recover from faster?'
    };
    draw('ask', 'split', `<h1>What do you want to test?</h1><div class="three">${Object.entries(KINDS).map(([k, x]) => `<button data-k="${k}"><i aria-hidden="true"><b>${x.big[0]}</b><b>${x.big[1]}</b></i><span><b class="big">${x.ask}</b><small>${say[k]}</small></span></button>`).join('')}</div>`);
    app.querySelectorAll('[data-k]').forEach(b => on(b, () => { choose({ kind: b.dataset.k, n: b.dataset.k === 'time' ? 12 : 4 }); play('tick'); go.guess(); }));
  },
  guess() {
    const k = pick.kind, W = words(pick), { time } = V.hints, a = +(time.pct > 0), o = time.other, w = ['morning', 'evening'], who = sample ? 'he' : 'you';
    const why = k === 'rest' ? `In studies, ${pick.rest + '' === '120,180' ? '3 minutes' : 'longer rest'} usually gets more reps. That’s the average lifter. Which one works for you?` : k === 'load' ? 'In studies, both build about the same muscle. So which one leaves you fresher for the next workout?'
      : Math.abs(time.pct) >= .5 && o?.key === 'off' ? `The log says ${w[a]}. But ${who} also had ${num(o.m[a])} rest days before those, against ${num(o.m[1 - a])}, so it can’t tell. What’s your guess?`
      : Math.abs(time.pct) >= .5 && o ? `The log says ${w[a]}. But those workouts also ran ${num(o.m[a], 0)} minutes, against ${num(o.m[1 - a], 0)}, so it can’t tell. What’s your guess?` : 'In studies, most people are stronger in the evening. When are you?';
    draw('guess', 'split', `<h1>${W.ask}</h1><p class="lead">${why}</p><div class="links"><button class="link" id="studies">See the studies</button>${k === 'rest' ? '<button class="link" id="times">Change the times</button>' : ''}</div><div class="halves">${[0, 1].map(s => `<button data-b="${s}"><i aria-hidden="true">${W.big[s]}</i><span class="big">${{ rest: W.sides, time: ['Before noon', 'After 5 pm'], load: ['Light, sets of 12', 'Heavy, sets of 5'] }[k][s]}</span></button>`).join('')}</div><button class="none" data-b="n"><span class="big">No difference</span></button>`);
    on('#studies', () => science(k)); on('#times', pickTimes); app.querySelectorAll('[data-b]').forEach(b => on(b, () => { pick.bet = b.dataset.b === 'n' ? null : +b.dataset.b; play('tick'); go.setup(); }));
  },
  setup() {
    const k = pick.kind, W = words(pick), plans = V.plans || []; if (!pick.lifts.length && plans[0]) usePlan(plans[0]);
    draw('setup', 'steel', `<h1>Build your workout.</h1><p class="lead">You’ll do this same workout each time.</p>
      ${plans.length ? `<div class="chips" role="group" aria-label="Start from a routine">${plans.slice(0, 6).map(p => `<button data-p="${esc(p.id)}">${esc(p.title)}</button>`).join('')}</div>` : ''}
      <ul class="lifts" id="lifts"></ul><button class="alt" id="add">Add or remove exercises</button>
      <h2 id="ns">Sets of each exercise</h2><div class="seg" role="group" aria-labelledby="ns">${SETS.map(n => `<button data-s="${n}">${n}</button>`).join('')}</div>
      <h2 id="len">How many workouts? Half go each way.</h2>${k === 'time' ? '' : '<button class="alt" id="auto">Stop when it’s sure</button>'}<div class="seg" role="group" aria-labelledby="len">${LENGTHS.map(n => `<button data-n="${n}">${n}</button>`).join('')}</div><p id="power"></p>
      <p class="small" id="note"></p>${sample ? '' : '<button class="alt" id="dry" style="margin-top:14px">See how it works with made-up reps</button>'}
      <div class="dock"><button class="go" id="lock">Lock in ${pick.bet == null ? '“no difference”' : `“${W.sides[pick.bet]}”`} and start</button></div>`);
    const unit = V.user.unit, step = unit === 'lb' ? 5 : 2.5;
    const facts = () => {
      const L = pick.lifts.length, c = L ? catches(k === 'time' ? 1 : L, pick.n) : null, sw = V.swing?.[k === 'time' ? 'day' : 'lift'] ?? (k === 'time' ? 1.8 : 2.4), gap = c && Math.max(1, Math.round(c * (k === 'load' ? sw / 1.7 : sw * pick.sets / 3)));
      const auto = isAuto(); if ($('#auto')) { $('#auto').setAttribute('aria-pressed', auto); $('#auto').disabled = L < AUTO_MIN; }
      $('#power').innerHTML = !L ? 'Add at least one exercise.' : auto ? `<b>The test stops itself when the answer is clear.</b> 4 workouts at the earliest, ${LONGEST} at most. If the real difference is about 2 reps, expect about ${usual(L)}.` : `${c ? `<b>Enough for a real answer</b> if the difference is about ${gap} ${gap === 1 ? 'rep' : 'reps'} per exercise or more.` : `<b>A quick look.</b> You’ll get a hint, not proof. ${k === 'time' ? '12 workouts is the least that can prove it.' : L < 3 ? 'Add exercises or workouts for a real answer.' : 'Pick 4 workouts or more for a real answer.'}`} That’s about ${pick.n / 2} ${pick.n === 2 ? 'week' : 'weeks'} at 2 a week.${k === 'load' ? ' Then one last short visit to check your reps.' : ''}`;
      app.querySelectorAll('[data-n]').forEach(b => b.setAttribute('aria-pressed', !auto && +b.dataset.n === pick.n)); app.querySelectorAll('[data-s]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.s === pick.sets)); app.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === pick.plan));
      const own = esc(pick.title || 'My workout'); $('#note').innerHTML = pick.inPlace ? `Gym Lab will use <b>${own}</b> itself during the test and put it back at the end.` : `This adds a routine called <b>${own} (Gym Lab)</b> to ${sample ? 'the sample’s' : 'your'} Hevy. Nothing else changes.`;
    };
    const list = () => {
      for (const l of pick.lifts) l.body ??= l.kg === 0;
      $('#lifts').innerHTML = pick.lifts.map((l, i) => `<li data-i="${i}"><span>${esc(short(l.name))}<small>${esc(kit(l.name))}</small></span><div class="w"><button data-m="-1" aria-label="Less weight, ${esc(l.name)}">−</button><label><input inputmode="decimal" autocomplete="off" id="w${i}" value="${l.kg ? shown(l.kg) : ''}" placeholder="${l.body ? 'body' : '?'}" aria-label="${esc(l.name)}, weight in ${unit}">${unit}</label><button data-m="1" aria-label="More weight, ${esc(l.name)}">+</button></div><button class="x" aria-label="Remove ${esc(l.name)}">×</button></li>`).join(''); facts();
    };
    const row = e => e.target.closest('li')?.dataset.i;
    $('#lifts').addEventListener('click', e => { const b = e.target.closest('button'), i = row(e); if (!b || i == null) return; unlock(); const l = pick.lifts[i]; if (b.className === 'x') { pick.lifts.splice(i, 1); return list(); } const v = Math.round((shown(l.kg || 0) + b.dataset.m * step) * 100) / 100; l.kg = v > 0 ? Math.min(1000, kilos(v)) : l.body ? 0 : null; $(`#w${i}`).value = l.kg ? shown(l.kg) : ''; play('tick', .5); });
    $('#lifts').addEventListener('input', e => { const v = parseFloat(e.target.value.replace(',', '.')), l = pick.lifts[row(e)]; l.kg = v > 0 ? Math.min(1000, kilos(v)) : l.body ? 0 : null; $('.warn')?.remove(); });
    $('#lifts').addEventListener('focusin', e => e.target.select?.());
    app.querySelectorAll('[data-p]').forEach(b => on(b, () => { usePlan(plans.find(p => p.id === b.dataset.p)); play('tick'); list(); })); app.querySelectorAll('[data-n]').forEach(b => on(b, () => { pick.n = +b.dataset.n; pick.auto = false; play('tick'); facts(); })); on('#auto', () => { pick.auto = true; play('tick'); facts(); }); app.querySelectorAll('[data-s]').forEach(b => on(b, () => { pick.sets = +b.dataset.s; play('tick'); facts(); }));
    on('#add', b => work(b, 'Getting the exercises', async () => { LIB ||= (await call('library')).list; pickExercises(list); }));
    const ready = () => { const bad = pick.lifts.findIndex(l => l.kg == null || k === 'load' && !(l.kg >= 1)); if (!pick.lifts.length) { $('#add').focus(); return false; } if (bad < 0) return true; const l = pick.lifts[bad]; $(`#w${bad}`).focus(); $('.warn')?.remove(); $('#lock').insertAdjacentHTML('beforebegin', `<p class="warn" role="alert">${k === 'load' && l.kg === 0 ? `${esc(short(l.name))} needs a weight for this test. Add one or remove it.` : `Add a weight for ${esc(short(l.name))}.`}</p>`); return false; };
    const args = () => ({ kind: k, bet: pick.bet, plan: pick.plan, title: pick.title, n: pick.n, auto: isAuto(), rest: pick.rest, sets: pick.sets, inPlace: pick.inPlace, lifts: pick.lifts.map(({ id, name, kg }) => ({ id, name, kg })) });
    on('#lock', b => ready() && work(b, 'Locking it in', async () => {
      try { await call('seal', args()); } catch (e) { if (e.code !== 'full') throw e; $('#note').innerHTML = pick.plan ? `Your free Hevy account is full, it holds 4 routines. Gym Lab can use <b>${esc(pick.title)}</b> itself and put it back at the end. Press again to agree.` : 'Your free Hevy account is full, it holds 4 routines. Delete one in Hevy, or start from one of your routines above.'; pick.inPlace = !!pick.plan; return; }
      pick.inPlace = false; go.locked();
    }));
    on('#dry', b => ready() && work(b, 'Getting it ready', async () => { await practice(args()); go.locked(); })); list();
  },
  async locked() {
    const b = V.test.bet, W = words(V.test), me = draw('sealed', 'steel', `<div>${G ? `<img alt="" src="${G.engrave('LOCKED IN', b == null ? 'NO DIFFERENCE' : W.faces[b], b == null ? '=' : W.big[b], b)}">` : ''}<h1>Locked in.</h1><p class="lead">Your guess: ${b == null ? 'no difference' : W.sides[b]}.<br>Nothing can change until the end.</p></div>`);
    await sleep(300); play('lock', 1); try { navigator.vibrate?.([30, 50, 60]); } catch { /* not allowed */ } await new Promise(r => setTimeout(r, 1500)); if (me === turn) go.flip();
  },
  flip() {
    const t = V.test, k = t.kind, d = done(t); if (t.cur) return go.today(); if (t.done) return go.progress();
    if (d >= t.n) { // heavy or light ends with a visit that is only the first sets
      draw('load', 'steel', '<h1 style="margin:auto 0">Setting up your last visit.</h1><div class="dock"></div>'); call('toss').then(() => go.today()).catch(e => { $('.dock').innerHTML = `<p class="warn">${trouble(e)}</p><button class="go" id="again">Try again</button>`; on('#again', () => go.flip()); }); return;
    }
    const n = k === 'time' ? 1 : t.rows.filter(r => r.sides.length < t.n).length, one = { rest: [words(t).sides[0] + ' of rest', words(t).sides[1]], time: ['before noon', 'after 5 pm'], load: [`${t.sets} sets of 12`, `${t.sets} sets of 5`] }[k], swap = t.rows.every(r => r.sides.length % 2);
    draw('flip', 'split', `<div class="text"><h1>Workout ${d + 1}${t.auto ? '' : ` of ${t.n}`}.</h1><p class="lead">${swap ? `Now ${k === 'time' ? 'it’s' : n > 1 ? 'every exercise gets' : 'your exercise gets'} the other one` : n > 1 ? 'Every exercise gets its own flip' : k === 'time' ? 'One flip for the whole workout' : 'Flip for your exercise'}: <b class="c0">${one[0]}</b> or <b class="c1">${one[1]}</b>.</p></div><div class="stage"></div><div class="dock"><button class="go" id="throw">${swap ? 'Turn' : 'Flip'} the ${n > 1 ? 'plates' : 'plate'}${swap ? ' over' : ''}</button><p class="small">${swap ? 'Both sides get the same number of days, so getting stronger can’t favour one.' : 'It’s random, so you can’t pick your favourite. Next workout they swap.'}</p></div>`, 'wide');
    face(t); G?.deck(n);
    const fling = power => work($('#throw'), '', async () => { await call('toss'); if (G) { $('.dock').style.visibility = 'hidden'; $('#gl').classList.add('front'); await G.toss(Object.values(V.test.cur), power); $('#gl').classList.remove('front'); } go.today(); });
    on('#throw', () => fling(1)); const st = $('.stage'); let y0 = null, last = null, v = 0;
    st.addEventListener('pointerdown', e => { unlock(); y0 = e.clientY; last = [e.clientY, e.timeStamp]; v = 0; st.setPointerCapture(e.pointerId); });
    st.addEventListener('pointermove', e => { if (y0 == null) return; const dt = e.timeStamp - last[1]; if (dt > 0) v = .6 * v + .4 * (last[0] - e.clientY) / dt; last = [e.clientY, e.timeStamp]; G?.lift((y0 - e.clientY) / 130); });
    const up = e => { if (y0 == null) return; const d = y0 - e.clientY; y0 = null; if (d > 40 && v > .15 || d > 90) fling(Math.min(1.5, .5 + v * .55)); else G?.lift(0); }; st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  },
  today() {
    const t = V.test, k = t.kind, cur = t.cur || {}, S = Object.values(cur), check = !S.length, all = k === 'time' ? S[0] : null, tag = k === 'load' ? [`${t.sets} x 12`, `${t.sets} x 5`] : words(t).tag, many = k !== 'time' && !check && (S.length > 4 || !G);
    const set = { rest: 'The rest timers are set in Hevy.', time: '', load: check ? 'Do the first set of each exercise, then you’re done.' : 'The weights are set in Hevy. Your first set of each exercise is the score.' }[k];
    draw('today', check ? 'steel' : all == null ? 'split' : sideBg(all), `<div class="text"><h1>${check ? 'Last visit. First sets only.' : k === 'time' ? `Train ${KINDS.time.sides[all]}.` : 'Today’s workout.'}</h1></div><div class="stage"></div>${many ? `<ul class="todo">${t.lifts.map(l => `<li><span>${esc(short(l.name))}</span><small>${k === 'load' ? '' : l.kg ? `${shown(l.kg)} ${V.user.unit}` : 'bodyweight'}</small>${l.id in cur ? `<b class="c${cur[l.id]}">${tag[cur[l.id]]}</b>` : '<b>first set only</b>'}</li>`).join('')}</ul>` : `<div class="tags">${k !== 'time' && !check ? t.lifts.filter(l => l.id in cur).map(l => `<b>${esc(short(l.name))}<small>${tag[cur[l.id]]}</small></b>`).join('') : ''}</div>`}
      <div class="dock"><p>${set} ${sample ? (real ? 'From here the reps are made up.' : 'Now the sample lifter trains.') : `Open <b>${esc(t.hevy)}</b> in Hevy and train. ${k === 'load' ? '' : 'Use the same weights and stop each set with one good rep left.'}`}</p>
      ${sample ? '<button class="go" id="one">Do the workout</button>' : '<button class="go" id="read">I’ve finished</button><button class="alt" id="dry">Skip ahead with made-up reps</button>'}</div>`, 'wide');
    if (G && S.length) { if (G.mode !== 'floor') { face(t); G.deck(S.length); G.toss(S, .2); } else G.fit(.3); const place = () => { const o = $('.tags')?.getBoundingClientRect(); if (at === 'today' && o && !many) document.querySelectorAll('.tags b').forEach((b, i) => { const [x, y] = G.where(i); b.style.left = x - o.left + 'px'; b.style.top = y - o.top + 'px'; }); }; place(); addEventListener('resize', place); }
    on('#dry', b => work(b, 'Getting it ready', async () => { await practice({ kind: k, bet: t.bet, plan: t.planId, title: t.title, n: t.n, auto: t.auto, rest: t.rest, sets: t.sets, lifts: t.lifts }); go.progress(null, true); }));
    on('#read', b => work(b, 'Reading Hevy', async () => { const { news } = await call('sync'); if (news === 'none') { const p = document.createElement('p'); p.className = 'warn small'; p.setAttribute('role', 'alert'); p.textContent = `Hevy doesn’t have a finished ${t.hevy} workout yet. Save it in Hevy, then try again.`; b.parentNode.querySelector('.warn')?.remove(); b.before(p); return; } go.progress(news); }));
    on('#one', b => work(b, 'Training', async () => { const { news } = await sampleSession(); go.progress(news); }));
  },
  async progress(news, fast) {
    const k = V.test.kind, W = words(V.test), big = W.big, auto = V.test.auto; let was = done(V.test), n = auto ? Math.max(4, was + was % 2) : V.test.n;
    const cells = hide => V.test.rows.map(r => `<b>${esc(short(r.name))}</b>${Array.from({ length: n }, (_, i) => r.sides[i] == null || i >= hide ? '<i></i>' : `<i class="c${r.sides[i]}">${big[r.sides[i]]}</i>`).join('')}`).join('');
    const title = d => V.test.sure ? 'We have an answer.' : d >= V.test.n && !V.test.done ? 'One last short visit.' : auto ? `${d} ${d === 1 ? 'workout' : 'workouts'} done.` : `${d} of ${n} workouts done.`;
    const why = () => V.test.sure ? `The test stopped itself after ${was} workouts. Luck alone almost never makes a gap this big.` : auto ? `${was < 4 ? 'We start checking after workout 4, and stop when it’s clear.' : '<b>Not sure yet, so it goes on.</b>'} You won’t see who’s ahead, so you don’t push harder for one side.` : `Each exercise gets <b class="c0">${W.sides[0]}</b> and <b class="c1">${W.sides[1]}</b> the same number of times. We only compare them at the end, so you don’t push harder for one side.`;
    const miss = news && news !== 'none' && (news.late ? 'That workout was at the wrong time of day, so it doesn’t count. The same flip comes back.' : news.lost.length ? `Didn’t count: ${esc(news.lost.map(short).join(', '))}. The weight or the number of sets was different${k === 'time' ? '' : ', so that flip comes back next time'}.` : '');
    const me = draw('progress', 'steel', `<h1 id="h">${title(was)}</h1><p class="lead" id="why">${why()}</p>${miss ? `<p class="warn small">${miss}</p>` : ''}<div class="grid${n > 6 ? ' many' : ''}${n > 12 ? ' most' : ''}" id="g" style="--n:${n}" role="img" aria-label="${was} workouts done">${cells(99)}</div><div class="dock" id="d"></div>`);
    if (fast) {
      let s = 0;
      while (!V.test.done && me === turn && ++s < 40) { if (!V.test.cur) await call('toss'); await sampleSession(true); const d = done(V.test); if (me !== turn) return; if (d > was) { was = d; if (auto) { n = Math.max(4, d + d % 2); $('#g').style.setProperty('--n', n); $('#g').classList.toggle('many', n > 6); $('#g').classList.toggle('most', n > 12); } $('#g').innerHTML = cells(99); $('#why').innerHTML = why(); $('#h').textContent = title(d); play('rattle', 1); await sleep(n > 6 ? 260 : 420); } }
      if (me !== turn) return; $('#h').textContent = V.test.sure ? title() : 'All workouts done.'; $('#why').innerHTML = why();
    }
    if (me !== turn) return;
    if (V.test.ask) {
      $('#d').innerHTML = `<p class="big">Did ${sample && !real ? 'he' : 'you'} follow the rest timers?</p><button class="go" id="yes">Yes, all of them</button><button class="alt" id="no">Not all of them</button>`; scrollTo({ top: 1e4, behavior: still() ? 'auto' : 'smooth' });
      const save = (b, no) => work(b, 'Saving', async () => { await call('follow', { no }); play('tick'); if (me === turn) go.progress(); });
      on('#yes', b => save(b, [])); on('#no', async b => { const names = V.test.lifts.filter(l => V.test.ask.includes(l.id)), all = await ask(`<p class="big" style="margin:0">Which ones not?</p><p class="small">Tick every exercise where the rest was clearly shorter or longer than the timer.</p><div class="ticks">${names.map(l => `<label><input type="checkbox" name="late" value="${esc(l.id)}"><span>${esc(short(l.name))}</span></label>`).join('')}</div><button class="go" value="yes">Save</button><button class="alt" value="">Go back</button>`); if (all) save(b, [...sheet.querySelectorAll('[name=late]:checked')].map(x => x.value)); });
      return;
    }
    $('#d').innerHTML = V.test.done ? `<button class="go" id="open">See which one won</button>` : sample ? `<button class="go" id="skip">${auto ? 'Skip ahead until it’s sure' : 'Skip to the last workout'}</button><button class="alt" id="next">Do the next workout</button>` : '<button class="go" id="next">Next workout</button>';
    if (V.test.done && !V.test.sure) $('#h').textContent = 'All workouts done.';
    on('#next', () => go.flip()); on('#skip', b => work(b, '', () => go.progress(null, true))); on('#open', b => work(b, 'Counting', async () => { await call('open'); go.result(); }));
  },
  async result() {
    const r = V.rules[0], k = r.kind, K = words(r), w = r.winner, rows = r.rows.filter(x => x.avg.every(v => v != null)).map(x => ({ ...x, gap: x.avg[1] - x.avg[0] })), won = [0, 0];
    const me = draw('result', 'steel', `<div class="text"><h1 id="h">Counting the reps.</h1><p class="lead" id="s">Each exercise puts a plate on the side that did better.</p></div><div class="stage"></div><div class="score">${[0, 1].map(s => `<div class="s${s}"><b id="w${s}">0</b><span><i>exercises</i> better ${k === 'load' ? 'after ' : k === 'rest' ? 'with ' : ''}${K.sides[s]}</span></div>`).join('')}</div><div id="after"></div>`);
    if (G) { face(r); G.barbell(); } await sleep(2300);
    const sum = s => rows.reduce((a, x) => a + (x.gap > 0 === !!s ? Math.abs(x.gap) : 0), 0), scale = 1.7 / Math.max(.01, sum(0), sum(1)), total = sum(0) + sum(1) || 1; let run = 0;
    for (const [i, x] of rows.entries()) {
      if (me !== turn) return; const s = +(x.gap > 0), quick = i > 2;
      $('#h').textContent = short(x.name); $('#s').textContent = `${num(x.avg[0])} reps ${k === 'load' ? 'after ' : k === 'rest' ? 'with ' : ''}${K.sides[0]}, ${num(x.avg[1])} ${k === 'load' ? 'after ' : k === 'rest' ? 'with ' : ''}${K.sides[1]}.`;
      if (x.gap) { run += x.gap; if (G) await G.load(s, Math.max(.05, Math.min(.42, Math.abs(x.gap) * scale)), run / total * .24, quick ? .2 : .32); if (me !== turn) return; $('#w' + s).textContent = ++won[s]; $(`.s${s} i`).textContent = won[s] === 1 ? 'exercise' : 'exercises'; } await sleep(quick ? 260 : 620);
    }
    if (me !== turn) return; $('#h').textContent = 'And the winner is'; $('#s').innerHTML = '&nbsp;'; await sleep(900); if (me !== turn) return;
    if (G) await G.tip(w == null ? run / total * .2 : Math.sign(r.gap) * .32, w != null); if (me !== turn) return;
    const [h, s] = verdict(r); bg(w == null ? 'steel' : sideBg(w)); $('#h').textContent = h; $('#s').textContent = s; say(h + ' ' + s); details(r); G?.at($('.stage'));
  },
  async rules() {
    const R = V.rules, left = Object.keys(KINDS).filter(k => !R.some(r => r.kind === k)), live = V.test;
    draw('rules', 'steel', `<h1>${R.length ? 'Your rulebook.' : 'Nothing tested yet.'}</h1><p class="lead">${R.length ? 'What worked for you, not for strangers.' : 'Finish a test and its answer goes here.'}</p>
      <div class="book">${R.map((r, i) => `<article><img alt="" data-i="${i}"><div><h2>${verdict(r)[2]}</h2><p class="small">${new Date(r.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${esc(r.title)}, ${r.n} workouts. ${r.winner == null ? (maybe(r) ? 'A hint, not proof' : 'No clear difference') : r.bet === r.winner ? 'You guessed it' : 'You guessed wrong'}.</p>${r.hold ? `<p class="small">${esc(r.hold)}</p>` : r.hold === '' ? (r.set ? '<p class="small"><b>Set in Hevy.</b></p>' : `<button class="link" data-a="${i}">Put it in ${sample ? 'the' : 'my'} Hevy routine</button>`) : ''}</div></article>`).join('')}
      ${left.map(k => `<article><div class="blank">Not tested</div><div><h2>${KINDS[k].ask}</h2></div></article>`).join('')}</div>
      <div class="dock" style="margin-top:auto;padding-top:26px">${live ? '<button class="go" id="next">Back to my test</button>' : V.next ? `<p><b>Next: ${KINDS[V.next.kind].ask}</b><br>${esc(V.next.why)}</p><button class="go" id="sug">Test it</button><button class="alt" id="next">Pick something else</button>` : '<button class="go" id="next">Test something else</button>'}</div>`);
    on('#sug', () => { const x = V.next, p = V.plans.find(p => p.id === x.plan); choose(x); if (p) usePlan(p); go.guess(); });
    on('#next', () => { live ? go.flip() : go.ask(); }); app.querySelectorAll('[data-a]').forEach(b => on(b, () => applyRule(+b.dataset.a)));
    if (G) for (const img of app.querySelectorAll('img')) { const r = R[img.dataset.i]; img.src = G.engrave(r.winner == null ? 'NOT PROVEN' : 'TRUE FOR YOU', ...engraving(r)); } else app.querySelectorAll('img').forEach(i => { i.outerHTML = '<div class="blank" style="border-style:solid">Tested</div>'; });
  }
};

// ---------- building a workout ----------
const choose = ({ kind, n = 4, auto = kind !== 'time', rest = [120, 180] }) => Object.assign(pick, { kind, n, auto, rest });
const isAuto = () => pick.auto && pick.kind !== 'time' && pick.lifts.length >= AUTO_MIN;
async function pickTimes() {
  const row = (i, name) => `<h2 id="r${i}">${name}</h2><div class="seg" role="group" aria-labelledby="r${i}">${RESTS.slice(i, i ? 6 : 5).map(s => `<button data-r="${i}" data-v="${s}">${s === 90 ? '1½' : s / 60}</button>`).join('')}</div>`, now = [...pick.rest];
  const wait = ask(`<p class="big" style="margin:0">Minutes of rest</p>${row(0, 'Shorter')}${row(1, 'Longer')}<button class="go" value="yes">Use these</button><button class="alt" value="">Go back</button>`);
  const show = () => sheet.querySelectorAll('[data-r]').forEach(b => b.setAttribute('aria-pressed', now[b.dataset.r] === +b.dataset.v)); show();
  sheet.querySelectorAll('[data-r]').forEach(b => on(b, () => { const i = +b.dataset.r, v = +b.dataset.v; now[i] = v; if (now[0] >= now[1]) now[1 - i] = RESTS[RESTS.indexOf(v) + (i ? -1 : 1)]; play('tick', .5); show(); })); // the longer one always stays longer
  if (await wait) { pick.rest = now; go.guess(); }
}
function usePlan(p) { Object.assign(pick, { plan: p.id, title: p.title, inPlace: false, lifts: structuredClone(p.lifts) }); }
const UPPER = ['chest', 'lats', 'upper_back', 'shoulders', 'traps', 'biceps', 'triceps', 'forearms', 'neck'], LOWER = ['quadriceps', 'hamstrings', 'glutes', 'calves', 'abductors', 'adductors', 'lower_back'], MUSCLE = { lats: 'Back, lats', upper_back: 'Back, upper', lower_back: 'Lower back', abdominals: 'Abs', full_body: 'Full body', other: 'Other', quadriceps: 'Quads', abductors: 'Outer hips', adductors: 'Inner thighs' };
function pickExercises(changed) {
  sheet.className = 'picker'; let tab = 'Upper', word = '';
  sheet.innerHTML = `<div class="head"><p class="big" style="margin:0">Exercises</p><input type="search" id="q" placeholder="Search" aria-label="Search exercises" autocomplete="off"><div class="seg">${['Upper', 'Lower', 'Abs and other'].map(t => `<button data-t="${t}">${t}</button>`).join('')}</div></div><div class="all" id="all"></div><div class="foot"><p class="warn small" id="full" hidden>12 is the most one workout can hold.</p><button class="go" id="ok"></button></div>`;
  const groups = { Upper: UPPER, Lower: LOWER }, label = () => { $('#ok').textContent = `Done, ${pick.lifts.length} ${pick.lifts.length === 1 ? 'exercise' : 'exercises'}`; };
  const show = () => {
    const inTab = m => word || (groups[tab] ? groups[tab].includes(m) : !UPPER.includes(m) && !LOWER.includes(m)), hit = LIB.filter(e => inTab(e[2]) && e[1].toLowerCase().includes(word)), order = [...new Set([...UPPER, ...LOWER, ...hit.map(e => e[2])])];
    $('#all').innerHTML = order.map(m => [m, hit.filter(e => e[2] === m)]).filter(([, l]) => l.length).map(([m, l]) => `<h3>${esc(MUSCLE[m] || cap(m))}</h3>${l.map(e => `<label><input type="checkbox" value="${esc(e[0])}" ${pick.lifts.some(x => x.id === e[0]) ? 'checked' : ''}><span>${esc(e[1])}</span></label>`).join('')}`).join('') || '<p>No exercise with that name in Hevy.</p>';
    sheet.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', !word && b.dataset.t === tab));
  };
  sheet.querySelectorAll('[data-t]').forEach(b => on(b, () => { tab = b.dataset.t; word = $('#q').value = ''; show(); $('#all').scrollTop = 0; }));
  $('#q').addEventListener('input', e => { word = e.target.value.trim().toLowerCase(); show(); });
  $('#all').addEventListener('change', e => {
    const id = e.target.value, i = pick.lifts.findIndex(x => x.id === id), e0 = LIB.find(x => x[0] === id); $('#full').hidden = true;
    if (i >= 0) pick.lifts.splice(i, 1); else if (pick.lifts.length >= 12) { e.target.checked = false; $('#full').hidden = false; } else pick.lifts.push({ id, name: e0[1], kg: V.logged.find(x => x.id === id)?.kg ?? e0[4] ?? (e0[3] ? null : 0) });
    play('tick', .5); label();
  });
  on('#ok', () => sheet.close()); sheet.addEventListener('close', () => { sheet.className = ''; if (!pick.title) pick.title = 'My workout'; changed(); }, { once: true });
  label(); show(); sheet.showModal(); $('#ok').focus({ preventScroll: true });
}

// ---------- words for a result: [headline, second line, rule] ----------
const maybe = r => r.level === 'hint' && A(r.gap) !== '0'; // leaning one way, but not proof
function verdict(r) {
  const { kind: k, winner: w } = r, W = words(r), S = W.sides, g = A(r.gap), i = w ?? +(r.gap > 0), name = { rest: S[i], time: ['morning', 'evening'][i], load: ['light', 'heavy'][i] }[k];
  const got = k === 'load' ? `You came back ${g} ${g === '1' ? 'rep' : 'reps'} stronger after ${S[i]}` : `It got ${g} more ${g === '1' ? 'rep' : 'reps'} per exercise`, rule = { rest: `Rest ${S[i]}`, time: `Train ${S[i]}`, load: `${cap(S[i])} for faster recovery` }[k];
  if (w != null) return [`${cap(name)} won.`, got + '.', rule];
  if (maybe(r)) return [`Maybe ${name}.`, `${got}, but that could still be luck.`, `Maybe ${rule[0].toLowerCase() + rule.slice(1)}`];
  return ['Too close to call.', g === '0' ? 'Both got the same reps.' : `${cap(k === 'rest' ? S[i] : name)} got ${g} more, but that could easily be luck.`, { rest: `Rest ${W.big[0]} or ${S[1]}, your call`, time: 'Train whenever suits you', load: 'Heavy or light, your call' }[k]];
}
const engraving = r => r.winner == null ? [{ rest: 'REST', time: 'TIME OF DAY', load: 'HEAVY OR LIGHT' }[r.kind], '?'] : [{ rest: words(r).faces.map(x => 'REST ' + x), time: ['BEFORE NOON', 'AFTER 5 PM'], load: ['LIGHT SETS', 'HEAVY SETS'] }[r.kind][r.winner], words(r).big[r.winner]];
function details(r) {
  const k = r.kind, W = words(r), S = W.sides, w = r.winner, more = x => `${A(x)} more ${A(x) === '1' ? 'rep' : 'reps'}`, P = { rest: S.map(x => 'with ' + x), time: S, load: ['after light sets', 'after heavy sets'] }[k], extra = Math.round(r.rows.length * r.sets * ((r.rest?.[1] - r.rest?.[0]) / 60 || 1));
  const again = maybe(r) ? (r.auto ? `${r.n} workouts couldn’t settle it. If there is a difference, it’s probably under ${num(Math.ceil(Math.max(-r.lo, r.hi)), 0)} reps.` : 'Run it again and let it stop when it’s sure.') : '', act = again || { rest: w == null ? 'Rest however long you like for now.' : `Rest ${S[w]} on these exercises.${w ? ` It adds about ${extra} minutes to the workout.` : ` You save about ${extra} minutes a workout.`}`, time: w == null ? 'Train whenever suits you for now.' : `Train ${S[w]} when you can.`, load: w == null ? 'Do the one you enjoy for now.' : `You recover faster from ${S[w]}. Use them when you train again soon.` }[k];
  const spot = x => A(x) === '0' ? 'no difference' : `${more(x)} ${P[+(x > 0)]}`, guess = r.bet == null ? 'no difference' : S[r.bet], you = w == null ? `You guessed ${guess}. Still open.` : r.bet === w ? `You guessed ${guess}. You were right.` : `You guessed ${guess}. Your body disagrees.`;
  const p = V.hints?.time?.pct, late = +(p > 0), log = k === 'time' && !real && Math.abs(p) >= .5 && w != null ? `${sample ? 'His' : 'Your'} log said ${['morning', 'evening'][late]}. The fair test ${w === late ? 'agrees' : 'says the opposite'}.` : '';
  const [near, far] = [r.lo, r.hi].map(x => Math.abs(x ?? 0)).sort((a, b) => a - b), sure = (r.auto ? (w == null ? `Not sure, even after ${r.n} workouts. It could be anywhere from ${spot(r.lo)} to ${spot(r.hi)}.` : `Pretty sure. The real difference is probably between ${A(near)} and ${A(far)} reps per exercise. We checked after every workout and stopped when it was clear. If there were no real difference, luck would get this far at most 1 time in ${Math.min(1000, r.odds).toLocaleString('en')}, all that checking included.`)
    : r.short ? `We can’t say. ${r.n === 2 ? 'With one workout each way, a good or bad day can decide it.' : `With ${r.n} workouts, luck could do this too often to rule it out.`} ${k === 'time' ? 'It takes at least 12.' : 'Do more workouts for a real answer.'}`
    : `${w == null ? `Not sure. It could be anywhere from ${spot(r.lo)} to ${spot(r.hi)}.` : `Pretty sure. The real difference is probably between ${A(near)} and ${A(far)} reps per exercise.`} We swapped the blues and reds inside each pair of workouts, ${r.exact ? `all ${r.all.toLocaleString('en')} ways` : `${r.all.toLocaleString('en')} times`}. Luck alone gave a gap this big ${r.hit ? `${r.hit.toLocaleString('en')} ${r.hit === 1 ? 'time' : 'times'}` : 'zero times'}.`)
    + (r.steady != null && r.n > 2 ? ` If we take out that you may have got stronger along the way, the gap is ${A(r.steady)}${r.steady * r.gap < 0 ? ' the other way' : ''}.` : '');
  const f = r.follow, gapSide = g => A(g) === '0' ? 'No gap' : `${more(g)} ${P[+(g > 0)]}`, timers = k !== 'rest' ? '' : `<h2>Were the timers followed?</h2>${f ? `<table class="two"><tbody><tr><td>Every workout, the main result</td><td><b>${gapSide(r.gap)}</b></td></tr><tr><td>Only the ${f.pairs} of ${r.pairs} pairs where they were</td><td><b>${f.gap == null ? 'None' : gapSide(f.gap)}</b></td></tr></tbody></table><p class="small">We always show both, so nobody can pick the nicer number. The reps come from Hevy. The timers are what ${sample && !real ? 'he' : 'you'} told us.</p>` : '<p>You didn’t say, and Hevy doesn’t record real rest. So this shows what the timers did, followed or not.</p>'}`;
  const cant = `You always knew which one you were doing, and what came next, and believing in it can add a rep. ${{ rest: 'It counts reps, not muscle growth over months.', time: 'It only covers these weeks. New sleep or work hours could change it.', load: 'It shows how fresh you were next time, not muscle or strength over months.' }[k]}`;
  $('#after').outerHTML = `<div class="after" id="after"><p class="big" style="margin-top:0">${act}</p><p class="lead"><b>${you}</b>${log ? ` ${log}` : ''}</p>
    <h2>Exercise by exercise</h2><p class="small">${k === 'load' ? 'Average reps on the first set next time.' : `Average reps from all ${r.sets} sets.`}</p><table><thead><tr><th></th><th>${W.tag[0]}</th><th>${W.tag[1]}</th></tr></thead><tbody>${r.rows.map(x => { const d = x.avg[1] - x.avg[0]; return `<tr><td>${esc(short(x.name))}</td>${[0, 1].map(s => `<td>${x.avg[s] == null ? 'none' : `<b class="${d && +(d > 0) === s ? 'c' + s : ''}">${num(x.avg[s])}</b>`}</td>`).join('')}</tr>`; }).join('')}</tbody></table>
    <h2>How sure is this?</h2><p>${sure}</p>
    ${timers}
    <h2>What do studies say?</h2>${study(k)}
    <h2>What it can’t tell you</h2><p>${cant}${r.voids ? ` ${r.voids} ${r.voids === 1 ? 'result was' : 'results were'} left out because the weight, sets or time didn’t match.` : ''}</p>
    ${sample ? `<p><b>${real ? 'These reps were made up. Only the workout is yours, so this isn’t your answer.' : 'This was a made-up lifter.'}</b> Your own test uses the same maths.</p>` : ''}
    <details><summary>Prove the guess wasn’t changed</summary><p class="small">This is the guess and the order of flips, fixed before the first workout. Its code must start with <b>${r.print.toUpperCase()}</b>.</p><pre>${esc(r.secret)}</pre><p class="small" id="chk"></p></details>
    <div class="dock"><button class="alt" id="pic">Make a picture of this</button><button class="go" id="keep">${real ? real.test ? 'Back to my real test' : 'Now do it for real' : `Put it in ${sample ? 'the' : 'my'} rulebook`}</button></div></div>`;
  on('#pic', b => work(b, 'Drawing', () => picture(r))); on('#keep', () => { play('clank', .8); real ? leave() : go.rules(); });
  $('details').addEventListener('toggle', async () => { const h = await fingerprint(r.secret); $('#chk').textContent = `Worked out just now: ${h.slice(0, 8).toUpperCase()}. ${h.startsWith(r.print) ? 'It matches.' : 'It does not match.'}`; }, { once: true });
}

// ---------- a picture of the result: made on the phone, and it only goes where the person sends it ----------
async function picture(r) {
  await Promise.all(['900 100px "Gym Display"', '700 40px "Gym Text"'].map(f => document.fonts.load(f)));
  const c = Object.assign(document.createElement('canvas'), { width: 1080, height: 1350 }), g = c.getContext('2d'), w = r.winner, W = words(r), [head, line] = verdict(r), ink = w == null ? '#14171A' : '#fff';
  g.fillStyle = w == null ? '#C6CCD1' : ['#124A94', '#A9112A'][w]; g.fillRect(0, 0, 1080, 1350);
  const text = (t, x, y, font, align = 'left') => { g.font = font; g.textAlign = align; g.fillStyle = ink; g.fillText(t, x, y); }, D = n => `900 ${n}px "Gym Display"`, B = (n, k = 700) => `${k} ${n}px "Gym Text"`;
  text('Gym Lab', 64, 104, B(44, 800)); if (sample) { text(real ? 'Made-up reps' : 'Made-up data', 1002, 100, B(34), 'right'); g.lineWidth = 4; g.strokeStyle = ink; g.strokeRect(1016 - g.measureText(real ? 'Made-up reps' : 'Made-up data').width - 30, 56, g.measureText(real ? 'Made-up reps' : 'Made-up data').width + 32, 62); }
  let size = 260; do g.font = D(size -= 4); while (g.measureText(head).width > 952); text(head, 60, 180 + size * .78, D(size));
  const y = 180 + size * .78, side = 560, img = new Image(); if (G) { img.src = G.engrave(w == null ? 'NOT PROVEN' : 'TRUE FOR ' + (sample ? 'HIM' : 'ME'), ...engraving(r)); await img.decode(); g.drawImage(img, 540 - side / 2, y + 44, side, side); }
  else { g.beginPath(); g.arc(540, y + 320, 260, 0, 7); g.fillStyle = 'rgba(0,0,0,.22)'; g.fill(); text(w == null ? '?' : W.big[w], 540, y + 400, D(250), 'center'); }
  const won = r.rows.filter(x => x.avg.every(v => v != null) && (x.avg[1] > x.avg[0]) === (r.gap > 0) && x.avg[1] !== x.avg[0]).length, guess = r.bet == null ? 'no difference' : W.sides[r.bet];
  const rows = [w == null ? line : `${A(r.gap)} more ${A(r.gap) === '1' ? 'rep' : 'reps'} ${r.kind === 'load' ? 'next time' : 'per exercise'}, ahead in ${won} of ${r.rows.length}.`, `${r.n} workouts. A coin flip picked each side.`, `${sample ? 'His' : 'My'} guess was ${guess}.${w == null ? '' : r.bet === w ? ' Right.' : ' Wrong.'}`];
  g.font = B(44); const lines = rows.flatMap(t => t.split(' ').reduce((a, x) => { const one = a.at(-1) ? a.at(-1) + ' ' + x : x; g.measureText(one).width > 952 ? a.push(x) : a[a.length - 1] = one; return a; }, ['']));
  lines.forEach((t, i) => text(t, 64, 1222 - (lines.length - 1 - i) * 58, B(44)));
  text('One person’s result, not advice for everyone. Not made by Hevy.', 64, 1300, B(28, 600));
  const blob = await new Promise(ok => c.toBlob(ok, 'image/png')), file = new File([blob], 'gym-lab-result.png', { type: 'image/png' }), url = URL.createObjectURL(blob), can = navigator.canShare?.({ files: [file] });
  const wait = ask(`<img class="pic" alt="${esc(head)} ${esc(rows.join(' '))}" src="${url}"><p class="small">Only you can see this until you send it.</p>${can ? '<button class="go" id="send">Share or save</button>' : `<a class="go" id="send" href="${url}" download="gym-lab-result.png">Save the picture</a>`}<button class="alt" value="">Close</button>`);
  if (can) on('#send', () => navigator.share({ files: [file] }).catch(() => {})); await wait; setTimeout(() => URL.revokeObjectURL(url), 1e4);
}

// ---------- small windows ----------
// Answers only after the window has really closed. Otherwise a second window ("Are you sure?") gets cancelled by the first one closing.
function ask(html) { let v = ''; sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.querySelectorAll('button[value]').forEach(b => b.addEventListener('click', () => { v = b.value; sheet.close(); })); return new Promise(r => sheet.addEventListener('close', () => r(v), { once: true })); }
async function applyRule(i) {
  const time = s => s == null ? 'no timer' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; let p; try { p = await call('apply', { i }); } catch (e) { return ask(`<p>${trouble(e)}</p><button class="alt" value="">Close</button>`); }
  if (await ask(`<p class="big" style="margin:0">Change ${esc(p.title)}?</p><p class="small">Only the rest timers change.</p><ul class="rows">${p.change.map(c => `<li><span>${esc(short(c.name))}</span><b>${time(c.from)} to ${time(c.to)}</b></li>`).join('')}</ul><button class="go" value="yes">Change it in Hevy</button><button class="alt" value="">Leave it</button>`)) try { await call('apply', { i, yes: true }); play('lock'); go.rules(); } catch (e) { ask(`<p>${trouble(e)}</p><button class="alt" value="">Close</button>`); }
}
async function menu() {
  const live = V?.test, c = await ask(`<p class="big" style="margin:0">Menu</p><ul class="rows"><li><button value="sound">Turn sound ${soundOn() ? 'off' : 'on'}</button></li>${V && !real ? '<li><button value="rules">Rulebook</button></li>' : ''}<li><button value="science">The science</button></li>${live && !real ? '<li><button value="quit">Quit this test</button></li>' : ''}${sample ? `<li><button value="leave">${real ? 'Stop the made-up run' : 'Leave the sample'}</button></li>` : V ? '<li><button value="wipe">Disconnect and delete my data</button></li>' : ''}<li><a href="privacy.html" style="font-weight:700">Privacy</a></li></ul><button class="alt" value="">Close</button>`);
  if (c === 'sound') setSound(!soundOn()); if (c === 'rules') go.rules(); if (c === 'science') science(); if (c === 'leave') { if (real) leave(); else { sample = V = LIB = null; boot(); } }
  if (c === 'quit' && await ask('<p class="big" style="margin:0">Quit this test?</p><p>The results so far are deleted without an answer. Showing them half way would let people stop when they like the score.</p><button class="go" value="yes">Quit</button><button class="alt" value="">Keep going</button>')) { try { await call('quit'); go.rules(); } catch (e) { ask(`<p>${trouble(e)}</p><button class="alt" value="">Close</button>`); } }
  if (c === 'wipe' && await ask('<p class="big" style="margin:0">Delete everything?</p><p>Your Hevy login, your test and your rulebook are deleted from Gym Lab right away. Your workouts in Hevy stay. You can delete the Gym Lab routine in Hevy yourself.</p><button class="go" value="yes">Disconnect and delete</button><button class="alt" value="">Keep it</button>')) { try { await fetch('/api/wipe', { method: 'POST', headers: { 'x-gym-lab': '1' } }); V = null; go.intro(); } catch { ask(`<p>${TROUBLE.offline}</p><button class="alt" value="">Close</button>`); } }
}

// ---------- gestures ----------
function dragSpin() { const s = $('.stage'); let x = null; s.addEventListener('pointerdown', e => { unlock(); x = e.clientX; }); s.addEventListener('pointermove', e => { if (x != null) { G?.push((e.clientX - x) * .09); x = e.clientX; } }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) s.addEventListener(n, () => { x = null; }); }

// ---------- start ----------
const connect = () => call('connect', { tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
async function startSample() {
  const { PretendHevy } = await import('./sample.js'), H = new PretendHevy(); sample = { H, lab: new Lab({}, (...a) => H.request(...a), () => {}, () => H.clock) }; Object.assign(pick, { kind: 'rest', bet: null, plan: null, title: '', lifts: [], n: 4, auto: true, sets: 3, rest: [120, 180], inPlace: false }); LIB = null;
  await connect(); go.count();
}
// A practice run: your own routine and weights, made-up reps, nothing written to Hevy.
async function practice(a) {
  const { PretendHevy } = await import('./sample.js'), p = { id: a.plan || 'mine', title: a.title, lifts: a.lifts }, H = new PretendHevy({ empty: true, seed: 5 }); H.copy(p);
  const lab = new Lab({ user: V.user, count: V.count, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, study: { hints: V.hints, swing: V.swing, logged: [], plans: [p] } }, (...x) => H.request(...x), () => {}, () => H.clock);
  await lab.seal({ ...a, plan: p.id, inPlace: false }); real = V; sample = { H, lab }; V = lab.view();
}
function leave() { V = real; sample = real = null; V.test ? go.flip() : go.setup(); }
async function sampleSession(quick) { // skipping ahead answers the timer question too: he ignores about 1 timer in 25
  const t = sample.lab.s.test; if (!t.cur) await call('toss'); const lazy = quick && t.kind === 'rest' ? Object.keys(t.cur.sides).filter(() => Math.random() < .04) : [];
  sample.H.train(t.routine, t.cur.sides.all ?? 1, lazy); const r = await call('sync'); if (quick && t.ask) await call('follow', { no: lazy.filter(id => t.ask.includes(id)) }); return r;
}
async function boot() {
  let me = null; try { const r = await fetch('/api/me', { headers: { 'x-gym-lab': '1' } }); if (r.ok && r.headers.get('x-gym-lab') === '1') { me = await r.json(); server = me.open; if (!me.view) me = null; } } catch { /* no server: sample only */ }
  if (!me) { go.intro(); if (new URLSearchParams(location.search).get('error')) { const p = document.createElement('p'); p.className = 'warn small'; p.textContent = 'Hevy didn’t connect. Nothing was shared. Try again when you’re ready.'; $('.dock').prepend(p); history.replaceState(null, '', '/'); } return; }
  V = me.view;
  if (!V.user) { draw('load', 'split', '<h1 style="margin:auto 0">Reading your log.</h1><div class="dock"></div>'); const b = $('.dock'); try { await connect(); go.count(); } catch (e) { b.innerHTML = `<p class="warn">${trouble(e)}</p><button class="go" id="again">Try again</button>`; on('#again', boot); } return; }
  if (V.test) { if (V.test.cur) { try { const { news } = await call('sync'); if (news && news !== 'none') return go.progress(news); } catch { /* shown when they press the button */ } } return V.test.done ? go.progress() : go.flip(); }
  V.rules.length ? go.rules() : go.count();
}
$('#menu').addEventListener('click', () => { unlock(); menu(); }); $('#logo').addEventListener('click', () => { if (V?.test) go.flip(); else if (V?.rules?.length) go.rules(); else if (V) go.count(); else go.intro(); });
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
boot().then(() => import('./scene.js')).then(m => m.makeScene($('#gl'))).then(g => { G = g; if (location.search.includes('debug')) window.G = g; if (at === 'intro') go.intro(); else if (at && $('.stage')) go[at]?.(); }).catch(e => console.warn('No 3D here, using flat pictures.', e));
