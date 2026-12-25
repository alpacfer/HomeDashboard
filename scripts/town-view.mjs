// The town between the square and the Lidl from any place, as one PNG, without a street
// that runs: what the page would show from there. See docs/DEBUGGING.md.
//
//   npm run town:view -- "[-216,-60,2,-270,-100,1.5]" "[...]"   [x, z, height, look x, look z, look height]
//   --light day        day, night, dawn or dusk
//   --weather clear    a condition
//   --columns 2
//   --plate            As a camera sees it that moves, and not one that stands still.
//   --count            How many faces every tile has, instead of a picture.
//   --out file.png     defaults to screenshots/town.png
// No network or server.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { aim } from '../lib/street/camera/framing.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { PlateMaker, StreetView } from '../lib/street/render.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { createFrame } from '../lib/shared/pixel.ts';
import { printHelp } from './lib/browser.mjs';
import { png } from './lib/png.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  light: { type: 'string', default: 'day' }, weather: { type: 'string', default: 'clear' }, columns: { type: 'string', default: '2' },
  count: { type: 'boolean' }, plate: { type: 'boolean' }, out: { type: 'string', default: 'screenshots/town.png' }, help: { type: 'boolean', short: 'h' },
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
const W = 640, H = 360, instant = new Date('2026-12-19T14:30:25Z');
const weather = forecastView(demoWeatherHours(instant, values.weather), instant), view = new StreetView(1), maker = new PlateMaker(() => home);
const sheet = createFrame(W * Math.min(columns, positionals.length), H * Math.ceil(positionals.length / columns)), target = new Uint32Array(sheet.data.buffer);
positionals.map((text) => JSON.parse(text)).forEach(([x, z, height, tx, tz, ty], k) => {
  const camera = aim(x, z, height, tx, tz, ty);
  let frame;
  if (values.plate) {
    view.follow(light, home, [], weather, k + 1);
    frame = view.show(maker.make({ ...view.order(camera, k + 1), id: k + 1, zoom: 1 }), []);
  } else frame = view.draw(camera, light, home, [], weather, k + 1);
  const pixels = new Uint32Array(frame.data.buffer), corner = Math.floor(k / columns) * H * sheet.width + (k % columns) * W;
  for (let y = 0; y < H; y++) target.set(pixels.subarray(y * W, y * W + W), corner + y * sheet.width);
});
mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, png(sheet));
console.log(values.out);
