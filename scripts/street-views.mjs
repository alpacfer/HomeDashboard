// Finds places worth looking from. Plays the street with no camera and keeps where everybody
// goes, tries thousands of places for a camera in one part of the street, and draws those that
// nearly always have somebody in them, that see far, and that have something close by as well.
// Which of them are beautiful is for whoever looks at the sheet: the numbers go into
// lib/street/camera/vistas.ts. No network, no server; about a minute.
//
//   npm run street:views -- crossing                 the best 24 of the crossing, numbered
//   npm run street:views -- --vistas                 every view there is in vistas.ts, begin and end
//   npm run street:views -- "[8,2,6,20,10,1]"        these, as x, z, height, look x, look z, height
//
//   --count 24           how many on the sheet
//   --tries 6000         how many are tried
//   --high 0.8,20        between which heights over the ground
//   --seed 1             other places are tried
//   --light day          day, night, dawn or dusk
//   --weather clear      a condition
//   --columns 4
//   --out <file.png>     defaults to screenshots/street-views.png
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { createFrame } from '../lib/shared/pixel.ts';
import { Clearance } from '../lib/street/camera.ts';
import { aim } from '../lib/street/camera/framing.ts';
import { placeOf, places } from '../lib/street/camera/journey.ts';
import { land } from '../lib/street/land.ts';
import { PlateMaker, StreetView } from '../lib/street/render.ts';
import { project } from '../lib/street/talk/place.ts';
import { printHelp } from './lib/browser.mjs';
import { png } from './lib/png.mjs';
import { openStreet } from './lib/street-play.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  count: { type: 'string', default: '24' }, tries: { type: 'string', default: '6000' }, high: { type: 'string', default: '0.8,20' }, seed: { type: 'string', default: '1' }, vistas: { type: 'boolean' },
  light: { type: 'string', default: 'day' }, weather: { type: 'string', default: 'clear' }, columns: { type: 'string', default: '4' }, out: { type: 'string', default: 'screenshots/street-views.png' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help || (!positionals.length && !values.vistas)) { await printHelp(import.meta.url); process.exit(0); }

const MINUTES = 8, EVERY = 2, play = await openStreet({ seed: 3, filmed: false, light: values.light, weather: values.weather });
let state = Number(values.seed) * 7919;
const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296), between = (a, b) => a + (b - a) * random();
const LIVES = new Set(['walker', 'bike', 'car', 'bus']), moments = [];
let last = new Map(), actors;
const place = positionals.length && !positionals[0].startsWith('[') ? placeOf(positionals.join(' ')) : undefined;
if (positionals.length && !place && !positionals[0].startsWith('[')) throw new Error('One of: ' + places.map(({ name }) => name).join(', '));
for (let i = 0; i < (place ? MINUTES * 60 : 20) * 30; i++) {
  ({ actors } = play.advance(i / 30));
  if (i % (EVERY * 30) || i < 300) continue;
  const now = [], before = new Map();
  for (const a of actors) {
    const kind = a.kind, was = a.key && last.get(a.key);
    if (a.key) before.set(a.key, { x: a.x, z: a.z });
    if (LIVES.has(kind) && (kind === 'walker' || (was && Math.hypot(a.x - was.x, a.z - was.z) > 0.6))) now.push({ x: a.x, z: a.z, y: land(a.x, a.z) + (a.y ?? 0), high: kind === 'bus' ? 3 : kind === 'walker' || kind === 'bike' ? 1.8 : 1.5, long: a.length ?? 0.5, kind });
  }
  last = before;
  moments.push(now);
}
const scene = play.moment(20), view = new StreetView(2), maker = new PlateMaker(() => play.street.block);
view.doubled = false;
view.follow(values.light, play.street.block, actors, scene.weather, 1);
const space = new Clearance(play.street.block, view.afar);
while (!space.ready());

