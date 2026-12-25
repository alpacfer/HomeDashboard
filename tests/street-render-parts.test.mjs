import test from 'node:test';
import assert from 'node:assert/strict';
import { neighbourhood } from '../lib/street/model.ts';
import { aim } from '../lib/street/camera/framing.ts';
import { EDGE, land } from '../lib/street/land.ts';
import { along, roads } from '../lib/street/town.ts';
import { Model, ORIGIN, PAGE, Pages, Parts, PlateMaker, roadSurface, StreetView } from '../lib/street/render.ts';
import { Lens } from '../lib/street/render/lens.ts';
import { hazeEnd } from '../lib/street/render/needs.ts';
import { Sight } from '../lib/street/render/sight.ts';
import { atmosphere } from '../lib/street/weather.ts';
import { batchesOf } from '../lib/street/render/plates/batches.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';

const day = neighbourhood(false), night = neighbourhood(true);
const at = new Date('2026-12-19T14:30:25Z');
const weather = (kind) => kind && forecastView(demoWeatherHours(at, kind), at);
const pixels = ({ data }) => new Uint32Array(data.buffer, data.byteOffset, data.length / 4).slice();
const differ = (a, b) => a.reduce((n, colour, i) => n + (colour !== b[i]), 0);

// What may be loaded in a frame, in faces built: the budget of the main thread and that of a
// worker for a plate, and what the last step of it may go beyond that. The largest step is
// the station, see lib/street/model/town/station.ts.
const MAIN = 120, HAND = 360, STEP = 960;
// Twelve metres a second, at 30 frames.
const PACE = 0.4;

// From the square to the Lidl, in the right-hand lane, and where one looks from there.
const route = [roads.avenue, roads.bridge].flatMap((road) => Array.from({ length: Math.floor(road.length / PACE) }, (_, i) => {
  const { x, z, angle } = along(road, i * PACE, 1.75), to = along(road, Math.min(road.length, i * PACE + 12), 1.75);
  return Math.hypot(to.x - x, to.z - z) > 4 ? aim(x, z, 2.2, to.x, to.z, 1.8) : aim(x, z, 2.2, x + 12 * Math.cos(angle), z + 12 * Math.sin(angle), 1.8);
}));

test('a camera drives to the Lidl and back, and all of the town is there in time', () => {
  for (const [light, kind] of [['day', null], ['night', 'heavy-rain']]) {
    const mesh = light === 'night' ? night : day, forecast = weather(kind), view = new StreetView(2), maker = new PlateMaker(() => mesh);
    // What is made because a picture cannot do without it, and not ahead of it.
    let late = 0, n = 0, plate, faces = 0, bytes = 0, main = 0, hand = 0;
    const seen = maker.afar.seen.bind(maker.afar);
    maker.afar.seen = (lens, far) => {
      const before = maker.afar.work, found = seen(lens, far);
      // Nothing that is in sight is missing.
      const there = new Set(found.map((part) => part.key));
      maker.afar.parts.layers.forEach((_, layer) => {
        if (layer) for (const key of maker.afar.parts.seen(layer, new Sight().aim(lens, far), far)) assert.ok(there.has(key));
      });
      if (n > 60) late += maker.afar.work - before;
      return found;
    };
    const pictures = new Map();
    const drive = (path, back) => path.forEach((camera, i) => {
      n++;
      view.follow(light, mesh, [], forecast, n / 30);
      const before = [view.afar.work, maker.afar.work];
      // Two hands take turns, and this is one of them.
      if (n % 2 || !plate) plate = maker.make({ ...view.order(camera, 1), id: n, zoom: 2 });
      view.show(plate, []);
      if (n > 60) {
        main = Math.max(main, view.afar.work - before[0]);
        hand = Math.max(hand, maker.afar.work - before[1]);
      }
      faces = Math.max(faces, maker.afar.parts.faces, view.afar.parts.faces);
      const place = back ? path.length - 1 - i : i;
      if (place % 500) return;
      bytes = Math.max(bytes, maker.afar.bytes, view.afar.bytes);
      // The same picture on the way back, whatever has been forgotten and built again. Once
      // the light on a face is known all over, a pixel on its edge may get another answer
      // than when it was asked by itself. On the square that is up to 52 pixels of 57,600.
      // It is ordered as the first one was, because the rain has gone on falling.
      const { order, first } = pictures.get(place) ?? { order: structuredClone({ ...view.order(camera, 1), id: n, zoom: 2 }) };
      const picture = pixels(maker.make({ ...order, id: n }).frame);
      if (!back) pictures.set(place, { order, first: picture });
      else assert.ok(differ(picture, first) < 80, `${light}: another picture at ${place}, by ${differ(picture, first)}`);
    });
    drive(route, false);
    drive([...route].reverse(), true);
    assert.equal(pictures.size, Math.ceil(route.length / 500));
    assert.ok(late < HAND, `${light}: ${late.toFixed(0)} too late, in all of the drive`);
    assert.ok(main <= MAIN + STEP, `${light}: ${main.toFixed(0)} in a frame`);
    assert.ok(hand <= HAND + STEP, `${light}: ${hand.toFixed(0)} in a plate`);
    assert.ok(faces <= 76000, `${light}: ${faces} faces`);
    assert.ok(bytes < 12e6, `${light}: ${(bytes / 1e6).toFixed(1)} MB`);
  }
});

