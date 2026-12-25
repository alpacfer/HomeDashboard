import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, StreetView, orbit, solid, texture } from '../lib/street/render.ts';
import { blockBounds, drawBlock, GROUP, Tiles } from '../lib/street/render/block.ts';
import { findGlows, lampGlows, lampPools } from '../lib/street/render/lamps.ts';
import { Lens } from '../lib/street/render/lens.ts';
import { facesOf, packOf } from '../lib/street/render/pack.ts';
import { ACTOR, MIDDLES, OWN, Raster } from '../lib/street/render/raster.ts';
import { HeightMap, inShade, sunlight } from '../lib/street/render/shadows.ts';
import { Sky } from '../lib/street/render/sky.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { streetColour } from '../lib/shared/tv-art.ts';

const shape = (draw) => {
  const mesh = [];
  draw(new Model(mesh));
  return mesh;
};
const block = shape((m) => {
  m.floor(-40, 0.1, -60, 80, 70, 0x777078);
  m.box(4, 0.1, -20, 9, 7, 5, 0xaa6644);
  m.light(-1, 7.5, -12);
  m.light(3, 6, -9);
});
const van = shape((m) => m.box(-2, 0.1, -0.9, 4, 2.3, 1.8, 0x446688));
const person = shape((m) => m.box(-0.2, 0.1, -0.2, 0.4, 1.7, 0.4, 0xcc5544));
const walking = shape((m) => m.box(-0.3, 0.1, -0.2, 0.6, 1.6, 0.4, 0xcc5544));
const wheel = shape((m) => {
  m.wall(-0.4, -0.4, 0.1, 0.8, 0.8, 0x222222);
  m.wire([-0.3, 0, 0.12], [0.3, 0, 0.12], 0xffffff);
});
const camera = { x: 0, z: 0, height: 2.6, angle: 0, pitch: 0.12, c: 1, s: 0 };
const place = (mesh, x, z, more) => ({ mesh, x, y: 0, z, angle: 0.4, ...more });
const weather = (kind) => forecastView(demoWeatherHours(new Date('2026-12-19T14:30:25Z'), kind), new Date('2026-12-19T14:30:25Z'));

// deepEqual spells out a million bytes when two frames differ.
function same(frame, expected, when) {
  if (Buffer.from(frame.data.buffer).equals(Buffer.from(expected.data.buffer))) return;
  const a = new Uint32Array(frame.data.buffer), b = new Uint32Array(expected.data.buffer);
  const at = a.findIndex((colour, i) => colour !== b[i]);
  assert.equal(at, -1, when + ': differs at ' + (at % 640) + ', ' + Math.floor(at / 640));
}

// A display that keeps its layer, against one that draws every frame from
// nothing. Objects are never handed over twice, since the simulation may give
// the same one to another actor, or another one to the same.
function stage(light = 'day', forecast = null) {
  const kept = new StreetView(2), fresh = new StreetView(2);
  let frame = 0;
  const show = (actors, view = camera) => {
    const seconds = 1 + frame++ / 10, copy = () => actors.map((actor) => ({ ...actor }));
    fresh.shot.forget();
    const expected = fresh.draw(view, light, block, copy(), forecast, seconds);
    same(kept.draw(view, light, block, copy(), forecast, seconds), expected, light + ' frame ' + frame);
    assert.equal(fresh.still.size, 0);
  };
  // As many frames as it takes for whatever stands still to be in the layer.
  const rest = (actors, view) => {
    for (let i = 0; i < 25; i++) show(actors, view);
  };
  return { still: kept.still, show, rest };
}

