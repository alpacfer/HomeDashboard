import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  GroundWeather,
  SurfaceMaps,
  atmosphere,
  mapCell,
  ROAD,
  ROOF,
  GRASS,
  PAVEMENT,
  FOLIAGE,
  Exposed,
  paintGround,
  paintRipples,
  paintSurfaces,
  Rounds,
  MAP_SIZE,
} from '../lib/street/weather.ts';
import { Columns, FURTHEST, NEAREST, swarm, wrap } from '../lib/street/weather/volume.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { debugFlags } from '../lib/shared/debug-flags.ts';
import { StreetView, Model, roadSurface, texture } from '../lib/street/render.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { land } from '../lib/street/land.ts';
import { stations } from '../lib/street/plan.ts';
import { CROSS, CUT, junctions, SKEW, STOPS } from '../lib/street/traffic.ts';
import { Street } from '../lib/street/street.ts';
import { LEVEL } from '../lib/street/plan/paving.ts';

const now = new Date('2026-12-19T13:12:00Z');
const forecast = (kind) => forecastView(demoWeatherHours(now, kind), now);
const maps = new SurfaceMaps();

test('a wet scanline matches independent pixels across depth changes and distant fog', () => {
  const depths = [0.25, 0.25, 0.04, 0.04, 0.007, 0.25];
  const rays = depths.map((_, i) => (i - 2.5) / 386);
  const shelter = new Float32Array(MAP_SIZE * MAP_SIZE).fill(-10);
  const climate = new GroundWeather().update(forecast('heavy-rain'), 0);
  const base = 0xff405060;
  function render(depth, sideRay) {
    const width = depth.length;
    const pixels = new Uint32Array(width).fill(base);
    paintSurfaces({
      pixels, width, height: 1, focal: 386, sideRay: Float64Array.from(sideRay),
      depth: Float32Array.from(depth), material: new Uint8Array(width).fill(ROAD),
      camera: { x: 0, z: 0, c: 1, s: 0, height: 2 },
      cp: 1, sp: 0, sky: atmosphere('heavy-rain', 'day'), climate, shelter,
    }, maps);
    return [...pixels];
  }
  const row = render(depths, rays);
  assert.deepEqual(row, depths.map((d, i) => render([d], [rays[i]])[0]));
  assert.equal(row[4], base);
  assert.notEqual(row[0], base);
});

test('open ground found once is painted the same through snow, thaw and drying', () => {
  const width = 64, height = 8, size = width * height;
  const shelter = new Float32Array(MAP_SIZE * MAP_SIZE).fill(-10);
  const depth = Float32Array.from({ length: size }, (_, i) => 0.02 + (i % 40) / 90);
  const material = Uint8Array.from({ length: size }, (_, i) => [ROAD, PAVEMENT, 0, GRASS, ROOF, FOLIAGE, 255][i % 7]);
  const kept = new Exposed(width, height);
  const seen = new Set();
  for (const [wet, cover, seconds] of [[0, 0.4, 1], [0, 0.5, 2], [0.3, 0.45, 3], [0.7, 0, 4], [0.6, 0, 4.2], [0, 0, 5], [0, 1, 6]]) {
    const paint = (exposed) => {
      const pixels = Uint32Array.from(depth, (_, i) => 0xff000000 | ((i * 0x083058) & 0xf8f8f8));
      paintSurfaces({
        pixels, depth, material, width, height, focal: 60, shelter,
        camera: { x: 3, z: -40, c: 0.8, s: 0.6, height: 5 }, cp: 0.8, sp: 0.6,
        sky: atmosphere('sleet', 'night'), climate: { wet, cover, rain: 0.4, seconds },
      }, maps, exposed);
      return pixels;
    };
    const pixels = paint(kept);
    assert.deepEqual(pixels, paint(new Exposed(width, height)));
    // Nothing settles on an actor or on what has no surface.
    material.forEach((surface, i) => {
      if (surface === 0 || surface === 255) assert.equal(pixels[i], (0xff000000 | ((i * 0x083058) & 0xf8f8f8)) >>> 0);
    });
    seen.add(pixels.join());
  }
  assert.equal(seen.size, 7);
});

