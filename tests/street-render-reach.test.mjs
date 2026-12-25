// Whom the light makes no difference to, and is therefore never asked: a car in the open at
// noon, or one that no lamp reaches. Being wrong about that would be a car that is bright in
// the shade of a house.
import test from 'node:test';
import assert from 'node:assert/strict';
import { land } from '../lib/street/land.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { car } from '../lib/street/model/cars.ts';
import { walker } from '../lib/street/model/people.ts';
import { orbit, StreetView } from '../lib/street/render.ts';
import { Cast, drawActor, gather } from '../lib/street/render/actors.ts';
import { lampPools } from '../lib/street/render/lamps.ts';
import { Lens } from '../lib/street/render/lens.ts';
import { ORIGIN, Pages } from '../lib/street/render/pages.ts';
import { ACTOR, Raster, Shades } from '../lib/street/render/raster.ts';
import { sunny, unlit } from '../lib/street/render/reach.ts';
import { sunlight } from '../lib/street/render/shadows.ts';
import { Tops } from '../lib/street/render/tops.ts';
import { POSE } from '../lib/street/who.ts';
import { atmosphere } from '../lib/street/weather.ts';
import { built } from './helpers/meshes.mjs';

const noise = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;

test('a coarse map says of an area what a look at every cell of it says', () => {
  const size = 64, random = noise(5), map = Float32Array.from({ length: size * size }, () => (random() < 0.01 ? 5 * random() : 0)), tops = new Tops(map, size);
  const pages = new Pages(1, 8, 0, (u, v, cells) => {
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (u + x >= 0 && v + y >= 0 && u + x < size && v + y < size) cells[y * 64 + x] = Math.round(10 * map[(v + y) * size + u + x]);
    return true;
  });
  let free = 0;
  for (let i = 0; i < 3000; i++) {
    const u = 70 * random() - 3, v = 70 * random() - 3, area = Float64Array.of(u, v, u + 16 * random(), v + 16 * random(), 0.2 + 4 * random());
    let clear = true;
    for (let y = Math.max(0, Math.trunc(area[1])); y <= Math.min(size - 1, area[3]); y++) for (let x = Math.max(0, Math.trunc(area[0])); x <= Math.min(size - 1, area[2]); x++) if (map[y * size + x] >= area[4]) clear = false;
    assert.equal(tops.below(area), clear, area.join(' '));
    if (clear) free++;
    // The same of the pages of the town, which are there once somebody has looked at them.
    for (const [x, y] of [[0, 0], [2, 0], [0, 2], [2, 2]]) pages.at((area[x] + ORIGIN) | 0, (area[y + 1] + ORIGIN) | 0);
    const tenth = Float64Array.of(u, v, area[2], area[3], Math.round(10 * area[4]));
    let empty = true;
    for (let y = Math.floor(v); y <= area[3]; y++) for (let x = Math.floor(u); x <= area[2]; x++) if (x >= 0 && y >= 0 && x < size && y < size && Math.round(10 * map[y * size + x]) >= tenth[4]) empty = false;
    assert.equal(pages.below(tenth, ORIGIN), empty, tenth.join(' '));
  }
  assert.ok(free > 600 && free < 2900, free + ' of 3000');
  // Another map, and nothing is known of it.
  map.fill(9);
  tops.forget();
  assert.equal(tops.below(Float64Array.of(8, 8, 9, 9, 1)), false);
});

test('nothing is known of a page that nobody has made, and asking does not make it', () => {
  const pages = new Pages(1, 4, 0, () => true);
  assert.equal(pages.below(Float64Array.of(1, 1, 2, 2, 5), ORIGIN), false);
  assert.equal(pages.made, 0);
});

