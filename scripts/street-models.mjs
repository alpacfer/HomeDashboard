// The street's models, each on flat ground, as the page draws them. See
// docs/DEBUGGING.md. A frame of the street shows a sign for a second and from one
// side; this shows it near and far, turned, by day and by night, as one PNG.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { Model, StreetView } from '../lib/street/render.ts';
import { viewpoints } from '../lib/street/camera/director.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { asBicycle, riders } from '../lib/street/model/bicycles.ts';
import * as furniture from '../lib/street/model/furniture.ts';
import { mechanics, medics, otherMechanics } from '../lib/street/model/crews.ts';
import { walker } from '../lib/street/model/people.ts';
import { bollard, kinds, roadSigns, sign } from '../lib/street/model/signs.ts';
import { buses } from '../lib/street/model/trucks.ts';
import { asCar, motorwayCars } from '../lib/street/model/vehicles.ts';
import { Street, streetDemo } from '../lib/street/street.ts';
import { CREW, LOOKS, POSE } from '../lib/street/who.ts';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { createFrame } from '../lib/shared/pixel.ts';
import { png } from './lib/png.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  light: { type: 'string', default: 'day' }, weather: { type: 'string', default: 'clear' }, seconds: { type: 'string', default: '40' },
  seed: { type: 'string', default: '0' }, columns: { type: 'string', default: '2' }, half: { type: 'boolean' },
  out: { type: 'string' }, help: { type: 'boolean' },
} });
const quarter = Math.PI / 2;
const put = (mesh, x, z = 0, angle = 0) => ({ mesh, x, y: 0, z, angle });
const ride = () => ({ speed: 0, distance: 0, curvature: 0, pitch: 0, roll: 0 });
const wheeled = (paint, x, angle, more) => {
  const a = { paint, x, y: 0, z: 0, angle, ride: ride(), ...more };
  asCar(a);
  return a;
};
const cyclist = (rider, step, x, angle) => {
  const a = { x, y: 0, z: 0, angle, step, ride: { ...ride(), speed: 5, distance: step / 3 } };
  asBicycle(a, riders[rider][step], rider);
  return a;
};
const row = (list, gap, make) => list.map((item, i) => make(item, (i - (list.length - 1) / 2) * gap, i));
const from = (x, height, z, look) => [x, z, height, 0, 0, look];
// What a sheet holds: a camera, the actors, and what is drawn into the block.
const sheets = {
  cars: () => [
    ...[[0, 1, 2, 3], [4, 5, 6, 7], [14, 15, 10, 12]].map((paints) => [from(0, 3, 9.5, 0.6), row(paints, 4.4, (p, x) => wheeled(p, x, 0.6))]),
    [from(0, 3, 9.5, 0.6), row([0, 1, 4, 14], 4.4, (p, x) => wheeled(p, x, 0.6 + Math.PI, { braking: true, turning: true }))],
    [from(0, 1.4, 7, 0.8), [wheeled(1, -2.4, quarter + 0.2), wheeled(4, 2.4, 0.2 - quarter)]],
    [from(0, 5, 26, 0.6), row([0, 1, 2, 3, 4, 5, 6, 7], 4.6, (p, x) => wheeled(p, x, 0.6))],
  ],
  trucks: () => [...[...buses.values()].slice(0, 2).map((bus, i) => [from(0, 3.4, 14, 1.2), [put(bus, 0, 0, 0.5 + i * Math.PI)]]),
    [from(0, 7, 14, 1), row([16, 17], 9, (i, x) => put(motorwayCars[i], x, 0, 0.9))],
    [from(0, 6, 30, 1), row([16, 17, 0, 3], 7, (i, x) => put(motorwayCars[i], x, 0, 0.7))]],
  // All 64 by eights, from both sides. Then a walk, every pose, and the crews at work.
  people: () => {
    const line = (list, camera, gap, angle) => [camera, row(list, gap, ([who, step], x) => put(walker(who, step), x, 0, angle))];
    const near = from(0, 1.6, 6.4, 0.95), eight = (first, step) => Array.from({ length: 8 }, (_, i) => [first + i, step ?? [8, 0, 8, 1, 8, 6, 8, 3][i]]);
    const all = [0, 8, 16, 24, 32, 40, 48, 56], still = Object.entries(POSE).filter(([name]) => name !== 'walk').flatMap(([name, step]) => name === 'eat' ? [step, step + 3] : [step]);
    const crew = (cast, steps, angle) => [near, row(steps, 1.35, (step, x) => put(cast[step], x, 0, angle))];
    return [
      ...all.flatMap((first) => [line(eight(first), near, 1.2, 0.7 - quarter), line(eight(first), near, 1.2, 0.5 + quarter)]),
      ...[0, 14, 48, 50].map((who) => line([0, 1, 2, 3, 4, 5, 6, 7].map((step) => [who, step]), near, 1.2, 0)),
      ...[4, 22, 49, 57].flatMap((who) => [still.slice(0, 7), still.slice(7)].map((steps) => line(steps.map((step) => [who, step]), near, 1.35, -0.5))),
      // On a bench, two and two in talk, and what the crews have in front of them.
      ...[quarter + 0.5, 0.35].map((angle) => [from(0, 1.6, 6.4, 0.85), row([12, 4, 35, 49, 57, 52], 0.72, (who, t) => put(walker(who, POSE.sit), -t * Math.sin(angle), t * Math.cos(angle), angle)), (m) => {
        const bench = m.at(0, 0, 0, angle);
        bench.box(-0.24, 0.36, -2.2, 0.48, 0.09, 4.4, 0x96673f);
        bench.box(-0.3, 0.55, -2.2, 0.06, 0.35, 4.4, 0x96673f);
      }]),
      [near, row([[2, 11], [45, 56], [50, 38], [22, 18]], 1.9, ([one, two], x, i) => [put(walker(one, i % 2 ? POSE.tell : POSE.listen), x - 0.45), put(walker(two, i % 2 ? POSE.listen : POSE.tell), x + 0.45, 0, Math.PI)]).flat()],
      [from(0, 1.8, 7.2, 0.9), [put(mechanics[CREW.carry + 1], -3.2), { ...put(furniture.crate, -2.4), y: 0.64 }, put(mechanics[CREW.work], -0.9), wheeled(4, 1.2, Math.PI), put(otherMechanics[CREW.push + 1], 3.9, 0, Math.PI)]],
      ...[medics, mechanics, otherMechanics].flatMap((cast) => [crew(cast, [0, 3, CREW.stand, CREW.push, CREW.push + 3], -0.4), crew(cast, [CREW.work, CREW.work + 1, CREW.carry, CREW.carry + 3], -0.4)]),
    ];
  },
  // Everybody at the sizes they mostly have, and what a device that falls behind draws.
  crowd: () => [...[12, 20, 30, 40].map((away) => [mesh => mesh, away]), [(mesh) => mesh.distant, 12], [(mesh) => mesh.distant, 40]].map(([version, away]) =>
    [from(0, 1.2 + away * 0.22, away, 1), Array.from({ length: LOOKS }, (_, who) =>
      put(version(walker(who, who % 3 ? who % 8 : 8)), (who % 16 - 7.5) * 1.1 * Math.max(0.8, away / 26), (1.5 - (who >> 4)) * away * 0.1, who % 2 ? 0.4 : Math.PI - 0.5))]),
  bicycles: () => Array.from({ length: riders.length / 4 }, (_, i) => i * 4).flatMap((first) => [0.4, 0.4 - 2 * quarter].map((angle) =>
    [from(0, 1.7, 5.5, 0.9), row([0, 1, 2, 3], 2.2, (r, x) => cyclist(first + r, r * 2, x, angle))])),
  signals: () => [
    [from(0, 2.2, 7, 2.4), row(furniture.lamps, 2, (mesh, x) => put(mesh, x, 0, 0.3))],
    [from(0, 2.2, 7, 2.4), row([0, 1.2, 2.2, Math.PI], 2, (angle, x) => put(furniture.lamps[3], x, 0, angle))],
    [from(0, 3, 26, 2.4), row(furniture.lamps, 4, (mesh, x) => put(mesh, x, 0, 0.3))],
    [from(4, 4.2, 14, 1.4), row([furniture.stump, furniture.deadSignal, furniture.crate, furniture.jump], 2.4, (mesh, x) => put(mesh, x, 0, 0.4))],
  ],
  signs: () => {
    const all = (list, gap, angle) => (m) => row(list, gap, (kind, x) => {
      const p = m.at(x, 0, 0, Math.PI + angle);
      p.box(-0.08, 0, -0.08, 0.16, 5, 0.16, 0x676b75);
      sign(p, kind, 2.4);
    });
    const small = kinds.filter((kind) => !['south', 'north', 'street'].includes(kind));
    return [
      [from(0, 2.4, 8, 2.4), [], all(small, 1.5, 0.3)], [from(0, 2.4, 8, 2.4), [], all(['south', 'north', 'street'], 3.6, 0.2)],
      [from(0, 2.4, 24, 2.4), [], all(kinds, 3, 0.3)], [from(0, 2.4, 45, 2.4), [], all(kinds, 5, 0.3)],
      [from(0, 2, 6, 0.9), row([0.4, 1.6, 3.2, 4.6], 1.6, (angle, x) => put(bollard, x, 0, angle))],
      [[12, -80, 2, 16, -47, 0], [], (m) => roadSigns(m, [])],
    ];
  },
  furniture: () => [
    ...[0.35, Math.PI + 0.35].map((angle) => [from(0, 1.9, 9, 1.6), [], (m) => furniture.shelter(m.at(0, 0, 0, angle), false, light === 'night')]),
    ...[[12, 4.5], [40, 5]].map(([z, look]) => [from(0, 2, z, look), [], (m) => row([0, 1, 2.2, Math.PI], z / 4, (angle, x) => {
      const p = m.at(x, 0, 0, angle);
      furniture.lampPost(p, light === 'night');
      if (light === 'night') p.light(2.92, 7.56, 0);
    })]),
  ],
};
if (values.help || !positionals.length) {
  console.log(`npm run street:models -- <${Object.keys(sheets).join('|')}> [options]
npm run street:models -- views 0 7 "[9,1,5.5,-14,-23,3.8]"   the street itself, from
                     cameras of camera/director.ts by number, or [x, z, height, look x, look z, look height]
  --light day        day, night, dawn or dusk
  --weather clear    a condition
  --seconds 40       for views: how long the street has run
  --seed 0
  --columns 2
  --half             320 x 180, as on a device that falls behind
  --out file.png     defaults to screenshots/street-models.png
No network or server.`);
  process.exit(0);
}
const [name, ...rest] = positionals, { light } = values, zoom = values.half ? 2 : 1, columns = Number(values.columns);
const epoch = Date.parse('2026-12-19T14:30:25Z'), instant = new Date(epoch);
const weather = forecastView(demoWeatherHours(instant, values.weather), instant);
const aim = ([x, z, height, tx, tz, ty]) => {
  const angle = Math.atan2(x - tx, z - tz);
  return { x, z, height, angle, c: Math.cos(angle), s: Math.sin(angle), pitch: Math.atan2(height - ty, Math.hypot(tx - x, tz - z)) };
};

