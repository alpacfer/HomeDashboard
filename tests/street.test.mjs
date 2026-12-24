import test from 'node:test';
import assert from 'node:assert/strict';
import { Street, busHour, streetDemo, streetSummary } from '../lib/street.ts';
import { neighbourhood, traffic } from '../lib/street-model.ts';
import { Model, StreetView, orbit, texture, solid } from '../lib/street-render.ts';
import { demoTransitData } from '../lib/transit-demo.ts';
import { PALETTE } from '../lib/tv-art.ts';

const now = Date.parse('2026-07-12T12:15:00Z');
const state = { time: now, now, weather: null, transit: streetDemo(demoTransitData(now)), light: 'day', seconds: 0 };

test('stationary street cache matches fresh geometry as actors move, light changes and the camera cuts', () => {
  const block = neighbourhood(false);
  const view = new StreetView(2);
  for (let i = 0; i < 7; i++) {
    const camera = orbit(i < 4 ? 6 : 35);
    const actors = traffic(i * 3, []);
    const light = i === 3 ? 'dusk' : 'day';
    const pixels = view.draw(camera, light, block, actors, null, i).data;
    const expected = new StreetView(2).draw(camera, light, block, actors, null, i).data;
    assert.deepEqual(pixels, expected);
  }
});

test('the two layers of the page make the finished picture of the tools', () => {
  for (const [light, full, overlay] of [['day', false], ['night', false], ['dusk', true], ['day', false, 'bars'], ['night', false, 'wheel'], ['day', false, 'cam1']]) {
    const page = new Street(0, full), whole = new Street(0, full);
    // The views from a saddle, a driver's seat and a camera on a pole have
    // something of their own over the street. The handlebars sway.
    if (overlay) for (const { director } of [page, whole]) {
      const frame = director.frame.bind(director);
      director.frame = (...shot) => ({ ...frame(...shot), overlay });
    }
    let glass;
    for (let i = 0; i < 40; i++) {
      const at = { ...state, light, seconds: i / 5, now: now + i * 200, time: now + i * 200 };
      const { world, instruments } = page.paint(at, false);
      glass = instruments ?? glass;
      const expected = new Uint32Array(whole.draw(at, false).data.buffer);
      if (i % 13) continue;
      assert.deepEqual([world.width, world.height], full ? [640, 360] : [320, 180]);
      const under = new Uint32Array(world.data.buffer, 0, world.width * world.height);
      const over = new Uint32Array(glass.data.buffer);
      const step = 640 / world.width;
      let wrong = 0, furthest = 0;
      for (let y = 0; y < 360; y++) for (let x = 0; x < 640; x++) {
        const p = over[y * 640 + x], alpha = p >>> 24, e = expected[y * 640 + x];
        const w = under[Math.floor(y / step) * world.width + Math.floor(x / step)];
        if (alpha === 255 || y < 270) wrong += (alpha ? p : w) !== e;
        // Under the board the veil only has to come out as dark.
        else for (const shift of [0, 8, 16])
          furthest = Math.max(furthest, Math.abs(((w >> shift) & 255) * (1 - alpha / 255) - ((e >> shift) & 255)));
      }
      assert.equal(wrong, 0);
      assert.ok(furthest <= 17, 'a shaded pixel is off by ' + furthest);
    }
  }
});

test('the instruments are painted again only when they say something new', () => {
  const street = new Street();
  const start = Date.parse('2026-07-12T12:15:00Z') + 500;
  const boards = { ...state.transit.boards };
  const [bus] = boards['184:north'];
  boards['184:north'] = [4, 12, 20, 28, 36].map((minutes) => ({ ...bus, expected: now + minutes * 60000 }));
  let at = { ...state, transit: { ...state.transit, boards }, seconds: 0.5, now: start, time: start };
  const paints = [];
  for (let i = 0; i < 700; i++) {
    at = { ...at, seconds: 0.5 + i / 10, now: start + i * 100, time: start + i * 100 };
    if (street.paint(at, false).instruments) paints.push(at.seconds);
  }
  // The credit goes at five seconds and the 184's page turns every eight. The
  // 164 is gone after eight, the 150S after 31, and the minute turns at 60.
  assert.deepEqual(paints, [0.5, 5, 8, 9, 16, 24, 32, 40, 48, 56, 60, 64]);
  assert.equal(street.paint(at, false).instruments, null);
  for (const change of [{ light: 'night' }, { transit: null }]) {
    at = { ...at, ...change };
    assert.ok(street.paint(at, false).instruments, JSON.stringify(Object.keys(change)));
    assert.equal(street.paint(at, false).instruments, null);
  }
  // Nothing new to say, but the browser lost the layer.
  street.refresh();
  assert.ok(street.paint(at, false).instruments);
});

