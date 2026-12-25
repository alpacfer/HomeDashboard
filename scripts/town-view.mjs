// The town between the square and the Lidl from any place, as one PNG, without a street
// that runs: the tiles round each camera, laid out at once. See docs/DEBUGGING.md.
//
//   npm run town:view -- "[-216,-60,2,-270,-100,1.5]" "[...]"   [x, z, height, look x, look z, look height]
//   --light day        day, night, dawn or dusk
//   --weather clear    a condition
//   --columns 2
//   --train 2026-12-23T08:03:20+01:00   With the S-trains and whoever is at Vangede station
//                      at that moment.
//   --count            How many faces every tile has, instead of a picture.
//   --out file.png     defaults to screenshots/town.png
// No network or server.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { aim } from '../lib/street/camera/framing.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { trains } from '../lib/street/model/trains.ts';
import { createActor } from '../lib/street/physics/cast.ts';
import { StreetView } from '../lib/street/render.ts';
import { Railway } from '../lib/street/trains.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { createFrame } from '../lib/shared/pixel.ts';
import { printHelp } from './lib/browser.mjs';
import { png } from './lib/png.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  light: { type: 'string', default: 'day' }, weather: { type: 'string', default: 'clear' }, columns: { type: 'string', default: '2' },
  train: { type: 'string' }, count: { type: 'boolean' }, out: { type: 'string', default: 'screenshots/town.png' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help || (!positionals.length && !values.count)) { await printHelp(import.meta.url); process.exit(0); }
const { light } = values, columns = Number(values.columns), home = neighbourhood(light === 'night'), { beyond } = home;
const built = new Map();
function part(i, j) {
  const key = i + ',' + j;
  if (!built.has(key)) {
    const steps = beyond.build(i, j);
    let step = steps.next();
    while (!step.done) step = steps.next();
    built.set(key, step.value);
  }
  return built.get(key);
}
if (values.count) {
  const all = [];
  for (let j = -8; j < 3; j++) for (let i = -9; i < -1; i++) if (beyond.holds(i, j)) {
    const start = performance.now(), { length } = part(i, j);
    all.push(length);
    if (length > 200) console.log(i + ',' + j, length, 'faces,', (performance.now() - start).toFixed(1), 'ms');
  }
  console.log(all.reduce((a, b) => a + b), 'faces in', all.length, 'tiles, and', home.length, 'round the square');
  process.exit(0);
}
// The railway as it is at one moment, seen from a place: played for four minutes up to then.
function railwayAt(moment, x, z) {
  const railway = new Railway(1), actors = [], until = Date.parse(moment) / 1000;
  for (let at = until - 240; at <= until; at += 1 / 30) {
    railway.step(at, at * 1000);
    railway.look(x, z);
  }
  trains({ place() { const a = createActor(); actors.push(a); return a; } }, railway, until, light === 'night');
  return actors;
}
const REACH = 280, W = 640, H = 360, instant = new Date('2026-12-19T14:30:25Z');
const weather = forecastView(demoWeatherHours(instant, values.weather), instant);
const sheet = createFrame(W * Math.min(columns, positionals.length), H * Math.ceil(positionals.length / columns)), target = new Uint32Array(sheet.data.buffer);
positionals.map((text) => JSON.parse(text)).forEach(([x, z, height, tx, tz, ty], k) => {
  const mesh = [], lights = [];
  const add = (one) => {
    for (const face of one) if (face.points.some((p) => Math.hypot(p[0] - x, p[2] - z) < REACH)) mesh.push(face);
    lights.push(...(one.lights ?? []));
  };
  add(home);
  for (let j = Math.floor((z - REACH) / beyond.side); j <= (z + REACH) / beyond.side; j++) for (let i = Math.floor((x - REACH) / beyond.side); i <= (x + REACH) / beyond.side; i++)
    if (beyond.holds(i, j)) add(part(i, j));
  mesh.land = home.land;
  mesh.lights = lights;
  const frame = new StreetView(1).draw(aim(x, z, height, tx, tz, ty), light, mesh, values.train ? railwayAt(values.train, x, z) : [], weather, 1), pixels = new Uint32Array(frame.data.buffer);
  const corner = Math.floor(k / columns) * H * sheet.width + (k % columns) * W;
  for (let y = 0; y < H; y++) target.set(pixels.subarray(y * W, y * W + W), corner + y * sheet.width);
});
mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, png(sheet));
console.log(values.out);