test('an actor joins the layer after a second at rest and leaves it in the frame it moves, goes or changes', () => {
  for (const light of ['day', 'night']) {
    const { show, rest, still } = stage(light), parked = place(van, -3, -10), waiting = place(person, 0.5, -7);
    for (let i = 0; i < 9; i++) show([parked, waiting]);
    assert.equal(still.size, 0);
    rest([parked, waiting]);
    assert.equal(still.size, 2);
    const { made } = still;
    // Someone walks past in front and behind.
    for (let i = 0; i < 12; i++) show([place(walking, i / 2 - 4, i % 2 ? -8.5 : -13), parked, waiting]);
    assert.deepEqual([still.size, still.made], [2, made]);
    // One starts to move, by very little.
    show([place(van, -3.001, -10), waiting]);
    assert.equal(still.size, 1);
    rest([parked, waiting]);
    assert.equal(still.size, 2);
    // It disappears.
    show([waiting]);
    assert.equal(still.size, 1);
    rest([parked, waiting]);
    // It takes a step on the spot.
    show([parked, place(walking, 0.5, -7)]);
    assert.equal(still.size, 1);
    rest([parked, waiting]);
    // Everything goes at once, and comes back.
    show([]);
    assert.equal(still.size, 0);
    show([parked, waiting]);
    assert.equal(still.size, 0);
  }
});

test('those that come to rest one after another join together, and twins in one place are both kept', () => {
  const { show, still } = stage();
  const cars = Array.from({ length: 6 }, (_, i) => place(van, i * 2 - 6, -14 - i));
  // Each stops a third of a second after the one before.
  for (let i = 0; i < 60; i++) show(cars.map((car, j) => ({ ...car, x: car.x - Math.max(0, j * 3 - i) / 9 })));
  assert.equal(still.size, 6);
  assert.ok(still.made <= 3, 'made ' + still.made + ' times');
  const { made } = still, twins = [...cars, cars[2], cars[2]];
  for (let i = 0; i < 40; i++) show(twins);
  assert.equal(still.size, 8);
  // Without the one that now has company, and a second later with all three.
  assert.equal(still.made, made + 2);
  show([...cars, cars[2]]);
  assert.equal(still.size, 7);
});

test('the parts of a vehicle rest together, tremble less than an atom and creep no further', () => {
  const { show, still } = stage();
  const car = (spin, roll = 0) => ({ ...place(van, -2, -9), assemble() {
    return [{ ...place(wheel, -2, -8), spin }, { ...place(van, -2, -9), pitch: 0.01, roll }];
  } });
  for (let i = 0; i < 25; i++) show([car(1 + i * 1e-13, 1e-12 / (i + 1))]);
  assert.equal(still.size, 2);
  // The wheel turns, so the body goes with it.
  show([car(1.01)]);
  assert.equal(still.size, 0);
  // Something is added to it: it all leaves, and all of it comes back.
  for (let i = 0; i < 25; i++) show([car(1)]);
  const laden = { ...car(1), assemble: () => [...car(1).assemble(), place(person, -2, -7.4)] };
  show([laden]);
  assert.equal(still.size, 0);
  for (let i = 0; i < 25; i++) show([laden]);
  assert.equal(still.size, 3);
  // Slow enough to pass between two frames, but not for long.
  for (let i = 0; i < 60; i++) {
    show([car(2 + i * 4e-10)]);
    assert.equal(still.size, 0);
  }
});

test('the layer follows the lamps, the camera and the weather below it', () => {
  const parked = place(van, -2, -11), waiting = place(person, 2, -8);
  const dark = { mesh: [], x: 0, y: 0, z: 0, angle: 0, bulb: 0, broken: true };
  for (const kind of ['clear', 'heavy-rain', 'snow']) {
    const { show, rest, still } = stage('night', weather(kind));
    rest([parked, waiting]);
    assert.equal(still.size, 2);
    const { made } = still;
    // The lamp over the parked car goes out, and comes back.
    for (let i = 0; i < 4; i++) show([parked, waiting, dark]);
    for (let i = 0; i < 4; i++) show([parked, waiting]);
    // Somebody steps in front of the other bulb, or is a wall for a moment.
    for (let i = 0; i < 4; i++) show([place(van, 1.5, -5, { y: 2.2 + (i % 2) }), parked, waiting]);
    assert.deepEqual([still.size, still.made], [2, made]);
    // A cut empties it, and nothing of the old view is left in the new one.
    const other = { ...camera, x: 3, height: 4 };
    show([parked, waiting], other);
    assert.equal(still.size, 0);
    rest([parked, waiting], other);
    assert.equal(still.size, 2);
    show([parked, waiting]);
    assert.equal(still.size, 0);
  }
  // A camera that never stops, as in the diagnostic views.
  const { show, still } = stage('day', weather('clear'));
  for (let i = 0; i < 40; i++) show([parked, waiting], { ...camera, x: i / 50 });
  assert.equal(still.made, 0);
});

