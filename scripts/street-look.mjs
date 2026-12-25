// Stop the street at a moment and ask about it: who is in the picture, what is at a pixel
// and which line of our code made it, what somebody is up to and who decides that.
//
// A screenshot shows that something is wrong. This says what it is and where to go. It
// plays the demo in Node by the same calls as the page: no server and no browser.
//
//   npm run street:look -- --at 42                          who is in the picture at 42 seconds, with the picture
//   npm run street:look -- --at 42 --pixel 312,205          what is there, how far away, and the code that built it
//   npm run street:look -- --at 42 --who car:12             all that is known of one of them, and who else knows them
//   npm run street:look -- --at 42 --who car:12 --from behind      the same with a camera of its own
//   npm run street:look -- --at 42 --who car:12 --for 6     where they go in the next six seconds
//   npm run street:look -- --at 42 --from "[-30,20,12,0,0,1]"      from any place
//   npm run street:look -- --at 42 --ask "actors.filter((a) => a.disabled).map((a) => a.key)"
//
//   --at <seconds>     How long the street has been running. Default: 12.
//   --scene <sky>      A condition and a light. Default: clear/day.
//   --seed <n>         Which street. Default: 0.
//   --shot <name>      Keep to one way of filming, as ?shot= does.
//   --pixel <x,y>      Of a picture of 640 x 360, as this writes them.
//   --who <key>        Somebody or something by the name that the list gives. The first that
//                      begins with it will do: --who bus.
//   --from <where>     front, behind, side or above, with --who. Or [x, z, height, look x, look z, look height].
//   --for <seconds>    With --who: its place, speed and purpose twice a second.
//   --ask <expression> Any JavaScript. It knows street, physics, view, actors, bodies, people, camera,
//                      seconds, by('car:12') and traces('car:12'), and what it gives is printed.
//   --deep <n>         How far down to print what --ask or --who found. Default: 2.
//   --names            Write on the picture who is who.
//   --out <file>       Default: screenshots/look.png.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { printHelp } from './lib/browser.mjs';
import { png } from './lib/png.mjs';
import { brief, extents, makersOf, Probe, rememberMakers, traces } from './lib/street-pick.mjs';
import { FPS, openStreet } from './lib/street-play.mjs';
import { engine } from './lib/versions.mjs';

