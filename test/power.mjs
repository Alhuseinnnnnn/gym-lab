// Works out the smallest gap each test length catches 8 times in 10. Prints the table used in core.js.
import { judge, LENGTHS } from '../public/core.js';
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()), N = 400;
const table = Array.from({ length: 12 }, (_, k) => LENGTHS.map(n => {
  const test = gap => judge(Array.from({ length: k + 1 }, () => { const side = Array.from({ length: n / 2 }, () => rnd() < .5 ? [0, 1] : [1, 0]).flat(); return { side, val: side.map(s => normal() + s * gap) }; }), 512);
  if (test(0).short) return 0; // can only give a hint
  let lo = .1, hi = 6; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; let hit = 0; for (let j = 0; j < N; j++) hit += test(m).winner === 1; hit / N < .8 ? lo = m : hi = m; }
  return +((lo + hi) / 2).toFixed(2);
}));
console.log(JSON.stringify(table));
