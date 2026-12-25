// How cars and bicycles go that nobody sees. They are let off the springs and the tyres and most
// of the frames, and nothing else: they get there in the same time by the same way, stop
// before whatever stands there, and nobody can tell when they are looked at again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { glide as roll } from '../lib/street/physics/bikes/glide.ts';
import { now } from '../lib/street/physics/body.ts';
import { move as pedal } from '../lib/street/physics/bikes/motion.ts';
import { lay } from '../lib/street/physics/bikes/tracks.ts';
import { glide } from '../lib/street/physics/cars/glide.ts';
import { move } from '../lib/street/physics/cars/motion.ts';
import { Draft } from '../lib/street/physics/cars/network.ts';
import { pave } from '../lib/street/physics/cars/ways.ts';
import { HZ, Road, abandoned, paintOf, straight, track } from './helpers/road.mjs';

const calm = { nerve: 0.5, care: 1, eager: 1, forgets: false };
// A camera that has its back to all of it, and one that sees it from above.
const AWAY = { x: 0, z: 9000, height: 5, c: -1, s: 0, pitch: 0 }, ABOVE = { x: 200, z: 2060, height: 60, c: 1, s: 0, pitch: 0.6, tele: 0.2 };
class Filmed extends Road {
  constructor(view = AWAY) {
    super();
    this.view = view;
  }
  run(seconds, each = () => {}, grip = 1) {
    return super.run(seconds, (t) => {
      this.physics.look(this.view, this.view);
      return each(t);
    }, grip);
  }
}
// Forty metres straight on, round a corner to the right, and on.
const BEND = 14;
function corner(put) {
  for (let i = 0; i < 40; i++) put(i, 2000, 0);
  for (let i = 0; i <= 22; i++) put(40 + BEND * Math.sin((i / 22) * Math.PI / 2), 2000 + BEND * (1 - Math.cos((i / 22) * Math.PI / 2)), 1);
  for (let i = 1; i < 120; i++) put(40 + BEND, 2000 + BEND + i, 0);
}
function street() {
  const row = { x: [], z: [], limit: [], left: [], right: [], over: [] };
  corner((x, z, bend) => [x, z, bend ? 6.5 : 12, 0, 0, 0].forEach((v, i) => Object.values(row)[i].push(v)));
  return pave('bend', row, 1);
}
function path() {
  const draft = new Draft();
  corner((x, z, bend) => draft.add(x, z, bend ? 4 : 9, 0.9, 0.9, 0));
  return lay('bend', draft);
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

test('nobody is let off a frame who is watched, and most are let off who are not', () => {
  for (const [view, most] of [[ABOVE, 0], [AWAY, 0.9]]) {
    const road = new Filmed(view), d = road.add(straight(), { speed: 9, mood: calm }), r = road.ride(track({ z: 2010 }), { speed: 4 });
    let rests = 0, frames = 0;
    road.run(10, (t) => {
      if (t < 1) return;
      frames += 2;
      rests += Number(d.state.rests) + Number(r.state.rests);
    });
    assert.ok(most ? rests / frames > 0.8 && rests / frames < most : !rests, `${rests} of ${frames} frames without a turn`);
  }
});

test('unseen, a car is as quick off the mark, and stops as soon, as one that is seen', () => {
  for (const style of ['hatch', 'lorry']) {
    const [seen, unseen] = [new Road(), new Filmed()].map((road) => {
      const d = road.add(straight({ lanes: 1 }), { paint: paintOf(style), mood: calm }), out = { hardest: 0 };
      road.things.push(abandoned(230, 2000));
      let last = 0;
      road.run(40, (t) => {
        if (d.speed > 8) out.quick ??= t;
        // Over a second: on one frame there may be the work of eight.
        if (Math.round(t * HZ) % HZ === 0) {
          out.hardest = Math.max(out.hardest, last - d.speed);
          last = d.speed;
        }
        assert.ok(d.ahead.gap > -0.1 && d.state.x + d.state.length / 2 < 230 - 2, `${style} drives into it at ${d.speed.toFixed(1)} m/s`);
      });
      out.at = d.state.x;
      out.speed = d.speed;
      return out;
    });
    assert.ok(Math.abs(unseen.quick - seen.quick) < 0.12 * seen.quick, `${style} at 8 m/s after ${unseen.quick} s, not ${seen.quick}`);
    assert.ok(unseen.hardest < 9.81 && unseen.speed === 0, `${style} brakes with ${unseen.hardest.toFixed(1)} m/s2`);
    assert.ok(Math.abs(unseen.at - seen.at) < 2, `${style} stands ${(230 - unseen.at).toFixed(1)} m before it, not ${(230 - seen.at).toFixed(1)}`);
  }
});

test('unseen they keep to the bend as well as those who are seen', () => {
  for (const kind of ['car', 'bike']) {
    const [seen, unseen] = [new Road(), new Filmed()].map((road) => {
      const d = kind === 'car' ? road.add(street(), { speed: 9, mood: calm }) : road.ride(path(), { speed: 5, mood: { side: 0, aim: 0, lane: 0 } });
      let off = 0, at = 0;
      road.run(14, (t) => {
        if (t > 1) off = Math.max(off, Math.abs(d.off - (kind === 'car' ? 0 : d.lane)));
        at = d.at;
      });
      return { off, at };
    });
    assert.ok(unseen.off < Math.max(0.45, seen.off + 0.2), `a ${kind} is ${unseen.off.toFixed(2)} m off its line, and ${seen.off.toFixed(2)} if it is seen`);
    assert.ok(Math.abs(unseen.at - seen.at) < 0.08 * seen.at, `a ${kind} has got ${unseen.at.toFixed(0)} m far, and ${seen.at.toFixed(0)} if it is seen`);
  }
});

test('looked at and looked away from, nothing jumps: not the place, nor the speed, nor the heading', () => {
  for (const kind of ['car', 'bike']) {
    const road = new Filmed(), stops = kind === 'bike' ? { until: 95 } : {};
    const d = kind === 'car' ? road.add(street(), { speed: 9, mood: calm }) : road.ride(path(), { speed: 5, mood: stops });
    if (kind === 'car') road.things.push(abandoned(40 + BEND, 2100, 0, Math.PI / 2));
    let last, turns = 0;
    road.run(24, (t) => {
      const { x, z, angle, vx, vz, watched } = d.state, v = Math.hypot(vx, vz);
      // It is on screen for eleven frames, and then for twenty-two it is not.
      road.view = Math.round(t * HZ) % 33 < 11 ? { ...ABOVE, x: 60 } : AWAY;
      if (last) {
        const far = Math.hypot(x - last.x - last.vx / HZ, z - last.z - last.vz / HZ), turn = Math.abs(wrap(angle - last.angle));
        assert.ok(far < 0.04, `a ${kind} at ${t.toFixed(2)} s is ${(100 * far).toFixed(1)} cm from where it was going`);
        assert.ok(Math.abs(v - last.v) < 9.81 * 0.17, `a ${kind} at ${t.toFixed(2)} s goes from ${last.v.toFixed(2)} to ${v.toFixed(2)} m/s`);
        assert.ok(turn < 0.2, `a ${kind} at ${t.toFixed(2)} s turns by ${turn.toFixed(2)}`);
        if (watched !== last.watched) turns++;
      }
      last = { x, z, angle, vx, vz, v, watched };
    });
    assert.ok(turns > 30, `${turns} times`);
  }
});

test('a queue forms behind whoever stands, and nobody drives into the next one', () => {
  const road = new Filmed(), way = straight({ lanes: 1 });
  const cars = [0, 1, 2, 3, 4].map((i) => road.add(way, { at: 110 - i * 24, speed: 12, seed: 30 + i, mood: { nerve: 0.9, care: 0.7 } }));
  road.things.push(abandoned(170, 2000));
  let stood = false;
  road.run(30, (t) => {
    stood ||= cars.every((d) => !d.speed);
    for (let i = 1; i < cars.length; i++) {
      const a = cars[i - 1].state, b = cars[i].state;
      assert.ok(a.x - b.x > (a.length + b.length) / 2, `at ${t.toFixed(1)} s number ${i} is in the one before it`);
      assert.ok(!a.watched || t < 1);
    }
  });
  assert.ok(stood, 'at one time all of them stand');
});

test('two who meet at a crossing without a light do not go through each other', () => {
  // By how much one is in the other, by the sides of either.
  const reach = (o, u, v) => (Math.abs(o.c * u + o.s * v) * o.length + Math.abs(o.c * v - o.s * u) * o.width) / 2;
  const depth = (a, b) => Math.min(...[[a.c, a.s], [-a.s, a.c], [b.c, b.s], [-b.s, b.c]].map(([u, v]) => reach(a, u, v) + reach(b, u, v) - Math.abs((b.x - a.x) * u + (b.z - a.z) * v)));
  const over = () => {
    const row = { x: [], z: [], limit: [], left: [], right: [], over: [] };
    for (let i = 0; i <= 200; i++) [100, 1900 + i, 12, 0, 0, 0].forEach((v, k) => Object.values(row)[k].push(v));
    return pave('over', row, 1);
  };
  let met = 0;
  for (let late = -8; late <= 8; late += 2) {
    const road = new Filmed(), a = road.add(straight({ length: 200, lanes: 1 }), { at: 30, speed: 10, seed: 3, mood: calm }), b = road.add(over(), { at: 30 + late, speed: 10, seed: 4, mood: calm });
    let deepest = -Infinity, sides = new Set();
    road.run(16, () => {
      const d = depth(a.state, b.state);
      deepest = Math.max(deepest, d);
      // While they touch, neither gets to the other side of the other.
      if (d > 0) sides.add(Math.sign(b.state.x - a.state.x) + ' ' + Math.sign(b.state.z - a.state.z));
    });
    if (deepest > -3) met++;
    assert.ok(deepest < 0.6, `${late} m later they are ${deepest.toFixed(2)} m in each other`);
  }
  assert.ok(met > 3, `they come near each other ${met} times`);
});

test('whoever has been hit slides as far as anybody, and has a turn on every frame until that is over', () => {
  const road = new Filmed(), d = road.add(straight(), { speed: 8, mood: calm });
  road.run(3);
  assert.ok(!d.state.watched);
  d.state.vz += 3;
  let slides = 0;
  road.run(0.5, () => {
    if (!d.slip) return;
    slides++;
    assert.ok(!d.state.rests);
  });
  assert.ok(slides > 3 && Math.abs(d.state.z - 2000) > 0.1, `${slides} frames, and ${(d.state.z - 2000).toFixed(2)} m to the side`);
});

test('one long step is as good as many small ones', () => {
  for (const [kind, simply, really] of [['car', glide, move], ['bike', roll, pedal]]) {
    const [a, b] = [simply, really].map((go) => {
      const road = new Road(), d = kind === 'car' ? road.add(street(), { at: 38, speed: 6, mood: calm }) : road.ride(path(), { at: 38, speed: 4, mood: { lane: 0, aim: 0 } });
      road.run(2);
      const { x, z, angle } = d.state;
      // A quarter of a second round the corner, all at once.
      Object.assign(now, { dt: 0.25, decay: Math.exp(-0.45), answer: 1 - Math.exp(-1.75), settle: Math.exp(-1) });
      go(d.state, d);
      return { x: d.state.vx * 0.25, z: d.state.vz * 0.25, turn: wrap(d.state.angle - angle), speed: d.speed, from: x + z };
    });
    assert.equal(a.from, b.from);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.08, `a ${kind} gets ${Math.hypot(a.x, a.z).toFixed(2)} m far, and not ${Math.hypot(b.x, b.z).toFixed(2)}`);
    assert.ok(Math.abs(a.turn - b.turn) < 0.06 && Math.abs(a.speed - b.speed) < 0.15, `a ${kind} turns ${a.turn.toFixed(3)}, not ${b.turn.toFixed(3)}, and does ${a.speed.toFixed(2)}, not ${b.speed.toFixed(2)}`);
  }
});
