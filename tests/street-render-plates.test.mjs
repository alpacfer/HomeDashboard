import test from 'node:test';
import assert from 'node:assert/strict';
import { neighbourhood } from '../lib/street/model.ts';
import { Model, PlateMaker, StreetView, orbit, solid } from '../lib/street/render.ts';
import { atmosphere, paintMoving, SurfaceMaps } from '../lib/street/weather.ts';
import { Raster, Shades } from '../lib/street/render/raster.ts';
import { Lens } from '../lib/street/render/lens.ts';
import { HeightMap } from '../lib/street/render/shadows.ts';
import { Sky } from '../lib/street/render/sky.ts';
import { packed, HOLES, OUTWARD, PLAIN, WHOLE } from '../lib/street/render/plates/packed.ts';
import { across, ahead, brush, down, fill, lay, project, texU, texV } from '../lib/street/render/plates/spans.ts';
import { Groups, MIXED, readTiles } from '../lib/street/render/plates/groups.ts';
import { DARK, DEPENDS, DarkShades, lampsOn, lampsOver, OPEN, sunOn } from '../lib/street/render/plates/light.ts';
import { Foreground } from '../lib/street/render/plates/over.ts';
import { lampsInRain } from '../lib/street/render/plates/rain.ts';
import { plateBytes, plateOf } from '../lib/street/render/plates/plate.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';

const day = neighbourhood(false), night = neighbourhood(true), blocks = (dark) => (dark ? night : day);
const at = new Date('2026-12-19T14:30:25Z');
const weather = (kind) => kind && forecastView(demoWeatherHours(at, kind), at);
const maker = new PlateMaker(blocks);
const share = (a, b, over = 0) => a.reduce((n, p, i) => n + [0, 8, 16].some((s) => Math.abs(((p >> s) & 255) - ((b[i] >> s) & 255)) > over), 0) / a.length;

// A view that has been told about the moment, and the plate it asks for.
function plated({ light = 'day', kind = null, zoom = 1, camera = orbit(6), by = maker, seconds = 1 } = {}) {
  const view = new StreetView(zoom);
  view.doubled = false;
  view.follow(light, blocks(light === 'night'), [], weather(kind), seconds);
  return { view, plate: by.make({ ...view.order(camera, seconds), id: 1, zoom }) };
}

test('a moving camera sees the picture that a still one has, at either size, in any light and weather', () => {
  for (const zoom of [1, 2])
    for (const [light, kind] of [['day', null], ['dusk', 'fog'], ['night', 'heavy-rain'], ['day', 'snow']]) {
      const camera = orbit(70), { view, plate } = plated({ light, kind, zoom, camera });
      const moving = new Uint32Array(view.show(plate, []).data.buffer, 0, plate.pixels.length).slice();
      const other = new StreetView(zoom);
      other.doubled = false;
      const still = new Uint32Array(other.draw(camera, light, blocks(light === 'night'), [], weather(kind), 1).data.buffer, 0, moving.length);
      const name = [light, kind, zoom].join(' ');
      assert.ok(share(moving, still, 24) < 0.04, name + ' ' + share(moving, still, 24));
      assert.ok(share(moving, still, 90) < 0.004, name + ' ' + share(moving, still, 90));
    }
});

