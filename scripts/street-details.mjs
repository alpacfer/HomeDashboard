// The small things of the street, each on flat ground, as the page draws them: near and
// from further off, in both of their forms, as one PNG. See docs/DETAILS.md.
//
//   npm run street:details                      every one of them
//   npm run street:details -- bin letterBox     only these, with more of each
//   npm run street:details -- --at "[-592,-440,2,-592,-450,1.5]"   the town from a place, with
//                      the small things as the page has them: [x, z, height, look x, look z, look
//                      height], and several of these one after the other
//   --bare             the same without them
//   --plate            As a camera sees it that moves, and not one that stands still.
//   --light day        day, night, dawn or dusk
//   --count            How many faces each has in either form, instead of a picture.
//   --out file.png     defaults to screenshots/street-details.png
// No network or server.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { aim } from '../lib/street/camera/framing.ts';
import { draw } from '../lib/street/model/details.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { kinds, sizes } from '../lib/street/town/details.ts';
import { Model, PlateMaker, StreetView } from '../lib/street/render.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { createFrame } from '../lib/shared/pixel.ts';
import { printHelp } from './lib/browser.mjs';
import { png } from './lib/png.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  light: { type: 'string', default: 'day' }, at: { type: 'string', multiple: true }, bare: { type: 'boolean' }, plate: { type: 'boolean' }, count: { type: 'boolean' }, out: { type: 'string', default: 'screenshots/street-details.png' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help) { await printHelp(import.meta.url); process.exit(0); }
const names = positionals.length ? positionals : kinds, night = values.light === 'night';
for (const name of names) if (!sizes[name]) throw Error('No such thing: ' + name + '. There are ' + kinds.join(', '));
const faces = (name, rich, seed) => {
  const mesh = [];
  draw(new Model(mesh), name, seed, rich, night);
  return mesh.length;
};
if (values.count) {
  const mean = (name, rich) => (Array.from({ length: 40 }, (_, i) => faces(name, rich, i * 977 + 3)).reduce((a, b) => a + b) / 40).toFixed(0);
  for (const name of names) console.log(name.padEnd(14), 'ring', sizes[name].ring, ' near', mean(name, true).padStart(4), ' plain', mean(name, false).padStart(4));
  process.exit(0);
}
if (values.at) {
  const home = neighbourhood(night), W = 640, H = 360, all = values.at.map((text) => JSON.parse(text)), two = Math.min(2, all.length);
  if (values.bare) home.close = undefined;
  const instant = new Date('2026-12-19T14:30:25Z'), weather = forecastView(demoWeatherHours(instant, 'clear'), instant), view = new StreetView(1), maker = new PlateMaker(() => home);
  const sheet = createFrame(W * two, H * Math.ceil(all.length / two)), target = new Uint32Array(sheet.data.buffer);
  all.forEach(([x, z, height, tx, tz, ty], k) => {
    const camera = aim(x, z, height, tx, tz, ty), t = k + 1;
    let frame;
    if (values.plate) {
      view.follow(values.light, home, [], weather, t);
      frame = view.show(maker.make({ ...view.order(camera, t), id: t, zoom: 1 }), []);
    } else frame = view.draw(camera, values.light, home, [], weather, t);
    const pixels = new Uint32Array(frame.data.buffer), corner = Math.floor(k / two) * H * sheet.width + (k % two) * W;
    for (let y = 0; y < H; y++) target.set(pixels.subarray(y * W, y * W + W), corner + y * sheet.width);
  });
  mkdirSync(dirname(values.out), { recursive: true });
  writeFileSync(values.out, png(sheet));
  console.log(values.out);
  process.exit(0);
}
// A strip for each: three of them close by, then the same three plain, both as they are at
// the distance where one takes over from the other.
const W = 320, H = 150, COLUMNS = positionals.length ? 2 : 4, instant = new Date('2026-12-19T14:30:25Z');
const weather = forecastView(demoWeatherHours(instant, 'clear'), instant), view = new StreetView(1);
const sheet = createFrame(W * COLUMNS, H * Math.ceil(names.length / COLUMNS)), target = new Uint32Array(sheet.data.buffer);
names.forEach((name, k) => {
  const { w, h, d } = sizes[name], size = Math.max(h * 1.5, w * 1.2, 0.7), mesh = [], m = new Model(mesh);
  m.floor(-40, 0, -40, 80, 80, 0x6f8a4a);
  for (const [i, rich] of [true, true, false, false].entries()) draw(m.at((i - 1.5) * Math.max(w * 1.25, 0.6), 0, 0, 0.45 - 0.2 * i), name, 31 + 977 * (i % 2), rich, night);
  const wide = Math.max(w * 1.25, 0.6) * 4.4, far = Math.max((wide * 386) / W, (size * 386) / H, 1.2) + d / 2;
  const frame = view.draw(aim(0, far, far * 0.28 + h * 0.4, 0, 0, h * 0.42), values.light, mesh, [], weather, 1), pixels = new Uint32Array(frame.data.buffer);
  const corner = Math.floor(k / COLUMNS) * H * sheet.width + (k % COLUMNS) * W;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) target[corner + y * sheet.width + x] = x === 0 || y === 0 ? 0xff202020 : pixels[(y + (360 - H) / 2) * 640 + x + (640 - W) / 2];
});
mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, png(sheet));
console.log(values.out + ': ' + names.join(', '));
