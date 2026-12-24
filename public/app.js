import { KINDS, LENGTHS, LONGEST, AUTO_MIN, RESTS, SETS, MYTHS, SAME, myth, ruling, tooHeavy, catches, usual, words, act, fingerprint, Lab } from './core.js';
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
const sideBg = s => s == null ? 'steel' : s ? 'red' : 'blue', TF = x => x ? 'TRUE' : 'FALSE', many = (n, w) => `${n} ${n === 1 ? w : w + 's'}`;
const buzz = x => { try { navigator.vibrate?.(x); } catch { /* not allowed */ } };

let V = null, G = null, sample = null, real = null, server = false, at = '', turn = 0, goBack = null;
const pick = { myth: null, vote: null, rest: null, plan: null, title: '', lifts: [], n: 12, auto: true, sets: 3, inPlace: false };
let LIB = null; // every exercise in this person's Hevy
const he = () => sample && !real, Who = () => he() ? 'He' : 'You', who = () => he() ? 'he' : 'you', whom = () => he() ? 'him' : 'you', his = () => he() ? 'his' : 'your', His = () => he() ? 'His' : 'Your';
// The vote has to survive the trip to Hevy's login page and back.
const keep = { set() { try { sessionStorage.setItem('vote', JSON.stringify({ myth: pick.myth, vote: pick.vote, rest: pick.rest })); } catch { /* no storage */ } }, take() { try { const v = JSON.parse(sessionStorage.getItem('vote')); sessionStorage.removeItem('vote'); return v; } catch { return null; } } };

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
const warn = (before, text) => { before.parentNode.querySelector('.warn')?.remove(); const p = document.createElement('p'); p.className = 'warn small'; p.setAttribute('role', 'alert'); p.textContent = text; before.before(p); };
// Runs a button's work once at a time, and shows any problem next to the button.
async function work(btn, text, fn) {
  if (btn.disabled) return; const old = btn.innerHTML; btn.disabled = true; if (text) btn.textContent = text; btn.parentNode.querySelector('.warn')?.remove();
  try { return await fn(); } catch (e) { if (btn.isConnected) warn(btn, trouble(e)); } finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = old; } }
}

// ---------- what studies found, and how much of each one we checked ----------
const CHECKED = { verified_full_text: 'We checked the full paper.', verified_part: 'We checked part of the paper.', summary_only: 'We only read the summary.' };
const STUDIES = {
  rest: { say: 'Lifters got more total reps with 3 minutes of rest than with 2, on both heavy and light bench press. Another study found the same on five exercises, pec fly included, comparing 3 minutes with 1. With very heavy sets of 3, though, 2 and 3 minutes came out about even.', from: [['Bench press with 1, 2 or 3 minutes, 16 lifters (2006)', 'https://sponet.de/sponet/Record/4012545', 'summary_only'], ['Five upper body exercises, 1 or 3 minutes, 12 lifters (2009)', 'https://www.jssm.org/jssm-08-388.xml-Fulltext', 'verified_full_text'], ['Very heavy bench press, 1 to 5 minutes (2015)', 'https://pubmed.ncbi.nlm.nih.gov/24045632/', 'summary_only']] },
  time: { say: 'Most people are stronger in the evening. But if you train in the morning for weeks, your morning strength can catch up. Muscle and strength grow about the same either way.', from: [['Review of 11 studies on morning and evening lifting (2019)', 'https://sponet.de/sponet/Record/4053475?lng=en', 'summary_only']] },
  how: { say: 'Studies give the average of a group, and you might not be average. So Gym Lab runs a small trial on one person: one of each in every two workouts, in random order, and you don’t see the score until the end. If the test stops itself, it uses maths made for checking after every workout. Doctors call this an N-of-1 trial, and the Oxford evidence scale puts it at the top for decisions about one person. A medical one also hides which side you’re on. Here you always know, so this is weaker than that.', from: [['How N-of-1 trials rank as evidence (2020)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7151123', 'verified_full_text'], ['Rules for reporting N-of-1 trials, BMJ (2015)', 'https://www.bmj.com/content/350/bmj.h1793', 'verified_part'], ['Checking a one-person trial at any time (2023)', 'https://arxiv.org/abs/2309.07353', 'summary_only']] }
};
const study = k => `<p>${STUDIES[k].say}</p><ul class="from">${STUDIES[k].from.map(([t, u, c]) => `<li><a href="${u}" target="_blank" rel="noopener">${t}</a>. ${CHECKED[c]}</li>`).join('')}</ul>`;
const science = k => ask(`<p class="big" style="margin:0">What studies found</p>${k ? study(k) : Object.keys(KINDS).map(x => `<h2>${KINDS[x].name}</h2>${study(x)}`).join('')}<h2>How the test works</h2>${study('how')}<button class="go" value="">Close</button>`);


// ---------- screens ----------
// back: where the Back button goes. Screens after the lock have none.
function draw(name, back, html, cls = '', prev = null) {
  at = name; turn++; bg(back); app.innerHTML = `<section class="${name} ${cls}">${html}</section>`; $('#tag').hidden = !sample; $('#tag').textContent = real ? 'Made-up reps' : 'Made-up data'; scrollTo(0, 0);
  goBack = prev; $('#back').hidden = !prev; $('#logo').hidden = !!prev; try { if (prev && history.state?.g !== name) history.pushState({ g: name }, ''); } catch { /* the Back button on the page still works */ }
  const stage = $('.stage'); if (G) { G.at(stage); if (!stage) G.hide(); } else if (stage) stage.innerHTML = '<div class="flat"></div>';
  $('h1')?.setAttribute('tabindex', '-1'); if (turn > 1) $('h1')?.focus({ preventScroll: true }); return turn;
}
const on = (s, f) => { const e = typeof s === 'string' ? $(s) : s; e?.addEventListener('click', () => { unlock(); f(e); }); };
const face = t => { const W = words(t); G?.setWords(W.faces, W.big); };
const done = t => Math.max(...t.rows.map(r => r.sides.length));
const m = () => myth(pick), choose = (id, rest) => Object.assign(pick, { myth: id, rest: rest || MYTHS[id].rest || null, vote: null, n: 12, auto: MYTHS[id]?.kind !== 'time' });
const list = seen => `<ul class="saw">${seen.map(x => `<li class="${x.ok ? '' : 'no'}"><span>${esc(short(x.name))}</span><b>${x.reps.join(', ') || 'nothing'}</b>${x.ok ? '' : `<small>Didn’t count. ${!x.reps.length ? 'It wasn’t in the workout.' : x.kg != null ? `You used ${shown(x.kg)} ${V.user.unit}, not the locked weight.` : `Only ${x.reps.length} of ${V.test?.sets || pick.sets} sets.`}</small>`}</li>`).join('')}</ul>`;