test('lamps and rain in one go are the lamps first and then the rain', () => {
  const maps = new SurfaceMaps(), shelter = new HeightMap(night, true).whole, { view } = plated({ light: 'night', kind: 'heavy-rain' });
  const { lamps } = view.scene, land = night.land;
  for (const zoom of [1, 2]) for (const angle of [6, 70, 200]) {
    const { plate } = plated({ light: 'night', zoom, camera: orbit(angle) }), step = zoom === 1 ? 2 : 1, lens = new Lens(zoom), air = atmosphere('rain', 'night');
    lens.aim(orbit(angle));
    // One upright stripe in four has its light from elsewhere.
    const surfaces = plate.marks.map((mark, i) => (i % 64 < 48 ? mark | MIXED : mark)), climate = { ...view.scene.climate, wet: 1, cover: 0, rain: 1, seconds: 3 };
    const canvas = () => {
      const pixels = plate.pixels.slice(), materials = surfaces.slice(), { width, height, focal, sideRay, camera, cp, sp } = lens;
      const raster = { lens, pixels, depth: plate.depth, materials };
      return { raster, buffer: { pixels, depth: plate.depth, material: materials, width, height, focal, sideRay, zoom, camera, cp, sp, climate, land, sky: { ...air, start: 30 }, shelter } };
    };
    const one = canvas(), two = canvas(), name = zoom + ' ' + angle;
    lampsInRain(one.buffer, maps, lamps.pools, step);
    lampsOver(two.raster, lamps.pools, land, step);
    paintMoving(two.buffer, maps, step);
    assert.deepEqual(one.raster.materials, two.raster.materials, name);
    assert.ok(share(one.buffer.pixels, plate.pixels) > 0.05, name + ' nothing was wet');
    assert.ok(share(one.buffer.pixels, two.buffer.pixels) < 0.03, name + ' ' + share(one.buffer.pixels, two.buffer.pixels));
    assert.ok(share(one.buffer.pixels, two.buffer.pixels, 16) < 0.001, name + ' ' + share(one.buffer.pixels, two.buffer.pixels, 16));
  }
});

test('a plate is the same whoever makes it, and whatever they made before', () => {
  const other = new PlateMaker(blocks), memory = new ArrayBuffer(plateBytes(1));
  other.make(plated({ light: 'night', kind: 'snow', camera: orbit(120) }).plate.order, memory);
  for (const [light, kind] of [['day', 'heavy-rain'], ['night', null]]) {
    const { plate } = plated({ light, kind, by: new PlateMaker(blocks) });
    // Used memory is as good as new.
    const again = other.make(plate.order, memory);
    assert.ok(share(plate.pixels, again.pixels) < 0.001);
    assert.deepEqual(plate.depth, again.depth);
    assert.deepEqual(plate.marks, again.marks);
  }
  assert.ok(new PlateMaker(blocks).warm('day') > 0);
});

test('the parts of a plate share one memory without overlapping', () => {
  for (const zoom of [1, 2]) {
    const memory = new ArrayBuffer(plateBytes(zoom)), { pixels, depth, farthest, marks, frame } = plateOf({ zoom }, memory);
    pixels.fill(1);
    depth.fill(2);
    farthest.fill(3);
    marks.fill(4);
    assert.ok(pixels.every((v) => v === 1) && depth.every((v) => v === 2) && farthest.every((v) => v === 3));
    assert.equal(marks.byteOffset + marks.length, memory.byteLength);
    assert.equal(frame.data.length, frame.width * frame.height * 4);
  }
});

test('whoever stands before the camera is on the picture, and whoever is behind a house is not', () => {
  const camera = orbit(6), mesh = [], { view, plate } = plated({ camera });
  new Model(mesh).wall(-1, -1, 0, 2, 2, 0xff2040);
  const place = (away) => ({ mesh, angle: 0, x: camera.x - away * camera.s, z: camera.z - away * camera.c, y: 0 });
  const bare = plate.pixels.slice();
  const near = view.show(plate, [place(14)]).data.slice();
  assert.ok(share(new Uint32Array(near.buffer), bare) > 0.002);
  const again = plated({ camera });
  view.show(again.plate, [place(-20)]);
  assert.equal(share(again.plate.pixels, bare), 0);
});

test('a still shot after a moving one has caught up with all that changed meanwhile', () => {
  const view = new StreetView(2), camera = orbit(6), other = orbit(70);
  view.doubled = false;
  const seen = () => new Uint32Array(view.frame.data.buffer).slice(0, 320 * 180);
  view.draw(camera, 'day', day, [], null, 1);
  for (let i = 1; i < 5; i++) {
    view.follow('dusk', day, [], null, 1 + i / 30);
    view.show(maker.make({ ...view.order(other, 1), id: i, zoom: 2 }), []);
  }
  view.draw(camera, 'dusk', day, [], null, 1.2);
  const fresh = new StreetView(2);
  fresh.doubled = false;
  fresh.draw(camera, 'dusk', day, [], null, 1.2);
  assert.deepEqual(seen(), new Uint32Array(fresh.frame.data.buffer).slice(0, 320 * 180));
});