// How much of the time somebody is to be seen, how many, and how large.
function life(camera) {
  let some = 0, sum = 0, close = 0;
  for (const moment of moments) {
    let here = 0;
    for (const { x, z, y, high, long, kind } of moment) {
      const dx = x - camera.x, dz = z - camera.z;
      if (dx * dx + dz * dz > 5000) continue;
      // It is not in the way of anybody.
      if (dx * dx + dz * dz < 5 && camera.height < y + high + 1) close++;
      const at = project(camera, x, z, y + 0.6 * high), size = Math.max(high, 0.5 * long) * at.size;
      if (at.far < 2 || size < 6 || at.x < 30 || at.x > 290 || at.y < 20 || at.y > 165) continue;
      if (space.reach(camera.x, camera.z, camera.height, x, z, y + 0.6 * high) < 0.95) continue;
      // Not one in the corner, and people are more to look at than cars.
      const middle = 1 - 0.6 * Math.hypot((at.x - 160) / 160, (at.y - 95) / 90);
      here += middle * Math.min(1, size / 30) * (kind === 'walker' ? 1.6 : kind === 'car' ? 0.8 : 1.3);
    }
    some += here > 0.12;
    sum += Math.min(4, here);
  }
  return { some: some / moments.length, sum: sum / moments.length, close };
}
// How far one sees, over nine rays of the picture: something near and something far.
function depth(camera) {
  const rays = [];
  for (const u of [-0.32, -0.16, 0, 0.16, 0.32]) {
    const angle = camera.angle - u * 1.6, far = 70, x = camera.x - far * Math.sin(angle), z = camera.z - far * Math.cos(angle);
    rays.push(far * space.reach(camera.x, camera.z, camera.height, x, z, Math.max(land(x, z) + 1.5, camera.height - far * Math.tan(Math.min(0.35, camera.pitch)))));
  }
  return { most: Math.max(...rays), middle: rays[2], sides: Math.min(rays[0], rays[4]), least: Math.min(...rays) };
}
let list;
if (place) {
  const [low, high] = values.high.split(',').map(Number), found = [], near = moments.flat().filter((a) => Math.hypot(a.x - place.x, a.z - place.z) < place.r);
  const tries = Number(values.tries);
  for (let i = 0; i < tries; i++) {
    const angle = between(0, 2 * Math.PI), r = place.r * Math.sqrt(random()) * 1.05, x = place.x + r * Math.cos(angle), z = place.z + r * Math.sin(angle), up = low * (high / low) ** random();
    if (!space.free(x, z, land(x, z) + up, 0.9)) continue;
    // Somebody who was there once is what it looks at, from a good way off.
    const one = near[Math.floor(random() * near.length)];
    if (!one) break;
    const far = Math.hypot(one.x - x, one.z - z);
    if (far < 7 || far > 42) continue;
    const camera = aim(x, z, up, one.x + between(-4, 4), one.z + between(-4, 4), between(0.4, 2.2));
    if (camera.pitch > 0.62) continue;
    const { some, sum, close } = life(camera);
    if (some < 0.45 || close > 1) continue;
    const seen = depth(camera), score = 2.2 * some + 0.55 * sum + 0.5 * Math.min(1, seen.middle / 45) + 0.35 * (seen.most > 55) + 0.35 * (seen.sides > 4 && seen.sides < 18) - 0.8 * (seen.least < 2.5) + 0.25 * (up < 3) - 0.5 * Math.max(0, camera.pitch - 0.35);
    found.push({ camera, up, some, sum, score, look: [one.x, one.z], numbers: [x, z, up, x - far * Math.sin(camera.angle), z - far * Math.cos(camera.angle), 0] });
  }
  found.sort((a, b) => b.score - a.score);
  // Not the same view twice.
  list = [];
  // As many from the height of somebody's eyes as from a balcony and from over the roofs.
  const bands = [[0, 2.6], [2.6, 7], [7, 99]].map(([a, b]) => found.filter(({ up }) => up >= a && up < b));
  for (const band of bands) for (const one of band) if (list.length < (Number(values.count) * (bands.indexOf(band) + 1)) / 3 && list.every(({ camera: { x, z, angle, height } }) => Math.hypot(x - one.camera.x, z - one.camera.z, 2 * (height - one.camera.height)) + 14 * Math.abs(Math.sin((angle - one.camera.angle) / 2)) > 11)) list.push(one);
} else if (values.vistas) {
  const { vistas } = await import('../lib/street/camera/vistas.ts');
  list = vistas.filter(({ place: name }) => !positionals.length || name === positionals[0]).flatMap(({ name, from, to }) => [from, to].map((view) => ({ camera: aim(...view), label: name })));
} else list = positionals.map((text) => ({ camera: aim(...JSON.parse(text)) }));

const W = 320, H = 180, columns = Math.min(list.length, Number(values.columns)), sheet = createFrame(W * columns, H * Math.ceil(list.length / columns)), target = new Uint32Array(sheet.data.buffer);
list.forEach(({ camera, some, sum, score, label, numbers }, k) => {
  view.follow(values.light, play.street.block, actors, scene.weather, k + 2);
  const frame = view.show(maker.make({ ...view.order(camera, k + 2), id: k + 2, zoom: 1 }), actors), step = frame.width / W, from = new Uint32Array(frame.data.buffer, frame.data.byteOffset, frame.width * frame.height), corner = Math.floor(k / columns) * H * sheet.width + (k % columns) * W;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) target[corner + y * sheet.width + x] = from[y * step * frame.width + x * step];
  const more = numbers ? numbers.map((n) => +n.toFixed(1)).join(', ') : '';
  console.log(String(k).padStart(3), label ?? '', some === undefined ? '' : `there ${(100 * some).toFixed(0)} %, ${sum.toFixed(2)}, ${score.toFixed(2)}`, more);
});
mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, png(sheet));
console.log(values.out);