// A level street seen from five metres up, with every material and two lamps.
function streetAt(climate, light = 'night') {
  const width = 96, height = 60, focal = 70, cp = Math.cos(0.3), sp = Math.sin(0.3);
  const depth = new Float32Array(width * height), material = new Uint8Array(width * height);
  const lit = Uint32Array.from(depth, (_, i) => (0xff000000 | ((i * 0x083058) & 0xf8f8f8)) >>> 0);
  for (let row = 0; row < height; row++) {
    const up = -sp - cp * ((row + 0.5 - height / 2) / focal);
    if (up >= 0) continue;
    for (let i = row * width; i < (row + 1) * width; i++) {
      depth[i] = -up / 5;
      material[i] = [ROAD, ROAD, PAVEMENT, GRASS, ROOF, FOLIAGE][Math.floor(i / 7) % 6];
    }
  }
  return {
    lit, width, height, focal, cp, sp, depth, material, pixels: lit.slice(), climate, zoom: 2,
    camera: { x: 3, z: -40, c: 0.8, s: 0.6, height: 5 }, sky: atmosphere('sleet', light),
    shelter: new Float32Array(MAP_SIZE * MAP_SIZE).fill(-10),
  };
}
const lamps = [[-3, 6, -52], [-14, 6, -60]];
function painted(b, exposed, { from, to, step, first = 0, last = 0 } = { from: 0, to: b.height, step: 1 }) {
  for (let row = from; row < to; row += step)
    b.pixels.set(b.lit.subarray(row * b.width, (row + 1) * b.width), row * b.width);
  if (to) paintGround(b, maps, exposed, lamps, from, to, step);
  if (last > first) paintRipples(b.pixels, b.climate, exposed, first, last);
}

test('one round leaves the ground as painting it at once does, each frame doing its share', () => {
  for (const [parts, before, after] of [
    // Another ripple, over water that stands as high as it did.
    [3, { wet: 0.6, cover: 0, rain: 1 }, { wet: 0.6, cover: 0, rain: 1 }],
    [3, { wet: 0.4, cover: 0.3, rain: 0.4 }, { wet: 0.4, cover: 0.3, rain: 0.4 }],
    [12, { wet: 0.6, cover: 0, rain: 1 }, { wet: 0.61, cover: 0, rain: 1 }],
    [12, { wet: 0.4, cover: 0.3, rain: 0.4 }, { wet: 0.405, cover: 0.31, rain: 0.4 }],
    // A thaw in the rain: as much more water as there is less snow.
    [12, { wet: 0.4, cover: 0.3, rain: 0.4 }, { wet: 0.409, cover: 0.291, rain: 0.4 }],
    [12, { wet: 0, cover: 0.5, rain: 0 }, { wet: 0, cover: 0.515, rain: 0 }],
    [12, { wet: 0.3, cover: 0.2, rain: 0 }, { wet: 0.309, cover: 0.191, rain: 0 }],
    // The first of the thaw: the lists have to be made again on the way round.
    [12, { wet: 0, cover: 0.5, rain: 0 }, { wet: 0.005, cover: 0.495, rain: 0 }],
  ]) {
    const b = streetAt({ ...before, seconds: 8 });
    const exposed = new Exposed(b.width, b.height), rounds = new Rounds();
    assert.equal(rounds.next(b, undefined, false), true);
    assert.deepEqual([rounds.from, rounds.to], [0, b.height]);
    painted(b, exposed);
    const old = b.pixels.slice();
    b.climate = { ...after, seconds: 8.12 };
    let frames = 0, most = 0;
    while (rounds.next(b, exposed, false)) {
      painted(b, exposed, rounds);
      let open = 0;
      for (let row = rounds.from; row < rounds.to; row += rounds.step) open += exposed.rows[row + 1] - exposed.rows[row];
      if (parts === 3) {
        assert.equal(open, 0, 'the ground itself was painted again');
        open = exposed.rows[rounds.last] - exposed.rows[rounds.first];
      }
      most = Math.max(most, open);
      frames++;
    }
    const whole = streetAt(b.climate);
    painted(whole, new Exposed(b.width, b.height));
    assert.deepEqual(b.pixels, whole.pixels);
    assert.notDeepEqual(b.pixels, old);
    assert.equal(frames, parts);
    // To within a row.
    assert.ok(most <= exposed.rows[b.height] / parts + b.width, most + ' pixels');
  }
});

