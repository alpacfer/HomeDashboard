import test from 'node:test';
import assert from 'node:assert/strict';
import { BEAM, Ladder, matrix, Moments, PART, Parts, POSE, shortest, STEADY, STEPS, Teller, Timeline } from '../lib/street/gpu.ts';
import { Street, streetDemo } from '../lib/street/street.ts';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { forecastView } from '../lib/data/forecast-view.ts';

const START = Date.parse('2026-12-19T14:30:25Z');
const part = (id, x, z, angle = 0, spin = 0) => { const p = new Float32Array(PART); p[0] = id; p.set([x, 0, z, angle, spin, 0, 0, 0.54], POSE); return p; };
const moment = (at, eye, ...parts) => ({ at, eye, parts: Float32Array.from(parts.flatMap((p) => [...p])) });

test('a matrix puts every corner where the processor would', () => {
  // The sums of `place` in lib/street/render/actors.ts, before the camera.
  const place = ([px, py, pz], x, y, z, angle, spin, pitch, roll, pivot) => {
    const front = Math.cos(spin) * px - Math.sin(spin) * py, up = Math.sin(spin) * px + Math.cos(spin) * py;
    let dx = front, dy = up, dz = pz;
    if (pivot === 0 && roll) {
      const above = Math.cos(roll) * up + Math.sin(roll) * pz;
      dx -= pitch * above;
      dy = above + pitch * front;
      dz = Math.cos(roll) * pz - Math.sin(roll) * up;
    } else {
      const above = up - pivot;
      dx -= pitch * above;
      dz -= roll * above;
      dy += pitch * front + roll * pz;
    }
    return [Math.cos(angle) * dx - Math.sin(angle) * dz + x, dy + y, Math.sin(angle) * dx + Math.cos(angle) * dz + z];
  };
  // The processor turns spin the other way round: its frame has the sine of it with the other sign.
  for (const pose of [[3, 1, -4, 0.7, 0, 0, 0, 0.54], [3, 1, -4, 2.7, 0, 0.05, -0.08, 0.54], [0, 0.3, 9, -1.2, 1.9, 0, 0, 0], [0, 0.3, 9, -1.2, 1.9, 0.04, 0.3, 0]]) {
    const out = new Float64Array(12);
    matrix(out, 0, ...pose);
    for (const p of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.4, -0.2, 1.3]]) {
      const got = [0, 4, 8].map((row) => out[row] * p[0] + out[row + 1] * p[1] + out[row + 2] * p[2] + out[row + 3]);
      const want = [1, -1].map((way) => place(p, ...pose.with(4, pose[4] * way)));
      assert.ok(want.some((w) => w.every((n, k) => Math.abs(n - got[k]) < 1e-9)), pose + ' ' + p + ' ' + got + ' ' + want[0]);
    }
  }
});

test('between two moments everybody goes on without a corner, and the camera with them', () => {
  const line = new Timeline(), path = (t) => 4 * t + Math.sin(t * 2), seen = [];
  for (let i = 0; i < 40; i++) line.add(moment(i * 66, [path(i * 0.066), 2, 0, 0, 0, 1], part(7, path(i * 0.066), 1)));
  for (let stamp = 0; stamp < 1800; stamp += 1000 / 60) {
    line.turn(stamp);
    seen.push([line.t, line.parts[POSE], line.eye[0]]);
  }
  for (const [t, x, eye] of seen.slice(6)) {
    assert.ok(Math.abs(x - path(t / 1000)) < 0.004, 'off by ' + (x - path(t / 1000)));
    assert.ok(Math.abs(x - eye) < 1e-4, 'the camera trembles in front of them');
  }
  const speeds = seen.slice(7).map(([t, x], i) => (x - seen[i + 6][1]) / (t - seen[i + 6][0]));
  for (let i = 1; i < speeds.length; i++) assert.ok(Math.abs(speeds[i] - speeds[i - 1]) < 0.0004, 'a jolt');
});

test('angles go the short way round, and a jump is a jump', () => {
  assert.ok(Math.abs(shortest(6) - (6 - 2 * Math.PI)) < 1e-12);
  const line = new Timeline();
  line.add(moment(0, [0, 0, 0, 3.1, 0, 1], part(1, 0, 0, 3.1), part(2, 0, 0)));
  line.add(moment(100, [50, 0, 0, -3.1, 0, 1], part(1, 0, 0, -3.1), part(2, 40, 0), part(3, 1, 1)));
  line.turn(0);
  line.turn(16);
  line.turn(50);
  const { parts, count, eye } = line;
  assert.equal(count, 2, 'whoever is new comes with their moment');
  assert.ok(Math.abs(parts[POSE + 3]) > 3.09, 'turned all the way round');
  assert.equal(parts[PART + POSE], 0, 'slid across the street');
  assert.equal(eye[0], 0, 'the camera slid from one place to another');
});