const { values } = parseArgs({ options: {
  at: { type: 'string', default: '12' }, scene: { type: 'string', default: 'clear/day' }, seed: { type: 'string', default: '0' }, shot: { type: 'string' },
  pixel: { type: 'string' }, who: { type: 'string' }, from: { type: 'string' }, for: { type: 'string' }, ask: { type: 'string' }, deep: { type: 'string', default: '2' },
  names: { type: 'boolean' }, out: { type: 'string', default: 'screenshots/look.png' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help) { await printHelp(import.meta.url); process.exit(0); }
// What was asked for cannot be done, and why.
const refuse = (why) => { console.error(why); process.exit(1); };
if (values.for && !values.who) refuse('--for follows somebody: say --who.');

await rememberMakers();
const { populationOf } = await engine('street/model.ts'), { PlateMaker } = await engine('street/render.ts'), { aim } = await engine('street/camera/framing.ts'), { land } = await engine('street/land.ts');
const actorsOf = await engine('street/render/actors.ts'), { packOf } = await engine('street/render/pack.ts'), rasters = await engine('street/render/raster.ts');
const { drawText, fillRect, FONT_TEXT, textWidth } = await engine('shared/pixel.ts'), { PALETTE } = await engine('shared/tv-art.ts'), { hazeEnd } = await engine('street/render/needs.ts');

const [weather, light] = values.scene.split('/'), steps = Math.round(Number(values.at) * FPS), seconds = steps / FPS;
const play = await openStreet({ seed: Number(values.seed), weather, light, shot: values.shot }), { street } = play;
let now;
for (let i = 0; i <= steps; i++) now = play.advance(i / FPS);
const { actors, bodies, framing } = now, { view, physics, block } = street, people = populationOf(physics);

// Somebody by name, or the first whose name begins so.
const all = () => [...actors, ...bodies];
const by = (key, list = all()) => list.find((a) => a.key === key) ?? list.find((a) => a.key?.startsWith(key)) ?? list.find((a) => a.kind === key);
const known = { physics, people, services: street.services, trips: street.trips };
const round = (v, digits = 1) => v.toFixed(digits), at = ({ x, z }) => '(' + round(x) + ', ' + round(z) + ')';
const deep = Number(values.deep);

const subject = values.who && by(values.who);
if (values.who && !subject) {
  const kinds = [...new Set(all().map((a) => a.key?.split(':')[0]).filter(Boolean))].sort();
  refuse(`Nobody is called ${values.who} at ${seconds} s. There are ${kinds.join(', ')}.`);
}

function cameraFrom(where) {
  if (where.startsWith('[')) return aim(...JSON.parse(where));
  if (!subject) refuse('--from ' + where + ' needs somebody to look at: say --who.');
  // Their front is along x at an angle of nought.
  const { x, z, angle, length = 1, lift = 0 } = subject, turn = { front: 0.35, behind: Math.PI + 0.35, side: Math.PI / 2, above: Math.PI + 0.35 }[where];
  if (turn === undefined) refuse('--from is front, behind, side, above or [x, z, height, look x, look z, look height].');
  const away = Math.max(4, length * 1.7 + 1.5), far = where === 'above' ? away * 0.6 : away, up = where === 'above' ? away * 1.6 : Math.max(1.7, away * 0.3);
  return aim(x + far * Math.cos(angle + turn), z + far * Math.sin(angle + turn), up + lift, x, z, 0.8 + lift);
}

// The picture that a camera takes now, with the numbers of who is at each pixel.
function look(camera, hide, extra = []) {
  const seen = [...actors.filter((a) => !hide || (a !== hide && a.parentKey !== hide.key)), ...extra], maker = new PlateMaker(() => block);
  view.follow(light, block, actors, play.weather, seconds);
  // All of the town that can be seen from there, however long it takes.
  while (!maker.prepare(view.soon(camera)));
  view.afar.prepare(camera, view.needs(camera, Infinity), Infinity);
  const plate = maker.make({ ...view.order(camera, seconds), id: 1, zoom: 1 }), ground = plate.depth.slice();
  view.doubled = false;
  const frame = view.show(plate, seen, actors), stage = view.foreground, { cast, lens } = stage, { hazeStart, shades } = stage.raster;
  const numbers = new Uint16Array(ground.length), raster = new rasters.Raster(lens, new Uint32Array(ground.length), shades, 1, ground.slice(), numbers);
  raster.hazeStart = hazeStart;
  for (let i = 0; i < cast.count; i++) {
    raster.actor = cast.units[i] + 1;
    actorsOf.drawActor(stage, raster, cast, i);
  }
  return { camera, frame, seen, lens, cast, shades, hazeStart, ground, numbers, depth: raster.depth };
}

// Where in the world a pixel is.
function place({ lens, camera }, i, near) {
  const col = i % lens.width, row = (i - col) / lens.width, vy = (row + 0.5 - lens.height / 2) / lens.focal, { c, s } = camera, d = 1 / near;
  const forward = lens.cp - lens.sp * vy, side = lens.sideRay[col];
  return { x: camera.x + d * (side * c - forward * s), z: camera.z - d * (side * s + forward * c), y: camera.height + d * (-lens.sp - lens.cp * vy), d };
}

const nameOf = (a) => (a.key ?? a.id ?? (a.parentKey ? 'something of ' + a.parentKey : 'something without a name')) + (a.kind && !a.key?.startsWith(a.kind) ? ', a ' + a.kind : '');
const doing = (a) => [a.speed ?? a.ride?.speed, a.action, a.intent, a.disabled && 'broken down', a.shock > 0.025 && 'just hit', a.signal !== undefined && 'signals'].filter((one) => one !== undefined && one !== false)
  .map((one) => (typeof one === 'number' ? round(one) + ' m/s' : one)).join(', ');

// What is at a pixel: the thing, its face, and who made that.
function pick(shot, x, y) {
  const { lens, cast, seen, numbers, ground, depth, frame } = shot, i = y * lens.width + x, owner = numbers[i], near = owner ? depth[i] : ground[i];
  const colour = '#' + [0, 1, 2].map((k) => frame.data[i * 4 + k].toString(16).padStart(2, '0')).join('');
  if (!near) return console.log(`pixel ${x},${y}: the sky, ${colour}`);
  const probe = new Probe({ ...actorsOf, packOf }, rasters, lens, shot.shades, shot.hazeStart), things = [];
  if (owner) for (let k = 0; k < cast.count; k++) {
    if (cast.units[k] === owner - 1) things.push({ name: nameOf(seen[owner - 1]), mesh: cast.meshes[k], pose: cast.poses.slice(k * actorsOf.POSE, (k + 1) * actorsOf.POSE), distance: cast.distances[k] });
  } else {
    things.push({ name: 'the block', mesh: block });
    for (const { key, layer } of view.afar.seen(lens, hazeEnd(shot.camera, view.scene.air))) {
      const i = (key >> 10 & 1023) - 512, j = (key & 1023) - 512, build = layer.build(i, j);
      let step = build.next();
      while (!step.done) step = build.next();
      things.push({ name: `the town, square ${i},${j} of its layer ${key >> 20}`, mesh: step.value });
    }
  }
  let best = { near: 0 };
  for (const thing of things) {
    const nearness = probe.nearness(thing.mesh, i, thing.pose, thing.distance);
    if (nearness > best.near) best = { ...thing, near: nearness };
  }
  const spot = place(shot, i, near);
  console.log(`pixel ${x},${y}: ${best.name ?? 'nothing that could be found again'}, ${colour}\n  ${round(spot.d)} m away at ${at(spot)}, ${round(spot.y - land(spot.x, spot.z), 2)} m above the ground`);
  if (!best.near) return;
  if (Math.abs(near / best.near - 1) > 0.02) console.log(`  (found again ${round(1 / best.near)} m away, so this may be the thing beside it)`);
  const number = probe.face(best.mesh, i, best.pose, best.distance), face = best.mesh[number], paint = face.colour;
  console.log(`  face ${number} of ${best.mesh.length}, ${face.points.length} corners, colour #${(paint & 0xffffff).toString(16).padStart(6, '0')}${paint > 0xffffff ? ' and lit by itself' : ''}, shade ${round(face.shade, 2)}`);
  const makers = makersOf(face);
  console.log(makers.length ? makers.slice(0, 8).map(({ name, file, line }, n) => (n ? '    from ' : '  made by ').padEnd(12) + `${name}  ${file}:${line}`).join('\n') : '  nobody knows who made it');
}

function list({ seen, numbers, lens, camera }) {
  const found = [...extents(numbers, lens.width)].sort((a, b) => b[1].pixels - a[1].pixels);
  console.log(`${found.length} in the picture, the largest first\n`);
  console.log('  pixels   from       to         metres  who');
  for (const [number, { pixels, west, east, top, bottom }] of found.slice(0, 40)) {
    const a = seen[number - 1];
    console.log(`${String(pixels).padStart(8)}   ${`${west},${top}`.padEnd(9)}  ${`${east},${bottom}`.padEnd(9)}  ${round(Math.hypot(a.x - camera.x, a.z - camera.z)).padStart(6)}  ${[nameOf(a), at(a), doing(a)].filter(Boolean).join('  ')}`);
  }
  if (found.length > 40) console.log(`  ... and ${found.length - 40} smaller ones`);
}

// A box around everybody with their name on it.
function names({ seen, numbers, lens, frame }) {
  for (const [number, { pixels, west, east, top, bottom }] of extents(numbers, lens.width)) {
    if (pixels < 30) continue;
    const text = (seen[number - 1].key ?? '').toUpperCase(), y = Math.max(8, top - 3), x = Math.min(west, lens.width - textWidth(FONT_TEXT, text));
    for (const [x0, y0, x1, y1] of [[west - 1, top - 1, east + 2, top], [west - 1, bottom + 1, east + 2, bottom + 2], [west - 1, top, west, bottom + 1], [east + 1, top, east + 2, bottom + 1]]) fillRect(frame, x0, y0, x1, y1, PALETTE.yellow);
    if (text) drawText(frame, FONT_TEXT, text, x, y - 7, PALETTE.white, { outline: { colour: PALETTE.ink, radius: 1 } });
  }
}

if (values.ask) {
  const answer = new Function('it', 'with (it) { return (' + values.ask + '\n); }')({ street, physics, view, actors, bodies, people, camera: framing.camera, seconds, by, traces: (key) => traces(known, key), block });
  console.log(brief(answer, deep));
} else if (values.for) {
  console.log(' seconds  where                angle  m/s   ' + subject.key);
  let last = subject;
  for (let i = steps; i <= steps + Number(values.for) * FPS; i++) {
    if (i > steps) now = play.advance(i / FPS);
    const a = [...now.actors, ...now.bodies].find(({ key }) => key === subject.key);
    if (!a) { console.log(round(i / FPS, 2).padStart(8) + '  gone, last at ' + at(last)); break; }
    const moved = Math.hypot(a.x - last.x, a.z - last.z) * FPS;
    if ((i - steps) % (FPS / 2) === 0) console.log(`${round(i / FPS, 2).padStart(8)}  ${at(a).padEnd(18)}  ${round(a.angle, 2).padStart(6)}  ${(i > steps ? round(moved) : '').padStart(4)}   ${doing(a)}`);
    last = { x: a.x, z: a.z };
  }
} else {
  const camera = values.from ? cameraFrom(values.from) : framing.camera, shot = look(camera, values.from ? undefined : framing.hide, values.from ? [] : framing.cast);
  console.log(`${values.scene}, street ${values.seed} at ${seconds} s, ${values.from ? 'from ' + values.from : 'shot: ' + framing.shot}, camera at ${at(camera)}, ${round(camera.height - land(camera.x, camera.z))} m above the ground\n`);
  if (subject) {
    console.log(nameOf(subject) + '\n' + Object.entries(subject).filter(([, one]) => one !== undefined && typeof one !== 'function').map(([name, one]) => '  ' + name + ': ' + brief(one, 1)).join('\n'));
    for (const { path: way, value } of traces(known, subject.key)) if (value !== subject) console.log('\n' + way + '\n  ' + brief(value, deep - 1));
  }
  if (values.pixel) {
    const [x, y] = values.pixel.split(',').map(Number);
    if (!(x >= 0 && x < shot.lens.width && y >= 0 && y < shot.lens.height)) refuse('--pixel is x,y in a picture of 640 x 360.');
    pick(shot, x, y);
    for (const [x0, y0, x1, y1] of [[x - 6, y - 6, x + 7, y - 5], [x - 6, y + 6, x + 7, y + 7], [x - 6, y - 5, x - 5, y + 6], [x + 6, y - 5, x + 7, y + 6]]) fillRect(shot.frame, x0, y0, x1, y1, PALETTE.yellow);
  } else if (!subject) list(shot);
  if (values.names) names(shot);
  mkdirSync(path.dirname(values.out), { recursive: true });
  writeFileSync(values.out, png(shot.frame));
  console.log('\n' + values.out);
}
