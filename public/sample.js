// A pretend Hevy with one invented lifter. Used by the sample in the browser and by the test server.
const DAY = 864e5;
function dice(seed) {
  let s = seed; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  return { r, n: (m = 0, d = 1) => m + d * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()) };
}
// The gym: id, name, muscle, and the weight this lifter can do about 9 times (0 is bodyweight).
export const GYM = `
79D0BB3A|Bench Press (Barbell)|chest|72.5
incline-db|Incline Bench Press (Dumbbell)|chest|26
pec-fly|Pec Fly (Machine)|chest|55
incline-bb|Incline Bench Press (Barbell)|chest|60
bench-db|Bench Press (Dumbbell)|chest|30
decline-bb|Decline Bench Press (Barbell)|chest|75
chest-press|Chest Press (Machine)|chest|65
incline-press|Incline Chest Press (Machine)|chest|55
cable-fly|Cable Fly Crossover|chest|15
db-fly|Chest Fly (Dumbbell)|chest|14
chest-dip|Chest Dip|chest|0
push-up|Push Up|chest|0
6A6C31A5|Lat Pulldown (Cable)|lats|60
close-pulldown|Lat Pulldown, Close Grip (Cable)|lats|57.5
pull-up|Pull Up|lats|0
chin-up|Chin Up|lats|0
straight-arm|Straight Arm Pulldown (Cable)|lats|25
pullover|Pullover (Machine)|lats|50
55E6546F|Bent Over Row (Barbell)|upper_back|65
cable-row|Seated Cable Row|upper_back|55
db-row|Dumbbell Row|upper_back|32
t-bar|T Bar Row|upper_back|45
chest-row|Chest Supported Row (Machine)|upper_back|50
high-row|High Row (Machine)|upper_back|60
face-pull|Face Pull (Cable)|upper_back|25
7B8D84E8|Overhead Press (Barbell)|shoulders|45
db-press|Shoulder Press (Dumbbell)|shoulders|22
press-machine|Shoulder Press (Machine)|shoulders|45
lateral|Lateral Raise (Dumbbell)|shoulders|10
lateral-cable|Lateral Raise (Cable)|shoulders|7.5
lateral-machine|Lateral Raise (Machine)|shoulders|35
rear-delt|Rear Delt Fly (Machine)|shoulders|40
front-raise|Front Raise (Dumbbell)|shoulders|10
arnold|Arnold Press (Dumbbell)|shoulders|18
shrug|Shrug (Dumbbell)|traps|32
shrug-bb|Shrug (Barbell)|traps|90
upright-row|Upright Row (Cable)|traps|35
curl-db|Bicep Curl (Dumbbell)|biceps|14
curl-bb|Bicep Curl (Barbell)|biceps|32.5
curl-cable|Bicep Curl (Cable)|biceps|27.5
hammer|Hammer Curl (Dumbbell)|biceps|16
preacher|Preacher Curl (Machine)|biceps|30
incline-curl|Incline Curl (Dumbbell)|biceps|12
pushdown|Triceps Pushdown (Cable)|triceps|30
oh-triceps|Overhead Triceps Extension (Cable)|triceps|22.5
skullcrusher|Skullcrusher (Barbell)|triceps|27.5
close-bench|Close Grip Bench Press|triceps|60
triceps-machine|Triceps Extension (Machine)|triceps|40
triceps-dip|Triceps Dip|triceps|0
wrist-curl|Wrist Curl (Dumbbell)|forearms|14
neck-curl|Neck Curl (Weighted)|neck|10
D04AC939|Squat (Barbell)|quadriceps|95
front-squat|Front Squat (Barbell)|quadriceps|70
hack-squat|Hack Squat (Machine)|quadriceps|100
smith-squat|Squat (Smith Machine)|quadriceps|85
C7973E0E|Leg Press (Machine)|quadriceps|150
leg-ext|Leg Extension (Machine)|quadriceps|55
split-squat|Bulgarian Split Squat (Dumbbell)|quadriceps|18
lunge|Walking Lunge (Dumbbell)|quadriceps|16
goblet|Goblet Squat (Dumbbell)|quadriceps|28
step-up|Step Up (Dumbbell)|quadriceps|16
2B4B7310|Romanian Deadlift (Barbell)|hamstrings|80
rdl-db|Romanian Deadlift (Dumbbell)|hamstrings|30
seated-curl|Seated Leg Curl (Machine)|hamstrings|45
lying-curl|Lying Leg Curl (Machine)|hamstrings|40
good-morning|Good Morning (Barbell)|hamstrings|45
deadlift|Deadlift (Barbell)|glutes|120
sumo|Sumo Deadlift (Barbell)|glutes|115
hip-thrust|Hip Thrust (Barbell)|glutes|110
kickback|Glute Kickback (Machine)|glutes|40
abduction|Hip Abduction (Machine)|abductors|60
adduction|Hip Adduction (Machine)|adductors|55
standing-calf|Standing Calf Raise (Machine)|calves|80
seated-calf|Seated Calf Raise|calves|45
calf-press|Calf Press (Machine)|calves|120
back-ext|Back Extension|lower_back|0
cable-crunch|Cable Crunch|abdominals|45
crunch-machine|Crunch (Machine)|abdominals|40
leg-raise|Hanging Leg Raise|abdominals|0
torso|Torso Rotation (Machine)|abdominals|45`.trim().split('\n').map(l => l.split('|')).map(([id, title, muscle, kg]) => ({ id, title, muscle, kg: +kg }));
const PLAN = {
  'Upper Day': ['79D0BB3A', 'incline-db', 'pec-fly', '6A6C31A5', '55E6546F', '7B8D84E8', 'lateral', 'curl-db', 'pushdown'],
  'Lower Day': ['D04AC939', '2B4B7310', 'C7973E0E', 'leg-ext', 'seated-curl', 'hip-thrust', 'standing-calf'],
  'Full Body': ['D04AC939', '79D0BB3A', '55E6546F', '2B4B7310', '7B8D84E8', '6A6C31A5', 'curl-db', 'pushdown']
};
const set = (kg, reps, type = 'normal') => ({ type, weight_kg: kg, reps, distance_meters: null, duration_seconds: null, rpe: null, custom_metric: null });