test('a clock that stands still or goes back leaves no actor at rest', () => {
  const view = new StreetView(2), fresh = new StreetView(2), parked = place(van, -2, -11);
  for (const seconds of [5, 5, 5, 6.5, 8, 8, 2, 2.5]) {
    fresh.shot.forget();
    same(view.draw(camera, 'day', block, [{ ...parked }], null, seconds), fresh.draw(camera, 'day', block, [parked], null, seconds), seconds + ' s');
    assert.equal(view.still.size, seconds === 6.5 || seconds === 8 ? 1 : 0);
  }
});

test('of two things in one place the first in the list shows, also when the list turns round', () => {
  const { show, rest, still } = stage(), other = shape((m) => m.box(-2, 0.1, -0.9, 4, 2.3, 1.8, 0xeecc33));
  const pair = [place(van, 0, -9), place(other, 0, -9)];
  rest(pair);
  assert.deepEqual([still.size, still.made], [2, 1]);
  show(pair.toReversed());
  assert.equal(still.made, 2);
});

// Something of every kind the model builds actors from, from a metre to a
// millimetre: boxes, limbs, strips that share corners, bent quads and wires.
function clutter(seed) {
  let n = seed;
  const random = () => (n = (n * 16807) % 2147483647) / 2147483647, colour = () => Math.floor(random() * 0xffffff);
  return shape((m) => {
    for (let i = 0; i < 24; i++) {
      const size = 0.9 ** (i * 2), at = () => random() * 1.6 - 0.8;
      const [x, y, z, w, h, d] = [at(), random() * 1.5, at(), size * random(), size * random(), size * random()];
      m.at(x, y, z, random() * 6).box(0, 0, 0, w, h, d, colour());
      m.face([[x, y, z], [x + w, y + h / 3, z], [x + w, y, z + d], [x, y - h / 4, z + d]], colour());
      const rim = (j, r) => [x + r * Math.cos(j), y + r * Math.sin(j), z];
      for (let j = 0; j < 6; j++) m.face([rim(j, w), rim(j + 1, w), rim(j + 1, w / 2), rim(j, w / 2)], colour(), solid, 0.5 + random());
      m.face([0, 1, 2, 3, 4].map((j) => rim(-j, h)), colour(), i % 3 ? solid : stripes);
      m.wire([x, y, z], [x + w, y + h, z - d], colour());
    }
  });
}
const stripes = texture(0.7, (x) => (x % 9 < 2 ? 0 : 12 + (x % 7)));

test('an actor is drawn as the block would be, however small, near or far', () => {
  const actor = new StreetView(2), wall = new StreetView(2);
  // Fog puts every couple of metres in another shade.
  const fog = weather('fog');
  for (let i = 0; i < 160; i++) {
    const mesh = clutter(i + 1), away = [0.4, 1.3, 3, 8, 20, 45][i % 6];
    const x = Math.sin(i) * away * 0.7, y = Math.cos(i * 3) * away * 0.3, z = -away - 0.5;
    // The same numbers added in the same order. A side of the block that is seen
    // from behind is left out, which no actor does.
    const stood = mesh.map((face) => ({ ...face, points: face.points.map((p) => [p[0] + x, p[1] + y, p[2] + z, p[3], p[4]]), outward: false, surface: 0 }));
    const view = { x: 0, z: 0, height: 1, angle: 0, pitch: i % 4 ? 0.1 : 0, c: 1, s: 0 };
    for (const forecast of [null, fog])
      same(actor.draw(view, 'night', [], [{ mesh, x, y, z, angle: 0 }], forecast), wall.draw(view, 'night', stood, [], forecast), 'heap ' + i);
  }
});

