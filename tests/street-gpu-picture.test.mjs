import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bandOf, BANDS, BETWEEN, BITS, chunks, CLOSE, COUNTS, Frame, GLASS, IDLE, layFor, NEVER, PART, Plots, portion, Room, runs, Reaches, SEEN, SHARPER, Skins, SOLID, Stream, STRIDE, TOWN, WANTED, written } from '../lib/street/gpu.ts';
import { FRAME, FRAGMENT, HAZE, HEIGHTS, REACHES, VERTEX } from '../lib/street/gpu/shaders/common.ts';
import { fallFragment, fallVertex } from '../lib/street/gpu/shaders/falling.ts';
import { SURFACE } from '../lib/street/gpu/shaders/ground.ts';
import * as lights from '../lib/street/gpu/shaders/lights.ts';
import { skyFragment, skyVertex } from '../lib/street/gpu/shaders/sky.ts';
import { heightFragment, heightVertex, solidFragment, solidVertex } from '../lib/street/gpu/shaders/solid.ts';
import { speechFragment, speechVertex } from '../lib/street/gpu/shaders/speech.ts';
import { solid } from '../lib/street/render.ts';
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
  const orders = (...states) => { const out = []; runs(spans, shown, order, Uint8Array.from(states), (...one) => out.push(one)); return out; }, shown = Int32Array.from(pieces, ([, , many]) => many);
  assert.deepEqual(orders(WANTED, IDLE, WANTED, IDLE, IDLE, WANTED), [[0, 0, 900], [1, 0, 300]]);
  assert.deepEqual(orders(WANTED, NEVER, WANTED, IDLE, IDLE, IDLE), [[0, 0, 300], [0, 600, 300]]);
  assert.deepEqual(orders(IDLE, IDLE, WANTED, WANTED, IDLE, IDLE), [[0, 600, 600 + BETWEEN]]);
  assert.deepEqual(orders(IDLE, WANTED, IDLE, IDLE, WANTED, IDLE), [[0, 300, 300], [0, 1200 + BETWEEN, 300]]);
  assert.deepEqual(orders(IDLE, NEVER, IDLE, NEVER, IDLE, IDLE), []);
  // Of one of them only the beginning is there to see, and of another nothing.
  shown[1] = 60;
  shown[3] = 0;
  assert.deepEqual(orders(IDLE, WANTED, IDLE, WANTED, IDLE, IDLE), [[0, 300, 60]]);
});

test('from any distance a plot has all that can be seen from there, and nothing that cannot', () => {
  const square = (size, x, fade) => ({ texture: solid, colour: 0x808080, shade: 1, surface: 0, fade, points: [[x, 0, 0, 0, 0], [x + size, 0, 0, 0, 0], [x + size, size, 0, 0, 0], [x, size, 0, 0, 0]] });
  const wire = { texture: solid, colour: 0x808080, shade: 1, surface: 0, points: [[0, 5, 0, 0, 0], [9, 5, 0, 0, 0]] };
  const sizes = [0.02, 3, 0.3, 0.05, 1], fades = [[0, 30], [0, 90]].map(([from, to]) => ({ x: 1, y: 0, z: 1, from, to }));
  const reaches = new Reaches(), [plot, ...others] = chunks([...sizes.map((size, i) => square(size, i)), wire, ...fades.map((fade, i) => square(1, 8 + i, fade))], 100, new Skins(4), reaches);
  assert.equal(others.length, 0);
  const { counts, whole, indices, vertices } = plot, at = new Float32Array(vertices), wide = (n) => at[(indices[n + 1] * STRIDE) / 4] - at[(indices[n] * STRIDE) / 4];
  assert.equal(whole, 36);
  assert.deepEqual([counts.whole.length, counts.cut.length], [COUNTS, COUNTS]);
  assert.deepEqual([counts.whole[0], counts.cut[0]], [whole, 12], 'close by everything is there');
  // The wire comes first, because one sees it from anywhere, and then the largest.
  const order = Array.from({ length: 10 }, (_, i) => Math.abs(wide(6 + 3 * i)));
  assert.ok(order.every((size, i) => !i || size <= order[i - 1] + 1e-6 || size < 1e-6), order.join());
  for (const [band, away] of [0, ...BANDS].entries()) {
    assert.equal(bandOf(away), band);
    // Less than about a third of a pixel, half of it for the height of a triangle in a square.
    const seen = sizes.filter((size) => (size / Math.SQRT2 / away) * 772 > 0.35).length;
    assert.equal(counts.whole[band], 6 + seen * 6, away + ' m');
    assert.equal(counts.cut[band], fades.filter(({ to }) => to * SHARPER > away).length * 6);
  }
});

