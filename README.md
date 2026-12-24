# Gym Lab

Gym Lab is for people who log in Hevy and want to know which gym advice works on them. You do your workout both ways, a plate flip decides which way each time, and the test stops itself when it's sure which one gets you more reps.

It runs three tests: two rest times you pick (2 or 3 minutes to start with), morning or evening, and heavy or light sets.

## How a test works

1. Pick a test and guess the answer. Your guess is locked until the end.
2. Build the workout: start from one of your Hevy routines or an empty list, add any exercise Hevy has, set your own weights and sets (up to 12 exercises). Let the test stop when it's sure, or pick a fixed number from 2 to 16 workouts.
3. Workouts come in pairs. For the first one you flip a plate for every exercise: blue is the shorter rest, red is the longer one. For the second one they swap. Gym Lab sets the timers in a copy of your routine.
4. Train and log it in Hevy as normal. A webhook tells Gym Lab, which reads your reps and says nothing about the score. Then it asks if you followed the timers, because Hevy doesn't record that.
5. At the end every exercise puts a plate on the side that did better, and the bar tips.

## What the studies say

The app shows these next to each test, with the links.

- Rest: lifters got more total reps with 3 minutes than with 2 on bench press ([2006](https://sponet.de/sponet/Record/4012545)), and more with 3 than with 1 on five upper body exercises ([2009](https://www.jssm.org/jssm-08-388.xml-Fulltext)). With very heavy sets of 3 there was no clear gap between 2 and 3 minutes ([2015](https://pubmed.ncbi.nlm.nih.gov/24045632/)).
- Time of day: people are usually stronger in the evening, but training in the morning can close the gap ([2019 review](https://sponet.de/sponet/Record/4053475?lng=en)).
- Heavy or light: both build about the same muscle and heavy builds more maximum strength ([2017 review](https://pubmed.ncbi.nlm.nih.gov/28834797/)). Many reps to failure take longer to recover from ([2020](https://pubmed.ncbi.nlm.nih.gov/30036284/)), so this test measures recovery.

Those are averages of groups. Gym Lab runs a trial on one person (an [N-of-1 trial](https://www.bmj.com/content/350/bmj.h1793)).

## Is the maths fair?

You get stronger over the weeks, so comparing early workouts with late ones would be unfair. That's why every two workouts hold one red and one blue, and only the order inside the pair is random.

A test with a fixed number of workouts follows the same rule. It swaps red and blue inside the pairs, every way there is or 20,000 random ways if there are more, and counts how often luck makes a gap as big as yours. If that's 5% or less, there's a winner. If it's more, the app says "maybe" or "too close to call". Two workouts are always just a hint, and a morning or evening test needs 12.

## How can it stop itself without cheating?

Checking the score again and again and stopping when you like it is a classic way to fool yourself. So this mode uses different maths, made for looking as often as you want ([Malenica and others, 2023](https://arxiv.org/abs/2309.07353) describe the idea for trials on one person).

Think of a bet. Every pair of workouts bets on red and on blue, at five strengths. If there's no real difference, the bets can't be expected to make money. When they've grown 20 times anyway, the test stops, because luck alone gets there at most 1 time in 20, with all the looking included.

We simulated 200,000 tests with no real difference for each of five workout sizes, also with someone getting stronger and having good and bad weeks. It was fooled in 2% of them at most. With 9 exercises and a real gap of 2 reps it was done by 4 workouts in 45% of tests, by 8 in 88% and by 16 in 99%.

It never stops before 4 workouts and gives up after 16. It needs 3 exercises or more. It isn't offered for morning or evening, because there it would almost never finish. And it only says "not sure yet" or "we have an answer". It never shows who's ahead.

If you only want to do 4 workouts, pick 4. A fixed test is a bit better at finding an answer in exactly that many.

## What you see at the end

You also see the gap with steady progress taken out, and a second result that only counts the pairs where you followed the timers, with how many that was. The main result counts every pair. Both are always on screen, so nobody can pick the nicer one.

Short tests are allowed, but the app tells you before you start when a test is too short to prove anything. More exercises make up for fewer workouts. The table behind that comes from simulations in `test/power.mjs`.

The guess, the weights, the sets and the full order of flips are hashed (SHA-256) before the first workout, and you can check the hash yourself at the end.

## What it can't do

- You know which side you're on, and which one comes second in a pair, so belief can still add a rep. We can't hide 3 minutes of rest from you.
- It counts reps over a few weeks. It says nothing about muscle growth.
- Hevy sets the timer but doesn't record how long you really rested.
- An exercise done with a different weight or a missing set is thrown out and repeated, and the app says how many were.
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
- `worker.js` is the server: login, webhook, and one private store per person on Cloudflare. Once a day it checks who is still connected and deletes the data of anyone who isn't.

Built by Alhusein Abdelmoati with help from Claude. Not made or endorsed by Hevy. The 3D uses three.js (MIT) and the fonts are Sofia Sans (OFL).