test('reduced motion holds both layers still between minutes', () => {
  const street = new Street();
  const first = street.paint({ ...state, transit: null, seconds: 6 }, true);
  const still = first.world.data.slice();
  assert.ok(first.instruments);
  for (const later of [1, 20, 59]) {
    const { world, instruments } = street.paint({ ...state, transit: null, seconds: 6 + later, now: now + later * 1000, time: now + later * 1000 }, true);
    assert.equal(instruments, null);
    assert.deepEqual(world.data, still);
  }
  assert.ok(street.paint({ ...state, transit: null, seconds: 66, now: now + 60000, time: now + 60000 }, true).instruments);
});

test('the lighter street doubles world pixels while preserving the original clock and line badges', () => {
  const world = new StreetView(2).draw(orbit(5), 'day', neighbourhood(false));
  const pixels = new Uint32Array(world.data.buffer);
  assert.deepEqual([world.width, world.height], [640, 360]);
  for (let y = 0; y < 360; y += 2) {
    for (let i = y * 640; i < (y + 1) * 640; i += 2) {
      assert.equal(pixels[i], pixels[i + 1]);
      assert.equal(pixels[i], pixels[i + 640]);
      assert.equal(pixels[i], pixels[i + 641]);
    }
  }
  const fast = new Street().draw(state, false);
  const full = new Street(0, true).draw(state, false);
  assert.notDeepEqual(fast.data, full.data);
  // The white glyphs in the clock must occupy the same individual pixels.
  const white = PALETTE.white;
  const clock = ({ data }) => {
    const points = [];
    for (let y = 12; y < 33; y++)
      for (let x = 540; x < 628; x++) {
        const i = 4 * (y * 640 + x);
        if (white.every((value, j) => data[i + j] === value)) points.push(i);
      }
    return points;
  };
  assert.ok(clock(fast).length > 100);
  assert.deepEqual(clock(fast), clock(full));
  for (const [x, y, w, h] of [[60, 271, 24, 16], [304, 271, 32, 16]]) {
    for (let row = y; row < y + h; row++) {
      const offset = (row * 640 + x) * 4;
      assert.deepEqual(fast.data.slice(offset, offset + w * 4), full.data.slice(offset, offset + w * 4));
    }
  }
});

test('static group culling and solid fills match ungrouped textured geometry across the frustum', () => {
  const view = new StreetView();
  const plain = texture(1, () => 16);
  const build = (paint) => {
    const mesh = [];
    const m = new Model(mesh);
    for (const x of [-80, 80, -8, 0, 8]) {
      for (let i = 0; i < 16; i++) m.wall(x, i / 3, -10, 2, 0.3, 0xaa6644, paint);
    }
    m.floor(-20, 0, -30, 40, 35, 0x667788, paint);
    m.wall(-1, 0, -0.8, 2, 1, 0x315173, paint);
    return mesh;
  };
  const block = build(solid);
  const actor = { mesh: build(plain), x: 0, y: 0, z: 0, angle: 0 };
  const reference = new StreetView();
  const empty = [];
  for (const angle of [-0.8, 0, 0.8]) {
    const camera = { x: 0, z: 0, height: 1.15, angle, pitch: 0.23, c: Math.cos(angle), s: Math.sin(angle) };
    const expected = reference.draw(camera, 'night', empty, [actor]);
    assert.deepEqual(view.draw(camera, 'night', block).data, expected.data);
  }
});