export class PretendHevy {
  constructor({ seed = 11, count = 214, now = Date.now(), empty = false, full = false, unit = 'kg' } = {}) {
    Object.assign(this, { d: dice(seed), count, clock: now, full, unit, workouts: [], routines: [], id: 1, can: Object.fromEntries(GYM.map(e => [e.id, e.kg])) });
    if (!empty) this.history();
  }
  uid(p) { return p + '-' + String(this.id++).padStart(4, '0'); }
  // Someone's real routine, for a practice run with made-up reps.
  copy(p) { this.routines.push({ id: p.id, title: p.title, folder_id: null, notes: null, exercises: p.lifts.map((l, index) => ({ index, title: l.name, rest_seconds: 120, notes: null, exercise_template_id: l.id, superset_id: null, sets: [set(l.kg, 8), set(l.kg, 8), set(l.kg, 8)] })) }); for (const l of p.lifts) this.can[l.id] = l.kg; }
  history() {
    for (const [title, ids] of Object.entries(PLAN)) this.routines.push({
      id: this.uid('routine'), title, folder_id: null, notes: null,
      exercises: ids.map((id, index) => { const { title: name, kg } = GYM.find(e => e.id === id); return { index, title: name, rest_seconds: 150, notes: null, exercise_template_id: id, superset_id: null, sets: [set(kg / 2, 8, 'warmup'), set(kg, 8), set(kg, 8), set(kg, 8)] }; })
    });
    const { d } = this; let t = this.clock - 235 * DAY, k = 0;
    while (k < 100) {
      const late = d.r() < .58, off = late ? (d.r() < .55 ? 3 : 2) : (d.r() < .3 ? 2 : 1); t += off * DAY;
      const at = new Date(t); at.setHours(late ? 18 : 8, Math.floor(d.r() * 50), 0, 0);
      const r = this.routines[k % 2], day = d.n(late ? .45 : -.4, .22);
      this.workouts.push(this.workout(r, +at, Math.round(65 + d.n(0, 9)), r.exercises.map(e => {
        const top = e.sets[1].weight_kg, kg = Math.round(top * (.88 + .12 * Math.floor(k / 14) / 7) / 2.5) * 2.5, b = 9 + day + d.n(0, .5);
        return [e, [set(kg / 2, 8, 'warmup'), ...[0, 1.3, 2.4].map(f => set(kg, Math.max(4, Math.round(b - f + d.n(0, .3)))))]];
      })));
      k++;
    }
    const shift = this.clock - 1.6 * DAY - t; // finish the history a day or two ago
    for (const w of this.workouts) for (const f of ['start_time', 'end_time']) w[f] = new Date(Date.parse(w[f]) + Math.round(shift / DAY) * DAY).toISOString();
  }
  workout(r, at, mins, sets) {
    return { id: this.uid('workout'), title: r.title, routine_id: r.id, description: '', start_time: new Date(at).toISOString(), end_time: new Date(at + mins * 6e4).toISOString(), exercises: sets.map(([e, s], index) => ({ index, title: e.title, notes: '', exercise_template_id: e.exercise_template_id, superset_id: null, sets: s.map((x, i) => ({ index: i, ...x })) })) };
  }
  // How many times he can lift this weight: 9 at his usual weight, fewer when it's heavier.
  reps(id, kg) { const c = this.can[id] || 0; return !c || !kg ? 9 : 30 * (c * 1.3 / kg - 1); }
  // The invented lifter does today's Gym Lab workout. Hidden truth, picked to fit what studies find:
  // more reps with longer rest, a bit stronger in the evening, and slower to recover from long light sets.
  // lazy: exercises where he ignored the timer.
  train(routineId, side, lazy = []) {
    const { d } = this, r = this.routines.find(x => x.id === routineId); this.clock += 2 * DAY;
    const at = new Date(this.clock); at.setHours(side === 0 ? 8 : 18, 5, 0, 0); this.heavy ||= {};
    this.workouts.push(this.workout(r, Math.max(+at, this.clock - DAY), 60, r.exercises.map(e => {
      const work = e.sets.filter(s => s.type === 'normal'), check = work.length < 2 || !!work[1].rep_range, tired = lazy.includes(e.exercise_template_id) ? 1 : { 60: 1.6, 90: 1.3, 180: .45, 240: .3, 300: .22 }[e.rest_seconds] ?? 1, day = d.n(0, check ? .8 : .4);
      const b = this.reps(e.exercise_template_id, work[0].weight_kg) + day + (side ? .5 : 0) + (check && this.heavy[e.exercise_template_id] ? 1.3 : 0), fade = [0, 1.3, 2.4, 3.2, 3.9].map(x => x * tired);
      const out = work.map((s, i) => set(s.weight_kg, check && i ? s.rep_range.end : Math.min(30, Math.max(1, Math.round(b - (check ? 0 : fade[i]) + d.n(0, .3))))));
      if (check) this.heavy[e.exercise_template_id] = work[1]?.rep_range?.end === 5;
      return [e, out];
    })));
    this.count++; this.clock = Math.max(this.clock, Date.parse(this.workouts.at(-1).end_time));
  }
  async request(method, path, body) {
    const u = new URL(path, 'http://x'), p = u.pathname, page = +(u.searchParams.get('page') || 1), size = +(u.searchParams.get('pageSize') || 10);
    const no = (status, error) => { throw Object.assign(new Error(error), { status }); };
    const list = (key, all) => ({ page, page_count: Math.max(1, Math.ceil(all.length / size)), [key]: all.slice((page - 1) * size, page * size) });
    if (p === '/v1/user/info') return { data: { id: 'sample', username: 'sample lifter', weight_unit: this.unit === 'kg' ? 'kg' : 'lbs' } };
    if (p === '/v1/exercise_templates') return list('exercise_templates', GYM.map(e => ({ id: e.id, title: e.title, type: e.kg ? 'weight_reps' : 'bodyweight_reps', primary_muscle_group: e.muscle, secondary_muscle_groups: [], is_custom: false, kg: e.kg })));
    if (p === '/v1/workouts/count') return { workout_count: this.workouts.length ? this.count : 0 };
    if (p === '/v1/workouts') return size > 10 ? no(400, 'Invalid page size') : structuredClone(list('workouts', [...this.workouts].reverse()));
    if (p === '/v1/routines' && method === 'GET') return structuredClone(list('routines', this.routines));
    if (p === '/v1/routines') {
      if (this.full) no(403, 'routine-limit-exceeded');
      const r = { id: this.uid('routine'), folder_id: null, ...structuredClone(body.routine) }; this.name(r); this.routines.push(r); return { routine: r };
    }
    const r = this.routines.find(x => p === '/v1/routines/' + x.id); if (!r) no(404, 'not found');
    if (method === 'PUT') { Object.assign(r, structuredClone(body.routine)); this.name(r); }
    return { routine: structuredClone(r) };
  }
  name(r) { const known = [...GYM.map(e => [e.id, e.title]), ...this.routines.flatMap(x => x.exercises).filter(e => e.title).map(e => [e.exercise_template_id, e.title])]; r.exercises.forEach((e, i) => { e.index = i; e.title = known.find(x => x[0] === e.exercise_template_id)?.[1] || 'Exercise'; }); }
}
