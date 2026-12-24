import test from 'node:test';
import assert from 'node:assert/strict';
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
  paintSurfaces,
  MAP_SIZE,
} from '../lib/street/weather.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { debugFlags } from '../lib/shared/debug-flags.ts';
import { StreetView, Model, roadSurface, texture } from '../lib/street/render.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { stations } from '../lib/street/plan.ts';
import { CROSS, junctions, SKEW, STOPS } from '../lib/street/traffic.ts';
import { Street } from '../lib/street/street.ts';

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
test('snow and rain settle on every junction, but not under a roof or the bridge', () => {
  const block = neighbourhood(false), view = new StreetView(), world = new Model([]);
  // The share of the ground around a point that a shower leaves changed: the
  // same sky just after it, and over ground it never fell on.
  const settled = (kind, place, eye, target) => {
    const from = place.at(...eye), to = place.at(...target);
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
    ['the motorway under the bridge', cut, [0, -3, 13], [0, -5.7, 0]],
    ...[STOPS.south, STOPS.north].map(({ x, z, angle }) =>
      ['a bus shelter', world.at(x, 0, z, angle), [-0.8, 1.8, 1.4], [-0.8, 0.1, 3]]),
    ...stations.map(({ name, x, z, angle }, i) =>
      [name, east.at(x, 0, z, angle).at(i ? 6 : 0, 0, 10, i ? Math.PI / 2 : 0), [0, 2, -3], [0, 0.08, 0]]),
  ];
  for (const kind of ['snow', 'heavy-rain']) {
    for (const { x, z } of junctions)
      assert.ok(settled(kind, world.at(x, 0, z), [1, 14, 3], [1.5, 0.19, 1.5]) > 0.8, `${kind} misses the junction at ${x}, ${z}`);
    assert.ok(settled(kind, cut, [0, -3, 30], [0, -5.7, 22]) > 0.8, kind + ' misses the open motorway');
    for (const [name, ...place] of sheltered) assert.equal(settled(kind, ...place), 0, `${kind} under ${name}`);
  }
  // The road laid across the deck takes the weather. Wheels still ride the deck.
  const ground = roadSurface(block);
  for (const { x, z } of junctions) assert.equal(ground(x + 1.5, z + 1.5), 0.16);
});