// Every picture of the sheet: a camera, a block and its actors.
function street() {
  const run = new Street(Number(values.seed)), transit = streetDemo(demoTransitData(epoch));
  let world;
  for (let i = 0; i <= Number(values.seconds) * 30; i++)
    world = run.advance({ seconds: i / 30, now: epoch + i * 1000 / 30, time: epoch + i * 1000 / 30, weather, transit, light });
  const block = neighbourhood(light === 'night', []);
  return rest.map((at) => [at.startsWith('[') ? JSON.parse(at) : viewpoints[Number(at)], world.actors, block, world.seconds]);
}
function flat() {
  if (!sheets[name]) throw Error('No such sheet: ' + name);
  return sheets[name]().map(([camera, actors, draw]) => {
    const block = [];
    new Model(block).floor(-60, 0, -60, 120, 120, 0x777078);
    draw?.(new Model(block));
    return [camera, actors, block, 1];
  });
}
const pictures = name === 'views' ? street() : flat(), W = 640, H = 360;
const sheet = createFrame(W * columns, H * Math.ceil(pictures.length / columns)), target = new Uint32Array(sheet.data.buffer);
pictures.forEach(([camera, actors, block, seconds], k) => {
  const frame = new StreetView(zoom).draw(aim(camera), light, block, actors, weather, seconds);
  const pixels = new Uint32Array(frame.data.buffer), corner = Math.floor(k / columns) * H * W * columns + (k % columns) * W;
  for (let y = 0; y < H; y++) target.set(pixels.subarray(y * W, y * W + W), corner + y * W * columns);
});
const out = values.out ?? 'screenshots/street-models.png';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, png(sheet));
console.log(out);