test('no step of a part takes long', () => {
  for (const { beyond, close } of [day, night]) for (const layer of [beyond, ...close]) for (let i = Math.floor(-1100 / layer.side); i < 0; i++) for (let j = Math.floor(-1100 / layer.side); j < 4; j++) {
    if (!layer.holds(i, j)) continue;
    const build = layer.build(i, j);
    for (let last = 0, step; !(step = build.next()).done; last = step.value) assert.ok(step.value - last <= STEP, `${step.value - last} faces at ${i}, ${j}`);
  }
});

test('still shots of the town wait for what they see, and look the same from anywhere', () => {
  for (const [light, kind] of [['day', null], ['night', null], ['day', 'snow']]) {
    const mesh = light === 'night' ? night : day, forecast = weather(kind), view = new StreetView(2);
    let t = 1, camera = aim(-20, -20, 4, 0, 0, 1);
    const show = () => pixels(view.draw(camera, light, mesh, [], forecast, (t += 1 / 30)));
    show();
    for (const to of [route[300], route[1500], route[2400], route[300]]) {
      let frames = 0, most = 0;
      for (let before = view.afar.work; !view.ready(to, t + 1 / 30); before = view.afar.work) {
        most = Math.max(most, view.afar.work - before);
        show();
        assert.ok(++frames < 280, 'never ready');
      }
      camera = to;
      const work = view.afar.work;
      show();
      assert.ok(view.afar.work - work <= MAIN + STEP, `${light}: ${(view.afar.work - work).toFixed(0)} in the first frame`);
      assert.ok(most <= 400 + STEP, `${light}: ${most.toFixed(0)} in a frame before the cut`);
      if (kind) continue;
      const fresh = new StreetView(2);
      assert.equal(differ(show(), pixels(fresh.draw(camera, light, mesh, [], forecast, t))), 0, light);
    }
  }
});

test('a place that will be cut to is ready before the cut, for the view and for whoever makes plates', () => {
  const view = new StreetView(2), maker = new PlateMaker(() => day), here = aim(-20, -20, 4, 0, 0, 1), there = route[2000];
  let t = 1;
  view.draw(here, 'day', day, [], null, t);
  maker.make({ ...view.order(here, t), id: 1, zoom: 2 });
  let ready = false, hand = false, frames = 0;
  while (!ready || !hand) {
    ready = view.prepare(there);
    hand = maker.prepare(view.soon(there));
    view.draw(here, 'day', day, [], null, (t += 1 / 30));
    assert.ok(++frames < 400, 'never ready');
  }
  assert.ok(frames > 20, 'a little at a time');
  // Whichever way the camera looks when it gets there.
  const lens = new Lens(2), far = hazeEnd(there, atmosphere(view.soon(there).climate.kind, 'day'));
  assert.ok(far > 150);
  for (let angle = 0; angle < 6.2; angle += 0.4) {
    lens.aim({ ...there, angle, c: Math.cos(angle), s: Math.sin(angle) });
    for (const { afar } of [view, maker]) {
      const before = afar.work;
      assert.ok(afar.seen(lens, far).length > 1);
      assert.equal(afar.work, before, 'something was missing');
    }
  }
});