test('streetlights preserve road paint and a wall blocks the halo above the pool of light', () => {
  const camera = { x: 0, z: 0, height: 3, angle: 0, pitch: 0, c: 1, s: 0 };
  const view = new StreetView();
  function render(lit, wall) {
    const mesh = [];
    const model = new Model(mesh);
    model.floor(-10, 0.1, -24, 20, 24, 0x777078);
    model.floor(-0.2, 0.11, -18, 0.4, 12, 0xefe7ce);
    if (lit) model.light(0, 7.5, -12);
    if (wall) model.wall(-10, 0, -6, 20, 10, 0x414042);
    return view.draw({ ...camera, height: wall ? 7.5 : 3 }, 'night', mesh).data.slice();
  }
  const on = render(true, false);
  const off = render(false, false);
  const red = (x, y) => 4 * (y * 640 + x);
  assert.ok(on[red(320, 35)] > off[red(320, 35)]);
  assert.ok(on[red(330, 273)] > off[red(330, 273)]);
  assert.ok(on[red(320, 273)] > on[red(330, 273)]);
  assert.equal(render(true, true)[red(320, 180)], render(false, true)[red(320, 180)]);
});
test('camera pans by less than one degree per frame through the forecourts and the loop seam', () => {
  let prev = orbit(0);
  for (let i = 1; i <= 192 * 15; i++) {
    const next = orbit(i / 15);
    assert.ok(next.c * prev.c + next.s * prev.s > Math.cos(Math.PI / 180));
    assert.ok(Math.abs(next.pitch - prev.pitch) < Math.PI / 180);
    prev = next;
  }
});
test('demo and spoken board agree on the imminent westbound stop and Copenhagen time', () => {
  assert.equal(state.transit.boards['164:west'][0].expected, now + 8000);
  assert.match(streetSummary(now, now, null, state.transit), /14:15.*164 to Vangede 14:15/);
  assert.equal(streetDemo(null), null);
});
test('clock departures use expected Copenhagen time across midnight, independent of the device zone', () => {
  const late = Date.parse('2026-12-19T22:58:43Z');
  const data = demoTransitData(late);
  const trip = data.boards['164:west'][0];
  data.boards['164:west'] = [
    { ...trip, expected: late + 101000 },
    { ...trip, expected: late + 10000 },
  ];
  const summary = streetSummary(late, late, null, data);
  assert.match(summary, /23:58.*164 to Vangede 23:58, 00:00/);
  assert.doesNotMatch(summary, /\d min\b/);
});
test('all quadrants and light levels paint fully opaque frames within the two palettes', () => {
  const view = new StreetView(),
    block = neighbourhood(false);
  const colours = new Set(Object.values(PALETTE).map(([r, g, b]) => r + (g << 8) + (b << 16)));
  for (const [i, light] of ['day', 'night', 'dusk', 'dawn'].entries()) {
    const seconds = i * 48;
    const f = view.draw(orbit(seconds), light, light === 'night' ? neighbourhood(true) : block, traffic(seconds, []));
    assert.deepEqual([f.width * 2, f.height * 2], [1280, 720]);
    const used = new Set(new Uint32Array(f.data.buffer));
    assert.ok(used.size > 80);
    for (const p of used) {
      assert.equal(p >>> 24, 255);
      assert.ok((p & 0x070707) === 0 || colours.has(p & 0xffffff));
    }
  }
});
test('reduced mode freezes the camera and traffic and a normal orbit loops without a jump', () => {
  const display = new Street();
  const first = display.draw(state, true).data.slice();
  assert.deepEqual(display.draw({ ...state, seconds: 4, now: now + 4000, time: now + 4000 }, true).data, first);
  assert.notDeepEqual(display.draw({ ...state, seconds: 4 }, false).data, first);
  assert.ok(Math.abs(orbit(0).x - orbit(192).x) < 1e-8);
  assert.ok(Math.abs(orbit(0).z - orbit(192).z) < 1e-8);
});

test('rolling hour uses expected times in both directions, including later pages, and ignores trains and cancellations', () => {
  const data = demoTransitData(now);
  const trip = data.boards['184:north'][0];
  data.boards['184:north'] = [60, 61, -1, 0, 3, 7, 9, 29, 30, 51].map((n, i) => ({
    ...trip,
    id: 'd' + i,
    expected: now + n * 60000,
    cancelled: n === 7,
  }));
  const rows = busHour(data, now);
  assert.deepEqual(
    rows.map((row) => row.line),
    ['184', '184', '150S', '150S', '164'],
  );
  assert.deepEqual(
    rows[0].departures,
    [0, 3, 9, 29, 30, 51, 60].map((m) => now + m * 60000),
  );
  assert.deepEqual(
    rows[1].departures,
    [12, 31].map((m) => now + m * 60000),
  );
  assert.deepEqual(busHour(data, now + 301000), []);
  assert.deepEqual(busHour({ ...data, status: 'unavailable' }, now), []);
});

test('bike tyres stay continuous from the side and edge on at street resolution', () => {
  const view = new StreetView(),
    block = [];
  const camera = { x: 0, z: 0, height: 0.35, angle: 0, pitch: 0, c: 1, s: 0 };
  const blank = view.draw(camera, 'day', block).data.slice();
  const bike = traffic(314, []).find((a) => a.id === 'bike1');
  const parts = bike.assemble(() => 0, true);
  for (const angle of [0, Math.PI / 4, Math.PI / 2]) {
    const wheel = parts.slice(2, 4).map((p) => ({ ...p, x: 0, y: 0.35, z: -6, angle, roll: 0 }));
    const pixels = view.draw(camera, 'day', block, wheel).data;
    function ink(x, y) {
      const i = 4 * ((180 + y) * 640 + 320 + x);
      return pixels[i] !== blank[i] || pixels[i + 1] !== blank[i + 1] || pixels[i + 2] !== blank[i + 2];
    }
    for (let y = -21; y <= 20; y++) {
      for (const side of [-1, 1]) {
        const radius = Math.cos(angle) * Math.sqrt(21 ** 2 - (y + 0.5) ** 2);
        assert.ok(
          [-2, -1, 0, 1, 2].some((dx) => ink(Math.floor(side * radius) + dx, y)),
          angle + ' row ' + y,
        );
      }
    }
  }
});