test('two shots found and painted a few rows at a time, in turn, keep out of each other', () => {
  const climate = { wet: 0.5, cover: 0.4, rain: 0.4, seconds: 8 };
  const here = streetAt(climate), next = streetAt(climate, 'day');
  next.camera = { x: -20, z: 14, c: -0.6, s: 0.8, height: 5 };
  const whole = [here, next].map((b) => {
    const copy = { ...b, pixels: b.lit.slice() };
    painted(copy, new Exposed(b.width, b.height));
    return copy.pixels;
  });
  assert.notDeepEqual(...whole);
  const shots = [here, next].map((b) => ({ b, exposed: new Exposed(b.width, b.height), row: 0 }));
  // Bare until its first shot, as when the climate has something new to look up.
  shots[1].exposed.find({ ...next, climate: { ...climate, wet: 0 } }, maps, 25);
  for (let turn = 0; shots.some(({ b, row }) => row < b.height); turn++) {
    const shot = shots[turn % 2], { b, exposed, row } = shot, to = Math.min(b.height, row + 7 + (turn % 3));
    // Found ahead of the paint, level with it, or left for the paint to do.
    if (turn % 5) exposed.find(b, maps, Math.min(b.height, to + 4 * (turn % 3)));
    painted(b, exposed, { from: row, to, step: 1 });
    shot.row = to;
  }
  assert.deepEqual([here.pixels, next.pixels], whole);
  // The same place seen from somewhere else.
  shots[0].exposed.forget();
  here.camera = next.camera;
  here.sky = next.sky;
  painted(here, shots[0].exposed);
  assert.deepEqual(here.pixels, whole[1]);
});

test('in lasting rain the ground is painted again as the water rises, and hardly ever otherwise', () => {
  const b = streetAt({ wet: 0.6, cover: 0, rain: 0.6, seconds: 1 });
  const exposed = new Exposed(b.width, b.height), rounds = new Rounds();
  let paints = 0, ripples = 0;
  for (let i = 0; i < 900; i++) {
    b.climate = { ...b.climate, wet: 0.6 + (i / 30) * 0.0007, seconds: 1 + i / 30 };
    if (rounds.next(b, exposed, false)) painted(b, exposed, rounds);
    paints += Number(rounds.to > 0);
    ripples += Number(rounds.last > rounds.first);
  }
  // Half a minute: 0.021 more water is ten rounds of twelve frames.
  assert.ok(paints > 100 && paints < 140, paints + ' paints');
  assert.ok(ripples > 780, ripples + ' ripples');
  // What is on screen is at most a shade or two behind.
  b.pixels.set(b.lit);
  const shown = b.pixels.slice();
  painted(b, exposed);
  const now = b.pixels.slice();
  painted({ ...b, pixels: shown, climate: { ...b.climate, wet: b.climate.wet - 0.0025 } }, new Exposed(b.width, b.height));
  let behind = 0;
  now.forEach((colour, i) => {
    if (colour === shown[i]) return;
    behind++;
    for (const shift of [0, 8, 16]) assert.ok(Math.abs(((colour >> shift) & 255) - ((shown[i] >> shift) & 255)) <= 16);
  });
  assert.ok(behind < now.length * 0.05, behind + ' pixels behind');
});