const cars = [0, 5, 9].map((paint) => built((m) => car(m, paint, { near: false, open: false }))), people = [0, 40].map((who) => walker(who, POSE.stand));
// One street, by day and at night, from the square and from out in the town.
const places = { square: orbit(40), town: { x: -300, z: -112, height: 7, c: Math.cos(1.2), s: Math.sin(1.2), angle: 1.2, pitch: 0.2 } };
for (const light of ['day', 'night']) for (const [name, camera] of Object.entries(places))
  test(`whoever is left alone by ${light}, seen from the ${name}, has no pixel that the light would change`, () => {
    const view = new StreetView(2), random = noise(name.length + light.length), actors = [];
    view.draw(camera, light, neighbourhood(light === 'night'), [], null, 1);
    const { lens, scene: { shadows, lamps, air, afar } } = view, town = afar.parts && afar, { width, height } = lens;
    assert.equal(!!town, name === 'town' || !!town);
    for (let i = 0; i < 260; i++) {
      const off = 4 + 55 * random(), aside = (random() - 0.5) * off * 1.4;
      const x = camera.x - camera.s * off + camera.c * aside, z = camera.z - camera.c * off - camera.s * aside;
      const lean = i % 4 ? {} : { pitch: 0.12, roll: -0.09 };
      actors.push({ mesh: i % 3 ? cars[i % cars.length] : people[i % people.length], x, y: land(x, z), z, angle: 7 * random(), ...lean });
    }
    const raster = new Raster(lens, new Uint32Array(width * height), new Shades(atmosphere('clear', light))), cast = new Cast();
    const stage = { lens, raster, ground: () => 0, land: () => 0, hidden: () => false };
    gather(stage, actors, cast);
    const shine = () => (light === 'night' ? lampPools(lens, raster.pixels, raster.depth, lamps.pools, view.land, raster, 0, height, town?.pools)
      : sunlight(lens, raster.pixels, raster.depth, shadows.whole, air.sun, raster, 0, height, town?.sun));
    const left = { alone: 0, wrong: 0, changed: 0, drawn: 0 };
    for (let i = 0; i < cast.count; i++) {
      raster.depth.fill(0);
      raster.materials.fill(0);
      raster.untouched();
      drawActor(stage, raster, cast, i, ACTOR);
      const before = raster.pixels.slice();
      shine();
      const changed = before.some((p, k) => p !== raster.pixels[k]);
      if (raster.materials.includes(ACTOR)) left.drawn++;
      // Asked after its pixels were, so that the pages of the town are there.
      const alone = light === 'night' ? unlit(cast, i, lens, lamps, town?.pools) : sunny(cast, i, lens, shadows, town?.sun);
      if (changed) left.changed++;
      if (alone) left.alone++;
      if (alone && changed) left.wrong++;
    }
    assert.equal(left.wrong, 0);
    // Few by day: these places are anywhere, and most of them lie in the shade of something.
    assert.ok(left.changed > 3 && left.alone > 4, JSON.stringify(left));
  });

test('four pixels of one piece share an answer about the light, and what is behind them has its own', () => {
  const lens = new Lens(1), { width, height } = lens, size = width * height;
  lens.aim({ x: 0, z: 0, height: 5, c: 1, s: 0, angle: 0, pitch: 0.25 });
  const raster = new Raster(lens, new Uint32Array(size), undefined), pools = Uint8Array.from({ length: 1024 * 1024 }, (_, i) => 40 + (i % 5) * 40);
  const shadows = Float32Array.from({ length: 1024 * 1024 }, (_, i) => (i % 3 ? 0 : 50));
  raster.materials.fill(ACTOR);
  raster.lefts.fill(0);
  raster.rights.fill(width);
  // Stripes, each other one much further away.
  for (let i = 0; i < size; i++) raster.depth[i] = (i % width) % 14 < 7 ? 1 / 12 : 1 / 25;
  for (const shine of [
    (pixels, shared) => lampPools(lens, pixels, raster.depth, pools, undefined, raster, 0, height, undefined, shared),
    (pixels, shared) => sunlight(lens, pixels, raster.depth, shadows, 1, raster, 0, height, undefined, shared),
  ]) {
    const whole = new Uint32Array(size).fill(0xff808080), some = whole.slice();
    shine(whole, false);
    shine(some, true);
    let quads = 0;
    for (let row = 0; row < height; row += 2) for (let col = 0; col < width; col += 2) {
      const at = row * width + col;
      // The first of them is asked, and hears what it would have heard.
      assert.equal(some[at], whole[at]);
      const beside = raster.depth[at + 1] === raster.depth[at];
      if (beside && some[at + 1] !== some[at]) assert.fail('beside ' + at);
      if (beside && some[at + width] !== some[at]) assert.fail('below ' + at);
      if (!beside && some[at + 1] !== whole[at + 1]) assert.fail('behind ' + at);
      quads++;
    }
    assert.ok(quads > 50_000 && whole.some((p) => p !== 0xff808080));
  }
});