test('leaving out groups too small or too far aside never changes the picture, however the actor leans', () => {
  const some = new StreetView(2), all = new StreetView(2), view = { x: 0, z: 0, height: 1, angle: 0, pitch: 0.1, c: 1, s: 0 };
  for (let i = 0; i < 160; i++) {
    const mesh = clutter(i + 500), whole = mesh.map((face) => ({ ...face })), faces = facesOf(whole);
    packOf(whole).faces = { ...faces, radii: faces.radii.map(() => Infinity) };
    const away = [0.9, 2, 5, 14, 30, 60][i % 6], lean = (j) => Math.sin(i * j) * 0.9;
    const pose = { x: Math.sin(i) * away * 0.8, y: lean(4), z: -away, angle: i, pitch: lean(1), roll: lean(2), ...(i % 2 && { spin: i }), ...(i % 3 === 0 && { pivot: 0 }) };
    same(some.draw(view, 'day', [], [{ mesh, ...pose }]), all.draw(view, 'day', [], [{ mesh: whole, ...pose }]), 'heap ' + i);
  }
});

test('a dyed mesh is drawn as one that has those colours of its own, and shares its faces', () => {
  const some = new StreetView(2), own = new StreetView(2), view = { x: 0, z: 0, height: 1, angle: 0, pitch: 0.1, c: 1, s: 0 };
  const wardrobe = [[0x112233, 0xcc4433, 0x3366aa, 0xddbb55], [0xeeddcc, 0x225544, 0x1ffcc88, 0x101018]];
  for (let i = 0; i < 60; i++) {
    // Every fifth face keeps a colour of its own.
    const shared = clutter(i + 900).map((face, k) => ({ ...face, colour: k % 5 < 4 ? k % 5 : face.colour })), away = [0.4, 0.9, 3, 14, 40][i % 5];
    const pose = { x: Math.sin(i) * away * 0.5, y: 0, z: -away, angle: i };
    for (const dyes of wardrobe) {
      const mesh = Object.assign([...shared], { dyes }), plain = shared.map((face) => ({ ...face, colour: face.colour < 4 ? dyes[face.colour] : face.colour }));
      same(some.draw(view, 'day', [], [{ mesh, ...pose }]), own.draw(view, 'day', [], [{ mesh: plain, ...pose }]), 'heap ' + i);
      assert.deepEqual(Object.keys(facesOf(mesh)), Object.keys(facesOf(plain)));
    }
  }
});

