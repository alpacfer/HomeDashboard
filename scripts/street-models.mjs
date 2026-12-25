// The street's models, each on flat ground, as the page draws them. See
// docs/DEBUGGING.md. A frame of the street shows a sign for a second and from one
// side; this shows it near and far, turned, by day and by night, as one PNG.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { Model, StreetView } from '../lib/street/render.ts';
import { viewpoints } from '../lib/street/camera/viewpoints.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { asBicycle, bikeBag, bikeOrder, carrier, left, riders, seated } from '../lib/street/model/bicycles.ts';
import { homeLeaf, sliding, windowLeaves } from '../lib/street/model/building.ts';
import * as furniture from '../lib/street/model/furniture.ts';
import { mechanics, medics, motorists, officers } from '../lib/street/model/crews.ts';
import { walker } from '../lib/street/model/people.ts';
import { bollard, kinds, roadSigns, sign } from '../lib/street/model/signs.ts';
import { asBus, lines } from '../lib/street/model/buses.ts';
import { beacon, carried, pickup, winch } from '../lib/street/model/rescue.ts';
import { asCar, blinkers, distantCars, doorPanel, motorwayCars } from '../lib/street/model/vehicles.ts';
import { garage, makes } from '../lib/street/chassis.ts';
import { Cast } from '../lib/street/physics.ts';
import { Street, streetDemo } from '../lib/street/street.ts';
import { CREW, LOOKS, POSE, SEAT } from '../lib/street/who.ts';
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
const [name, ...rest] = positionals, quarter = Math.PI / 2;
const put = (mesh, x, z = 0, angle = 0) => ({ mesh, x, y: 0, z, angle });
const ride = () => ({ speed: 0, distance: 0, curvature: 0, pitch: 0, roll: 0 });
const wheeled = (paint, x, angle, more) => {
  const a = { paint, x, y: 0, z: 0, angle, ride: ride(), ...more };
  asCar(a);
  return a;
};
// Somebody on a bicycle, or without a `step` just the bicycle.
const cyclist = (rider, step, x, angle, lean = 0, speed = 5, cargo) => {
  const a = { x, y: 0, z: 0, angle, step, ride: { ...ride(), speed, distance: (step ?? 0) / 3, roll: lean } };
  if (step === undefined) asBicycle(a, left(rider), undefined, cargo);
  else asBicycle(a, seated(rider, step), rider, cargo);
  return a;
};
const row = (list, gap, make) => list.map((item, i) => make(item, (i - (list.length - 1) / 2) * gap, i));
const from = (x, height, z, look) => [x, z, height, 0, 0, look];
// The vehicles in rows, by the order of lib/street/chassis/makes.ts, and those that are
// longer than a van on a sheet of their own.
const [every, big] = [(m) => m.length < 5.5, (m) => m.length >= 5.5].map((fits) => makes.filter(fits).map((m) => m.paint));
// A camera here has two numbers more: the rows of the picture that are worth keeping, and
// sometimes a third, how many times larger the middle of it is shown.
const rows = (count, [camera, crop], gap, angle, list = every, more, blinks) =>
  Array.from({ length: Math.ceil(list.length / count) }, (_, i) => list.slice(i * count, i * count + count)).map((paints) =>
    [camera, row(paints, gap, (p, x) => {
      const a = wheeled(p, x, angle, more);
      return blinks === undefined ? [a] : [a, put(blinkers(a, blinks), x, 0, angle)];
    }).flat(), undefined, crop]);
