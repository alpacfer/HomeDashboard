// What the camera at / tells, without waiting in front of it: plays the page in Node, says
// which shot is on when and what goes on out in the town meanwhile, and puts pictures of it
// on one PNG. At the end it says how long the shots were and how the time was shared out.
// No network, no server; ten minutes of street take about a minute and a half.
//
//   npm run street:film                              ten minutes, a picture every 10 seconds
//   npm run street:film -- --town --every 3          only what is seen out in the town
//   npm run street:film -- --shot cab --seconds 300  one way of filming, whenever there is one
//
//   --seconds 600        how long
//   --after 0            nothing is drawn or told before this second, which goes much faster
//   --until <shot>       nor before that shot is on for the first time
//   --seed 0             which session: every one has other people and other shots
//   --time 15:30         when it begins, in Copenhagen
//   --light day          day, night, dawn or dusk
//   --weather clear      a condition
//   --shot <name>        as ?shot= on the page
//   --every 10           seconds between two pictures; 0 for the list alone
//   --town               no pictures of the square
//   --talk               all that is said and thought, and a picture of each instead of every so often
//   --often              one after the other, not every two minutes: to see many of them
//   --columns 4
//   --out <file.png>     defaults to screenshots/street-film.png
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { forecastView } from '../lib/data/forecast-view.ts';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { createFrame } from '../lib/shared/pixel.ts';
import { EDGE } from '../lib/street/land.ts';
import { populationOf, railwayOf } from '../lib/street/model.ts';
import { Street, streetDemo } from '../lib/street/street.ts';
import { atVangede } from '../lib/street/camera/shown.ts';
import { spoken } from '../lib/street/talk/words.ts';
import { printHelp } from './lib/browser.mjs';
import { png } from './lib/png.mjs';

const { values } = parseArgs({ options: {
  seconds: { type: 'string', default: '600' }, after: { type: 'string', default: '0' }, until: { type: 'string' }, seed: { type: 'string', default: '0' }, time: { type: 'string', default: '15:30' },
  light: { type: 'string', default: 'day' }, weather: { type: 'string', default: 'clear' }, shot: { type: 'string' },
  every: { type: 'string', default: '10' }, town: { type: 'boolean' }, talk: { type: 'boolean' }, often: { type: 'boolean' }, columns: { type: 'string', default: '4' },
  out: { type: 'string', default: 'screenshots/street-film.png' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help) { await printHelp(import.meta.url); process.exit(0); }

const FPS = 30, W = 320, H = 180, every = Number(values.every);
// A Friday in winter, when Copenhagen is an hour ahead.
const START = Date.parse(`2026-12-18T${values.time}:20+01:00`);
const street = new Street(Number(values.seed), true, false, { shot: values.shot }), film = street.live, { director } = film;
const weather = forecastView(demoWeatherHours(new Date(START), values.weather), new Date(START));
street.talks.voices.often = !!values.often;
const pictures = [], takes = [], clock = (t) => `${String(Math.floor(t / 60)).padStart(3)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
let transit, heard, shown, told = '', taken = -Infinity, late = 0, longest = 0;
// An hour is long enough to wait for anything.
let begins = Number(values.after) * FPS, waits = !!values.until;
for (let i = 0; i < Math.min(3600 * FPS, begins + Number(values.seconds) * FPS); i++) {
  const t = i / FPS, now = START + t * 1000;
  if (!transit || now - transit.generatedAt > 110_000) transit = streetDemo(demoTransitData(now));
  const moment = { seconds: t, now, time: now, weather, transit, light: values.light };
  if (i < begins || waits) {
    street.advance(moment);
    if (i >= begins && waits && director.shot === values.until) [begins, waits] = [i + 1, false];
    else if (waits) begins = Math.max(begins, i + 1);
    continue;
  }
  const { world } = street.paint(moment, false);
  longest = Math.max(longest, (late = world ? 0 : late + 1));
  const { outings } = populationOf(street.physics), { trains } = railwayOf(street.physics);
  const news = [...outings.map((o) => `${o.key} by ${o.by} ${o.leg}`), ...trains.map((train) => `${train.key} ${train.doing}`)].join(', ');
  if (news !== told) console.log(`${clock(t)}      ${(told = news) || 'nobody is out in the town'}`);
  const camera = film.seen, out = camera && camera.x < EDGE, key = director.shot + ' ' + director.takes;
  if (camera && key !== shown) console.log(`${clock(t)}  ${director.shot}${out ? ', in the town' : ''}`);
  if (camera) {
    if (key !== shown) takes.push({ name: director.shot, frames: 0, out: 0, there: 0 });
    takes.at(-1).frames++;
    takes.at(-1).out += out ? 1 : 0;
    takes.at(-1).there += atVangede(camera.x, camera.z) ? 1 : 0;
    shown = key;
  }
  const { speech } = street.talks.voices, line = speech?.line, all = line && spoken(line, speech.age) === line.words.length;
  if (values.talk) {
    if (!line || !world || line === heard || !all) continue;
    heard = line;
    console.log(`${clock(t)}      ${speech.who} ${speech.kind === 'say' ? 'says' : 'thinks'}: ${line.words.map((word) => word.map(({ text }) => text).join('')).join(' ')}`);
  }
  if (!every || !world || (!values.talk && t - taken < every) || (values.town && !out)) continue;
  taken = t;
  // Every other pixel of every other row will do on a sheet.
  const small = new Uint32Array(W * H), from = new Uint32Array(world.data.buffer, world.data.byteOffset, world.width * world.height), step = world.width / W;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) small[y * W + x] = from[y * step * world.width + x * step];
  pictures.push(small);
}
if (takes.length > 2) {
  // The last one was cut off by the end.
  const lengths = takes.slice(0, -1).map(({ frames }) => frames / FPS).sort((a, b) => a - b), all = takes.reduce((sum, { frames }) => sum + frames, 0), names = new Map();
  for (const { name, frames } of takes) names.set(name, (names.get(name) ?? 0) + frames / all);
  console.log(`${takes.length} shots of ${lengths[0].toFixed(0)} to ${lengths.at(-1).toFixed(0)} s, half of them over ${lengths[lengths.length >> 1].toFixed(0)}; ${Math.round((100 * takes.reduce((sum, { out }) => sum + out, 0)) / all)} % of the time out in the town, ${Math.round((100 * takes.reduce((sum, { there }) => sum + there, 0)) / all)} % of it all at the station and the Lidl.`);
  console.log([...names].sort((a, b) => b[1] - a[1]).map(([name, share]) => `${name} ${Math.round(100 * share)} %`).join(', '));
}
console.log(longest ? `The picture stood still for ${longest} frames once.` : 'Every frame had its picture.');
if (pictures.length) {
  const columns = Math.min(Number(values.columns), pictures.length), sheet = createFrame(W * columns, H * Math.ceil(pictures.length / columns)), target = new Uint32Array(sheet.data.buffer);
  target.fill(0xff000000);
  pictures.forEach((small, k) => {
    for (let y = 0; y < H; y++) target.set(small.subarray(y * W, (y + 1) * W), (Math.floor(k / columns) * H + y) * sheet.width + (k % columns) * W);
  });
  mkdirSync(dirname(values.out), { recursive: true });
  writeFileSync(values.out, png(sheet));
  console.log(values.out);
}