test('a mesh is packed into groups that share corners, each face once and in order', () => {
  const mesh = [...van, ...person, ...wheel, ...clutter(7)], faces = facesOf(mesh);
  assert.equal(faces.firstFace[0], 0);
  assert.equal(faces.firstFace[faces.groups], mesh.length);
  // A box has eight corners, not one for each corner of each side.
  assert.equal(faces.firstCorner[1], 8);
  assert.equal(faces.firstFace[1], 5);
  let wires = 0;
  for (let group = 0; group < faces.groups; group++) {
    const first = faces.firstCorner[group];
    assert.ok(faces.firstCorner[group + 1] - first <= MIDDLES - OWN);
    assert.ok(faces.firstFace[group + 1] > faces.firstFace[group]);
    for (let index = faces.firstFace[group]; index < faces.firstFace[group + 1]; index++) {
      const { points } = mesh[index], corners = faces.corners.subarray(faces.starts[index], faces.starts[index + 1]);
      assert.equal(corners.length, points.length);
      if (points.length === 2) wires++;
      for (const [i, slot] of corners.entries()) {
        const at = (first + slot - OWN) * 3, place = faces.places.subarray(at, at + 3);
        assert.ok(Math.hypot(...points[i].slice(0, 3).map((n, axis) => n - place[axis])) < 1e-8);
        assert.ok(Math.hypot(...place.map((n, axis) => n - faces.middles[group * 3 + axis])) <= faces.radii[group]);
        // A wire is a pixel wide from any distance.
        assert.equal(faces.radii[group] === Infinity, points.length === 2);
      }
    }
  }
  assert.equal(wires, 25);
  // Filled whole only when flat and without a dent.
  const [flat, bent, dented] = [
    [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], [[0, 0, 0], [1, 0, 0], [1, 1, 0.01], [0, 1, 0]], [[0, 0, 0], [1, 0, 0], [0.2, 0.2, 0], [0, 1, 0]],
  ].map((points) => facesOf(shape((m) => m.face(points, 0x777777))).flat[0]);
  assert.deepEqual([flat, bent, dented], [1, 0, 0]);
});

test('the next shot can be drawn a little at a time beside the one on screen', () => {
  const street = shape((m) => {
    m.floor(-60, 0.1, -60, 120, 120, 0x777078);
    for (let i = 0; i < 60; i++) m.at(Math.sin(i * 7) * 30, 0.1, Math.cos(i * 3) * 30, i).box(0, 0, 0, 2 + (i % 5), 1 + (i % 9), 3, 0x553311 * (1 + (i % 3)));
    for (let i = 0; i < 9; i++) m.light(Math.sin(i * 2) * 14, 5, Math.cos(i * 2) * 14);
  });
  assert.ok(street.length > GROUP * 10 && street.length % GROUP);
  const bounds = blockBounds(street), shadows = new HeightMap(street).whole, sky = new Sky(new Lens(2));
  // Cut a range into pieces of every length there is up to `most`.
  const pieces = (length, most, draw) => {
    for (let from = 0, i = 1; from < length; i++) {
      const to = Math.min(length, from + 1 + ((i * 5) % most));
      draw(from, to);
      from = to;
    }
  };
  for (const [i, light] of ['day', 'dusk', 'night', 'night', 'day', 'night'].entries()) {
    const on = new StreetView(2), next = new StreetView(2), forecast = i === 3 ? weather('fog') : null;
    const now = orbit(i * 8 + 3), then = orbit(i * 31 + 9), actors = [place(van, 0, -3), place(person, 2, 2)];
    on.draw(now, light, street, actors, forecast);
    // What the view makes of that shot by itself.
    next.draw(then, light, street, [], forecast);
    const lens = new Lens(2), raster = new Raster(lens, new Uint32Array(lens.width * lens.height).fill(7), on.shades);
    lens.aim(then);
    raster.hazeStart = next.raster.hazeStart;
    const { shot } = next;
    const { pixels, depth, materials } = raster, { height } = lens, { sun } = on.scene.air;
    pieces(Math.ceil(street.length / GROUP), 4, (from, to) => {
      drawBlock(raster, street, bounds, from * GROUP, Math.min(street.length, to * GROUP));
      // The shot on screen goes on in between.
      on.draw(now, light, street, actors, forecast);
    });
    assert.deepEqual([depth, materials], [shot.bare.depth, shot.bare.materials]);
    const drawn = depth.findIndex((inv, at) => inv && pixels[at] !== shot.bare.pixels[at]);
    assert.equal(drawn, -1);
    const tiles = new Tiles(lens);
    pieces(height, 23, (from, to) => tiles.read(depth, from, to));
    assert.deepEqual(tiles.farthest, shot.tiles.farthest);
    sky.forget();
    pieces(height, 31, (from, to) => sky.paint(pixels, depth, on.scene.air, light, shot.origin, from, to, lens));
    if (light === 'night') {
      pieces(height, 17, (from, to) => lampPools(lens, pixels, depth, on.scene.lamps.pools, undefined, undefined, from, to));
      const glows = findGlows(lens, depth, on.scene.lamps.active, i === 3);
      pieces(height, 11, (from, to) => lampGlows(lens, pixels, depth, glows, undefined, from, to));
    } else pieces(height, 17, (from, to) => sunlight(lens, pixels, depth, shadows, sun, undefined, from, to));
    assert.equal(pixels.findIndex((colour, at) => colour !== shot.lit[at]), -1, light + ' ' + i);
  }
});