// A layer of things that are only there for a camera that is near, of a side of its own.
const near = (reach) => ({
  side: 32, over: 2, reach, built: 0, holds: () => true,
  *build(i, j) {
    this.built++;
    const mesh = [], m = new Model(mesh);
    m.box(i * 32 + 15, land(i * 32 + 16, j * 32 + 16), j * 32 + 15, 2, 2, 2, 0xff00ff);
    yield mesh.length;
    return mesh;
  },
});

test('a layer says how large its parts are and how near they are wanted, and shares the budget', () => {
  const layer = near(45), mesh = [...day];
  Object.assign(mesh, { land: day.land, lights: day.lights, beyond: day.beyond, close: [layer] });
  const maker = new PlateMaker(() => mesh), without = new PlateMaker(() => day), view = new StreetView(2);
  view.follow('day', mesh, [], null, 1);
  // Over the square and over the town alike.
  for (const camera of [aim(0, 0, 3, 16, 16, 1), aim(-400, -160, 3, -384, -144, 1)]) {
    const order = { ...view.order(camera, 1), id: 1, zoom: 2 }, found = maker.make(order), plain = without.make(order);
    assert.ok(differ(pixels(found.frame), pixels(plain.frame)) > 20, 'nothing of it is seen');
    const lens = new Lens(2);
    lens.aim(camera);
    for (const { layer: from, box } of maker.afar.seen(lens, 270)) if (from === layer)
      assert.ok(Math.hypot(Math.max(box[0] - camera.x, 0, camera.x - box[1]), Math.max(box[4] - camera.z, 0, camera.z - box[5])) <= 45);
  }
  assert.ok(layer.built < 40, layer.built + ' built');
  const parts = maker.afar.parts, sun = maker.afar.sun;
  assert.deepEqual(parts.layers.slice(1), [day.beyond, layer]);
  // They throw no shadow, so no map waits for them.
  const pages = sun.made;
  sun.make(((-500 * sun.scale) >> 6) + ORIGIN / PAGE, ((-300 * sun.scale) >> 6) + ORIGIN / PAGE);
  assert.equal(sun.made, pages + 1);
});

test('parts are built in steps, forgotten when there are too many, and the same when they are built again', () => {
  // All of the town fits, but not everything that stands in it as it is close by.
  const all = new Parts([day.close[3]], land), keys = all.around(0, -500, -300, 900).filter((key) => all.whole(key).pack.faces), parts = new Parts([day.close[3]], land);
  assert.ok(keys.length > 600);
  const first = parts.whole(keys[0]).pack.corners.slice();
  for (const key of keys) {
    parts.turn();
    parts.whole(key);
    for (let i = 0; i < 50; i++) parts.turn();
  }
  assert.ok(parts.faces <= 74000 && parts.count < keys.length, `${parts.count} parts of ${parts.faces} faces`);
  assert.equal(parts.at(keys[0]), undefined);
  // A little at a time, and no more than one step past the budget.
  let calls = 0;
  for (let done = false; !done; calls++) {
    const before = parts.work;
    done = parts.grow(keys[0], before + 50);
    assert.ok(parts.work - before <= 50 + STEP);
  }
  assert.ok(calls > 2);
  assert.deepEqual(parts.at(keys[0]).pack.corners, first);
});

test('a page is what its place is like, however many have been forgotten', () => {
  const fill = (u, v, cells) => {
    if (u === 0 && v === 0) return false;
    cells.forEach((_, i) => (cells[i] = (u / PAGE) * 100 + v / PAGE + (i % 7)));
    return true;
  };
  const pages = new Pages(2, 5, -1, fill), look = (i, j) => pages.at(i * PAGE + 3 + ORIGIN, j * PAGE + 1 + ORIGIN), cell = (PAGE + 3) % 7;
  for (let round = 0; round < 2; round++) for (let i = -4; i < 5; i++) for (let j = -1; j < 2; j++) assert.equal(look(i, j), i || j ? i * 100 + j + cell : -1);
  const { made, bytes } = pages;
  // What was asked for last is still there, and the memory does not grow.
  look(4, 1);
  assert.equal(pages.made, made);
  assert.ok(bytes < 7 * PAGE * PAGE * 2 + 256 * 256 * 2 + 1);
  pages.forget((u) => u === 4 * PAGE);
  look(4, 1);
  assert.equal(pages.made, made + 1);
});

