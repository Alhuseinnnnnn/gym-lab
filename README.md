# Gym Lab

Gym myths on trial. You vote true or false, science votes, then your own workouts decide.

It's for people who log in [Hevy](https://www.hevyapp.com). Try it at [gym-lab.alhusein-apps.workers.dev](https://gym-lab.alhusein-apps.workers.dev). There's a sample lifter, so you can see the whole thing without connecting anything.

The myths:

- You need 3 minutes of rest.
- 1 minute of rest is enough.
- You're weaker in the morning.
- Or pick two rest times of your own.

## How a trial works

1. Pick a myth and vote. Then you see what studies found.
2. Connect Hevy. Gym Lab shows one thing it found in your old workouts, and why that isn't proof.
3. Choose the workout: one of your routines, or a ready-made one if your account is empty. At least 3 exercises.
4. Lock it in. From here nobody can change the vote, the weights or the order.
5. Flip the plates. Each exercise gets its own flip, for example blue for 2 minutes and red for 3. Next workout they swap. Gym Lab sets the timers in a copy of your routine.
6. Train and log your reps in Hevy. Gym Lab reads them from there, shows what it read, and asks if you followed the timers, because Hevy doesn't save that.
7. When it's sure, the test stops itself. Every exercise puts a plate on the side that did better, the bar tips, and you hear the verdict: true for you, false for you, or not settled.

If the verdict is about rest and you followed the timers, one button puts the rest time in your Hevy routine. It shows every change first.

## What the studies say

The app shows these with links.

- Rest: lifters got more total reps with 3 minutes than with 2 on bench press ([2006](https://sponet.de/sponet/Record/4012545)), and more with 3 than with 1 on five upper body exercises ([2009](https://www.jssm.org/jssm-08-388.xml-Fulltext)). With very heavy sets of 3 there was no clear gap between 2 and 3 minutes ([2015](https://pubmed.ncbi.nlm.nih.gov/24045632/)).
- Time of day: people are usually stronger in the evening, but training in the morning can close the gap ([2019 review](https://sponet.de/sponet/Record/4053475?lng=en)).

Those are averages of groups. Gym Lab runs a trial on one person (an [N-of-1 trial](https://www.bmj.com/content/350/bmj.h1793)). When we found no study that fits, the app says science isn't sure.

## Is it fair?

You get stronger over the weeks, so comparing early workouts with late ones would be unfair. That's why every two workouts hold one red and one blue for each exercise, and only the order inside the pair is random. The maths swaps red and blue inside the pairs too.

**Stopping without cheating.** Checking the score again and again and stopping when you like it is a classic way to fool yourself. So the test that stops itself uses maths made for looking as often as you want ([Malenica and others, 2023](https://arxiv.org/abs/2309.07353) describe the idea for trials on one person). Every pair of workouts bets on red and on blue, at five strengths. If there's no real difference, the bets can't be expected to grow. When they've grown 20 times anyway, that's proof, because luck alone gets there at most 1 time in 20, with all the looking included.

**A myth can lose.** Most tests can only say "different" or "don't know". This one can also say "the same": when it's sure the gap is under 2 reps per exercise. That rule is on screen before you lock in. The morning myth is different: weaker is weaker, so any difference that isn't luck counts, however small.

We simulated 60,000 tests for each case below, with someone getting stronger and having good and bad weeks (`test/verdicts.c`). This is with 9 exercises:

| Real difference | Picks a winner | Says "the same" | Not settled after 16 workouts |
|---|---|---|---|
| 0 reps | 0.9% (wrong) | 98.8% | 0.3% |
| 1 rep | 45% | 45% | 10% |
| 2 reps | 99.4% | 0.5% (wrong) | 0.1% |
| 3 reps | 100% | 0% | 0% |

With only 3 exercises and no real difference, 65% end as "not settled". More exercises help a lot.

It checks from workout 4 and gives up after 16. You can also pick a fixed number of workouts. The morning myth always uses a fixed number, at least 12, because the whole workout gets one side.

You also see the gap with steady progress taken out, and a second result that only counts the pairs where you followed the timers. The main result counts every pair. Both are always on screen, so nobody can pick the nicer one.

The vote, the weights, the sets and the full order of flips are hashed (SHA-256) before the first workout, and you can check the hash at the end.

## What it can't do

- You know which side you're on, so belief can still add a rep. We can't hide 3 minutes of rest from you.
- It counts reps over a few weeks. It says nothing about muscle growth.
- Hevy sets the timer but doesn't save how long you really rested. We ask, and we have to trust the answer.
- The reps are what people typed into Hevy.
- An exercise done with a different weight or a missing set is left out and repeated, and the app says why.
- We checked two of the linked papers in full and part of a third. For the others we read the summary. The app says which is which.

## Run it

You need Node 20 or newer.

```
npm install
npm test
node test/dev.mjs
```

The last line starts the real server against a pretend Hevy at http://localhost:8787. Press Connect Hevy, then type `train` in the terminal to make the pretend lifter do today's workout.

## Put it online

1. Create an OAuth app in the Hevy developer portal. The callback is `https://YOUR-SITE/oauth/callback` and the webhook is `https://YOUR-SITE/hook`.
2. Run `npx wrangler secret put` three times, for `HEVY_CLIENT_ID`, `HEVY_CLIENT_SECRET` and `SESSION_SECRET` (any long random text).
3. Run `npm run deploy`.

Until the first two are set, the site only shows the sample lifter.

It asks Hevy for `read-workout`, `modify-routine` (which includes reading routines), `read-exercise` and `read-profile`.

To undo a bad release, run `npx wrangler rollback`.

## Files

- `public/core.js` has the tests, the maths and what gets written to Hevy. The server and the sample use this same file.
- `public/app.js` has the screens, `public/scene.js` the 3D and `public/sound.js` the sounds (all made in code).
- `public/sample.js` is the invented lifter and his gym.
- `test/verdicts.c` and `test/power.mjs` are the simulations.
- `worker.js` is the server: login, webhook, and one private store per person on Cloudflare. Once a day it checks who is still connected and deletes the data of anyone who isn't.

Built by Alhusein Abdelmoati with help from Claude. Not made or endorsed by Hevy. The 3D uses three.js (MIT) and the fonts are Sofia Sans (OFL).