test('a mesh is packed into lists that say the same', () => {
  const pack = packed(day);
  assert.equal(packed(day), pack, 'it is done twice');
  assert.equal(pack.faces, day.length);
  for (let i = 0; i < day.length; i += 97) {
    const { points, texture, outward } = day[i];
    assert.equal(pack.starts[i + 1] - pack.starts[i], points.length);
    points.flat().forEach((v, n) => assert.equal(pack.corners[pack.starts[i] * 5 + n], Math.fround(v)));
    assert.equal(!!(pack.kinds[i] & OUTWARD), !!outward);
    assert.equal(!!(pack.kinds[i] & PLAIN), texture.pixels === solid.pixels);
    assert.equal(pack.textures[pack.skins[i]], texture);
  }
  assert.ok(pack.kinds.some((kind) => kind & HOLES) && pack.kinds.some((kind) => kind & WHOLE));
});

test('a face that reaches behind the camera is cut off in front of it', () => {
  Object.assign(brush, { width: 640, height: 360, focal: 386 });
  const put = (points) => points.forEach(([x, y, z], i) => ([across[i], down[i], ahead[i]] = [x, y, z]));
  put([[-1, 0, 5], [1, 0, 5], [1, 1, 5]]);
  assert.equal(project(3), true);
  put([[-1, 0, 5], [1, 0, 5], [0, 1, -5]]);
  assert.equal(project(3), true);
  put([[-1, 0, -1], [1, 0, -1], [0, 1, -5]]);
  assert.equal(project(3), false);
});

test('the texture of ground that is almost level lies where it should, all along a row', () => {
  const kept = { ...brush }, size = 640 * 360, HIGH = 5;
  // Every texel says how far east it is. Eight hundred metres from the middle of the world.
  const texels = Uint8Array.from({ length: 128 * 128 }, (_, i) => i & 31), east = (x) => (x + 800) * 14;
  for (const slant of [0, 1e-4, 1e-3, 0.03]) {
    Object.assign(brush, {
      pixels: new Uint32Array(size), depth: new Float32Array(size), marks: new Uint8Array(size), width: 640, height: 360, focal: 386, hazeStart: 0, hazeRate: 0,
      ramp: Uint32Array.from({ length: 1024 }, (_, i) => i & 31), tones: Uint8Array.from({ length: 1 << 14 }, (_, i) => i & 31), texels, shade: 0, holes: false, farthest: undefined,
    });
    [[-40, 4], [40, 4], [40, 60], [-40, 60]].forEach(([x, z], i) => ([across[i], down[i], ahead[i], texU[i], texV[i]] = [x, HIGH + slant * x, z, east(x), z * 14]));
    assert.ok(project(4) && lay(0, 1, 2));
    fill();
    for (let row = 230; row < 360; row += 7) for (let col = 0; col < 640; col += 3) {
      const u = (col + 0.5 - 320) / 386, v = (row + 0.5 - 180) / 386, is = brush.pixels[row * 640 + col], should = east((u * HIGH) / (v - slant * u));
      const off = Math.abs(((is + 0.5 - should) % 32 + 48) % 32 - 16);
      assert.ok(off < 0.8, `${off} texels off at ${col}, ${row}, on a slant of ${slant}`);
    }
  }
  Object.assign(brush, kept);
});

test('the farthest thing in every square of eight pixels is known', () => {
  const depth = new Float32Array(16 * 16).fill(0.5), farthest = new Float32Array(4);
  depth[9 * 16 + 12] = 0.1;
  depth[3] = 0;
  readTiles(depth, 16, 16, farthest);
  assert.deepEqual([...farthest], [0, 0.5, 0.5, Math.fround(0.1)]);
});

