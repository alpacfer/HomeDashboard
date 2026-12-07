// A filmstrip of the level: consecutive frames of one moment, cropped round the
// fox and laid out in a grid, as one PNG.
//
// A screenshot cannot show a movement, and thirty frames a second is too fast
// to judge one in the browser: whether a paw lands on the crate it vaults, or
// her head jumps a pixel between two poses, is only seen frame by frame. The
// level is pure (lib/level-world.ts steps it, lib/level-draw.ts paints it), so
// this needs no browser and no server: it plays the level in Node on the demo
// data and writes what it drew. One seed is one level, so a strip can be
// taken again after a change and compared.
//
//   npm run strip -- --pose vault            the first vault, from just before it
//   npm run strip -- --pose climb --nth 3    the third climb
//   npm run strip -- --at 12.4 --frames 36   from a second of the level
//   npm run strip -- --feature rooftops      one obstacle of the bag, on its own
//   npm run strip -- --sprites               every drawing of the fox, large
//   npm run strip -- --sprites --only climb,kong   only those whose names hold one of these
//
//   --pose <name>     Start where she first takes this pose (run, dash, vault,
//                     climb, roll, slide, hang, float, spin, surf, duck), or
//                     `air` for a plain jump.
//   --nth <n>         The nth time she takes it. Default 1.
//   --before <n>      Frames shown before that moment. Default 6.
//   --at <seconds>    Start at this second instead.
//   --wish <names>    Ask the generator for these by name, as ?wish= does:
//                     npm run strip -- --wish zip,tunnel,truck --pose hang
//   --hours <list>    The forecast hours instead of the demo's, as
//                     temperature:kind, for the weather that makes an hour:
//                     npm run strip -- --hours -6:clear,30:clear,8:cloudy --near cart
//   --days <list>     The week instead of the demo's, as high:kind, Monday first:
//                     npm run strip -- --days 6:clear,6:clear,20:snow --near whale
//   --time <HH:MM>    The Copenhagen time instead of 18:42, as ?time= does:
//                     npm run strip -- --time 23:30 --pose tiptoe
//   --near <kind>     Start where a prop of this kind (pond, cart, boat,
//                     snowball...) first comes within 60 pixels of her.
//   --feature <name>  Lay this obstacle of FEATURES down at the very start of
//                     the level, before the first bus, and start there. The
//                     seed rolls what it is made of: its width, its skins.
//   --frames <n>      How many frames. Default 30.
//   --every <n>       Keep one frame in n. Default 1: every frame.
//   --seed <n>        The level. Default 7, which is the level ?at= holds.
//   --width, --height The crop, in level pixels. Default 96 x 76.
//   --columns <n>     Frames to a row. Default 5.
//   --scale <n>       Output pixels per level pixel. Default 3.
//   --out <file>      Default screenshots/strip.png.

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';
import * as art from '../lib/level-art.ts';
import { drawLevel } from '../lib/level-draw.ts';
import { levelFacts } from '../lib/level-facts.ts';
import { BASE, CAMERA_X, createLevel, FEATURES, LEVEL_HEIGHT, LEVEL_WIDTH, levelWish, STEP_SECONDS, stepLevel } from '../lib/level-world.ts';
import { createFrame, drawSprite, drawText, fillRect, FONT_SMALL } from '../lib/pixel.ts';
import { PALETTE } from '../lib/tv-art.ts';
import { demoTransitData } from '../lib/transit-demo.ts';
import { demoWeatherHours } from '../lib/weather-demo.ts';
import { forecastView } from '../lib/tv-script.ts';
import { pinnedNow } from '../lib/debug-flags.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.includes('--help')) {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(fileURLToPath(import.meta.url), 'utf8');
  console.log(source.split('\n\n')[0].split('\n').map(line => line.replace(/^\/\/ ?/, '')).join('\n') + '\n\n' + source.split('\n\n').slice(1, 4).join('\n\n').split('\n').map(line => line.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}
const flag = (name, fallback) => {
  const at = args.indexOf('--' + name);
  return at >= 0 && args[at + 1] !== undefined ? args[at + 1] : fallback;
};
const number = (name, fallback) => {
  const value = Number(flag(name, fallback));
  if (!Number.isFinite(value)) { console.error('--' + name + ' takes a number'); process.exit(1); }
  return value;
};

function png(frame) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(frame.width, 0);
  header.writeUInt32BE(frame.height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const stride = frame.width * 4, raw = Buffer.alloc((stride + 1) * frame.height);
  for (let y = 0; y < frame.height; y++) raw.set(frame.data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// One frame copied into another, every pixel a square `scale` across.
function blit(to, from, x0, y0, sx, sy, w, h, scale) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = sx + x, fy = sy + y;
    if (fx < 0 || fy < 0 || fx >= from.width || fy >= from.height) continue;
    const i = (fy * from.width + fx) * 4;
    fillRect(to, x0 + x * scale, y0 + y * scale, x0 + (x + 1) * scale, y0 + (y + 1) * scale, [from.data[i], from.data[i + 1], from.data[i + 2]]);
  }
}

const out = path.resolve(ROOT, flag('out', 'screenshots/strip.png'));
const scale = number('scale', 3);
let sheet;

if (args.includes('--sprites')) {
  // Every drawing the module exports that is a sprite, or a list or record of them.
  const found = [];
  const collect = (name, value) => {
    if (value && typeof value === 'object' && Array.isArray(value.pixels) && typeof value.originX === 'number') found.push([name, value]);
    else if (Array.isArray(value)) value.forEach((entry, index) => collect(name + ' ' + index, entry));
    else if (value && typeof value === 'object' && name.startsWith('HERO')) for (const [key, entry] of Object.entries(value)) collect(name + ' ' + key, entry);
  };
  for (const [name, value] of Object.entries(art)) if (name.startsWith('HERO') || name === 'DASH_GHOST') collect(name, value);
  const only = flag('only', '').toLowerCase().split(',');
  const shown = found.filter(([name]) => only.some(term => name.toLowerCase().includes(term)));
  const big = number('scale', 6), cellW = 40, cellH = 40, columns = number('columns', 6), rows = Math.ceil(shown.length / columns);
  sheet = createFrame(columns * cellW * big, rows * cellH * big);
  fillRect(sheet, 0, 0, sheet.width, sheet.height, PALETTE.sky);
  shown.forEach(([name, sprite], index) => {
    const cx = (index % columns) * cellW * big, cy = Math.floor(index / columns) * cellH * big;
    // The ground line her feet are on, and the grid's left edge.
    fillRect(sheet, cx, cy + 34 * big, cx + cellW * big, cy + 35 * big, PALETTE.green);
    fillRect(sheet, cx, cy, cx + 1, cy + cellH * big, PALETTE.white);
    drawSprite(sheet, sprite, cx + 10 * big, cy + (34 - (sprite.height - sprite.originY) + 1) * big, big);
    drawText(sheet, FONT_SMALL, name.replace('HERO_', '').replace('HERO ', ''), cx + 4, cy + 4, PALETTE.ink, { scale: 2 });
  });
  console.log(shown.length + ' drawings');
} else {
  const [hour, minute] = String(flag('time', '18:42')).split(':').map(Number);
  if (!(hour >= 0 && hour < 24 && minute >= 0 && minute < 60)) { console.error('--time takes HH:MM'); process.exit(1); }
  const AT = pinnedNow({ hour, minute }, new Date(Date.UTC(2026, 9, 4, 12)));
  const KINDS = ['clear', 'rain', 'snow', 'fog', 'heavy-rain', 'partly', 'cloudy'];
  const facts = {
    ...levelFacts({ transit: demoTransitData(AT.getTime()), ribbon: forecastView(demoWeatherHours(AT), AT).ribbon, days: null, now: AT.getTime() }),
    ...(flag('hours', null) ? {
      hours: flag('hours').split(',').map((entry, index) => {
        const [temperature, kind] = entry.split(':');
        return { clock: String(index * 3).padStart(2, '0') + ':00', temperature: Number(temperature), kind: kind ?? 'clear', night: false };
      }),
    } : {}),
    days: flag('days', null)
      ? flag('days').split(',').map((entry, index) => {
        const [high, kind] = entry.split(':');
        return { label: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'][index % 7], high: Number(high), low: Number(high) - 6, kind: kind ?? 'clear' };
      })
      : Array.from({ length: 7 }, (_, index) => ({ label: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'][index], high: Math.round(6 + Math.sin(index) * 5), low: -2 + index, kind: KINDS[index] })),
  };
  const seed = number('seed', 7), frames = number('frames', 30), every = number('every', 1), before = number('before', 6);
  const width = number('width', 96), height = number('height', 76), columns = number('columns', 5);
  const pose = flag('pose', null), near = flag('near', null), nth = number('nth', 1);
  const poseOf = level => level.pose === 'run' && level.airborne ? 'air' : level.pose;

  // A level, with one obstacle of the bag laid down ahead of everything if asked.
  const feature = flag('feature', null);
  if (feature && !FEATURES[feature]) { console.error('no obstacle "' + feature + '": ' + Object.keys(FEATURES).join(', ')); process.exit(1); }
  const begin = () => {
    const made = createLevel(seed);
    made.wish = levelWish('?wish=' + flag('wish', ''));
    if (!feature) return made;
    const flat = (x, w) => made.grounds.push({ x, w, top: BASE, skin: 'grass', night: false, hidden: false, thin: false, crumble: false, fall: 0 });
    // One that belongs to a backdrop is shown under it.
    if (FEATURES[feature].theme !== undefined) made.theme = FEATURES[feature].theme;
    const [length, seconds] = FEATURES[feature].build(made, 30, facts);
    flat(0, 30);
    flat(30 + length, 50);
    made.props.push({ kind: 'scenery', x: -400, w: 480 + length, theme: made.theme });
    made.genX = 80 + length;
    made.genT = seconds + 80 / 60;
    return made;
  };

  let first = Math.round(number('at', 0) / STEP_SECONDS);
  if (pose || near) {
    const scout = begin();
    let seen = 0, was = '', step = 0;
    const met = new Set();
    for (; step < 60 * 60 * 30 && seen < nth; step++) {
      stepLevel(scout, STEP_SECONDS, facts);
      if (near) {
        for (const prop of scout.props) if (prop.kind === near && !met.has(prop) && prop.x - scout.x < 60) { met.add(prop); seen++; }
        continue;
      }
      const now = poseOf(scout);
      if (now === pose && was !== pose) seen++;
      was = now;
    }
    if (seen < nth) { console.error(near ? 'no ' + near + ' comes ' + nth + ' time(s) in an hour' : 'she never takes the pose "' + pose + '" ' + nth + ' time(s) in an hour'); process.exit(1); }
    first = Math.max(0, step - 1 - before);
  }

  const level = begin(), picture = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  for (let step = 0; step < first; step++) stepLevel(level, STEP_SECONDS, facts);
  const shots = [];
  for (let index = 0; index < frames * every; index++) {
    stepLevel(level, STEP_SECONDS, facts);
    if (index % every) continue;
    drawLevel(picture, level, facts, { clock: '18:42', date: 'SUN 4 OCT', light: flag('sky', 'day') });
    shots.push({ data: new Uint8ClampedArray(picture.data), y: level.y, label: (first + index + 1) + ' ' + poseOf(level), x: Math.round(level.lead ?? 0) });
  }
  // One crop for the whole strip, so a rise and a fall are seen as one.
  const ys = shots.map(shot => shot.y).filter(y => y < LEVEL_HEIGHT);
  const middle = Math.round((Math.min(...ys) + Math.max(...ys)) / 2) - 8;
  const sx = CAMERA_X - Math.round(width * 0.45), sy = Math.max(0, Math.min(LEVEL_HEIGHT - height, middle - Math.round(height / 2)));
  const gap = 2, rows = Math.ceil(shots.length / columns);
  sheet = createFrame(columns * (width * scale + gap) + gap, rows * (height * scale + gap) + gap);
  fillRect(sheet, 0, 0, sheet.width, sheet.height, PALETTE.ink);
  shots.forEach((shot, index) => {
    const x0 = gap + (index % columns) * (width * scale + gap), y0 = gap + Math.floor(index / columns) * (height * scale + gap);
    blit(sheet, { width: LEVEL_WIDTH, height: LEVEL_HEIGHT, data: shot.data }, x0, y0, sx, sy, width, height, scale);
    drawText(sheet, FONT_SMALL, shot.label.toUpperCase(), x0 + 3, y0 + 3, PALETTE.white, { scale: 2, shadow: PALETTE.ink });
  });
  console.log(shots.length + ' frames from ' + (first * STEP_SECONDS).toFixed(2) + ' s, seed ' + seed);
}

await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, png(sheet));
console.log(path.relative(ROOT, out) + '  ' + sheet.width + ' x ' + sheet.height);
