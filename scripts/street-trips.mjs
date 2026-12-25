// Who goes where in the street and in the town, by what, and whether they get home again.
// See docs/DEBUGGING.md. Plays the simulation in Node: no network, no server.
//
//   npm run street:trips                      half an hour of three streets, in about a minute
//   npm run street:trips -- --list            and every single trip, part by part
//
//   --seconds 1800       how long
//   --seeds 0,8,177      which streets, each in a process of its own
//   --time 15:30         when it begins, in Copenhagen
//   --weather clear      a condition: fewer go by bicycle in the rain
//   --list               every trip with how many seconds each part of it took
// Exits 1 if somebody has been on one part of their way for a quarter of an hour, or sits in
// something that is not there.
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { forecastView } from '../lib/data/forecast-view.ts';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { populationOf } from '../lib/street/model.ts';
import { Street, streetDemo } from '../lib/street/street.ts';
import { printHelp } from './lib/browser.mjs';
import { diary, tally, variety } from './lib/trips.mjs';

const { values } = parseArgs({ options: {
  seconds: { type: 'string', default: '1800' }, seeds: { type: 'string', default: '0,8,177' }, time: { type: 'string', default: '15:30' },
  weather: { type: 'string', default: 'clear' }, list: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help) { await printHelp(import.meta.url); process.exit(0); }
const HZ = 30, FOR_EVER = 900, seconds = Number(values.seconds), seeds = values.seeds.split(',').map(Number);
if (!seeds.every(Number.isSafeInteger) || !(seconds > 0) || !/^\d\d:\d\d$/.test(values.time)) throw Error('Invalid seeds, seconds or time. See --help.');

function play(seed) {
  const start = Date.parse(`2026-12-19T${values.time}:25+01:00`), street = new Street(seed), weather = forecastView(demoWeatherHours(new Date(start), values.weather), new Date(start)), book = diary();
  let transit;
  for (let i = 0; i < seconds * HZ; i++) {
    const t = i / HZ, now = start + t * 1000;
    if (!transit || now - transit.generatedAt > 110_000) transit = streetDemo(demoTransitData(now));
    const { actors } = street.advance({ seconds: t, now, time: now, weather, transit, light: 'day' });
    if (i % HZ === 0) book.look(t, populationOf(street.physics).outings, new Map(actors.filter((a) => a.key).map((a) => [a.key, a])));
  }
  return book.done();
}

if (process.send) {
  process.send(play(seeds[0]), () => process.exit(0));
  await new Promise(() => {});
}
const one = (seed) => new Promise((resolve, reject) => {
  const child = fork(process.argv[1], [...process.argv.slice(2), '--seeds', String(seed)]);
  let result;
  child.on('message', (m) => (result = m));
  child.on('exit', (code) => (result ? resolve(result) : reject(Error(`seed ${seed} stopped with ${code}`))));
});
const queue = [...seeds.entries()], results = [];
await Promise.all(Array.from({ length: Math.max(1, availableParallelism() >> 1) }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) results[next[0]] = await one(next[1]);
}));

const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
let faults = 0;
if (values.list) results.forEach(({ trips }, i) => {
  for (const { key, by, to, from, legs, over } of trips)
    console.log(`seed ${seeds[i]} ${clock(from).padStart(6)} ${key} by ${by} to ${to}: ${legs.map((l) => `${l.leg} ${Math.round(l.until - l.from)}`).join(', ')}${over ? '' : ', and still out'}`);
});
for (const { name, begun, over, minutes } of tally(results.flatMap((r) => r.trips)))
  console.log(`${String(begun).padStart(4)} ${name.padEnd(24)} ${over} over${minutes.length ? `, in ${minutes[0]} to ${minutes[2]} minutes, half of them within ${minutes[1]}` : ''}`);
const cars = results.flatMap((r) => r.trips).filter((trip) => trip.by === 'car').flatMap((trip) => trip.stood), { spots, apart } = variety(cars);
if (spots) console.log(`Their cars stood in ${spots} places, ${apart} of them like no other.`);
results.forEach(({ trips, odd }, i) => {
  for (const line of odd) console.log(`  ODD seed ${seeds[i]} ${line}`);
  for (const { key, by, legs } of trips) for (const l of legs) if (l.until - l.from >= FOR_EVER) {
    console.log(`  STUCK seed ${seeds[i]} ${key} by ${by}: '${l.leg}' for ${Math.round(l.until - l.from)} s from ${clock(l.from)}`);
    faults++;
  }
  faults += odd.length;
});
process.exit(faults ? 1 : 0);