test('a face behind all that is there is left out, and never one of which a pixel would show', () => {
  const { plate } = plated({ camera: orbit(70) }), { width, height } = plate.frame, tiles = new Float32Array(80 * 45);
  readTiles(plate.depth, width, height, tiles);
  const canvas = (farthest) => ({ pixels: new Uint32Array(plate.pixels.length), depth: plate.depth.slice(), marks: new Uint8Array(plate.pixels.length), farthest });
  const [all, some] = [canvas(undefined), canvas(tiles)], ramp = new Uint32Array(1024).fill(9);
  let seed = 7, shown = 0, hidden = 0;
  const any = (low, high) => low + (high - low) * ((seed = Math.imul(seed, 48271) & 0x7fffffff) / 0x7fffffff);
  for (let n = 0; n < 3000; n++) {
    // Large and small, near and far, some of them half out of the picture or behind the camera.
    const far = any(1, 120), x = any(-1, 1) * far, y = any(-0.6, 0.6) * far, size = any(0.02, 0.5) * far, corners = [0, 1, 2].map(() => [x + any(-size, size), y + any(-size, size), far + any(-size, size) * 2.2]);
    const drawn = [all, some].map((on) => {
      Object.assign(brush, on, { width, height, focal: 386, texels: undefined, level: 16, ramp, mark: (n % 200) + 1, hazeStart: 1000, hazeRate: 0.1 });
      corners.forEach((corner, i) => ([across[i], down[i], ahead[i]] = corner));
      if (project(3) && lay(0, 1, 2)) fill();
      return on.marks.includes(brush.mark);
    });
    assert.equal(drawn[0], drawn[1], 'face ' + n);
    if (drawn[0]) shown++; else hidden++;
  }
  assert.ok(shown > 300 && hidden > 300, shown + ' shown and ' + hidden + ' hidden');
  assert.deepEqual(all.depth, some.depth);
  assert.deepEqual(all.marks, some.marks);
  brush.farthest = undefined;
});

test('the sky is the same whether or not it is known where there is none', () => {
  for (const light of ['day', 'dusk', 'night']) {
    const { plate, view } = plated({ light, camera: orbit(20) }), lens = new Lens(1), sky = new Sky(), air = atmosphere('partly', light);
    lens.aim(orbit(20));
    const [all, some] = [undefined, plate.farthest].map((farthest) => {
      const pixels = plate.pixels.slice().fill(5);
      sky.paint(pixels, plate.depth, air, light, 40, 0, view.lens.height, lens, farthest);
      return pixels;
    });
    assert.ok(all.includes(5) && all.some((p) => p !== 5));
    assert.deepEqual(all, some);
  }
});

test('what the sun and the lamps can reach is known of every face, and what is not is asked pixel by pixel', () => {
  const pack = packed(day), lit = new Uint8Array(pack.faces).fill(9), shadows = new HeightMap(day).whole;
  // In two halves, as plates do it.
  sunOn(pack, shadows, lit, 0, 9000);
  sunOn(pack, shadows, lit, 9000, pack.faces);
  for (const kind of [OPEN, DARK, DEPENDS]) assert.ok(lit.includes(kind));
  assert.ok(!lit.includes(9));
  const pools = new Uint8Array(pack.faces);
  lampsOn(pack, night.lights, pools);
  assert.ok(pools.includes(OPEN) && pools.includes(DEPENDS) && !pools.includes(DARK));
  lampsOn(pack, [], pools);
  assert.ok(pools.every((v) => v === OPEN));
});

test('most of the block is left out of a picture that does not show it', () => {
  const lens = new Lens(1), pack = packed(day), shades = new Shades(atmosphere('clear', 'day'));
  const raster = new Raster(lens, new Uint32Array(640 * 360), shades), groups = new Groups(lens);
  lens.aim(orbit(6));
  raster.depth.fill(0);
  groups.draw(raster, [{ pack, lit: new Uint8Array(pack.faces), far: Infinity, sure: Infinity, doubt: -Infinity, lean: 0 }], new DarkShades().under(shades));
  assert.ok(groups.drawn > 500 && groups.drawn < pack.faces / 2, groups.drawn + ' of ' + pack.faces);
  // Whoever is hidden need not be drawn: that is what the plate keeps them for.
  assert.equal(typeof new Foreground(shades).hidden, 'function');
});