const close = [from(0, 3.4, 10, 0.9), [96, 256]], level = [from(0, 1.5, 17, 1), [100, 220]], mixed = [1, 18, 25, 10, 27, 32, 15, 39, 41, 0];
const views = {
  front: () => rows(4, close, 3.9, 0.75),
  back: () => rows(4, close, 3.9, 0.75 + Math.PI),
  side: () => rows(4, level, 5.6, 0),
  ahead: () => rows(9, level, 2.9, -quarter),
  behind: () => rows(9, level, 2.9, quarter),
  above: () => rows(9, [from(0, 13, 18, 0), [100, 260]], 3.7, 0.9),
  far: () => rows(11, [from(0, 7, 43.5, 0), [140, 220]], 5.5, 0.6),
  road: () => rows(11, [from(0, 13, 30, 0), [130, 230]], 4.6, 0.6).map(([camera, cars, , crop]) => [camera, cars.map(({ paint, x }) => put(motorwayCars[paint], x, 0, 0.6)), undefined, crop]),
  brake: () => rows(5, close, 3.3, 0.6 + Math.PI, mixed, { braking: true }),
  reverse: () => rows(5, close, 3.3, 0.6 + Math.PI, mixed, { ride: { ...ride(), speed: -1 } }),
  blink: () => [...rows(5, close, 3.3, 0.6 + Math.PI, mixed, {}, 0), ...rows(5, close, 3.3, 0.6, mixed, {}, 1)],
  door: () => [0.5, 0.5 + Math.PI].flatMap((angle) => [[1, 5, 6, 7], [4, 10, 2, 3]].map((paints) => [from(0, 2.8, 8.5, 0.8), row(paints, 4, (p, x) => {
    const a = { paint: p, x, y: 0, z: 0, angle, ride: ride() }, panel = {};
    asCar(a, true);
    doorPanel(panel, a, p, 1);
    return [a, panel];
  }).flat()])),
  parked: () => [mixed.slice(0, 5), mixed.slice(5)].map((list) => [close[0], row(list, 3.3, (p, x) => put(distantCars[p], x, 0, 0.75)), undefined, close[1]]),
};
// What a sheet holds: a camera, the actors, and what is drawn into the block.
const sheets = {
  // Every car there is: `cars` for all of it, or `cars back` for one part.
  cars: () => (rest.length ? rest : Object.keys(views)).flatMap((part) => {
    if (!views[part]) throw Error('No such part: ' + part + '. There are ' + Object.keys(views).join(', '));
    return views[part]();
  }),
  // The long ones: from the front, from the back, from the side, with their lamps on,
  // from far away, and as they are on the motorway.
  trucks: () => {
    const wide = [from(0, 3.6, 13, 1.1), [70, 270]], two = (angle, more, blinks) => rows(2, wide, 7.4, angle, big, more, blinks);
    return [...two(0.7), ...two(0.7 + Math.PI), ...rows(2, [from(0, 1.6, 15, 1.3), [70, 270]], 8.4, 0, big),
      ...two(0.7 + Math.PI, { braking: true }, 0), ...two(0.7 + Math.PI, { ride: { ...ride(), speed: -1 } }),
      ...[distantCars, motorwayCars].map((list) => [from(0, 7, 38, 0), row(big, 6.4, (p, x) => put(list[p], x, 0, 0.6)), undefined, [100, 220]])];
  },
  // Every line with the old and the new, its doors, its lamps, leaning in a bend, far away.
  buses: () => {
    const bus = (line, direction, x, angle, more = {}, opening = 0, far = false) => {
      const a = { ride: ride(), ...more };
      asBus(a, { x, z: 0, angle, line, direction }, opening);
      const { assemble } = a;
      if (far) a.assemble = (ground) => assemble.call(a, ground, false);
      return a;
    };
    const near = [from(0, 3, 12, 1.5), [60, 290]], both = ['north', 'south'], bend = { ride: { ...ride(), speed: 6, curvature: 0.1, pitch: 0.02, roll: 0.05 } };
    const one = (a, ...more) => [near[0], [a, ...more], undefined, near[1]];
    return [
      ...lines.flatMap((line) => [0.6, 0.6 + Math.PI].flatMap((angle) => both.map((to) => one(bus(line, to, 0, angle))))),
      ...both.flatMap((to) => [one(bus('184', to, 0, 1.2, bend)), one(bus('184', to, 0, 0.5, {}, 1))]),
      ...both.flatMap((to) => [{ braking: true }, { ride: { ...ride(), speed: -1 } }].map((more) => one(bus('150S', to, 0, -1.9, more)))),
      ...both.map((to) => {
        const a = bus('184', to, 0, -1.9);
        return one(a, put(blinkers(a, 1), 0, 0, a.angle));
      }),
      ...[false, true].map((far) => [from(0, 7, 43, 0), row(['184', '164', '150S'], 13, (line, x, i) => bus(line, both[i % 2], x, 0.5, {}, 0, far)), undefined, [100, 240]]),
    ];
  },
  // The services at work: their lights by turns, the cable, and a car on its way up.
  rescue: () => {
    const at = (paint, x, z, angle, loaded, act) => {
      const cast = new Cast(), unit = Object.assign(cast.place(), { x, z, angle, paint, key: 'unit', ride: ride() });
      asCar(unit, loaded);
      act(cast, unit);
      return cast.list.slice(0, cast.size).map((a) => ({ ...a, y: Math.max(0, a.y - 0.105) }));
    };
    const units = Object.values(garage).flat(), c = Math.cos(0.4), s = Math.sin(0.4), load = [8, 24, 5];
    return [
      ...[0, 0.25].flatMap((seconds) => [units.slice(0, 4), units.slice(4)].map((list) => [from(0, 4, 15, 1.2),
        row(list, 6, (paint, x) => at(paint, x, 0, 0.7, false, (cast, unit) => beacon(cast, unit, seconds))).flat(), undefined, [90, 260]])),
      ...garage.tow.flatMap((truck, i) => [-1, 0, 0.3, 0.6, 0.85, 1].map((up) => [from(0, 3.4, 13, 1.2), at(truck, 2.5 * c, 2.5 * s, 0.4, up >= 0, (cast, unit) => {
        beacon(cast, unit, up + 1);
        if (up >= 0) return carried(cast, unit, load[i], up);
        const away = pickup(truck, load[i]) + 2, wreck = Object.assign(cast.place(), { x: unit.x - away * c, z: unit.z - away * s + 0.4, angle: 0.7, paint: load[i], mesh: distantCars[load[i]] });
        winch(cast, unit, wreck);
      }), undefined, [70, 260]])),
    ];
  },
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
      [from(0, 1.8, 7.2, 0.9), [put(walker(4, POSE.crate + 1), -3.2), { ...put(furniture.crate, -2.58), y: 0.48 }, put(walker(22, POSE.heave), -5.2), put(furniture.crate, -4.42), put(mechanics[0][CREW.work], -0.9), wheeled(4, 1.2, Math.PI), put(officers[0][CREW.work], 1.4, 1.5, -quarter)]],
      ...[medics, mechanics, officers].flat().map((cast) => crew(cast, [0, 3, CREW.stand, CREW.work, CREW.work + 1], -0.4)),
      crew(motorists.map((cast) => cast[CREW.stand]), [0, 1, 2, 3, 4], -0.4), crew(motorists[2], [0, 3, CREW.stand, CREW.work, CREW.work + 1], -0.4),
    ];
  },
  // Everybody at the sizes they mostly have, and what a device that falls behind draws.
  crowd: () => [...[12, 20, 30, 40].map((away) => [mesh => mesh, away]), [(mesh) => mesh.distant, 12], [(mesh) => mesh.distant, 40]].map(([version, away]) =>
    [from(0, 1.2 + away * 0.22, away, 1), Array.from({ length: LOOKS }, (_, who) =>
      put(version(walker(who, who % 3 ? who % 8 : 8)), (who % 16 - 7.5) * 1.1 * Math.max(0.8, away / 26), (1.5 - (who >> 4)) * away * 0.1, who % 2 ? 0.4 : Math.PI - 0.5))]),
  bicycles: () => Array.from({ length: riders.length / 4 }, (_, i) => i * 4).flatMap((first) => [0.4, 0.4 - 2 * quarter].map((angle) =>
    [from(0, 1.7, 5.5, 0.9), row([0, 1, 2, 3], 2.2, (r, x) => cyclist(first + r, r * 2, x, angle))])),
  // What else somebody does on one: a foot down, an arm out, in a bend, at speed; and the
  // bicycle by itself, and with what they have bought.
  riding: () => [0.4, Math.PI - 0.5, quarter].flatMap((angle) => [
    [from(0, 1.6, 4.6, 0.8), row([SEAT.left, SEAT.right, SEAT.armLeft, SEAT.armRight], 1.9, (seat, x) => cyclist(5, seat, x, angle))],
    [from(0, 1.6, 4.6, 0.8), [cyclist(2, 3, -2.8, angle, 0.3), cyclist(9, 11, -0.9, angle, -0.3), cyclist(6, 0, 1, angle, 0, 7), cyclist(1, undefined, 2.9, angle, 0.15)]],
    [from(0, 1.6, 4.6, 0.8), [cyclist(7, undefined, -2.8, angle, -0.15), cyclist(8, undefined, -0.9, angle, 0.06, 0, [carrier, bikeOrder]), cyclist(3, undefined, 1, angle, 0.06, 0, [bikeBag]), cyclist(12, 5, 2.9, angle, 0, 5, [bikeBag])]],
  ]),
  // Everything that has a simpler form, at the distance where that takes its place: above
  // as it is near by, below as it is from there on. The two should look the same.
  levels: () => {
    const night = light === 'night' ? 1 : 0, eye = (away, tall) => [from(0, 1.5 + away * 0.1, away, tall / 2), [180 - tall * 200 / away, 180 + tall * 200 / away, tall > 6 ? 2 : 4].map(Math.round)];
    const pairs = (away, gap, tall, list) => [false, true].map((far) => {
      const [camera, crop] = eye(away, tall);
      return [camera, row(list, gap, (make, x, i) => make(far, x, [0.4, 2.2, Math.PI - 0.3, quarter][i % 4])), undefined, crop];
    });
    // Without the rest of it, or the drawing would take the simpler one by itself.
    const pick = (mesh) => (far, x, angle) => put(Object.assign([...(far ? mesh.distant : mesh)], { dyes: mesh.dyes }), x, 0, angle);
    const posts = [];
    furniture.streetLamps(new Model([]), !!night, posts);
    // As the drawing asks for one: near, or from far off.
    const bike = (rider, step) => (far, x, angle) => {
      const a = cyclist(rider, step, x, angle), { assemble } = a;
      a.assemble = (ground) => assemble.call(a, ground, !far && step !== undefined, far);
      return a;
    };
    return [
      ...pairs(72, 3, 3, [bike(0, 0), bike(1, 2), bike(4, 4), bike(7, 6), bike(9, 8), bike(15, 10), bike(18, SEAT.left), bike(20, SEAT.armRight), bike(3, undefined)]),
      ...pairs(72, 2, 3, Array.from({ length: 14 }, (_, who) => pick(walker(who * 4, who % 9)))),
      ...pairs(55, 5, 8, [...new Set(posts.map(({ mesh }) => mesh))].slice(0, 9).map(pick)),
      ...pairs(55, 3, 5, [...furniture.lamps, furniture.deadSignal, furniture.lamps[3]].map(pick)),
      ...pairs(45, 2, 3, [windowLeaves[0][night], windowLeaves[1][night], homeLeaf, sliding[0][0], sliding[0][1], sliding[1][0], sliding[1][1]].map(pick)),
    ];
  },
  signals: () => [
    [from(0, 2.2, 7, 2.4), row(furniture.lamps, 2, (mesh, x) => put(mesh, x, 0, 0.3))],
    [from(0, 2.2, 7, 2.4), row([0, 1.2, 2.2, Math.PI], 2, (angle, x) => put(furniture.lamps[3], x, 0, angle))],
    [from(0, 3, 26, 2.4), row(furniture.lamps, 4, (mesh, x) => put(mesh, x, 0, 0.3))],
    [from(4, 4.2, 14, 1.4), row([furniture.stump, furniture.deadSignal, furniture.crate], 2.4, (mesh, x) => put(mesh, x, 0, 0.4))],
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
npm run street:models -- cars back brake   some of: ${Object.keys(views).join(', ')}
npm run street:models -- views 0 7 "[9,1,5.5,-14,-23,3.8]"   the street itself, from
                     cameras of camera/viewpoints.ts by number, or [x, z, height, look x, look z, look height]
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
const { light } = values, zoom = values.half ? 2 : 1, columns = Number(values.columns);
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
  return sheets[name]().map(([camera, actors, draw, crop]) => {
    const block = [];
    new Model(block).floor(-60, 0, -60, 120, 120, 0x777078);
    draw?.(new Model(block));
    return [camera, actors, block, 1, crop];
  });
}
const pictures = name === 'views' ? street() : flat(), W = 640, H = 360, tops = [0];
for (let i = 0; i < pictures.length; i += columns) {
  const heights = pictures.slice(i, i + columns).map(([, , , , [top, end, times = 1] = [0, H]]) => (end - top) * times);
  tops.push(tops.at(-1) + Math.max(...heights));
}
const sheet = createFrame(W * columns, tops.at(-1)), target = new Uint32Array(sheet.data.buffer);
pictures.forEach(([camera, actors, block, seconds, [top, end, times = 1] = [0, H]], k) => {
  const frame = new StreetView(zoom).draw(aim(camera), light, block, actors, weather, seconds);
  const pixels = new Uint32Array(frame.data.buffer), corner = tops[Math.floor(k / columns)] * W * columns + (k % columns) * W;
  if (times === 1) for (let y = top; y < end; y++) target.set(pixels.subarray(y * W, y * W + W), corner + (y - top) * W * columns);
  // The middle of the picture, each pixel as a square of `times`.
  else for (let y = 0; y < (end - top) * times; y++) for (let x = 0; x < W; x++)
    target[corner + y * W * columns + x] = pixels[(top + Math.floor(y / times)) * W + Math.floor((x - W / 2) / times) + W / 2];
});
const out = values.out ?? 'screenshots/street-models.png';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, png(sheet));
console.log(out);