test('ripples are never taken from another shot, another weather or an earlier shower', () => {
  const rain = { wet: 0.5, cover: 0.2, rain: 0.8, seconds: 4 }, b = streetAt(rain);
  const exposed = new Exposed(b.width, b.height);
  assert.equal(exposed.ripples(rain), false);
  painted(b, exposed, { from: 0, to: 30, step: 1 });
  assert.equal(exposed.ripples(rain), false, 'half of it is not painted');
  painted(b, exposed, { from: 30, to: b.height, step: 1 });
  assert.equal(exposed.ripples(rain), true);
  // The last of the snow is gone, which the lists are made again for.
  assert.equal(exposed.ripples({ ...rain, cover: 0 }), false);
  const forgotten = [() => exposed.forget(), () => painted({ ...b, climate: { ...rain, rain: 0 } }, exposed)];
  for (const forget of forgotten) {
    painted(b, exposed);
    assert.equal(exposed.ripples(rain), true);
    forget();
    assert.equal(exposed.ripples(rain), false);
    // So the first frame of rain paints all of it.
    const rounds = new Rounds();
    rounds.next(b, exposed, true);
    rounds.next({ ...b, climate: { ...rain, seconds: 4.03 } }, exposed, false);
    assert.deepEqual([rounds.from, rounds.to, rounds.step], [0, b.height, 1]);
  }
});

test('the ground is painted whole after a cut, a leap or a pause, and not at all when still', () => {
  const b = streetAt({ wet: 0, cover: 0, rain: 0, seconds: 1 });
  const exposed = new Exposed(b.width, b.height), rounds = new Rounds();
  const frame = (climate, relit = false) => {
    b.climate = { ...b.climate, ...climate };
    if (!rounds.next(b, exposed, relit)) return 'nothing';
    painted(b, exposed, rounds);
    return rounds.step === 1 && rounds.to - rounds.from === b.height ? 'whole' : 'part';
  };
  assert.equal(frame({}, true), 'nothing');
  assert.equal(frame({ cover: 0.4, seconds: 1.03 }), 'whole');
  assert.equal(frame({ seconds: 1.07 }), 'nothing');
  assert.equal(frame({ seconds: 1.1 }, true), 'whole');
  assert.equal(frame({ cover: 0.4001, seconds: 1.13 }), 'part');
  assert.equal(frame({ cover: 0.5, seconds: 1.17 }), 'whole');
  assert.equal(frame({ cover: 0.5001, seconds: 2.4 }), 'whole');
  // Rain keeps it going round for the ripples alone.
  assert.equal(frame({ wet: 0.4, rain: 0.4, seconds: 2.43 }), 'whole');
  const drawn = Array.from({ length: 30 }, (_, i) => frame({ seconds: 2.45 + i / 30 }));
  assert.ok(!drawn.includes('whole') && drawn.filter((d) => d === 'part').length >= 26);
  // Reduced motion stops the clock: a new forecast shows at once, or never.
  assert.equal(frame({ seconds: 0 }), 'whole');
  assert.equal(frame({ seconds: 0 }), 'nothing');
  assert.equal(frame({ seconds: 0, cover: 0.501 }), 'whole');
  // Bare for a while, and what was kept is of another shot by now.
  assert.equal(frame({ wet: 0, cover: 0, rain: 0, seconds: 3 }), 'nothing');
  assert.equal(frame({ cover: 0.001, seconds: 3.03 }), 'whole');
});

test('puddle lookup follows drying and refilling on both street surfaces', () => {
  const cached = new SurfaceMaps();
  const direct = new SurfaceMaps();
  for (const wet of [1, 0.9, 0.27, 0, 0.27, 1]) {
    cached.prepareWater(wet);
    for (const surface of [ROAD, PAVEMENT, ROOF]) {
      for (let i = 0; i < 2048; i++) {
        assert.equal(cached.waterAt(i, wet, surface), direct.waterAt(i, wet, surface));
      }
    }
  }
});

test('lazy weather maps preserve the seeded terrain and reuse both buffers', () => {
  const terrain = new SurfaceMaps();
  const { puddles, snow } = terrain;
  const cells = [0, 256, 500, 16402, 36661, 262143];
  assert.deepEqual(cells.map(i => puddles[i]), [145, 169, 147, 179, 119, 145]);
  assert.deepEqual(cells.map(i => snow[i]), [49, 131, 117, 124, 95, 55]);
  assert.equal(terrain.puddles, puddles);
  assert.equal(terrain.snow, snow);
});