test('the street slows down before it stops, goes on after a pause, and keeps nothing', () => {
  const line = new Timeline(), steps = [];
  for (let i = 0; i <= 6; i++) line.add(moment(i * 50, [0, 0, 0, 0, 0, 1], part(1, i, 0)));
  for (let stamp = 0; stamp < 700; stamp += 16) {
    const before = line.t;
    line.turn(stamp);
    if (before > -Infinity) steps.push(line.t - before);
  }
  assert.ok(steps.every((n) => n >= 0 && n <= 16) && steps.at(-1) < 6 && line.t <= 300);
  assert.ok(line.behind > 0);
  const at = line.t;
  line.turn(9_000_000);
  assert.equal(line.t, at, 'a screen that was off does not wind the street on');
  for (let i = 7; i < 3000; i++) {
    line.add(moment(i * 50, [0, 0, 0, 0, 0, 1], part(1, i, 0)));
    for (let k = 0; k < 4; k++) line.turn(9_000_000 + i * 50 + k * 12.5);
  }
  assert.ok(line.waiting < 12, line.waiting + ' moments are still held');
});

test('moments are made ahead of the screen, no faster than the page can, and never pile up', () => {
  for (const [cost, wanted] of [[4, 30], [22, 15], [16, 20]]) {
    const pace = new Moments();
    let now = 0, t = 0, made = 0;
    const heard = [];
    for (; now < 30_000; now += 1) {
      if (now % 40 === 0 && made) pace.on((t = Math.min(now - 100, heard.at(-1) ?? 0)), now);
      const next = pace.next(now);
      if (!next) continue;
      heard.push(next.at);
      made++;
      now += cost;
      pace.took(cost);
    }
    assert.ok(heard.at(-1) - t < 600, 'too far ahead');
    assert.equal(pace.perSecond, wanted, cost + ' ms');
    for (let i = 1; i < heard.length; i++) assert.ok(heard[i] > heard[i - 1]);
  }
});

test('a chip that is late gives up pictures before size, never under thirty, and tries again', () => {
  // A chip that takes so long for a picture of 1280 x 720, on a screen of sixty.
  const play = (cost, seconds, ladder = new Ladder()) => {
    const refresh = 1000 / 60;
    let free = 0;
    const seen = [];
    for (let stamp = 0, n = 0; stamp < seconds * 1000; n++, stamp = n * refresh) {
      if (stamp < free - 0.01) continue;
      if (!ladder.turn(stamp)) continue;
      const { width, rate } = ladder.step, took = typeof cost === 'function' ? cost(stamp, width) : cost * (width / 1280) ** 2;
      free = stamp + took;
      if (seen.at(-1)?.key !== width + ' at ' + rate) seen.push({ key: width + ' at ' + rate, stamp });
    }
    return seen.map(({ key }) => key);
  };
  assert.deepEqual(play(12, 60), ['1280 at 60']);
  assert.equal(play(24, 25).at(-1), '1280 at 30');
  assert.equal(play(50, 40).at(-1), '1040 at 30');
  assert.equal(play(100, 60).at(-1), '720 at 30');
  // Something else had the chip for ten seconds. It is not held against it for ever.
  assert.equal(play((stamp) => (stamp > 20_000 && stamp < 30_000 ? 45 : 8), 200).at(-1), '1280 at 60');
  assert.ok(STEPS.every(({ rate }) => rate >= 30));
  assert.equal(play(200, 30, new Ladder(0, 0, 1)).at(-1), '1280 at 30', 'held at the full size');
});

test('a chip that is timed keeps some of its time free, and is never tried with what it cannot do', () => {
  // `cost` is what a picture of 1280 x 720 takes at a moment, of which a part goes to corners.
  const play = (cost, seconds) => {
    const ladder = new Ladder(STEADY), refresh = 1000 / 60, seen = [];
    let free = 0, late = 0, n = 0;
    for (let stamp = 0; stamp < seconds * 1000; stamp = ++n * refresh) {
      if (stamp < free - 0.01 || !ladder.turn(stamp)) continue;
      const { width, rate } = ladder.step, took = cost(stamp) * (0.25 + 0.75 * (width / 1280) ** 2);
      free = stamp + took;
      late += Number(took > 1000 / rate);
      ladder.took(took);
      if (seen.at(-1) !== width + ' at ' + rate) seen.push(width + ' at ' + rate);
    }
    return { seen, late };
  };
  assert.deepEqual(play(() => 9, 60).seen, ['1280 at 30', '1280 at 60']);
  // The television. There is no moment at which it stumbles because sixty have been tried.
  assert.deepEqual(play(() => 20, 1800), { seen: ['1280 at 30'], late: 0 });
  // Nearly too much. Some of the size goes, at once and only once, before anything has been late.
  assert.deepEqual(play(() => 25, 600), { seen: ['1280 at 30', '1200 at 30'], late: 0 });
  assert.deepEqual(play(() => 31, 600), { seen: ['1280 at 30', '1040 at 30'], late: 0 });
  // A shower that goes by.
  const shower = play((stamp) => (stamp > 60_000 && stamp < 120_000 ? 32 : 20), 600);
  assert.deepEqual(shower, { seen: ['1280 at 30', '1040 at 30', '1120 at 30', '1200 at 30', '1280 at 30'], late: 0 });
});

