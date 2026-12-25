// Who is in the picture, and what becomes of all the others. They cost less and are no less
// real: they get where they want to be, nobody drives through them, and whoever comes into
// the picture has not just been put there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { span } from '../lib/street/physics/body.ts';
import { createState } from '../lib/street/physics/state.ts';
import { walk } from '../lib/street/physics/walk.ts';
import { Watch } from '../lib/street/physics/watch.ts';
import { Street, streetDemo } from '../lib/street/street.ts';

const HZ = 30, NOON = Date.parse('2026-12-19T14:30:25Z');
// On the square with a look to the north, and with the back to everything there is.
const SQUARE = { x: 20, z: 40, height: 9, c: 1, s: 0, pitch: 0.12 }, AWAY = { x: 0, z: 9000, height: 5, c: -1, s: 0, pitch: 0 };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// The street without a director. `view` says where the camera is after each frame, or nothing.
function play(seed, seconds, view = () => undefined, each = () => {}) {
  const street = new Street(seed, true, true), { physics } = street;
  let transit, slot = -1;
  for (let i = 0; i < seconds * HZ; i++) {
    const t = i / HZ, now = NOON + t * 1000, two = Math.floor(t / 120);
    if (slot !== two) transit = streetDemo(demoTransitData(NOON + (slot = two) * 120000));
    street.advance({ seconds: t, now, time: now, weather: null, transit, light: 'day' });
    const camera = view(t, i);
    if (each(physics, t, i)) break;
    if (camera) physics.look(camera, camera);
  }
  return street;
}

// Somebody who stands there and knows about turns.
function somebody(x, z, slot = 0) {
  const o = createState({ key: 'person:' + slot, kind: 'walker', x, z, angle: 0, length: 0.4, width: 0.5 });
  return Object.assign(o, { spanX: 0.2, spanZ: 0.25, turns: true, slot });
}

test('in the picture, beside it or close to a camera somebody counts as seen, and for a moment more', () => {
  const watch = new Watch(), camera = { x: 0, z: 0, height: 6, c: 1, s: 0, pitch: 0 };
  const there = { ahead: somebody(0, -100), corner: somebody(70, -100), beside: somebody(95, -100), aside: somebody(140, -100), behind: somebody(0, 12), further: somebody(0, 60) };
  const seen = () => Object.entries(there).filter(([, o]) => o.watched).map(([name]) => name).join(' '), all = Object.values(there);
  watch.look(camera, camera);
  watch.call(0, 1 / HZ, 1, all);
  assert.equal(seen(), 'ahead corner beside behind');
  // The camera that comes next counts like the one on screen.
  watch.look(camera, { ...camera, c: -1 });
  watch.call(1, 1 / HZ, 2, all);
  assert.equal(seen(), 'ahead corner beside behind further');
  watch.look(camera, camera);
  watch.call(1.3, 1 / HZ, 3, all);
  assert.ok(there.further.watched, 'they are let go a moment later');
  watch.look(camera, camera);
  watch.call(1.8, 1 / HZ, 4, all);
  assert.ok(!there.further.watched);
  // A long lens sees less of what is beside it.
  watch.look({ ...camera, tele: 4 }, { ...camera, tele: 4 });
  watch.call(9, 1 / HZ, 5, all);
  assert.equal(seen(), 'ahead behind');
});

test('a camera that whips round counts somebody as seen before they are in the picture, and one that cuts does not', () => {
  const look = (angle) => ({ x: 0, z: 0, height: 6, c: Math.cos(angle), s: Math.sin(angle), pitch: 0 }), half = Math.atan(640 / 772);
  // Two hundred metres off, and the camera turns by two radians a second.
  const watch = new Watch(), who = [somebody(200, 0)];
  let seen = Infinity, inside = Infinity;
  for (let frame = 0; frame < 60; frame++) {
    const angle = -frame * 2 / HZ;
    watch.look(look(angle), look(angle));
    watch.call(frame / HZ, 1 / HZ, frame, who);
    if (who[0].watched) seen = Math.min(seen, frame);
    if (-angle > Math.PI / 2 - half) inside = Math.min(inside, frame);
  }
  assert.ok(seen + 6 <= inside && seen + 14 > inside, `seen from frame ${seen}, and in the picture from ${inside}`);
  const cut = new Watch(), aside = [somebody(180, -100, 1)];
  for (const [frame, angle] of [0, 0, Math.PI, 0].entries()) {
    cut.look(look(angle), look(angle));
    cut.call(frame / HZ, 1 / HZ, frame, aside);
    assert.ok(!aside[0].watched);
  }
});

