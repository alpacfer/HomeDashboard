import test from 'node:test';
import assert from 'node:assert/strict';
import { BETWEEN, BITS, Frame, IDLE, layFor, NEVER, PART, Plots, Room, runs, SEEN, SOLID, Stream, TOWN, WANTED } from '../lib/street/gpu.ts';
import { FRAME, FRAGMENT, HAZE, HEIGHTS, REACHES, VERTEX } from '../lib/street/gpu/shaders/common.ts';
import { fallFragment, fallVertex } from '../lib/street/gpu/shaders/falling.ts';
import { SURFACE } from '../lib/street/gpu/shaders/ground.ts';
import * as lights from '../lib/street/gpu/shaders/lights.ts';
import { skyFragment, skyVertex } from '../lib/street/gpu/shaders/sky.ts';
import { heightFragment, heightVertex, solidFragment, solidVertex } from '../lib/street/gpu/shaders/solid.ts';
import { speechFragment, speechVertex } from '../lib/street/gpu/shaders/speech.ts';
import { atmosphere, GroundWeather } from '../lib/street/weather.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { forecastView } from '../lib/data/forecast-view.ts';

const NOW = new Date('2026-12-19T14:30:25Z');
const weather = { air: atmosphere('partly', 'day'), climate: new GroundWeather().update(forecastView(demoWeatherHours(NOW, 'partly'), NOW), 60), high: true };
const lay = { x: 0, z: 0, half: 60, top: 60 };
const aimed = (eye) => { const frame = new Frame(); frame.aim(eye, 1280, 720, weather, lay, lay, lay); return frame; };

test('a place comes out where the lens has it, and only what is ahead is seen', () => {
  const frame = aimed([10, 2, 30, 0, 0, 1]), on = (x, y, z) => { const v = frame.view, [a, b, , w] = [0, 1, 2, 3].map((r) => v[r] * x + v[4 + r] * y + v[8 + r] * z + v[12 + r]); return { x: a / w, y: b / w, w }; };
  // The matrix counts from the camera, so that far out in the town there are digits enough.
  const ahead = on(0, 0, -20);
  assert.ok(Math.abs(ahead.x) < 1e-6 && Math.abs(ahead.y) < 1e-6 && Math.abs(ahead.w - 20) < 1e-5);
  assert.ok(on(3, 0, -20).x > 0 && on(0, 3, -20).y > 0);
  const box = (x, z) => [x - 1, x + 1, 0, 3, z - 1, z + 1];
  assert.ok(frame.sees(box(10, 0)) && !frame.sees(box(10, 60)) && !frame.sees(box(110, 0)) && frame.sees(box(10, 30)));
  assert.ok(Math.abs(frame.away(box(10, 0)) - 29) < 1e-4);
  assert.ok(frame.block.every(Number.isFinite) && frame.end > 100);
  // In rows of six, as the plots have them.
  assert.equal(frame.sees([...box(10, 60), ...box(10, 0)], 6), true);
});

test('a map of the ground lies on whole cells, so nothing in it moves with the camera', () => {
  const cell = 120 / 1024;
  for (let i = 0; i < 50; i++) {
    const { x, z } = layFor([i * 0.37, 2, i * 0.11, i * 0.02, 0, 1], 0, 60, 1024, [1.25, 0.43]);
    for (const n of [x, z]) assert.ok(Math.abs(n / cell - Math.round(n / cell)) < 1e-6);
  }
});

test('what lies close together is one order, what is not to be drawn never in it', () => {
  const pieces = [[0, 0, 300], [0, 300, 300], [0, 600, 300], [0, 900 + BETWEEN, 300], [0, 1200 + BETWEEN, 300], [1, 0, 300]], spans = Int32Array.from(pieces.flat()), order = Uint16Array.from(pieces.keys());
  const orders = (...states) => { const out = []; runs(spans, order, Uint8Array.from(states), (...one) => out.push(one)); return out; };
  assert.deepEqual(orders(WANTED, IDLE, WANTED, IDLE, IDLE, WANTED), [[0, 0, 900], [1, 0, 300]]);
  assert.deepEqual(orders(WANTED, NEVER, WANTED, IDLE, IDLE, IDLE), [[0, 0, 300], [0, 600, 300]]);
  assert.deepEqual(orders(IDLE, IDLE, WANTED, WANTED, IDLE, IDLE), [[0, 600, 600 + BETWEEN]]);
  assert.deepEqual(orders(IDLE, WANTED, IDLE, IDLE, WANTED, IDLE), [[0, 300, 300], [0, 1200 + BETWEEN, 300]]);
  assert.deepEqual(orders(IDLE, NEVER, IDLE, NEVER, IDLE, IDLE), []);
});