test('a picture never takes more orders than there may be', () => {
  // Every second one of a long row is in the picture, and so far apart that each would be an order.
  const plots = new Plots(), nothing = { page: 0, from: 0, many: 0 };
  for (let i = 0; i < 400; i++) plots.add(i % 2 ? [-1, 1, 0, 3, -20, -18] : [-1, 1, 0, 3, 40, 42], SEEN, 1, [{ page: 0, from: i * (CLOSE + 30), many: CLOSE + 30 }, nothing, { page: 0, from: 200_000 + i * (CLOSE + 30), many: CLOSE + 30 }, nothing, nothing]);
  let orders = 0, paint = 0;
  plots.look(aimed([0, 2, 0, 0, 0, 1]), 1, [() => orders++, () => assert.fail('there are no lanes'), () => paint++, () => assert.fail('there are no words'), () => assert.fail('there are no holes')]);
  assert.ok(orders > 0 && orders <= 60, orders + ' orders');
  assert.ok(paint > 0 && paint <= 10, paint + ' orders for the paint');
});

test('the bands over the street are all of it, and one with nothing in it is known', () => {
  assert.equal(GLASS[0].from, 0);
  assert.equal(GLASS.at(-1).to, 360);
  GLASS.forEach(({ from, to }, i) => assert.ok(to > from && (!i || from === GLASS[i - 1].to)));
  const pixels = new Uint8ClampedArray(640 * 360 * 4), told = () => GLASS.map((band) => written(pixels.buffer, 640, band));
  assert.deepEqual(told(), [false, false, false]);
  pixels[(39 * 640 + 639) * 4 + 3] = 255;
  assert.deepEqual(told(), [true, false, false]);
  pixels[244 * 640 * 4 + 3] = 90;
  assert.deepEqual(told(), [true, false, true]);
  // The stylesheet has the same rows.
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  for (const { name, from, to } of GLASS) {
    const [rule] = css.match(new RegExp('\\.street-glass-' + name + ' \\{[^}]*')) ?? [''];
    assert.ok(rule.includes('height:calc(100vh * ' + (to - from) + ' / 360)') && (!from || rule.includes('top:calc(100vh * ' + from + ' / 360)')), name);
  }
});

test('every plot that the camera sees is drawn, and none of another copy of the street', () => {
  const plots = new Plots(), where = [];
  const add = (x, z, kind, set) => { const n = where.length, box = [x, x + 10, 0, 5, z, z + 10]; where.push({ n, box, kind, set, id: plots.add(box, kind, set, [{ page: n % 3, from: n * 30, many: 30 }, ...Array.from({ length: 4 }, () => ({ page: 0, from: 0, many: 0 }))]) }); };
  // More than there is room for at first.
  for (let i = 0; i < 2600; i++) add((i % 50) * 10 - 250, Math.floor(i / 50) * 10 - 250, SOLID | SEEN | (i % 2 ? TOWN : 0), i % 7 ? 1 : 2);
  const frame = aimed([0, 2, 0, 0.4, 0, 1]), check = () => {
    const drawn = new Set(), out = (page, from, many) => { for (let k = from; k < from + many; k += 30) if ((k / 30) % 3 === page) drawn.add(k / 30); };
    plots.look(frame, 1, [out, ...Array.from({ length: 4 }, () => () => assert.fail('there is nothing else'))]);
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
  assert.equal(stream.build(parts, 3, (at) => shapes[parts[at + 1]]), false, 'nobody has come or gone');
  assert.ok(stream.build(parts, 3, (at) => shapes[parts[at + 1]], 1));
  assert.equal(stream.many, 1, 'no more than there are rows');
});

test('what is drawn in several portions is all there, and none of it twice', () => {
  const pages = Int32Array.of(0, 0, 2), counts = Int32Array.of(90, 30, 300), offsets = Int32Array.of(0, 4000, 1200), whole = [];
  portion(pages, counts, offsets, 3, 0, 420, (...one) => whole.push(one));
  assert.deepEqual(whole, [[0, 0, 90], [0, 1000, 30], [2, 300, 300]]);
  const seen = new Set();
  for (let from = 0; from < 420; from += 99) portion(pages, counts, offsets, 3, from, 99, (page, first, many) => {
    for (let i = first; i < first + many; i++) assert.ok(!seen.has(page + ' ' + i) && seen.add(page + ' ' + i));
  });
  assert.equal(seen.size, 420);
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
  const names = ['parts', 'cut', 'smooth', 'sun', 'night', 'wet', 'white', 'mark'];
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