test('nobody who has said nothing about a camera has anybody rest', () => {
  const watch = new Watch(), all = [somebody(0, 0), somebody(500, 500, 1)];
  for (let frame = 0; frame < 20; frame++) {
    assert.equal(watch.call(frame / HZ, 1 / HZ, frame, all), 0);
    assert.ok(all.every((o) => o.watched && !o.rests));
  }
  // And a camera counts for one frame only: whoever stops telling is back to that.
  watch.look(AWAY, AWAY);
  for (const time of [5, 6]) watch.call(time, 1 / HZ, time, all);
  assert.ok(all.every((o) => o.watched));
  play(0, 4, undefined, (physics) => assert.equal(physics.resting, 0));
});

test('the others take turns, the further off the fewer, and spread over the frames', () => {
  const watch = new Watch(), near = Array.from({ length: 64 }, (_, i) => somebody(0, 8950, i)), far = Array.from({ length: 64 }, (_, i) => somebody(0, 0, i + 64));
  for (const [hz, often, seldom] of [[30, 4, 8], [20, 2, 4], [8, 1, 2]]) {
    const turns = new Map(), least = [Infinity, 0];
    for (let frame = 0; frame < 16; frame++) {
      watch.look(AWAY, AWAY);
      const rest = watch.call(frame / hz + 100, 1 / hz, frame, [...near, ...far]), busy = 128 - rest;
      least[0] = Math.min(least[0], busy);
      least[1] = Math.max(least[1], busy);
      for (const o of [...near, ...far]) if (!o.rests) turns.set(o, (turns.get(o) ?? 0) + 1);
    }
    assert.ok(near.every((o) => turns.get(o) === 16 / often), `near by every frame of ${often} at ${hz} a second`);
    assert.ok(far.every((o) => turns.get(o) === 16 / seldom), `far off every frame of ${seldom} at ${hz} a second`);
    assert.equal(least[0], least[1], 'no frame has more to do than the next');
  }
});

test('with a camera on the square most of the street is not thought about in most frames', () => {
  const work = { all: 0, square: 0, away: 0 };
  let frames = 0;
  for (const [name, view] of [['square', SQUARE], ['away', AWAY]]) {
    play(3, 24, () => view, (physics, t) => {
      if (t < 4) return;
      frames++;
      for (const o of physics.traffic) {
        work.all++;
        work[name] += Number(!o.rests);
      }
    });
  }
  const all = work.all / 2;
  assert.ok(all / (frames / 2) > 90, 'there is somebody to think about');
  assert.ok(work.square / all < 0.62, `${(100 * work.square / all).toFixed(0)} % of them have a turn with the camera on the square`);
  assert.ok(work.away / all < 0.25, `${(100 * work.away / all).toFixed(0)} % of them have a turn with nobody in the picture`);
});

test('whoever comes back into the picture is up to date in that frame, and jumps in nothing', () => {
  // What may change in that frame: where they are against where they were going, in metres, how
  // fast they are and how they stand. In speed that is a quarter of a second of braking, and
  // those on foot turn on their heel anyhow. That much speed is 6 cm in a frame. A bicycle that somebody pushes has no speed of its own,
  // and in a turn of a quarter of a second it is pushed so far. A rider in a tight bend comes round by
  // a third of a radian meanwhile, one in a thousand of those who come back.
  const most = { car: [0.07, 1.8, 0.2], bus: [0.07, 1.8, 0.2], bike: [0.15, 2, 0.45], walker: [0.12, 3.4, 3.2] };
  let last = new Map(), back = 0;
  play(8, 45, (t) => (t % 1.7 < 0.9 ? AWAY : SQUARE), (physics, t) => {
    const here = new Map();
    for (const o of physics.traffic) {
      if (!most[o.kind]) continue;
      const p = last.get(o.key);
      here.set(o.key, { x: o.x, z: o.z, vx: o.vx, vz: o.vz, angle: o.angle, watched: o.watched, shock: o.shock });
      if (o.watched) assert.equal(o.turned, t, `${o.key} is in the picture at ${t.toFixed(2)} s, and was last thought about at ${o.turned.toFixed(2)}`);
      if (!p || p.watched || !o.watched || o.shock || p.shock) continue;
      back++;
      const [place, speed, turn] = most[o.kind], far = Math.hypot(o.x - p.x - p.vx / HZ, o.z - p.z - p.vz / HZ), change = Math.hypot(o.vx - p.vx, o.vz - p.vz);
      assert.ok(far < place, `${o.key} at ${t.toFixed(2)} s is ${far.toFixed(3)} m from where it was going`);
      assert.ok(change < speed, `${o.key} at ${t.toFixed(2)} s changes its speed by ${change.toFixed(2)} m/s`);
      assert.ok(Math.abs(wrap(o.angle - p.angle)) < turn, `${o.key} at ${t.toFixed(2)} s turns by ${wrap(o.angle - p.angle).toFixed(2)}`);
    }
    last = here;
  });
  assert.ok(back > 500, `${back} have come back`);
});