test('a car whose hazard lights flash is not at rest, since they are flush with it and drawn before it', () => {
  const { show, rest, still } = stage('night');
  // As flush as they come: the same corners, so every pixel is a tie.
  const lights = shape((m) => m.box(-2, 0.1, -0.9, 4, 0.5, 1.8, 0xffaa22)), car = place(van, -3, -10), flash = place(lights, -3, -10);
  rest([place(person, 2, -8), car]);
  assert.equal(still.size, 2);
  for (let i = 0; i < 40; i++) {
    show([...(i % 6 < 3 ? [flash] : []), place(person, 2, -8), car]);
    assert.equal(still.size, 1);
  }
  rest([place(person, 2, -8), car]);
  assert.equal(still.size, 2);
});

test('lamp light written out for speed gives the colours that streetColour does', () => {
  const lens = new Lens(2);
  lens.aim({ x: 0, z: 0, height: 5, c: Math.cos(0.4), s: Math.sin(0.4), angle: 0.4, pitch: 0.1 });
  const { width, height, focal, sideRay, camera, cp, sp } = lens, size = width * height;
  // From arm's length to beyond the reach of any lamp, over every shade.
  const depth = Float32Array.from({ length: size }, (_, i) => (i % 97 ? 1 / (0.5 + (i % 193)) : 0));
  const dark = Uint32Array.from({ length: size }, (_, i) => (0xff000000 | (Math.imul(i, 0x9e3779b1) >>> 8 & 0xf8f8f8)) >>> 0);
  const pools = Uint8Array.from({ length: 1024 * 1024 }, (_, i) => (i * 7) & 255), lit = dark.slice();
  lampPools(lens, lit, depth, pools);
  let changed = 0;
  for (let i = 0; i < size; i++) {
    const row = Math.floor(i / width), d = 1 / depth[i], vy = (row + 0.5 - height / 2) / focal, side = sideRay[i % width];
    const forward = cp - sp * vy, y = camera.height + d * (-sp - cp * vy);
    const u = (camera.x + d * (side * camera.c - forward * camera.s)) * 2 + 512.5, v = (camera.z - d * (side * camera.s + forward * camera.c)) * 2 + 512.5;
    const inside = depth[i] >= 0.006 && y >= -0.1 && y <= 6 && u >= 0 && v >= 0 && u < 1024 && v < 1024;
    const k = inside ? (pools[Math.floor(v) * 1024 + Math.floor(u)] / 255) * Math.min(1, 1 - y / 6) * Math.min(1, (170 - d) / 85) : 0;
    const r = dark[i] & 255, g = (dark[i] >> 8) & 255, b = (dark[i] >> 16) & 255;
    assert.equal(lit[i], k ? streetColour(r + (r * 1.6 + 29) * k, g + (g * 0.86 + 20) * k, b + 10 * k) : dark[i], 'pixel ' + i);
    if (lit[i] !== dark[i]) changed++;
  }
  assert.ok(changed > size * 0.1, changed + ' pixels lit');
});

