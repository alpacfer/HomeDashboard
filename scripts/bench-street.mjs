// How long the street takes to draw, and whether it is still the same street.
//
// `npm run bench` plays the same 65 seconds of the demo under several skies, in
// Node, with no browser and no server, and reports for each: the usual and the
// worst frame, how much of it is the simulation, and how much memory a frame
// throws away. While the camera moves, the block behind the actors is painted by
// workers in the page. Here that happens in between and is timed by itself: `plate`
// is the usual one, and two workers have 66 ms for each. Sixty-five, because the visiting cars change over on the minute
// and work that piles up there is invisible in a shorter run.
//
// The time is this computer's, which is many times faster than the TV, so read
// it as before and after, never as a frame rate. `npm run bench:page` is the
// whole page in a slowed-down Chrome.
//
//   --save <file>      Keep the timings and a fingerprint of the frames.
//   --compare <file>   Set this run against a saved one. Exits 1 if a picture
//                      differs, naming the scene and the second: an
//                      optimisation must leave every pixel alone.
//   --only <text>      Only the scenes whose name contains this.
//   --half             The 320 x 180 street of a device that falls behind.
//   --json             The numbers as JSON.
//
// Run it with nothing else busy, and twice: the first differences are noise.

import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { neighbourhood } from '../lib/street/model.ts';
import { alone, PlateMaker } from '../lib/street/render.ts';
import { Street, streetDemo } from '../lib/street/street.ts';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { printHelp } from './lib/browser.mjs';

const { values } = parseArgs({ options: {
  save: { type: 'string' }, compare: { type: 'string' }, only: { type: 'string', default: '' },
  half: { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help) { await printHelp(import.meta.url); process.exit(0); }

const FPS = 30, SECONDS = 65, WARM_UP = 5 * FPS, EVERY = 15;
const START = Date.parse('2026-12-19T14:30:25Z');
const SCENES = [['clear', 'day'], ['partly', 'dusk'], ['clear', 'night'], ['heavy-rain', 'night'], ['snow', 'day']];
const at = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];

function measure(condition, light) {
  const weather = forecastView(demoWeatherHours(new Date(START), condition), new Date(START));
  const transit = streetDemo(demoTransitData(START));
  let drawing = 0, painting = 0;
  const timed = (work, add) => (...args) => {
    const began = performance.now(), result = work(...args);
    add(performance.now() - began);
    return result;
  };
  const maker = new PlateMaker((night) => neighbourhood(night));
  maker.make = timed(maker.make.bind(maker), (spent) => { painting += spent; });
  const street = new Street(0, !values.half, false, { crew: alone(() => maker) }), { view } = street;
  for (const name of ['follow', 'film', 'show']) view[name] = timed(view[name].bind(view), (spent) => { drawing += spent; });
  const total = [], rest = [], plates = [], prints = [];
  let first = 0, thrown = 0, heap = process.memoryUsage().heapUsed;
  for (let i = 0; i < SECONDS * FPS; i++) {
    const seconds = i / FPS, now = START + seconds * 1000;
    drawing = painting = 0;
    const began = performance.now();
    const frame = street.draw({ seconds, now, time: now, weather, transit, light }, false);
    const spent = performance.now() - began - painting;
    if (!i) first = spent;
    if (i % EVERY === 0) prints.push(createHash('sha1').update(frame.data).digest('hex').slice(0, 12));
    const used = process.memoryUsage().heapUsed;
    if (i >= WARM_UP) {
      total.push(spent);
      rest.push(spent - drawing);
      if (painting) plates.push(painting);
      if (used > heap) thrown += used - heap;
    }
    heap = used;
  }
  const sorted = total.toSorted((a, b) => a - b);
  return {
    usual: at(sorted, 0.5), p95: at(sorted, 0.95), worst: sorted.at(-1),
    simulation: at(rest.toSorted((a, b) => a - b), 0.5), plate: at(plates.toSorted((a, b) => a - b), 0.5) ?? 0, first, garbageKb: thrown / total.length / 1024, prints,
  };
}

const results = {};
for (const [condition, light] of SCENES) {
  const name = condition + '/' + light;
  if (name.includes(values.only)) results[name] = measure(condition, light);
}
if (values.save) await writeFile(values.save, JSON.stringify(results));
const before = values.compare ? JSON.parse(await readFile(values.compare, 'utf8')) : {};

const COLUMNS = [['usual', 'usual ms'], ['p95', 'p95 ms'], ['worst', 'worst ms'], ['simulation', 'of it sim'], ['plate', 'plate ms'], ['first', 'first ms'], ['garbageKb', 'KB thrown']];
if (values.json) console.log(JSON.stringify(results, null, 2));
else console.log(''.padEnd(18) + COLUMNS.map(([, title]) => title.padStart(values.compare ? 18 : 11)).join(''));
for (const [name, result] of Object.entries(results)) {
  const old = before[name];
  const cell = key => {
    const digits = key === 'garbageKb' ? 0 : 2;
    return (old ? old[key].toFixed(digits) + ' > ' : '') + result[key].toFixed(digits);
  };
  if (!values.json) console.log(name.padEnd(18) + COLUMNS.map(([key]) => cell(key).padStart(values.compare ? 18 : 11)).join(''));
  if (!old) continue;
  const changed = result.prints.findIndex((print, i) => print !== old.prints[i]);
  if (changed < 0) continue;
  process.exitCode = 1;
  console.error('  PICTURE CHANGED: ' + name + ' first differs at ' + (changed * EVERY / FPS).toFixed(1) + ' s.');
}
if (values.compare && !process.exitCode) console.error('Every sampled frame is identical.');
