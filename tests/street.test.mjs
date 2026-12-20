import test from 'node:test';
import assert from 'node:assert/strict';
import { Street, busHour, streetDemo, streetSummary } from '../lib/street.ts';
import { neighbourhood, traffic } from '../lib/street-model.ts';
import { Model, StreetView, orbit } from '../lib/street-render.ts';
import { demoTransitData } from '../lib/transit-demo.ts';
import { PALETTE } from '../lib/tv-art.ts';

const now = Date.parse('2026-07-12T12:15:00Z');
const state = { time: now, now, weather: null, transit: streetDemo(demoTransitData(now)), light: 'day', seconds: 0 };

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