test('the maps come out the same however few rows are made at a time', () => {
  const print = (map) => createHash('sha256').update(map).digest('hex').slice(0, 10);
  const known = ['5463b70263', '0c8f484e79'];
  const ready = new SurfaceMaps(), begun = new SurfaceMaps();
  // Both maps are 512 rows, and once they are whole nothing is left to do.
  for (let i = 0; i < 350; i++) ready.prepare(3);
  for (let i = 0; i < 90; i++) begun.prepare(7);
  for (const maps of [new SurfaceMaps(), ready, begun]) assert.deepEqual([print(maps.puddles), print(maps.snow)], known);
  const { snow } = ready;
  ready.prepare(512);
  assert.equal(ready.snow, snow);
  assert.equal(print(snow), known[1]);
});

test('demo conditions use the forecast classifier, only the present hour controls the weather', () => {
  const ground = new GroundWeather();
  for (const name of ['clear', 'partly', 'cloudy', 'overcast', 'fog', 'drizzle', 'rain', 'heavy-rain', 'sleet', 'snow']) {
    const view = forecast(name);
    assert.equal(view.kind, name);
    const conditions = ground.update(view, 0);
    assert.equal(conditions.snow > 0, ['snow', 'sleet'].includes(name));
    assert.equal(conditions.rain > 0, ['drizzle', 'rain', 'heavy-rain', 'sleet'].includes(name));
  }
  assert.equal(ground.update(forecast('clear'), 1).rain, 0);
  assert.equal(debugFlags('?weather=live&condition=snow').condition, null);
  assert.equal(debugFlags('?weather=demo&condition=snow').condition, 'snow');
  assert.equal(forecast('constructor').kind, 'partly');
  assert.ok(atmosphere('fog', 'day').hazeRate > atmosphere('rain', 'day').hazeRate);
  assert.equal(atmosphere('overcast', 'day').sun, 0);
});
test('cold snow persists, then thaws and dries and rain leaves puddles after the shower', () => {
  const ground = new GroundWeather();
  const snow = ground.update(forecast('snow'), 10);
  const frost = ground.update({ ...forecast('clear'), temperature: -5 }, 80);
  assert.equal(snow.cover, frost.cover);
  assert.equal(frost.snow, 0);
  const thaw = ground.update(forecast('clear'), 240);
  assert.ok(thaw.cover < snow.cover && thaw.wet > 0);
  const clear = ground.update(forecast('clear'), 3000);
  assert.equal(clear.cover, 0);
  assert.equal(clear.wet, 0);
  const downpour = ground.update(forecast('heavy-rain'), 3030);
  const damp = ground.update(forecast('partly'), 3040);
  assert.ok(damp.wet > 0 && damp.wet < downpour.wet);
  assert.equal(damp.rain, 0);
  assert.equal(ground.update(forecast('clear'), 1).wet, 0);
});
test('snow coverage follows wheel tracks and water collects only on hard surfaces', () => {
  let damp = 0,
    deep = 0;
  for (let i = 0; i < 512 * 512; i += 23) {
    assert.equal(maps.waterAt(i, 1, ROOF), 0);
    assert.equal(maps.waterAt(i, 1, GRASS), 0);
    assert.equal(maps.waterAt(i, 0, ROAD), 0);
    assert.ok(maps.waterAt(i, 1, PAVEMENT) <= maps.waterAt(i, 1, ROAD));
    damp += maps.waterAt(i, 0.55, ROAD);
    deep += maps.waterAt(i, 1, ROAD);
    const wheel = maps.snowAt(i, 1, ROAD, 0.76, -49, 0);
    assert.ok(wheel <= maps.snowAt(i, 1, ROAD, 0, -49, 0));
    assert.ok(wheel < maps.snowAt(i, 1, ROOF, 0.76, -49, 8));
  }
  assert.ok(damp > 100 && deep > damp * 2 && deep < 16000);
  assert.notDeepEqual(maps.snow, maps.puddles);
  assert.equal(mapCell(-0.01, -0.01), 512 * 512 - 1);
});
test('two camera positions sample the same snow and a canopy keeps the street below bare', () => {
  const depth = Float32Array.of(0.25),
    material = Uint8Array.of(ROAD);
  const pixels = new Uint32Array(1);
  const base = 0xff405060;
  const shelter = new Float32Array(MAP_SIZE * MAP_SIZE);
  const climate = new GroundWeather().update(forecast('snow'), 0);
  function paint(x, z, d) {
    const camera = { x, z, c: 1, s: 0, height: d * 0.6 };
    depth[0] = 1 / d;
    pixels[0] = base;
    paintSurfaces(
      {
        pixels,
        depth,
        material,
        width: 1,
        height: 1,
        focal: 386,
        camera,
        cp: 0.8,
        sp: 0.6,
        sky: atmosphere('snow', 'day'),
        climate,
        shelter,
      },
      maps,
    );
    return pixels[0];
  }
  // Sample a strip, since individual road cells can be bare tyre tracks.
  const strip = (z, d) => Array.from({ length: 64 }, (_, i) => paint(i / 8, z, d));
  const open = strip(3.2, 4);
  assert.ok(new Set(open).size > 8);
  assert.deepEqual(open, strip(1.6, 2));
  shelter.fill(4.5);
  assert.ok(strip(3.2, 4).every((p) => p === base));
});
test('precipitation animates on the open street and freezes with reduced motion', () => {
  const screen = new Street();
  for (const kind of ['snow', 'heavy-rain']) {
    const state = { time: +now, now: +now, seconds: 12, light: 'night', weather: forecast(kind), transit: null };
    const a = screen.draw(state, true).data.slice();
    assert.deepEqual(screen.draw({ ...state, seconds: 29 }, true).data, a);
    const view = new StreetView(),
      block = [];
    const m = new Model(block);
    m.floor(
      -60,
      0,
      -80,
      120,
      110,
      0x777078,
      texture(9, () => 16, ROAD),
    );
    const camera = { x: 0, z: 0, height: 2, c: 1, s: 0, pitch: 0.16, angle: 0 };
    const draw = (t) => view.draw(camera, 'night', block, [], state.weather, t).data.slice();
    const first = draw(0),
      later = draw(0.25);
    assert.ok(first.some((v, i) => v !== later[i]));
    assert.ok(later.every((v, i) => (i % 4 === 3 ? v === 255 : v % 8 === 0)));
  }
});
test('a lighter shower has the first of the drops, in whatever column they fall', () => {
  const heavy = swarm(false, 4000), light = swarm(false, 1500);
  const found = [];
  for (let column = 0; column < heavy.starts.length - 1; column++)
    for (let i = heavy.starts[column]; i < heavy.starts[column + 1] && heavy.number[i] < light.count; i++) found.push(i);
  assert.equal(heavy.starts.at(-1), heavy.count);
  assert.deepEqual(found.map((i) => [heavy.number[i], heavy.x[i], heavy.y[i], heavy.z[i], heavy.speed[i], heavy.gleam[i]]),
    Array.from(light.number, (number, i) => [number, light.x[i], light.y[i], light.z[i], light.speed[i], light.gleam[i]]));
});