test('a colour in the shade can be looked up, and is what the sum gives', () => {
  for (const sun of [0.35, 1, 0.8]) for (let i = 0; i < 32; i++) {
    const v = i * 8, shade = inShade(sun);
    const looked = (shade[i] | shade[32 + (31 - i)] | shade[64 + i]) >>> 0, w = 248 - v;
    assert.equal(looked, streetColour(v * (1 - 0.44 * sun) + 6 * sun, w * (1 - 0.39 * sun) + 5 * sun, v * (1 - 0.22 * sun) + 9 * sun), sun + ' of ' + v);
  }
});

test('light falls on every pixel of an actor and on no other, wherever in a row they are', () => {
  const lens = new Lens(2);
  lens.aim({ x: 0, z: 0, height: 5, c: 1, s: 0, angle: 0, pitch: 0.1 });
  const { width, height } = lens, size = width * height, raster = new Raster(lens, new Uint32Array(size), undefined);
  const ground = Uint32Array.from({ length: size }, (_, i) => (0xff000000 | (Math.imul(i, 0x9e3779b1) >>> 8 & 0xf8f8f8)) >>> 0);
  raster.depth.fill(1 / 30);
  // Alone, in pairs and in long stretches, among ground of every kind.
  for (let i = 0; i < size; i++) raster.materials[i] = Math.imul(i >> (i % 5000 < 2500 ? 0 : 5), 0x9e3779b1) >>> 28 < 3 ? ACTOR : i % 8;
  for (let row = 0; row < height; row++) {
    raster.lefts[row] = row % 11;
    raster.rights[row] = width - (row % 7);
  }
  const pools = new Uint8Array(1024 * 1024).fill(200), shadows = new Float32Array(1024 * 1024).fill(50);
  for (const light of [(pixels, only) => lampPools(lens, pixels, raster.depth, pools, undefined, only), (pixels, only) => sunlight(lens, pixels, raster.depth, shadows, 1, only)]) {
    const all = ground.slice(), some = ground.slice();
    light(all);
    light(some, raster);
    let lit = 0;
    for (let i = 0; i < size; i++) {
      const col = i % width, row = (i - col) / width, inside = col >= raster.lefts[row] && col < raster.rights[row];
      if (some[i] !== (raster.materials[i] === ACTOR && inside ? all[i] : ground[i])) assert.fail('pixel ' + i);
      if (some[i] !== ground[i]) lit++;
    }
    assert.ok(lit > 1000, lit + ' pixels');
  }
});

test('a car half behind the camera marks the columns it is drawn in, not the whole screen', () => {
  const car = shape((m) => m.box(-2, 0.1, -0.9, 4, 1.4, 1.8, 0xaa3322)), marks = [];
  // Under a lamp: who is out of the light has no columns to mark.
  const under = shape((m) => {
    m.floor(-40, 0.1, -60, 80, 70, 0x777078);
    m.light(0, 7.5, 9.5);
  });
  // Past the left shoulder, past the right one, and right before the lens.
  for (const [x, z] of [[-1.9, 9], [2.1, 9.2], [0.4, 7], [-1.2, 11]]) {
    const view = new StreetView(2);
    view.draw({ x: 0, z: 10, height: 1.5, c: 1, s: 0, angle: 0, pitch: 0.15 }, 'night', under, [{ mesh: car, x, y: 0, z, angle: 1.4 }]);
    const { materials, lefts, rights, actor, lens: { width, height } } = view.raster;
    let drawn = 0, looked = 0;
    for (let row = 0; row < height; row++) {
      looked += Math.max(0, rights[row] - lefts[row]);
      for (let col = 0; col < width; col++) {
        if (materials[row * width + col] !== actor) continue;
        drawn++;
        assert.ok(col >= lefts[row] && col < rights[row], `column ${col} of row ${row}`);
      }
    }
    marks.push([drawn, looked, width * height]);
  }
  assert.ok(marks.every(([drawn]) => drawn > 500), marks.join(' | '));
  assert.ok(marks.some(([, looked, all]) => looked < all * 0.7), marks.join(' | '));
});
