import test from 'node:test';
import assert from 'node:assert/strict';
import { Shown } from '../lib/street/camera/shown.ts';

const offer = (rig, family, about, more) => ({ rig, family, about, heat: 0, make: () => undefined, ...more });
const run = (shown, from, to, x = 0) => {
  for (let t = from; t < to; t += 0.1) shown.tick(t, 0.1, x);
};

test('what was on a moment ago counts against whatever is like it, and less with every take', () => {
  const shown = new Shown(), same = offer('along', 'behind', 'car:1'), kin = offer('chase', 'behind', 'bike:1'), other = offer('close', 'low', 'bus:1');
  run(shown, 0, 5);
  const before = [same, kin, other].map((one) => shown.bias(one));
  shown.begin(same);
  const after = [same, kin, other].map((one) => shown.bias(one)), lost = after.map((value, i) => before[i] - value);
  assert.ok(lost[0] > lost[1] && lost[1] > 20 && lost[2] === 0, lost.join(' '));
  shown.begin(other);
  assert.ok(shown.bias(kin) > after[1]);
  // A long take may end as something else than it began.
  shown.now('behind');
  assert.ok(shown.bias(kin) < after[1] + 1);
});

test('a story goes on with the same one, and anybody else is not seen again so soon', () => {
  const shown = new Shown(), them = offer('along', 'behind', 'person:1');
  run(shown, 0, 5);
  shown.begin(offer('close', 'low', 'person:1'));
  assert.ok(shown.bias({ ...them, story: true }) > shown.bias(them) + 30);
  // One more police car is one more police car, for a while.
  shown.begin(offer('dash', 'inside', 'police:1'));
  const less = () => shown.bias(offer('chase', 'behind', 'tram:1')) - shown.bias(offer('chase', 'behind', 'police:2'));
  assert.ok(less() > 10);
  run(shown, 5, 200);
  assert.equal(less(), 0);
  assert.ok(shown.told('police:1') && !shown.told('police:2'));
});

test('a flight that was on is stale for some minutes', () => {
  const shown = new Shown(), hill = offer('flight', 'flight', 'flight:hill'), roofs = offer('flight', 'flight', 'flight:roofs');
  run(shown, 0, 5);
  shown.begin(hill);
  for (let i = 0; i < 5; i++) shown.begin(offer('x' + i, 'low', 'x' + i));
  run(shown, 5, 160);
  assert.ok(shown.bias(roofs) > shown.bias(hill) + 15);
  run(shown, 160, 600);
  assert.ok(Math.abs(shown.bias(roofs) - shown.bias(hill)) < 1);
});

test('the square and the town share the time', () => {
  const shown = new Shown(), here = offer('along', 'behind', 'car:1'), there = offer('along', 'behind', 'car:2', { where: { x: -500, z: -300 } });
  run(shown, 0, 5);
  const even = shown.bias(here) - shown.bias(there);
  run(shown, 5, 125, -500);
  assert.ok(shown.square < 0.35);
  assert.ok(shown.bias(here) - shown.bias(there) > even + 10);
  run(shown, 125, 500, 0);
  assert.ok(shown.square > 0.7);
  assert.ok(shown.bias(here) - shown.bias(there) < even - 20);
  // Whoever is on a trip is not left for that so easily.
  assert.ok(shown.bias({ ...there, story: true }) < shown.bias(there));
  shown.forget();
  assert.equal(shown.square, new Shown().square);
});

test('it knows when an angle was on last, in whichever take', () => {
  const shown = new Shown();
  run(shown, 0, 10);
  assert.equal(shown.unseen('plan'), Infinity);
  shown.seen('plan');
  run(shown, 10, 40);
  assert.ok(Math.abs(shown.unseen('plan') - 30) < 0.3);
});

test('two flights over the same roofs are alike, whoever they lead to', () => {
  const shown = new Shown(), meet = (about, x) => offer('meet', 'flight', about, { where: { x, z: -100 } });
  const first = meet('car:1', -300);
  shown.begin(first);
  run(shown, 0, 60);
  shown.begin(offer('along', 'behind', 'car:9'));
  shown.begin(offer('close', 'low', 'car:8'));
  run(shown, 60, 90);
  assert.ok(shown.bias(meet('car:2', -340)) < shown.bias(meet('car:3', -700)) - 15);
  for (const about of ['car:7', 'car:6', 'car:5', 'car:4']) shown.begin(offer('along', 'behind', about));
  run(shown, 90, 620);
  assert.ok(Math.abs(shown.bias(meet('car:2', -340)) - shown.bias(meet('car:3', -700))) < 1);
});

test('the station and the Lidl draw the camera, but not away from what cannot wait', () => {
  const shown = new Shown(), at = (x, z, more) => offer('along', 'behind', 'car:' + x, { where: { x, z }, ...more });
  run(shown, 0, 200, 0);
  const there = shown.bias(at(-772, -646)), between = shown.bias(at(-400, -200));
  assert.ok(there > between + 20);
  // Two who talk on the square are heard as well as two at the station.
  const square = shown.bias(offer('gossip', 'tripod', 'chat:1', { hot: true })), station = shown.bias(offer('gossip', 'tripod', 'chat:2', { hot: true, where: { x: -772, z: -646 } }));
  assert.equal(square, station);
  assert.ok(square > 20);
});
