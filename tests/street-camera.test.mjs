import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetDirector, streetCamera } from '../lib/street/camera.ts';
import { land } from '../lib/street/land.ts';
import { traffic } from '../lib/street/model.ts';
import { orbit } from '../lib/street/render.ts';
import { Street } from '../lib/street/street.ts';

test('live cameras stay locked through movement, missing subjects and nearby impacts', () => {
  const director = new StreetDirector();
  const car = { key: 'stream:solo', x: 0, z: -30, angle: Math.PI / 2, kind: 'car', y: 0.1 };
  let last;
  for (let i = 0; i <= 34 * 15; i++) {
    const t = i / 15;
    car.z = -30 + t;
    const impact = { time: t, speed: 5, x: 50, z: 50, angle: 0, a: 'other', b: 'pole' };
    const { camera } = director.frame(t, [car], 0, t > 1 ? impact : undefined);
    if (last) assert.deepEqual(camera, last);
    last = camera;
  }
  const gone = director.frame(34.1, [], 0);
  assert.equal(gone.hide, undefined);
  assert.deepEqual(gone.camera, last);
  assert.deepEqual(director.frame(90, [], 17), new StreetDirector().frame(90, [], 17));
});

test('fixed angles vary across a long session without pans or early cuts', () => {
  const d = new StreetDirector();
  let last, start = 0;
  const seen = new Set();
  for (let i = 0; i < 1800; i++) {
    const { camera, hide } = d.frame(i, [], 613);
    assert.equal(hide, undefined);
    const key = JSON.stringify(camera);
    if (key !== last) {
      if (last) assert.ok(i - start >= 36);
      seen.add(key);
      start = i;
      last = key;
    }
  }
  assert.ok(seen.size >= 12);
});

test('exit shots hold the same car past the turn onto the road', () => {
  for (const [seed, start, end, shot] of [
    [15, 49, 63.95, 'reverse'],
    [0, 278, 293.4, 'pumpExit'],
  ]) {
    for (let t = start; t < end; t += 0.1) {
      const { camera, shot: name } = streetCamera(t, traffic(t, []), seed);
      assert.equal(name, shot);
      assert.notDeepEqual(camera, orbit(t));
    }
  }
});

test('a session shuffles the shot sequence and the demo is repeatable', () => {
  // Use real travelling subjects so a missing actor cannot pass the test
  // by silently selecting the scheduled angle.
  const sequence = (seed) =>
    Array.from({ length: 960 }, (_, i) => {
      const t = i * 2;
      return streetCamera(t, traffic(t, [], false, seed), seed).shot;
    });
  assert.deepEqual(sequence(0), sequence(0));
  assert.notDeepEqual(sequence(0), sequence(123456));
  assert.equal(new Set(sequence(0)).size, 38);
});
test('street sequences alternate distances, vary cut timing and never flash a partial shot after an errand', () => {
  const wide = new Set(['median', 'vertical', 'reveal', 'parapet', 'skyline']);
  const close = new Set(['terrace', 'northBridge', 'island', 'shopfront', 'rail']);
  const durations = new Set();
  for (const seed of [0, 15, 8123]) {
    let start = 0,
      previous;
    for (let i = 0; i < 1800 * 4; i++) {
      const t = i / 4;
      const { shot } = streetCamera(t, [], seed);
      if (previous === shot) continue;
      if (previous) {
        assert.ok(t - start >= 4.5, previous + ' cut short at ' + t);
        assert.ok(!(wide.has(previous) && wide.has(shot)));
        assert.ok(!(close.has(previous) && close.has(shot)));
        durations.add(t - start);
      }
      previous = shot;
      start = t;
    }
  }
  assert.ok(durations.size > 20);
});

test('moving portraits, cyclist arcs and leading car views keep their subject through the cut', () => {
  for (const [start, end, expected] of [
    [311.3, 319.2, 'pace'],
    [369.6, 378.4, 'lead'],
    [429.5, 439.4, 'portrait'],
  ]) {
    let last;
    for (let t = start; t < end; t += 1 / 15) {
      const { shot, camera } = streetCamera(t, traffic(t, []));
      assert.equal(shot, expected);
      if (last) {
        assert.ok(Math.hypot(camera.x - last.x, camera.z - last.z) < 1);
        assert.ok(camera.s * last.s + camera.c * last.c > Math.cos(0.08));
      }
      last = camera;
    }
  }
});

test('each shot keeps its subject and moves continuously until the next cut', () => {
  const previous = new Map();
  const overlays = new Set();
  for (let i = 0; i < 120 * 15; i++) {
    const t = i / 15,
      actors = traffic(t, []);
    const fallback = orbit(t);
    for (let seed = 0; seed < 18; seed++) {
      const { shot, camera, hide, overlay } = streetCamera(t, actors, seed);
      const above = camera.height - land(camera.x, camera.z);
      assert.ok(Number.isFinite(above) && above > 1);
      if (!['orbit', 'crane', 'flyover'].includes(shot))
        assert.notDeepEqual(camera, fallback, shot + ' lost its subject at ' + t);
      if (overlay) overlays.add(overlay);
      if (['foot', 'driver', 'rider', 'handlebars', 'windscreen'].includes(shot)) {
        assert.ok(actors.includes(hide));
        assert.ok(Math.hypot(camera.x - hide.x, camera.z - hide.z) < 0.5);
      } else assert.equal(hide, undefined);
      const last = previous.get(seed);
      if (last?.shot === shot) {
        const p = last.camera;
        assert.ok(Math.hypot(camera.x - p.x, camera.z - p.z) < 1, shot + ' jump ' + t);
        assert.ok(camera.s * p.s + camera.c * p.c > Math.cos(0.08), shot + ' whip ' + t);
        assert.ok(Math.abs(camera.pitch - p.pitch) < 0.08);
      }
      previous.set(seed, { shot, camera });
    }
  }
  assert.deepEqual(overlays, new Set(['cam1', 'cam2', 'wheel', 'bars']));
});
test('reduced motion holds the street across scene changes, retaining the small credit after startup', () => {
  const street = new Street(177);
  const frame = (seconds) =>
    street.draw({ seconds, now: 0, time: 0, light: 'day', weather: null, transit: null }, true).data.slice();
  const start = frame(0),
    still = frame(6);
  assert.notDeepEqual(start, still);
  assert.deepEqual(frame(510), still);
  for (let y = 0; y < 360; y++)
    if (y < 250 || y > 263)
      assert.deepEqual(start.slice(y * 2560, (y + 1) * 2560), still.slice(y * 2560, (y + 1) * 2560));
});