test('a drop or a flake is only turned down by its column of air when it is out of view', () => {
  const columns = new Columns(), width = 320, height = 180, focal = 193;
  let inView = 0, turnedDown = 0, all = 0;
  for (let n = 0; n < 240; n++) {
    const flakes = n % 2 === 0, sway = flakes ? 0.34 : 0, { count, x, y, z, speed, number, starts } = swarm(flakes, 1500);
    // Level, looking down from a roof, up from the motorway, and straight down.
    const angle = n * 2.4, pitch = [0.1, 0.5, -0.25, 1.5][n % 4], cp = Math.cos(pitch), sp = Math.sin(pitch);
    const camera = { x: (n * 37) % 90, z: -(n * 53) % 70, height: [2, 30, -4, 40][n % 4], c: Math.cos(angle), s: Math.sin(angle) };
    const seconds = n < 200 ? n * 7.3 : n * 40000, slideX = seconds * 3.1, slideZ = seconds * -1.7;
    const centreX = camera.x - 9 * camera.s * cp, centreZ = camera.z - 9 * camera.c * cp, centreY = camera.height - 9 * sp;
    columns.look({ camera, cp, sp, width, height, focal }, centreX, centreZ, slideX, slideZ, sway);
    for (let i = 0, column = 0; i < count; i++) {
      while (i >= starts[column + 1]) column++;
      const up = centreY + wrap(y[i] - speed[i] * seconds - centreY), dy = up - camera.height;
      const dx = centreX + wrap(x[i] + slideX - centreX + sway * Math.sin(seconds * 1.6 + number[i])) - camera.x;
      const dz = centreZ + wrap(z[i] + slideZ - centreZ) - camera.z;
      const f = -camera.s * dx - camera.c * dz, d = cp * f - sp * dy;
      const seen = d >= NEAREST && d <= FURTHEST && Math.abs(camera.c * dx - camera.s * dz) * focal < (d * width) / 2 &&
        Math.abs(sp * f + cp * dy) * focal < (d * height) / 2;
      const kept = up >= columns.low[column] && up <= columns.high[column];
      assert.ok(kept || !seen, `number ${i} of view ${n} is in view`);
      if (n % 4 === 3) continue;
      all++;
      if (seen) inView++;
      if (!kept) turnedDown++;
    }
  }
  assert.ok(inView > all * 0.08, inView / all + ' in view');
  assert.ok(turnedDown > all * 0.7, turnedDown / all + ' turned down');
});
test('snow and rain settle on every junction, but not under a roof or the bridge', () => {
  const block = neighbourhood(false), view = new StreetView(), world = new Model([]);
  // The share of the ground around a point that a shower leaves changed: the
  // same sky just after it, and over ground it never fell on.
  const settled = (kind, place, eye, target) => {
    const from = place.at(...eye), to = place.at(...target);
    for (const p of [from, to]) p.y += land(p.x, p.z);
    const dx = from.x - to.x, dz = from.z - to.z, angle = Math.atan2(dx, dz);
    const camera = {
      x: from.x, z: from.z, height: from.y, angle, c: Math.cos(angle), s: Math.sin(angle),
      pitch: Math.atan2(from.y - to.y, Math.hypot(dx, dz)),
    };
    const later = { ...forecast('overcast'), temperature: kind === 'snow' ? -5 : 8 };
    const draw = (weather, t) => view.draw(camera, 'day', block, [], weather, t).data;
    const untouched = draw(later, 0).slice();
    draw(forecast(kind), 1);
    const after = draw(later, 2);
    let changed = 0;
    for (let row = 170; row < 190; row++)
      for (let i = (row * 640 + 300) * 4, end = i + 160; i < end; i += 4)
        if ([0, 1, 2].some((k) => after[i + k] !== untouched[i + k])) changed++;
    return changed / 800;
  };
  const cut = world.at(21, 0, 21 * SKEW), east = world.at(0, 0, 0, CROSS);
  const sheltered = [
    ['the motorway under the bridge', cut, [0, -3, 13], [0, CUT.floor, 0]],
    ...[[STOPS.south, 3.3], [STOPS.north, 5.5]].map(([{ x, z, angle }, u]) =>
      ['a bus shelter', world.at(x, 0, z, angle).at(u, 0, 0), [-0.8, 1.8, 1.4], [-0.8, 0.1, 3]]),
    ...stations.map(({ name, x, z, angle, forecourt: [u, v] }, i) =>
      [name, east.at(x, 0, z, angle).at(u, 0, v, i ? Math.PI / 2 : 0), [0, 2, -3], [0, 0.08, 0]]),
  ];
  for (const kind of ['snow', 'heavy-rain']) {
    for (const { x, z } of junctions)
      assert.ok(settled(kind, world.at(x, 0, z), [1, 14, 3], [1.5, 0.05, 1.5]) > 0.8, `${kind} misses the junction at ${x}, ${z}`);
    assert.ok(settled(kind, cut, [0, -3, 30], [0, CUT.floor, 22]) > 0.8, kind + ' misses the open motorway');
    for (const [name, ...place] of sheltered) assert.equal(settled(kind, ...place), 0, `${kind} under ${name}`);
  }
  // The paint of a junction takes the weather. Wheels still ride the road under it.
  const ground = roadSurface(block);
  for (const { x, z } of junctions) assert.ok(Math.abs(ground(x + 1.5, z + 1.5) - LEVEL.road) < 0.01);
});