test('a picture is not made smaller for what the chip has not done', () => {
  // The chip has time to spare, and every tenth picture is late because something else had the processor.
  const ladder = new Ladder(STEADY), refresh = 1000 / 60;
  let shown = 0;
  for (let n = 0, stamp = 0; stamp < 300_000; stamp = ++n * refresh) {
    if (shown % 10 === 9 && n % 7) continue;
    if (!ladder.turn(stamp)) continue;
    shown++;
    ladder.took(17);
  }
  assert.ok(ladder.lates > 100, ladder.lates + ' were late');
  assert.equal(ladder.step.width, 1280);
});

test('a moment of the real street has everybody in it, their clothes once, and the same number for as long as they are there', () => {
  const street = new Street(5, true, false, { crew: null }), teller = new Teller(street), worn = new Set(), numbers = new Map();
  street.warm();
  const weather = forecastView(demoWeatherHours(new Date(START), 'clear'), new Date(START)), transit = streetDemo(demoTransitData(START));
  let legends = 0, stays = 0, all = 0;
  for (let i = 0; i < 120; i++) {
    const night = i >= 80, now = START + i * 50, told = teller.tell({ seconds: i / 20, now, time: now, weather, transit, light: night ? 'night' : 'day' }, i * 50);
    for (const { id, corners, vertices, indices, whole } of told.clothes?.meshes ?? []) {
      worn.add(id);
      assert.equal(vertices.byteLength, corners * 32);
      assert.ok(whole <= indices.length && indices.every((n) => n < corners));
    }
    if (told.legend) legends++;
    assert.equal(told.parts.length % PART, 0);
    assert.ok(told.parts.every(Number.isFinite) && told.eye.every(Number.isFinite));
    for (let k = 0; k < told.parts.length; k += PART) {
      if (told.parts[k + 3] & BEAM) assert.ok(night, 'headlights by day');
      else assert.ok(worn.has(told.parts[k + 1]), 'a mesh that nobody was sent');
      if (i) all++;
      if (numbers.get(told.parts[k]) === i - 1) stays++;
      numbers.set(told.parts[k], i);
    }
  }
  // Whoever gets another number is not carried on from one moment to the next, and trembles.
  assert.ok(numbers.size > 40 && stays > all * 0.98, numbers.size + ' parts, ' + stays + ' of ' + all + ' went on');
  assert.ok(legends > 0 && legends < 30, 'the legend was sent ' + legends + ' times');
  teller.forget();
  const again = teller.tell({ seconds: 6, now: START + 6000, time: START + 6000, weather, transit, light: 'night' }, 6000);
  assert.ok(again.legend && again.clothes.meshes.length > 20, 'a chip that has lost everything gets all of it again');
});

test('whoever is far off or behind the camera is not told of', () => {
  const parts = new Parts(), mesh = Object.assign([{}], {}), who = { mesh: () => 1, dyes: () => 0 };
  const camera = { x: 0, z: 0, height: 2, angle: 0, pitch: 0, c: 1, s: 0 }, at = (x, z) => ({ x, z, y: 0, angle: 0, mesh, key: x + ' ' + z });
  const told = parts.tell([at(0, -20), at(0, 40), at(300, -20), at(-400, -2000)], camera, 270, () => 0, () => 0, false, who);
  assert.equal(told.length / PART, 1);
  assert.equal(told[POSE + 2], -20);
});

test('whoever has no name is still the same one a moment later, wherever they are in the list', () => {
  const parts = new Parts(), red = [{}], blue = [{}], who = { mesh: (mesh) => (mesh === red ? 1 : 2), dyes: () => 0 };
  const camera = { x: 0, z: 0, height: 2, angle: 0, pitch: 0, c: 1, s: 0 };
  const tell = (...cars) => {
    const told = parts.tell(cars.map(([x, z, mesh]) => ({ x, z, y: 0, angle: 0, mesh })), camera, 270, () => 0, () => 0, false, who);
    return Array.from({ length: told.length / PART }, (_, k) => told[k * PART]);
  };
  // Two in one lane, one that comes towards them, and one in another colour.
  const [a, b, c, d] = tell([0, -20, red], [0, -30, red], [3.6, -25, red], [0, -40, blue]);
  assert.equal(new Set([a, b, c, d]).size, 4);
  assert.deepEqual(tell([0, -41.8, blue], [3.6, -23.2, red], [0, -21.8, red], [0, -31.8, red]), [d, c, a, b]);
  const [first, second] = tell([0, -23.6, red], [0, -60, red]);
  assert.equal(first, a);
  assert.ok(![a, b, c, d].includes(second), 'somebody new has the number of another');
});
