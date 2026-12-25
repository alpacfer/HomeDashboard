import test from 'node:test';
import assert from 'node:assert/strict';
import { angleOf, between, by, crown, goes, into, kept, names, outOf, soft, timeFor, wishOf } from '../lib/street/camera/angles.ts';

const people = {
  foot: { length: 0.44, width: 0.5, high: 1.8, tall: 1 }, bike: { length: 1.8, width: 0.6, high: 1.8, tall: 1 },
  car: { length: 4.5, width: 1.8, high: 1.6, tall: 1 }, bus: { length: 12, width: 2.5, high: 3.2, tall: 1 },
};
const place = ({ round, far, off }) => ({ x: -far * Math.cos(round), z: -far * Math.sin(round) + off });

test('a number for four sizes has one for everybody in between', () => {
  const four = [1, 2, 4, 10];
  assert.equal(by(four, 0.1), 1);
  assert.equal(by(four, 1.8), 2);
  assert.equal(by(four, 20), 10);
  assert.ok(by(four, 3) > 2 && by(four, 3) < 4);
});

test('there is something for everybody, whatever they do, and of several families', () => {
  for (const who of Object.keys(people)) for (const gait of ['still', 'slow', 'going']) {
    const fit = names.filter((name) => angleOf(name).who.includes(who) && angleOf(name).gaits.includes(gait));
    assert.ok(fit.length >= 4 && new Set(fit.map((name) => angleOf(name).family)).size >= 2, who + ' ' + gait);
  }
});

test('no angle is inside whoever it is about, and both sides are alike', () => {
  for (const name of names) for (const kind of angleOf(name).who) for (const u of [0, 0.5, 1]) {
    const angle = angleOf(name), who = people[kind], [a, b] = [wishOf(angle, who, u, 1), wishOf(angle, who, u, -1)];
    assert.deepEqual([a.far, a.up, a.over], [b.far, b.up, b.over]);
    if (angle.own) continue;
    assert.ok(Math.abs(place(a).z + place(b).z) < 1e-9, name + ' ' + kind);
    const { x, z } = place(a), out = Math.abs(x) > who.length / 2 || Math.abs(z) > who.width / 2 + 0.4 || a.up > who.high + 1;
    assert.ok(out, name + ' stands in the ' + kind);
  }
});

test('the way from one angle to another starts and ends at rest, and does not cross them', () => {
  assert.equal(soft(0), 0);
  assert.equal(soft(1), 1);
  assert.ok(soft(0.02) < 0.001 && soft(0.98) > 0.999);
  for (const kind of Object.keys(people)) for (const from of names) for (const to of names) {
    const a = angleOf(from), b = angleOf(to), who = people[kind];
    if (from === to || a.own || b.own || !a.who.includes(kind) || !b.who.includes(kind)) continue;
    const p = wishOf(a, who, 1, 1), q = wishOf(b, who, 0, 1), takes = timeFor(p, q);
    if (!goes(a, p, b, q)) continue;
    assert.ok(takes >= 2.4 && takes <= 7.5);
    let last;
    for (let u = 0; u <= 1; u += 0.02) {
      const wish = between(p, q, u), { x, z } = place(wish);
      assert.ok(Math.abs(x) > who.length / 2 || Math.abs(z) > who.width / 2 || wish.up > who.high + 0.3, from + ' to ' + to + ' goes through the ' + kind + ' at ' + u.toFixed(2));
      if (last) assert.ok(Math.hypot(x - last.x, z - last.z) / (0.02 * takes) < 26, from + ' to ' + to + ' of a ' + kind + ' is too fast');
      last = { x, z };
    }
  }
});

test('out of the eyes of somebody it looks for them before it is on its way', () => {
  const over = crown(people.car, 0), to = wishOf(angleOf('plan'), people.car, 0, 1);
  assert.equal(over.far, 0);
  assert.ok(over.up > people.car.high + 0.5);
  assert.ok(outOf(over, to, 0.5).ahead < 2);
  const there = outOf(over, to, 1);
  for (const [key, value] of Object.entries(between(over, to, 1))) assert.ok(Math.abs(there[key] - value) < 1e-9, key);
  // The same on the way in, until it is right above them.
  assert.ok(into(to, over, 0.5).ahead < 2);
  assert.ok(Math.abs(into(to, over, 1).ahead - over.ahead) < 1e-9 && Math.abs(into(to, over, 0).up - to.up) < 1e-9);
  // And from in front of them nobody gets into their eyes.
  const eyes = angleOf('eyes'), face = angleOf('face'), at = wishOf(face, people.car, 1, 1);
  assert.equal(goes(face, at, eyes, wishOf(eyes, people.car, 0, 1)), false);
});

test('down between the hedges it stays over the road, and higher up it may go further out', () => {
  const wish = { round: Math.PI / 2, far: 20, up: 1.5, ahead: 0, over: 0, off: 0, tele: 1 };
  assert.ok(kept(wish).far < 8);
  assert.ok(kept({ ...wish, up: 9 }).far > 14);
  assert.equal(kept({ ...wish, round: 0 }).far, 20);
});

test('on the way from one to the other it does not turn back when both of them move', () => {
  const a = { round: 1, far: 8, up: 7, ahead: 0, over: 0, off: 0, tele: 1 }, b = { ...a, round: 1 + Math.PI - 0.02 };
  assert.ok(between(a, b, 0.5).round > 1);
  // A little further apart, and the short way is the other one. It has set out already.
  const on = { ...b, round: 1 + Math.PI + 0.02 };
  assert.ok(between(a, on, 0.5).round < 1);
  assert.ok(Math.abs(between(a, on, 0.5, Math.PI + 0.02).round - between(a, b, 0.5).round) < 0.03);
});