test('a square that no camera beyond it looks at is painted whole, and one that is left goes with the haze', () => {
  const pack = { faces: 4 }, lit = new Uint8Array(4);
  assert.equal(batchesOf(pack, lit, [], { x: -100 }, 270, 'sun')[0].far, Infinity);
  assert.equal(batchesOf(pack, lit, [], { x: EDGE - 400 }, 270, 'sun')[0].far, 270);
});

test('whoever goes over the edge of the square stands on the road of the town', () => {
  const ground = roadSurface(day);
  for (const x of [-200, -500, -700]) for (const z of [-70, -330, -700]) assert.equal(ground(x, z), day.beyond.floor(x, z));
  // No step at the edge, in the lane.
  const { x, z } = along(roads.avenue, 0, 1.75);
  assert.ok(Math.abs(ground(x - 1, z) - ground(EDGE + 1, z)) < 0.03);
});

test('a camera on the square sees what it did, with the town behind it', () => {
  const alone = Object.assign([...day], { land: day.land, lights: day.lights }), maker = new PlateMaker(() => day), without = new PlateMaker(() => alone);
  const view = new StreetView(2), lens = new Lens(2);
  view.follow('day', day, [], null, 1);
  // From x = -80 on the shadows of the town come in, and those of the western gardens of the
  // square with them: its own map of them ends there.
  for (const [eye, gardens] of [[aim(-70, -34, 3, -160, -62, 2), false], [aim(-100, -40, 2.5, -160, -58, 2), true]]) {
    const order = { ...view.order(eye, 1), id: 1, zoom: 2 }, a = maker.make(order), b = without.make(order), p = pixels(a.frame), q = pixels(b.frame);
    lens.aim(eye);
    let town = 0, shade = 0;
    p.forEach((colour, i) => {
      if (colour === q[i]) return;
      const d = 1 / a.depth[i], side = lens.sideRay[i % 320], vy = (Math.floor(i / 320) + 0.5 - 90) / lens.focal;
      const x = eye.x + d * (side * eye.c - (lens.cp - lens.sp * vy) * eye.s), y = eye.height + d * (-lens.sp - lens.cp * vy);
      // A house or a tree of the town may stand a little over the edge.
      if (x < EDGE + 15) town++;
      else if (gardens && x + 1.25 * y < -102) shade++;
      else assert.fail(`another pixel at x = ${x.toFixed(1)}`);
    });
    assert.ok(town > 200, town + ' pixels of the town');
    assert.equal(shade > 0, gardens);
  }
});

test('a still shot shows as much of the town as a plate does', () => {
  for (const [light, kind] of [['day', null], ['night', 'heavy-rain'], ['day', 'fog']]) for (const camera of [route[500], aim(-560, -400, 20, -650, -600, 2)]) {
    const mesh = light === 'night' ? night : day, view = new StreetView(2);
    view.doubled = false;
    const still = pixels(view.draw(camera, light, mesh, [], weather(kind), 1)).subarray(0, 320 * 180);
    const plate = pixels(new PlateMaker(() => mesh).make({ ...view.order(camera, 1), id: 1, zoom: 2 }).frame);
    // The rain in the air is not on a plate, and what is small in the distance is left out.
    const far = still.reduce((n, p, i) => n + ([0, 8, 16].some((bit) => Math.abs((p >> bit & 255) - (plate[i] >> bit & 255)) > 40)), 0);
    assert.ok(far < still.length * 0.03, `${light}, ${kind}: ${far} pixels`);
  }
});

test('a place that made room for others is not ready any more', () => {
  const maker = new PlateMaker(() => day), view = new StreetView(2), there = view.soon(route[2000]);
  view.follow('day', day, [], null, 1);
  while (!maker.prepare(there));
  assert.equal(maker.prepare(there), true);
  const { parts } = maker.afar, before = parts.count;
  // Somebody walks through all the gardens at the other end of the town: the tiles all fit, but
  // the small things of so many places do not.
  for (const key of parts.around(5, -300, -200, 260)) {
    for (let i = 0; i < 50; i++) parts.turn();
    parts.whole(key);
  }
  const small = () => parts.around(5, there.camera.x, there.camera.z, 20);
  assert.ok(small().some((key) => !parts.at(key)), `all ${before} are still there`);
  assert.ok(parts.around(1, there.camera.x, there.camera.z, 100).every((key) => parts.at(key)));
  assert.equal(maker.prepare(there), false);
  while (!maker.prepare(there));
  assert.ok(small().every((key) => parts.at(key)));
});