test('every plot that the camera sees is drawn, and none of another copy of the street', () => {
  const plots = new Plots(), where = [];
  const add = (x, z, kind, set) => { const n = where.length, box = [x, x + 10, 0, 5, z, z + 10]; where.push({ n, box, kind, set, id: plots.add(box, kind, set, { page: n % 3, from: n * 30, many: 30 }, { page: 0, from: 0, many: 0 }) }); };
  // More than there is room for at first.
  for (let i = 0; i < 2600; i++) add((i % 50) * 10 - 250, Math.floor(i / 50) * 10 - 250, SOLID | SEEN | (i % 2 ? TOWN : 0), i % 7 ? 1 : 2);
  const frame = aimed([0, 2, 0, 0.4, 0, 1]), check = () => {
    const drawn = new Set(), out = (page, from, many) => { for (let k = from; k < from + many; k += 30) if ((k / 30) % 3 === page) drawn.add(k / 30); };
    plots.look(frame, 1, [out, () => assert.fail('there are no holes')]);
    for (const { n, box, set, gone } of where) {
      if (gone) continue;
      if (set === 1 && frame.sees(box) && frame.away(box) < frame.end) assert.ok(drawn.has(n), 'plot ' + n + ' is missing');
      if (set === 2) assert.ok(!drawn.has(n), 'plot ' + n + ' is of the other copy');
    }
    return drawn.size;
  };
  assert.ok(check() > 100);
  for (const one of where) if (one.n % 5 === 0) { plots.remove(one.id); one.gone = true; }
  assert.ok(check() > 80);
  const many = plots.many;
  for (let i = 0; i < 500; i++) add(0, -50, SEEN, 1);
  assert.equal(plots.many, many, 'the numbers of those that have gone are used again');
  let shade = 0;
  plots.on(lay, [1.25, 0.43], 1, [(page, from, n) => (shade += n), () => {}]);
  assert.ok(shade > 0);
});

test('everybody who moves is in one list, those with holes behind the others', () => {
  const stream = new Stream(), shapes = [{ at: 100, corners: 4, indices: Uint32Array.of(0, 1, 2, 0, 2, 3), whole: 6 }, { at: 200, corners: 6, indices: Uint32Array.of(0, 1, 2, 3, 4, 5), whole: 3 }];
  const parts = new Float32Array(3 * PART);
  [0, 9, 1].forEach((n, i) => (parts[i * PART + 1] = n));
  stream.build(parts, 3, (at) => shapes[parts[at + 1]]);
  assert.equal(stream.many, 2, 'one has no mesh');
  assert.deepEqual([...stream.rows.slice(0, 2)], [0, 2 * PART]);
  assert.equal(stream.corners, 10);
  assert.deepEqual([...stream.refs.slice(0, 5)], [100, 101, 102, 103, (1 << BITS) | 200]);
  assert.equal(stream.whole, 9);
  assert.deepEqual([...stream.thirds.slice(0, stream.all)], [0, 1, 2, 0, 2, 3, 4, 5, 6, 7, 8, 9]);
  stream.build(parts, 3, (at) => shapes[parts[at + 1]], 1);
  assert.equal(stream.many, 1, 'no more than there are rows');
});

test('room that is given back can be used again, all of it', () => {
  const room = new Room(1000), held = [];
  let seed = 7;
  const random = (n) => (seed = (seed * 16807) % 2147483647) % n;
  for (let i = 0; i < 4000; i++) {
    if (held.length && random(2)) room.give(...held.splice(random(held.length), 1)[0]);
    else {
      const size = 1 + random(90), at = room.take(size);
      if (at === undefined) continue;
      assert.ok(held.every(([from, many]) => at + size <= from || at >= from + many), 'two in one place');
      held.push([at, size]);
    }
  }
  for (const one of held) room.give(...one);
  assert.equal(room.used, 0);
  assert.equal(room.take(1000), 0, 'it is in pieces');
});

test('every program for the chip has its version first, its brackets closed, and gets from one half what the other wants', () => {
  const pairs = [[skyVertex, skyFragment], [speechVertex, speechFragment], [lights.poolVertex, lights.poolFragment], [lights.haloVertex, lights.haloFragment], [lights.streakVertex, lights.streakFragment], [lights.beamVertex, lights.beamFragment]];
  for (const flake of [false, true]) pairs.push([fallVertex(flake), fallFragment(flake)]);
  for (const cut of [false, true]) pairs.push([heightVertex(cut), heightFragment(cut)]);
  const names = ['parts', 'cut', 'smooth', 'sun', 'night', 'wet', 'white'];
  for (let i = 0; i < 1 << names.length; i++) {
    const traits = Object.fromEntries(names.map((name, k) => [name, !!(i & (1 << k))]));
    pairs.push([solidVertex(traits), solidFragment(traits)]);
  }
  for (const [vertex, fragment] of pairs) {
    for (const text of [vertex, fragment]) {
      assert.ok(text.startsWith('#version 300 es\n'));
      for (const [open, close] of ['{}', '()', '[]']) assert.equal(text.split(open).length, text.split(close).length, open);
      assert.ok(!/undefined|NaN|\[object/.test(text));
    }
    const passed = (text, way) => new Set([...text.matchAll(new RegExp('^\\s*(?:(?:flat|centroid|smooth)\\s+)*' + way + '\\s+(?:(?:highp|mediump|lowp)\\s+)?\\w+\\s+(v_\\w+)', 'gm'))].map(([, name]) => name)), out = passed(vertex, 'out');
    for (const name of passed(fragment, 'in')) assert.ok(out.has(name), name + ' comes from nowhere');
  }
  assert.ok([FRAME, FRAGMENT, HAZE, HEIGHTS, REACHES, VERTEX, SURFACE].every((text) => text.length > 20));
});