test('somebody a step behind on the way to a bench walks after it, also when the camera is there by then', () => {
  // A quarter of a second in one step, and the next frame is the first that anybody sees.
  const behind = (watched) => {
    const o = Object.assign(somebody(0, 0), { guided: false, watched });
    span(0.25);
    walk(o);
    Object.assign(o, { x: 0, z: 0, vx: 0, vz: 0, guided: true, watched: true });
    span(1 / HZ);
    const steps = [];
    for (let i = 0; i < 9; i++) {
      // The body hears of where the mind has got to a frame later.
      if (i === 1) o.goal.x = 0.36;
      walk(o);
      o.x += o.vx / HZ;
      steps.push(o.vx / HZ);
    }
    return { o, steps };
  };
  const late = behind(false);
  assert.ok(Math.max(...late.steps) < 0.11, `${Math.max(...late.steps).toFixed(2)} m in a frame`);
  assert.ok(Math.abs(late.o.x - 0.36) < 1e-9, 'they are there a moment later');
  // Whoever has been in the picture all along is where their mind is.
  assert.ok(Math.abs(behind(true).steps[1] - 0.36) < 1e-9);
});

test('a street plays the same again with the same camera, and another one with another', () => {
  const end = (view) => {
    let sum = 0;
    play(5, 12, view, (physics, t) => {
      if (t > 11.9) for (const o of physics.traffic) sum += o.x * 3 + o.z + o.angle;
    });
    return sum;
  };
  const view = (t) => (t < 6 ? SQUARE : AWAY), once = end(view);
  assert.equal(end(view), once);
  assert.notEqual(end(() => AWAY), once);
});

test('nobody looks for eight minutes, and out there everything goes on', () => {
  for (const seed of [2, 9]) {
    const standing = new Map(), left = new Set(), buses = new Set();
    let last = new Set(), longest = 0, deepest = 0;
    play(seed, 480, () => AWAY, (physics, t, i) => {
      if (i % HZ) return;
      const here = new Set(), { drivers } = physics.fleet;
      for (const d of drivers) {
        here.add(d.key);
        const o = d.state;
        // Those who are parked, or stop for somebody to get out, stand where they want to stand.
        if (!o || d.visit?.stands || (d.call?.since < Infinity && o.kind !== 'bus')) {
          standing.delete(d.key);
          continue;
        }
        if (o.kind === 'bus' && d.call?.since < Infinity) buses.add(d.key);
        const was = standing.get(d.key);
        if (!was || Math.hypot(o.x - was.x, o.z - was.z) > 1) standing.set(d.key, { x: o.x, z: o.z, since: t });
        else longest = Math.max(longest, t - was.since);
      }
      for (const key of last) if (!here.has(key)) left.add(key);
      last = here;
      // Cars in each other, by circles that fit into them.
      for (let a = 0; a < drivers.length; a++) for (let b = 0; b < a; b++) {
        const p = drivers[a].state, q = drivers[b].state;
        if (p && q) deepest = Math.max(deepest, (p.width + q.width) / 2 - Math.hypot(p.x - q.x, p.z - q.z));
      }
    });
    assert.ok(longest < 400, `seed ${seed}: somebody stands in one place for ${longest} s`);
    assert.ok(left.size > 60, `seed ${seed}: ${left.size} have driven through`);
    assert.ok(buses.size > 2, `seed ${seed}: ${buses.size} buses have called`);
    assert.ok(deepest < 0.5, `seed ${seed}: the middle of one car is ${deepest.toFixed(2)} m too near that of another`);
  }
});