const go = {
  home() {
    const R = V?.rules || [], live = V?.test && !real, last = id => R.find(r => r.myth === id), own = R.filter(r => r.myth === 'own'), set = R.filter(r => ruling(r) != null), pts = f => set.filter(r => f(r) === ruling(r)).length;
    const card = (id, r, i) => { const v = r && ruling(r); return `<button data-m="${id}" ${r ? `data-i="${i}"` : ''}><b class="big">${esc(r ? myth(r).say : MYTHS[id].say)}</b>${r ? `<i class="stamp">${v == null ? 'Not settled' : TF(v)}</i>` : ''}</button>`; };
    draw('home', 'split', `<div class="text"><h1>Gym myths on trial.</h1><p class="lead">${set.length ? `<b>You ${pts(r => r.vote)}, science ${pts(r => myth(r).science)}.</b> ${His()} body decides.` : 'Pick one. You vote, science votes, then your own workouts decide.'}</p></div>${R.length ? '' : '<div class="stage"></div>'}
      <div class="dock"><div class="myths">${Object.keys(MYTHS).map(id => { const r = last(id); return card(id, r, R.indexOf(r)); }).join('')}${own.map(r => card('own', r, R.indexOf(r))).join('')}</div>
      ${live ? '<button class="go" id="live">Back to my trial</button>' : `<div class="links"><button class="link" id="own">Test other rest times</button></div>`}
      ${loose() ? '<button class="alt" id="in">Connect Hevy</button>' : V && !sample ? `<p class="small on">${linked()}</p>` : ''}<p class="small">Independent project, not made or endorsed by Hevy. <a href="privacy.html">Privacy</a></p></div>`, 'wide');
    face({ kind: 'rest' }); if (!R.length) { G?.solo(); dragSpin(); }
    app.querySelectorAll('[data-m]').forEach(b => on(b, () => { play('tick'); if (b.dataset.i) return go.result(+b.dataset.i, true); if (live) return go.flip(); choose(b.dataset.m); go.vote(); }));
    on('#live', () => go.flip()); on('#own', pickTimes); on('#in', join);
  },
  vote() {
    const M = m(), W = words(M), half = s => { const yes = s === M.side; return `<button data-v="${+yes}"><i aria-hidden="true">${TF(yes)}</i><span>${yes ? M.yes : M.no}</span></button>`; };
    draw('vote', 'split', `<h1>“${M.say.replace('.', '')}”</h1><p class="lead">True or false, for ${sample ? 'this lifter' : 'you'}?</p><div class="halves">${half(0)}${half(1)}</div>`, '', () => go.home());
    app.querySelectorAll('[data-v]').forEach(b => on(b, () => { pick.vote = b.dataset.v === '1'; play('tick'); go.jury(); }));
  },
  jury() {
    const M = m(), k = M.kind, sci = M.science, agree = sci === pick.vote, line = k === 'time' ? 'Most people are a bit stronger in the evening.' : sci == null ? 'We didn’t find a study that compares these two.' : pick.myth === 'own' ? 'Lifters usually get more reps with longer rest.' : `Lifters got more reps with 3 minutes than with ${pick.myth === 'one' ? 1 : 2}.`;
    draw('jury', 'split', `<div class="text"><h1>${sci == null ? 'Science isn’t sure.' : `Science says ${TF(sci).toLowerCase()}.`}</h1><p class="lead">${line}${sci == null ? '' : ` But that’s the average lifter, not ${whom()}.`}</p><p class="lead"><b>You said ${TF(pick.vote).toLowerCase()}.</b> ${sci == null ? `So only ${his()} body can tell.` : agree ? 'Now see if ' + his() + ' body agrees.' : 'So one of you is wrong.'}</p><button class="link" id="studies">See the studies</button></div><div class="stage"></div>
      <div class="dock">${V ? `<button class="go" id="next">Ask ${his()} body</button>` : access()}</div>`, 'wide', () => go.vote());
    face(M); G?.solo(); dragSpin(); on('#studies', () => science(k)); on('#next', () => go.log()); entry();
  },
  connect() { draw('jury', 'split', `<div class="text"><h1>Connect your Hevy.</h1><p class="lead">Then we can read your reps and set your rest timers.</p></div><div class="stage"></div><div class="dock">${access()}</div>`, 'wide', () => go.home()); G?.solo(); dragSpin(); entry(); },
  // One honest thing from the old workouts, and why it isn't proof.
  async log() {
    const f = finding(), ready = pick.vote != null, me = draw('log', 'split', `<div class="text"><h1 class="mega"><b id="n">0</b>${V.count === 1 ? 'workout' : 'workouts'}</h1></div><div class="find" id="f" style="visibility:hidden"><p class="big">${f.say}</p><p class="lead">${f.but}</p></div><div class="dock" id="d" style="visibility:hidden"><button class="go" id="next">${ready ? 'Put it on trial' : 'Pick a myth'}</button></div>`, '', ready ? () => go.jury() : () => go.home());
    const n = $('#n'), T = 700; if (!still() && V.count) { const t0 = performance.now(); await new Promise(r => (function tick(t) { const k = Math.min(1, (t - t0) / T); if (me !== turn) return r(); const v = Math.round(V.count * (1 - (1 - k) ** 3)).toLocaleString('en'); if (n.textContent !== v) { n.textContent = v; play('tick', .5); } k < 1 ? requestAnimationFrame(tick) : r(); })(t0)); }
    if (me !== turn) return; n.textContent = V.count.toLocaleString('en'); play('thud', .8); buzz(40); await sleep(300); if (me !== turn) return;
    $('#f').style.visibility = $('#d').style.visibility = ''; $('#f').classList.add('slam'); on('#next', () => ready ? go.setup() : go.home());
  },
  async setup() {
    const M = m(), k = M.kind, W = words(M), unit = V.user.unit, step = unit === 'lb' ? 5 : 2.5, back = () => go.log(); let plans = V.plans || [];
    if (!plans.length) { // an empty account starts from ready-made workouts, with exercises from this person's own Hevy list
      if (!LIB) { draw('load', 'steel', '<h1 style="margin:auto 0">Getting a workout ready.</h1><div class="dock"></div>', '', back); const me = turn; try { LIB = (await call('library')).list; } catch (e) { if (me !== turn) return; $('.dock').innerHTML = `<p class="warn">${trouble(e)}</p><button class="go" id="again">Try again</button>`; return on('#again', () => go.setup()); } if (me !== turn) return; }
      plans = READY.map(([title, names]) => ({ id: 'ready ' + title, title, lifts: names.map(n => LIB.find(e => e[1] === n)).filter(Boolean).map(fromLib) })).filter(p => p.lifts.length >= AUTO_MIN);
    }
    if (!pick.lifts.length && plans[0]) usePlan(plans[0]);
    draw('setup', 'steel', `<h1>${His()} workout.</h1><p class="lead" id="tip"></p>
      <div class="chips" role="group" aria-label="Start from a workout">${plans.slice(0, 6).map(p => `<button data-p="${esc(p.id)}">${esc(p.title)}</button>`).join('')}</div>
      <ul class="lifts" id="lifts"></ul><button class="alt" id="add">Add or remove exercises</button>
      <details id="more"><summary>More options</summary><h2 id="ns">Sets of each exercise</h2><div class="seg" role="group" aria-labelledby="ns">${SETS.map(n => `<button data-s="${n}">${n}</button>`).join('')}</div>
      <h2 id="len">How many workouts?</h2>${k === 'time' ? '' : '<button class="alt" id="auto">Stop when it’s sure</button>'}<div class="seg" role="group" aria-labelledby="len">${LENGTHS.filter(n => k !== 'time' || n >= 12).map(n => `<button data-n="${n}">${n}</button>`).join('')}</div></details>
      <p id="power"></p><p class="small" id="note"></p>${sample ? '' : '<button class="link" id="dry">Preview it with made-up reps</button>'}
      <div class="dock"><button class="go" id="lock"></button></div>`, '', back);
    const missing = () => pick.lifts.findIndex(l => l.kg == null), short3 = () => AUTO_MIN - pick.lifts.length, heavy = l => l.kg && tooHeavy(l, V.logged.find(x => x.id === l.id)?.kg);
    const facts = () => {
      const L = pick.lifts.length, enough = short3() <= 0, auto = pick.auto && k !== 'time', c = enough && catches(k === 'time' ? 1 : L, pick.n), sw = V.swing?.[k === 'time' ? 'day' : 'lift'] ?? (k === 'time' ? 1.8 : 2.4), gap = c && Math.max(1, Math.round(c * sw * pick.sets / 3));
      $('#auto')?.setAttribute('aria-pressed', auto); app.querySelectorAll('[data-n]').forEach(b => b.setAttribute('aria-pressed', !auto && +b.dataset.n === pick.n)); app.querySelectorAll('[data-s]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.s === pick.sets)); app.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === pick.plan));
      $('#power').innerHTML = !enough ? `Pick at least ${AUTO_MIN} exercises. With fewer, luck decides.` : auto ? `<b>It stops when it’s sure.</b> 4 workouts at the earliest, ${LONGEST} at most, usually ${usual(L)}. Under ${SAME} reps apart counts as the same.` : `<b>${pick.n} workouts.</b> Enough to catch a difference of about ${many(gap, 'rep')} per exercise. ${M.any ? 'Any difference that isn’t luck counts.' : `Under ${SAME} reps apart counts as the same.`}`;
      const own = esc(pick.title || 'My workout'); $('#note').innerHTML = pick.inPlace ? `Gym Lab will use <b>${own}</b> itself during the test and put it back at the end.` : `This adds one routine, <b>${own} (Gym Lab)</b>, to ${sample ? 'his' : 'your'} Hevy. Nothing else changes.`;
      $('#tip').textContent = missing() >= 0 ? 'Type a weight you can lift about 10 times.' : `${Who()}’ll do this same workout each time.`;
      $('#lock').textContent = !enough ? `Add ${many(short3(), 'more exercise')}` : missing() >= 0 ? 'Add the weights' : 'Lock it in';
      pick.lifts.forEach((l, i) => { const e = $(`#h${i}`); if (e) e.hidden = !heavy(l); });
    };
    const rows = () => {
      for (const l of pick.lifts) l.body ??= l.kg === 0;
      $('#lifts').innerHTML = pick.lifts.map((l, i) => `<li data-i="${i}"><span>${esc(short(l.name))}<small>${esc(kit(l.name))}</small></span><div class="w"><button data-m="-1" aria-label="Less weight, ${esc(l.name)}">−</button><label><input inputmode="decimal" autocomplete="off" id="w${i}" value="${l.kg ? shown(l.kg) : ''}" placeholder="${l.body ? 'body' : '?'}" aria-label="${esc(l.name)}, weight in ${unit}">${unit}</label><button data-m="1" aria-label="More weight, ${esc(l.name)}">+</button></div><button class="x" aria-label="Remove ${esc(l.name)}">×</button><p class="heavy" id="h${i}" role="status" hidden>That’s a lot for this one. Is it a typo?</p></li>`).join(''); facts();
    };
    const row = e => e.target.closest('li')?.dataset.i, kgs = (l, v) => { l.kg = v > 0 ? Math.min(1000, kilos(v)) : l.body ? 0 : null; facts(); };
    $('#lifts').addEventListener('click', e => { const b = e.target.closest('button'), i = row(e); if (!b || i == null) return; unlock(); const l = pick.lifts[i]; if (b.className === 'x') { pick.lifts.splice(i, 1); return rows(); } kgs(l, Math.round((shown(l.kg || 0) + b.dataset.m * step) * 100) / 100); $(`#w${i}`).value = l.kg ? shown(l.kg) : ''; play('tick', .5); });
    $('#lifts').addEventListener('input', e => kgs(pick.lifts[row(e)], parseFloat(e.target.value.replace(',', '.')))); $('#lifts').addEventListener('focusin', e => e.target.select?.());
    app.querySelectorAll('[data-p]').forEach(b => on(b, () => { usePlan(plans.find(p => p.id === b.dataset.p)); play('tick'); rows(); })); app.querySelectorAll('[data-n]').forEach(b => on(b, () => { pick.n = +b.dataset.n; pick.auto = false; play('tick'); facts(); })); on('#auto', () => { pick.auto = true; play('tick'); facts(); }); app.querySelectorAll('[data-s]').forEach(b => on(b, () => { pick.sets = +b.dataset.s; play('tick'); facts(); }));
    const add = b => work(b, 'Getting the exercises', async () => { LIB ||= (await call('library')).list; pickExercises(rows); }).then(facts); on('#add', add);
    const args = () => ({ myth: pick.myth, vote: pick.vote, rest: pick.rest || undefined, plan: V.plans.some(p => p.id === pick.plan) ? pick.plan : null, title: pick.title, n: pick.n, auto: pick.auto && k !== 'time', sets: pick.sets, inPlace: pick.inPlace, lifts: pick.lifts.map(({ id, name, kg }) => ({ id, name, kg })) });
    const ready = b => { if (short3() > 0) { add($('#add')); return false; } const i = missing(); if (i >= 0) { $(`#w${i}`).focus(); return false; } return true; };
    on('#lock', b => ready() && work(b, 'Locking it in', async () => {
      try { await call('seal', args()); } catch (e) { if (e.code !== 'full') throw e; const p = V.plans.some(p => p.id === pick.plan); pick.inPlace = p; facts(); warn(b, p ? `Your free Hevy account is full, it holds 4 routines. Gym Lab can use ${pick.title} itself and put it back at the end. Press again to agree.` : 'Your free Hevy account is full, it holds 4 routines. Delete one in Hevy, or start from one of your own above.'); return; }
      pick.inPlace = false; go.locked();
    }).then(() => $('#lock') && facts()));
    on('#dry', b => ready() && work(b, 'Getting it ready', async () => { await practice(args()); go.locked(); })); rows();
  },
  async locked() {
    const t = V.test, M = myth(t), W = words(t), s = t.vote ? M.side : 1 - M.side, me = draw('sealed', 'steel', `<div>${G ? `<img alt="" src="${G.engrave('LOCKED IN', W.faces[s], W.big[s], s)}">` : ''}<h1>Locked in.</h1><p class="lead">You say ${TF(t.vote).toLowerCase()}. ${M.science == null ? 'Science isn’t sure.' : `Science says ${TF(M.science).toLowerCase()}.`}<br>Nobody can change it now.</p></div>`);
    await sleep(300); play('lock', 1); buzz([30, 50, 60]); await new Promise(r => setTimeout(r, 1500)); if (me === turn) go.flip();
  },
  flip() {
    const t = V.test, k = t.kind, W = words(t), d = done(t); if (t.ask) return go.told(); if (t.cur) return go.today(); if (t.done) return go.progress();
    const n = k === 'time' ? 1 : t.rows.filter(r => r.sides.length < t.n).length, swap = t.rows.every(r => r.sides.length % 2);
    draw('flip', 'split', `<div class="text"><h1>Workout ${d + 1}${t.auto ? '' : ` of ${t.n}`}.</h1><p class="lead">${swap ? `Now ${k === 'time' ? 'it’s' : 'every exercise gets'} the other one` : k === 'time' ? 'One flip for the whole workout' : 'Every exercise gets its own flip'}: <b class="c0">${W.sides[0]}</b> or <b class="c1">${W.sides[1]}</b>${k === 'rest' ? ' of rest' : ''}.</p></div><div class="stage"></div><div class="dock"><button class="go" id="throw">${swap ? 'Turn' : 'Flip'} the ${n > 1 ? 'plates' : 'plate'}${swap ? ' over' : ''}</button><p class="small">${swap ? 'Same number of days for both, so getting stronger can’t favour one.' : 'It’s random, so nobody can pick a favourite. Next workout they swap.'}</p></div>`, 'wide');
    face(t); G?.deck(n);
    const fling = power => work($('#throw'), '', async () => { await call('toss'); if (G) { $('.dock').style.visibility = 'hidden'; $('#gl').classList.add('front'); await G.toss(Object.values(V.test.cur), power); $('#gl').classList.remove('front'); } go.today(); });
    on('#throw', () => fling(1)); const st = $('.stage'); let y0 = null, last = null, v = 0;
    st.addEventListener('pointerdown', e => { unlock(); y0 = e.clientY; last = [e.clientY, e.timeStamp]; v = 0; st.setPointerCapture(e.pointerId); });
    st.addEventListener('pointermove', e => { if (y0 == null) return; const dt = e.timeStamp - last[1]; if (dt > 0) v = .6 * v + .4 * (last[0] - e.clientY) / dt; last = [e.clientY, e.timeStamp]; G?.lift((y0 - e.clientY) / 130); });
    const up = e => { if (y0 == null) return; const d = y0 - e.clientY; y0 = null; if (d > 40 && v > .15 || d > 90) fling(Math.min(1.5, .5 + v * .55)); else G?.lift(0); }; st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  },
  today() {
    const t = V.test, k = t.kind, cur = t.cur || {}, S = Object.values(cur), all = k === 'time' ? S[0] : null, tag = words(t).tag, long = k !== 'time' && (S.length > 4 || !G);
    draw('today', all == null ? 'split' : sideBg(all), `<div class="text"><h1>${k === 'time' ? `Train ${KINDS.time.sides[all]}.` : he() ? 'Now he trains.' : 'Now go train.'}</h1></div><div class="stage"></div>${long ? `<ul class="todo">${t.lifts.map(l => `<li><span>${esc(short(l.name))}</span><small>${l.kg ? `${shown(l.kg)} ${V.user.unit}` : 'bodyweight'}</small>${l.id in cur ? `<b class="c${cur[l.id]}">${tag[cur[l.id]]}</b>` : '<b>any rest</b>'}</li>`).join('')}</ul>` : `<div class="tags">${k !== 'time' ? t.lifts.filter(l => l.id in cur).map(l => `<b>${esc(short(l.name))}<small>${tag[cur[l.id]]}</small></b>`).join('') : ''}</div>`}
      <div class="dock">${sample ? `<p>${real ? 'From here the reps are made up.' : 'He logs his reps in Hevy. We read them from there.'}</p><button class="go" id="one">Do the workout</button>` : `<ol><li>Start <b>${esc(t.hevy)}</b> in Hevy.</li><li>Log your sets there and press Finish.</li><li>Come back. We read your reps from Hevy.</li></ol><a class="go" id="hevy" href="https://hevy.com/routine/${encodeURIComponent(t.link)}" target="_blank" rel="noopener">Open Hevy</a><button class="alt" id="read">I’ve finished</button><button class="link" id="dry">Not at the gym? Use made-up reps</button>`}</div>`, 'wide');
    if (G && S.length) { if (G.mode !== 'floor') { face(t); G.deck(S.length); G.toss(S, .2); } else G.fit(.3); const place = () => { const o = $('.tags')?.getBoundingClientRect(); if (at === 'today' && o && !long) document.querySelectorAll('.tags b').forEach((b, i) => { const [x, y] = G.where(i); b.style.left = x - o.left + 'px'; b.style.top = y - o.top + 'px'; }); }; place(); addEventListener('resize', place); }
    on('#dry', b => work(b, 'Getting it ready', async () => { await practice({ myth: t.myth, vote: t.vote, rest: t.rest, plan: t.planId, title: t.title, n: t.n, auto: t.auto, sets: t.sets, lifts: t.lifts }); go.progress(null, true); }));
    on('#read', b => work(b, 'Reading Hevy', async () => { const { news, newest } = await call('sync'); news === 'none' ? warn($('#hevy'), notYet(t, newest)) : landed(news); }));
    on('#one', b => work(b, 'Training', async () => { const { news } = await sampleSession(); V.test.ask ? go.told() : go.progress(news); }));
  },
  // What we read from Hevy, and the one thing Hevy can't tell us.
  told() {
    const t = V.test; draw('told', 'steel', `<h1>Did ${who()} follow the rest timers?</h1><h2>What we read from Hevy</h2>${list(t.last)}<div class="dock"><button class="go" id="yes">Yes, all of them</button><button class="alt" id="no">Not all of them</button></div>`);
    const save = (b, no) => work(b, 'Saving', async () => { await call('follow', { no }); play('tick'); go.progress(); }); on('#yes', b => save(b, []));
    on('#no', async b => { const names = t.lifts.filter(l => t.ask.includes(l.id)), all = await ask(`<p class="big" style="margin:0">Which ones not?</p><p class="small">Tick every exercise where the rest was clearly shorter or longer than the timer.</p><div class="ticks">${names.map(l => `<label><input type="checkbox" name="late" value="${esc(l.id)}"><span>${esc(short(l.name))}</span></label>`).join('')}</div><button class="go" value="yes">Save</button><button class="alt" value="">Go back</button>`); if (all) save(b, [...sheet.querySelectorAll('[name=late]:checked')].map(x => x.value)); });
  },
  async progress(news, fast) {
    const W = words(V.test), big = W.big, auto = V.test.auto; let was = done(V.test), n = auto ? Math.max(4, was + was % 2) : V.test.n;
    const cells = () => V.test.rows.map(r => `<b>${esc(short(r.name))}</b>${Array.from({ length: n }, (_, i) => r.sides[i] == null ? '<i></i>' : `<i class="c${r.sides[i]}">${big[r.sides[i]]}</i>`).join('')}`).join('');
    const title = d => V.test.sure ? 'We have a verdict.' : V.test.done ? 'All workouts done.' : auto ? `${many(d, 'workout')} done.` : `${d} of ${n} workouts done.`;
    const why = () => V.test.sure ? `The test stopped itself after ${was} workouts, because the answer is clear.` : V.test.done ? '' : `${!auto ? 'We compare them at the end.' : was < 4 ? 'We start checking after workout 4, and stop when it’s clear.' : '<b>Not sure yet, so it goes on.</b>'} You won’t see who’s ahead, so ${who()} can’t push harder for one side.`;
    const miss = news?.late ? 'That workout was at the wrong time of day, so it doesn’t count. The same flip comes back.' : '';
    const me = draw('progress', 'steel', `<h1 id="h">${title(was)}</h1><p class="lead" id="why">${why()}</p>${miss ? `<p class="warn small">${miss}</p>` : ''}<div class="grid${n > 6 ? ' many' : ''}${n > 12 ? ' most' : ''}" id="g" style="--n:${n}" role="img" aria-label="${was} workouts done">${cells()}</div>${V.test.last && !fast ? `<details><summary>What we read from Hevy</summary>${list(V.test.last)}</details>` : ''}<div class="dock" id="d"></div>`);
    if (fast) {
      let s = 0;
      while (!V.test.done && me === turn && ++s < 40) { if (!V.test.cur) await call('toss'); await sampleSession(true); const d = done(V.test); if (me !== turn) return; if (d > was) { was = d; if (auto) { n = Math.max(4, d + d % 2); $('#g').style.setProperty('--n', n); $('#g').classList.toggle('many', n > 6); $('#g').classList.toggle('most', n > 12); } $('#g').innerHTML = cells(); $('#why').innerHTML = why(); $('#h').textContent = title(d); play('rattle', 1); await sleep(n > 6 ? 260 : 420); } }
      if (me !== turn) return;
    }
    $('#d').innerHTML = V.test.done ? '<button class="go" id="open">Hear the verdict</button>' : sample ? `<button class="go" id="skip">${auto ? 'Skip ahead until it’s sure' : 'Skip to the last workout'}</button><button class="alt" id="next">Do the next workout</button>` : '<button class="go" id="next">Next workout</button>';
    on('#next', () => go.flip()); on('#skip', b => work(b, '', () => go.progress(null, true))); on('#open', b => work(b, 'Counting', async () => { await call('open'); go.result(0); }));
  },
  // old: a verdict from before, opened from the first screen. No show, just the answer.
  async result(i, old) {
    const r = V.rules[i], K = words(r), w = r.winner, all = r.rows.filter(x => x.avg.every(v => v != null)).map(x => ({ ...x, gap: x.avg[1] - x.avg[0] })), won = [0, 0], wth = r.kind === 'rest' ? 'with ' : '', [h, s] = verdict(r), end = w == null ? 'steel' : sideBg(w);
    if (old) { draw('result', end, `<div class="text"><p class="lead">“${myth(r).say.replace('.', '')}”</p><h1>${h}</h1><p class="lead">${s}</p></div><div id="after"></div>`, 'past', () => go.home()); return details(r, i, true); }
    const me = draw('result', 'steel', `<div class="text"><h1 id="h">Counting the reps.</h1><p class="lead" id="s">Each exercise puts a plate on the side that did better.</p></div><div class="stage"></div><button class="link" id="hurry">Skip</button><div class="score">${[0, 1].map(s => `<div class="s${s}"><b id="w${s}">0</b><span><i>exercises</i> better ${wth}${K.sides[s]}</span></div>`).join('')}</div><div id="after"></div>`);
    let hurry = false; on('#hurry', b => { hurry = true; b.style.visibility = 'hidden'; }); const nap = async ms => { for (let t = 0; t < ms && !hurry; t += 60) await sleep(60); };
    if (G) { face(r); G.barbell(); } await nap(1700);
    const sum = s => all.reduce((a, x) => a + (x.gap > 0 === !!s ? Math.abs(x.gap) : 0), 0), scale = 1.7 / Math.max(.01, sum(0), sum(1), 1.5 * all.length), total = sum(0) + sum(1) || 1, lean = r.level === 'same' ? .06 : .24; let run = 0;
    for (const [i, x] of all.entries()) {
      if (me !== turn) return; const s = +(x.gap > 0), quick = i > 2 || hurry;
      $('#h').textContent = short(x.name); $('#s').textContent = `${num(x.avg[0])} reps ${wth}${K.sides[0]}, ${num(x.avg[1])} ${wth}${K.sides[1]}.`;
      if (x.gap) { run += x.gap; if (G) await G.load(s, Math.max(.05, Math.min(.42, Math.abs(x.gap) * scale)), run / total * lean, hurry ? .06 : quick ? .2 : .32); if (me !== turn) return; $('#w' + s).textContent = ++won[s]; $(`.s${s} i`).textContent = won[s] === 1 ? 'exercise' : 'exercises'; } await nap(quick ? 220 : 560);
    }
    if (me !== turn) return; $('#h').textContent = 'The verdict:'; $('#s').textContent = `“${myth(r).say.replace('.', '')}”`; await nap(1300); if (me !== turn) return; $('#hurry').style.visibility = 'hidden';
    if (G) await G.tip(w == null ? run / total * (r.level === 'same' ? .03 : .2) : Math.sign(r.gap) * .32, w != null); if (me !== turn) return;
    bg(end); $('#h').textContent = h; $('#h').classList.add('slam'); $('#s').innerHTML = `<b>“${esc(myth(r).say)}”</b> ${esc(s)}`; say(`${myth(r).say} ${h} ${s}`); details(r, i); G?.at($('.stage'));
  }
};

// ---------- the way in ----------
const loose = () => server && (!V || sample && !real && !mine), linked = () => `Connected to Hevy as <b>${esc(V.user.name)}</b>.`; // loose: no Hevy account connected
function join() { if (sample) { sample = V = LIB = null; reset(); } go.connect(); }
const landed = news => V.test.ask ? go.told() : go.progress(news);
// Why "I've finished" found nothing: say what Hevy does have.
const notYet = (t, x) => x?.early ? `You started that ${t.hevy} before the flip, so it can’t count. Start it again in Hevy.` : `You’re connected, but this workout isn’t in your Hevy yet. ${x ? `The newest one there is “${x.title}” from ${new Date(x.at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.` : 'There are no finished workouts there at all.'} Start ${t.hevy}, log your sets and press Finish.`;
// Back from the Hevy app: look for the finished workout without a button press.
document.addEventListener('visibilitychange', async () => { if (document.hidden || at !== 'today' || sample) return; const me = turn; try { const { news } = await call('sync'); if (me === turn && !V.test.cur) landed(news); } catch { /* shown when they press the button */ } });
const access = () => server ? `<button class="go" id="login">Connect Hevy</button><button class="alt" id="try">Try it with a sample lifter</button><p class="small">Gym Lab reads your workouts, routines, exercises and username. It adds one routine to your Hevy and asks before touching any other. Your data stays on our Cloudflare server and goes to nobody else. <a href="privacy.html">Privacy</a></p>` : '<button class="go" id="try">Try it with a sample lifter</button>';
const entry = () => { on('#login', () => { if (pick.vote != null) keep.set(); location.href = '/login'; }); on('#try', b => work(b, 'Getting the sample ready', startSample)); };

// What the old workouts say, and why that isn't proof.
function finding() {
  const { time, rest } = V.hints, n = V.count, k = pick.myth ? m().kind : 'rest';
  if (!n) return { say: `${His()} Hevy is empty.`, but: 'That’s fine. We’ll start you with a ready-made workout.' };
  if (k === 'time' && time.pct != null) {
    const a = +(time.pct > 0), w = ['morning', 'evening'], o = time.other;
    if (time.luck > .1 || Math.abs(time.pct) < .5) return { say: 'Mornings and evenings look about the same.', but: `But ${who()} didn’t compare them on purpose, so ${his()} log can’t settle it.` };
    return { say: `${Who()} ${he() ? 'lifts' : 'lift'} ${num(Math.abs(time.pct))}% more in the ${w[a]}.`, but: o?.key === 'off' ? `But ${who()} also had ${num(o.m[a])} rest days before those workouts, against ${num(o.m[1 - a])} before the others. So ${his()} log can’t say which one did it.` : o ? `But those workouts also ran ${num(o.m[a], 0)} minutes, against ${num(o.m[1 - a], 0)}. So ${his()} log can’t say which one did it.` : `But ${who()} picked those days, so something else could be behind it.` };
  }
  if (k === 'time' && n >= 6) return { say: `${Who()} almost always ${he() ? 'trains' : 'train'} at the same time of day.`, but: `So ${his()} log has nothing to compare it with.` };
  const x = rest.worst; if (x && x.reps[0] - x.reps[2] >= .75) return { say: `${Who()} ${he() ? 'fades' : 'fade'} on ${esc(short(x.name))}: ${x.reps.map(v => num(v, 0)).join(', then ')} reps.`, but: `Would more rest save them? ${His()} log can’t say, because Hevy doesn’t save how long ${who()} really rested.` };
  if (rest.n) return { say: `${Who()} barely ${he() ? 'fades' : 'fade'} from set 1 to set 3.`, but: `Maybe the rest is already long enough. ${His()} log can’t say, because Hevy doesn’t save how long ${who()} really rested.` };
  return { say: 'Too little to go on yet.', but: `There aren’t enough matching sets in ${his()} log to say anything honest. A fair test can.` };
}

// ---------- building a workout ----------
// Exact names from Hevy's own list.
const READY = [['Upper Day', ['Bench Press (Barbell)', 'Lat Pulldown (Cable)', 'Shoulder Press (Dumbbell)', 'Seated Cable Row - V Grip (Cable)', 'Triceps Pushdown']], ['Lower Day', ['Squat (Barbell)', 'Romanian Deadlift (Barbell)', 'Leg Press (Machine)', 'Seated Leg Curl (Machine)', 'Leg Extension (Machine)']], ['Full Body', ['Squat (Barbell)', 'Bench Press (Barbell)', 'Lat Pulldown (Cable)', 'Shoulder Press (Dumbbell)', 'Seated Leg Curl (Machine)']]];
const fromLib = e => ({ id: e[0], name: e[1], kg: V.logged.find(x => x.id === e[0])?.kg ?? (sample ? e[4] : undefined) ?? (e[3] ? null : 0) });
async function pickTimes() {
  const row = (i, name) => `<h2 id="r${i}">${name}</h2><div class="seg" role="group" aria-labelledby="r${i}">${RESTS.slice(i, i ? 6 : 5).map(s => `<button data-r="${i}" data-v="${s}">${s === 90 ? '1½' : s / 60}</button>`).join('')}</div>`, now = [120, 240];
  const wait = ask(`<p class="big" style="margin:0">Minutes of rest</p>${row(0, 'Shorter')}${row(1, 'Longer')}<button class="go" value="yes">Use these</button><button class="alt" value="">Go back</button>`);
  const show = () => sheet.querySelectorAll('[data-r]').forEach(b => b.setAttribute('aria-pressed', now[b.dataset.r] === +b.dataset.v)); show();
  sheet.querySelectorAll('[data-r]').forEach(b => on(b, () => { const i = +b.dataset.r, v = +b.dataset.v; now[i] = v; if (now[0] >= now[1]) now[1 - i] = RESTS[RESTS.indexOf(v) + (i ? -1 : 1)]; play('tick', .5); show(); })); // the longer one always stays longer
  if (await wait) { const id = Object.keys(MYTHS).find(id => MYTHS[id].rest + '' === now + ''); choose(id || 'own', now); go.vote(); }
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


// ---------- words for a verdict: [headline, second line] ----------
const maybe = r => r.level === 'hint' && A(r.gap) !== '0'; // leaning one way, but not proof
function verdict(r) {
  const v = ruling(r), S = words(r).sides, i = r.winner ?? +(r.gap > 0), g = `${A(r.gap)} more ${A(r.gap) === '1' ? 'rep' : 'reps'}`, it = r.kind === 'time' ? `Training ${S[i]}` : cap(S[i]);
  if (v != null) return [`${cap(TF(v).toLowerCase())} for ${whom()}.`, r.winner != null ? `${it} got ${g} per exercise.` : A(r.gap) === '0' ? 'Both got the same reps.' : `${it} got only ${g} per exercise. We’re sure it’s under ${SAME}, and that counts as the same.`];
  return ['Not settled yet.', maybe(r) ? `${it} got ${g}, but that could still be luck.` : A(r.gap) === '0' ? 'Both got the same reps so far.' : `${it} got ${A(r.gap)} more, which could easily be luck.`];
}
function details(r, i, old) {
  const k = r.kind, W = words(r), S = W.sides, w = r.winner, v = ruling(r), M = myth(r), more = x => `${A(x)} more ${A(x) === '1' ? 'rep' : 'reps'}`, P = k === 'rest' ? S.map(x => 'with ' + x) : S, extra = Math.round(r.rows.length * r.sets * (r.rest ? r.rest[1] - r.rest[0] : 0) / 60);
  const act = v == null ? (k === 'rest' ? 'Rest however long you like for now.' : 'Train whenever suits you for now.') : k === 'rest' ? (w === 1 ? `Rest ${S[1]} on these exercises. It adds about ${extra} minutes to the workout.` : `Rest ${S[0]}. ${w == null ? 'The extra rest buys almost nothing' : 'It even got more reps'}, and ${who()} ${he() ? 'saves' : 'save'} about ${extra} minutes a workout.`) : w == null ? 'Train whenever suits you.' : `Train ${S[w]} when you can.`;
  const you = r.vote === v, sci = M.science === v, score = v == null ? `You said ${TF(r.vote).toLowerCase()}. The case stays open.` : `You said ${TF(r.vote).toLowerCase()}. ${M.science == null ? `${you ? 'You were right.' : 'You were wrong.'} Science had no idea.` : you && sci ? 'You and science were both right.' : you ? 'You beat science.' : sci ? 'Science was right.' : `You and science were both wrong about ${whom()}.`}`;
  const spot = x => A(x) === '0' ? 'no difference' : `${more(x)} ${P[+(x > 0)]}`, [near, far] = [r.lo, r.hi].map(x => Math.abs(x ?? 0)).sort((a, b) => a - b);
  const range = w != null ? `The real difference is probably between ${A(near)} and ${A(far)} reps per exercise.` : r.lo == null ? '' : `It could be anywhere from ${spot(r.lo)} to ${spot(r.hi)}.`;
  const sure = `${v != null ? 'Pretty sure.' : r.short ? 'We can’t say.' : `Not sure, even after ${r.n} workouts.`} ${range} ${r.auto ? (v == null ? '' : `We checked after every workout and stopped when it was clear. With this method, luck fools us at most 1 time in 20, all that checking included.`) : r.short ? '' : `We swapped the blues and reds inside each pair of workouts, ${r.exact ? `all ${r.all.toLocaleString('en')} ways` : `${r.all.toLocaleString('en')} times`}. Luck alone gave a gap this big ${many(r.hit, 'time')}.`}${r.steady != null ? ` If we take out that ${who()} may have got stronger along the way, the gap is ${A(r.steady)}${r.steady * r.gap < 0 && A(r.steady) !== '0' ? ' the other way' : ''}.` : ''}`;
  const f = r.follow, side = g => A(g) === '0' ? 'No gap' : `${more(g)} ${P[+(g > 0)]}`, timers = k !== 'rest' ? '' : `<h2>Were the timers followed?</h2>${f ? `<table class="two"><tbody><tr><td>Every workout, the main result</td><td><b>${side(r.gap)}</b></td></tr><tr><td>Only the ${f.pairs} of ${r.pairs} pairs where they were</td><td><b>${f.gap == null ? 'None' : side(f.gap)}</b></td></tr></tbody></table><p class="small">We always show both, so nobody can pick the nicer number. The reps come from Hevy. The timers are what ${who()} told us.</p>` : '<p>You didn’t say, and Hevy doesn’t save real rest. So this shows what the timers did, followed or not.</p>'}`;
  const put = r.hold === '' && !real;
  $('#after').outerHTML = `<div class="after" id="after"><p class="big" style="margin-top:0">${act}</p><p class="lead"><b>${score}</b></p>
    ${put ? (r.set ? '<p><b>Set in Hevy.</b></p>' : `<button class="go" id="put">Put it in ${his()} Hevy routine</button>`) : r.hold && !real ? `<p class="small">${esc(r.hold)}</p>` : ''}
    <h2>Exercise by exercise</h2><p class="small">Average reps from all ${r.sets} sets.</p><table><thead><tr><th></th><th>${W.tag[0]}</th><th>${W.tag[1]}</th></tr></thead><tbody>${r.rows.map(x => { const d = x.avg[1] - x.avg[0]; return `<tr><td>${esc(short(x.name))}</td>${[0, 1].map(s => `<td>${x.avg[s] == null ? 'none' : `<b class="${d && +(d > 0) === s ? 'c' + s : ''}">${num(x.avg[s])}</b>`}</td>`).join('')}</tr>`; }).join('')}</tbody></table>
    <h2>How sure is this?</h2><p>${sure}</p>${timers}
    <h2>What it can’t tell you</h2><p>${Who()} always knew which one it was, and believing in it can add a rep. ${k === 'rest' ? 'It counts reps, not muscle growth over months.' : 'It only covers these weeks. New sleep or work hours could change it.'}${r.voids ? ` ${many(r.voids, 'result')} ${r.voids === 1 ? 'was' : 'were'} left out because the weight, sets or time didn’t match.` : ''}</p>
    ${sample ? `<p><b>${real ? 'These reps were made up. Only the workout is yours, so this isn’t your answer.' : 'This was a made-up lifter.'}</b> Your own test uses the same maths.</p>` : ''}
    <details><summary>What do studies say?</summary>${study(k)}</details>
    <details id="seal"><summary>Prove the vote wasn’t changed</summary><p class="small">This is the vote and the order of flips, fixed before the first workout. Its code must start with <b>${r.print.toUpperCase()}</b>.</p><pre>${esc(r.secret)}</pre><p class="small" id="chk"></p></details>
    <div class="dock"><button class="alt" id="pic">Make a picture of this</button>${old && !V.test ? '<button class="alt" id="again">Put it on trial again</button>' : ''}<button class="go" id="keep">${real ? real.test ? 'Back to my real trial' : 'Now do it for real' : he() ? 'Next myth' : 'Next myth'}</button></div></div>`;
  on('#put', () => applyRule(i)); on('#pic', b => work(b, 'Drawing', () => picture(r))); on('#again', () => { choose(r.myth, r.rest); go.vote(); }); on('#keep', () => { play('clank', .8); real ? leave() : go.home(); });
  $('#seal').addEventListener('toggle', async () => { const h = await fingerprint(r.secret); $('#chk').textContent = `Worked out just now: ${h.slice(0, 8).toUpperCase()}. ${h.startsWith(r.print) ? 'It matches.' : 'It does not match.'}`; }, { once: true });
}

// ---------- a picture of the verdict: made on the phone, and it only goes where the person sends it ----------
async function picture(r) {
  await Promise.all(['900 100px "Gym Display"', '700 40px "Gym Text"'].map(f => document.fonts.load(f)));
  const c = Object.assign(document.createElement('canvas'), { width: 1080, height: 1350 }), g = c.getContext('2d'), w = r.winner, W = words(r), v = ruling(r), M = myth(r), ink = w == null ? '#14171A' : '#fff';
  g.fillStyle = w == null ? '#C6CCD1' : ['#124A94', '#A9112A'][w]; g.fillRect(0, 0, 1080, 1350);
  const text = (t, x, y, font, align = 'left') => { g.font = font; g.textAlign = align; g.fillStyle = ink; g.fillText(t, x, y); }, D = n => `900 ${n}px "Gym Display"`, B = (n, k = 700) => `${k} ${n}px "Gym Text"`;
  const wrap = (t, font) => { g.font = font; return t.split(' ').reduce((a, x) => { const one = a.at(-1) ? a.at(-1) + ' ' + x : x; g.measureText(one).width > 952 ? a.push(x) : a[a.length - 1] = one; return a; }, ['']); };
  text('Gym Lab', 64, 104, B(44, 800)); if (sample) { const t = real ? 'Made-up reps' : 'Made-up data'; text(t, 1002, 100, B(34), 'right'); const l = g.measureText(t).width; g.lineWidth = 4; g.strokeStyle = ink; g.strokeRect(1016 - l - 30, 56, l + 32, 62); }
  const claim = `“${M.say.replace('.', '')}”`; let cs = 112, y = 214; do g.font = D(cs -= 2); while (g.measureText(claim).width > 960 && cs > 74); for (const t of wrap(claim, D(cs))) { text(t, 60, y + 10, D(cs)); y += cs; }
  const word = v == null ? 'NOT SETTLED' : TF(v); let size = 420; do g.font = D(size -= 4); while (g.measureText(word).width > 960); const ty = y + size * .74; text(word, 540, ty, D(size), 'center');
  const S = W.sides, i = w ?? +(r.gap > 0), won = r.rows.filter(x => x.avg.every(v => v != null) && (x.avg[1] > x.avg[0]) === !!i && x.avg[1] !== x.avg[0]).length, mine = sample ? 'Vote' : 'I said';
  const rows = [verdict(r)[1], w != null ? `Ahead in ${won} of ${r.rows.length} exercises, over ${r.n} workouts.` : `${r.rows.length} exercises, ${r.n} workouts.`, `${mine}${sample ? ':' : ''} ${TF(r.vote).toLowerCase()}. ${M.science == null ? 'Science wasn’t sure.' : `Science said ${TF(M.science).toLowerCase()}.`} The body decided.`], lines = rows.flatMap(t => wrap(t, B(44)));
  lines.forEach((t, i) => text(t, 64, 1222 - (lines.length - 1 - i) * 58, B(44)));
  const top = 1222 - lines.length * 58 - 10, room = top - ty - 20; if (G && room > 190) { const s = Math.min(330, room), img = new Image(); img.src = G.engrave('GYM LAB', v == null ? 'NOT PROVEN' : W.faces[i], v == null ? '?' : W.big[i], w == null ? null : w); await img.decode(); g.drawImage(img, 540 - s / 2, ty + 20 + (room - s) / 2, s, s); }
  text('One person’s result, not advice for everyone. Not made by Hevy.', 64, 1300, B(28, 600));
  const blob = await new Promise(ok => c.toBlob(ok, 'image/png')), file = new File([blob], 'gym-lab-verdict.png', { type: 'image/png' }), url = URL.createObjectURL(blob), can = navigator.canShare?.({ files: [file] });
  const wait = ask(`<img class="pic" alt="${esc(M.say)} ${word}. ${esc(rows.join(' '))}" src="${url}"><p class="small">Only you can see this until you send it.</p>${can ? '<button class="go" id="send">Share or save</button>' : `<a class="go" id="send" href="${url}" download="gym-lab-verdict.png">Save the picture</a>`}<button class="alt" value="">Close</button>`);
  if (can) on('#send', () => navigator.share({ files: [file] }).catch(() => {})); await wait; setTimeout(() => URL.revokeObjectURL(url), 1e4);
}

// ---------- small windows ----------
// Answers only after the window has really closed. Otherwise a second window ("Are you sure?") gets cancelled by the first one closing.
function ask(html) { let v = ''; sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.querySelectorAll('button[value]').forEach(b => b.addEventListener('click', () => { v = b.value; sheet.close(); })); return new Promise(r => sheet.addEventListener('close', () => r(v), { once: true })); }
async function applyRule(i) {
  const time = s => s == null ? 'no timer' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; let p; try { p = await call('apply', { i }); } catch (e) { return ask(`<p>${trouble(e)}</p><button class="alt" value="">Close</button>`); }
  if (await ask(`<p class="big" style="margin:0">Change ${esc(p.title)}?</p><p class="small">Only the rest timers change.</p><ul class="rows">${p.change.map(c => `<li><span>${esc(short(c.name))}</span><b>${time(c.from)} to ${time(c.to)}</b></li>`).join('')}</ul><button class="go" value="yes">Change it in Hevy</button><button class="alt" value="">Leave it</button>`)) try { await call('apply', { i, yes: true }); play('lock'); $('#put')?.replaceWith(Object.assign(document.createElement('p'), { innerHTML: '<b>Set in Hevy.</b>' })); } catch (e) { ask(`<p>${trouble(e)}</p><button class="alt" value="">Close</button>`); }
}
function home() { if (real) { V = real; sample = real = null; } go.home(); }
async function menu() {
  const live = V?.test, c = await ask(`<p class="big" style="margin:0">Menu</p>${V && !loose() ? `<p class="small">${sample ? 'Your Hevy stays connected.' : linked()}</p>` : ''}<ul class="rows">${loose() ? '<li><button value="in">Connect Hevy</button></li>' : ''}<li><button value="home">All myths</button></li><li><button value="science">The science</button></li>${sample ? `<li><button value="leave">${real ? 'Stop the made-up run' : 'Leave the sample lifter'}</button></li>` : '<li><button value="sample">Watch the sample lifter</button></li>'}${live && !sample ? '<li><button value="quit">Quit this test</button></li>' : ''}<li><button value="sound">Turn sound ${soundOn() ? 'off' : 'on'}</button></li>${V && !sample ? '<li><button value="wipe">Disconnect and delete my data</button></li>' : ''}<li><a href="privacy.html" style="font-weight:700">Privacy</a></li></ul><button class="alt" value="">Close</button>`);
  if (c === 'sound') setSound(!soundOn()); if (c === 'science') science(); if (c === 'leave') leave(); if (c === 'home') home(); if (c === 'in') join();
  if (c === 'sample') { try { await startSample(true); } catch (e) { ask(`<p>${trouble(e)}</p><button class="alt" value="">Close</button>`); } }
  if (c === 'quit' && await ask('<p class="big" style="margin:0">Quit this test?</p><p>The results so far are deleted without a verdict. Showing them half way would let people stop when they like the score.</p><button class="go" value="yes">Quit</button><button class="alt" value="">Keep going</button>')) { try { await call('quit'); go.home(); } catch (e) { ask(`<p>${trouble(e)}</p><button class="alt" value="">Close</button>`); } }
  if (c === 'wipe' && await ask('<p class="big" style="margin:0">Delete everything?</p><p>Your Hevy login, your test and your verdicts are deleted from Gym Lab right away. Your workouts in Hevy stay. You can delete the Gym Lab routine in Hevy yourself.</p><button class="go" value="yes">Disconnect and delete</button><button class="alt" value="">Keep it</button>')) { try { const r = await fetch('/api/wipe', { method: 'POST', headers: { 'x-gym-lab': '1' } }); if (!r.ok) throw { code: 'server' }; V = LIB = null; reset(); go.home(); await ask('<p class="big" style="margin:0">Deleted.</p><p>Gym Lab no longer has anything about you.</p><button class="go" value="">Close</button>'); } catch (e) { ask(`<p>${e?.code ? trouble(e) : TROUBLE.offline}</p><button class="alt" value="">Close</button>`); } }
}

// ---------- gestures ----------
function dragSpin() { const s = $('.stage'); let x = null; s.addEventListener('pointerdown', e => { unlock(); x = e.clientX; }); s.addEventListener('pointermove', e => { if (x != null) { G?.push((e.clientX - x) * .09); x = e.clientX; } }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) s.addEventListener(n, () => { x = null; }); }

// ---------- start ----------
const reset = () => Object.assign(pick, { myth: null, vote: null, rest: null, plan: null, title: '', lifts: [], n: 12, auto: true, sets: 3, inPlace: false });
const connect = () => call('connect', { tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
let mine = null; // the real account, while the sample lifter is on screen
async function startSample(fresh) {
  const { PretendHevy } = await import('./sample.js'), H = new PretendHevy(), was = { myth: pick.myth, vote: pick.vote, rest: pick.rest, auto: pick.auto }; if (!sample) mine = V; real = null; LIB = null; reset(); if (!(fresh === true)) Object.assign(pick, was);
  sample = { H, lab: new Lab({}, (...a) => H.request(...a), () => {}, () => H.clock) }; await connect(); pick.vote != null ? go.log() : go.home();
}
// A practice run: your own routine and weights, made-up reps, nothing written to Hevy.
async function practice(a) {
  const { PretendHevy } = await import('./sample.js'), p = { id: a.plan || 'mine', title: a.title, lifts: a.lifts }, H = new PretendHevy({ empty: true, seed: 5 }); H.copy(p);
  const lab = new Lab({ user: V.user, count: V.count, readAt: H.clock, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, study: { hints: V.hints, swing: V.swing, logged: [], plans: [p] } }, (...x) => H.request(...x), () => {}, () => H.clock);
  await lab.seal({ ...a, plan: p.id, inPlace: false }); real = V; sample = { H, lab }; V = lab.view();
}
function leave() { const was = real; V = was || mine; sample = real = null; LIB = null; if (was) return V.test ? go.flip() : go.setup(); reset(); V?.test ? go.flip() : go.home(); }
async function sampleSession(quick) { // skipping ahead answers the timer question too: he ignores about 1 timer in 25
  const t = sample.lab.s.test; if (!t.cur) await call('toss'); const lazy = quick && t.kind === 'rest' ? Object.keys(t.cur.sides).filter(() => Math.random() < .04) : [];
  sample.H.train(t.routine, t.cur.sides.all ?? 1, lazy); const r = await call('sync'); if (quick && t.ask) await call('follow', { no: lazy.filter(id => t.ask.includes(id)) }); return r;
}
async function boot() {
  let me = null; try { const r = await fetch('/api/me', { headers: { 'x-gym-lab': '1' } }); if (r.ok && r.headers.get('x-gym-lab') === '1') { me = await r.json(); server = me.open; if (!me.view) me = null; } } catch { /* no server: sample only */ }
  if (!me) { go.home(); if (new URLSearchParams(location.search).get('error')) { keep.take(); warn($('.dock').firstElementChild, 'Hevy didn’t connect. Nothing was shared. Try again when you’re ready.'); history.replaceState(null, '', '/'); } return; }
  V = me.view; const v = keep.take(); if (v?.myth) { choose(v.myth, v.rest); pick.vote = v.vote; }
  if (!V.user || V.old) { const first = !V.user; draw('load', 'split', '<h1 style="margin:auto 0">Reading your Hevy.</h1><div class="dock"></div>'); const b = $('.dock'); try { await connect(); if (first && !V.test) return go.log(); } catch (e) { b.innerHTML = `<p class="warn">${trouble(e)}</p><button class="go" id="again">Try again</button>`; return on('#again', boot); } }
  if (V.test) { if (V.test.cur) { try { const { news } = await call('sync'); if (news && news !== 'none') return V.test.ask ? go.told() : go.progress(news); } catch { /* shown when they press the button */ } } return V.test.ask ? go.told() : V.test.done ? go.progress() : go.flip(); }
  pick.vote != null ? go.log() : go.home();
}
$('#menu').addEventListener('click', () => { unlock(); menu(); }); $('#logo').addEventListener('click', home);
$('#back').addEventListener('click', () => { unlock(); const f = goBack; if (!f) return; if (history.state?.g === at) history.back(); else f(); }); addEventListener('popstate', () => goBack?.());
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
boot().then(() => import('./scene.js')).then(m => m.makeScene($('#gl'))).then(g => { G = g; if (location.search.includes('debug')) window.G = g; if (['home', 'jury'].includes(at) && $('.stage')) { G.at($('.stage')); $('.stage').innerHTML = ''; G.solo(); dragSpin(); } else if (at && $('.stage') && at !== 'result') go[at]?.(); }).catch(e => console.warn('No 3D here, using flat pictures.', e));
