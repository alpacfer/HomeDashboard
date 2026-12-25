import assert from 'node:assert/strict';
import test from 'node:test';
import { barred, passages, solids, through } from '../lib/street/physics/cars/passage.ts';
import { LANE } from '../lib/street/physics/cars/ways.ts';
import { Road, abandoned, paintOf, straight } from './helpers/road.mjs';

const calm = { nerve: 0.5, care: 1, eager: 1, forgets: false, lively: 1.6 };
const crate = (x, z) => ({ key: 'crate:' + x + ':' + z, kind: 'crate', length: 0.9, width: 0.9, home: { x, z, angle: 0 } });
// How it goes when somebody drives up to all of that: how long they stood, how far they
// backed, how close they got, and whether they were past it in time.
function drive(road, d, goal, seconds = 60) {
  const out = { stood: 0, back: 0, blow: 0, turns: 0 };
  let last = 0;
  out.past = road.run(seconds, () => {
    if (d.stood) out.stood += 1 / road.hz;
    if (d.speed < -0.05) out.back -= d.speed / road.hz;
    out.blow = Math.max(out.blow, d.state?.body.impactSpeed ?? 0);
    const to = Math.sign(Math.round((d.lane + d.nudge) * 2));
    if (to !== last) out.turns++;
    last = to;
    return d.at > goal;
  });
  return out;
}

test('crates that lie one after the other are passed in one go', () => {
  for (const seed of [3, 7, 21]) {
    const road = new Road(), way = straight();
    // As they fall off a lorry in the street: some to the left, some to the right.
    road.things.push(crate(120, 2000.9), crate(121.6, 1999.5), crate(123.2, 2000.4));
    const d = road.add(way, { at: 20, speed: 11, seed, mood: calm }), { past, back, blow, turns, stood } = drive(road, d, 150);
    assert.ok(past, `seed ${seed} is past them, and not at ${d.at.toFixed(0)}`);
    assert.equal(blow, 0);
    assert.equal(back, 0);
    assert.ok(stood < 1, `${stood.toFixed(1)} s`);
    assert.ok(turns <= 3, `out once and in once: ${turns}`);
  }
});

test('a crate at the edge of the lane is passed within it, by those who fit', () => {
  const road = new Road(), way = straight({ lanes: 1 });
  road.things.push(crate(100, 2001.25));
  const d = road.add(way, { at: 20, speed: 10, paint: paintOf('city'), mood: calm });
  let least = 0;
  const { past, back } = drive({ ...road, hz: road.hz, run: (s, each) => road.run(s, () => { least = Math.min(least, d.by); return each(); }) }, d, 130);
  assert.ok(past && !back);
  assert.ok(least < -0.1 && least > -1.8, `${least.toFixed(2)} m to the left`);
});

test('a cyclist beside the new lane sends nobody back in front of the crates', () => {
  const road = new Road(), way = straight();
  road.things.push(crate(120, 2000.9), crate(121.6, 1999.5), crate(123.2, 2000.4));
  const d = road.add(way, { at: 60, speed: 9, mood: calm });
  // On the track to the right of the outer lane, always beside the car.
  road.others = () => (d.state ? [{ key: 'bike', kind: 'bike', length: 1.8, width: 0.6, x: d.state.x + 0.5, z: 2000 + 2 * LANE + 0.6, angle: 0 }] : []);
  let returns = 0, was = 0;
  const { past, back } = drive({ hz: road.hz, run: (s, each) => road.run(s, () => {
    if (d.lane < was && d.at < 118) returns++;
    was = d.lane;
    return each();
  }) }, d, 150);
  assert.ok(past, `at ${d.at.toFixed(0)}`);
  assert.equal(returns, 0);
  assert.equal(back, 0);
});

test('two lanes become one: they go in turn, and everybody gets through', () => {
  const road = new Road(), way = straight();
  road.things.push(abandoned(150, 2000));
  const cars = Array.from({ length: 10 }, (_, i) => road.add(way, { at: 110 - 11 * Math.floor(i / 2), lane: i % 2 ? LANE : 0, speed: 4, seed: 30 + i }));
  const order = [];
  assert.ok(road.run(75, () => {
    cars.forEach((d, i) => { if (d.at > 156 && !order.includes(i)) order.push(i); });
    return order.length === cars.length;
  }), `${order.length} of ${cars.length} are through`);
  // Not first one lane and then the other.
  const shut = order.map((i) => 1 - (i % 2));
  assert.ok(shut.slice(0, 7).some(Boolean) && shut.slice(3).some((n) => !n), order.join());
  for (const d of cars) assert.ok(!(d.state.body.impactSpeed > 0));
});

test('nothing in the way is nothing to go round', () => {
  const road = new Road(), d = road.add(straight(), { at: 20, speed: 10, mood: calm });
  road.run(2);
  assert.equal(through(d, 0), 0);
  passages(d, d.at + d.nose);
  assert.deepEqual([d.by, d.shut, d.shutLeft, d.shutRight, d.straight], [0, Infinity, Infinity, Infinity, Infinity]);
});

test('a post on the line of somebody who swings out bars it, and one beside it does not', () => {
  const road = new Road(), d = road.add(straight({ lanes: 1, over: true }), { at: 40, speed: 5, mood: calm });
  road.run(0.1);
  const post = (x, z) => ({ x, z, c: 1, s: 0, length: 0.14, width: 0.14, spanX: 0.1, spanZ: 0.1 });
  const bars = (...list) => ((solids.list = list), barred(d, -3.5, 60, 66));
  assert.equal(bars(), false);
  assert.equal(bars(post(62, 1996.5)), true);
  assert.equal(bars(post(62, 2001.5)), false);
  assert.equal(bars(post(62, 1994)), false);
  solids.list = [];
});

test('in the middle of a queue nobody goes over the kerb', () => {
  const road = new Road(), way = straight({ lanes: 1 });
  road.things.push(abandoned(100, 2000), abandoned(100, 2003));
  const cars = [0, 1, 2, 3].map((i) => road.add(way, { at: 80 - i * 12, seed: 11 + i }));
  road.run(40);
  for (const d of cars.slice(1)) assert.ok(!d.climbs && Math.abs(d.off) < 0.8, `${d.key} is ${d.off.toFixed(1)} m to the side`);
});

test('whoever meets somebody on the wrong side of the road, beside a queue, is let back in and touches nobody', () => {
  for (const seed of [3, 12, 21, 48]) {
    const road = new Road(), ways = { lanes: 1, over: true };
    const east = straight(ways), west = straight({ ...ways, back: true, z: 2000 - LANE });
    // They have been past something, and want back in. The others stand bumper to bumper.
    const strays = road.add(east, { key: 'strays', at: 120, seed });
    strays.off = strays.aim = -LANE;
    const comes = road.add(west, { key: 'comes', at: 400 - 131, seed: seed + 1 });
    const queue = Array.from({ length: 9 }, (_, i) => road.add(east, { key: 'queue:' + i, at: 124 - i * 7.5, seed: seed + 10 + i }));
    const everybody = [strays, comes, ...queue];
    const through = road.run(25, (t) => {
      for (const d of everybody) assert.ok(!d.state.shock, `${d.key} is touched at ${t.toFixed(1)}, seed ${seed}`);
      return Math.abs(strays.off) < 0.6 && comes.at > 290;
    });
    assert.ok(through, `seed ${seed}: at ${strays.off.toFixed(1)}, and the other at ${comes.at.toFixed(0)}`);
    // Nobody has to wait for the whole queue to go by.
    assert.ok(queue.filter((d) => d.at < strays.at).length > 5);
  }
});

test('whoever stands too close to steer out backs once, and is past it soon if the lane beside is free', () => {
  for (const style of ['city', 'van', 'freight']) for (const before of [0.8, 2.6]) for (const seed of [2, 5]) {
    const road = new Road(), d = road.add(straight(), { at: 100, seed, paint: paintOf(style), mood: calm }), x = 100 + d.nose + before;
    if (seed === 2) road.things.push(abandoned(x + 2.2, 2000));
    else road.things.push(crate(x + 0.45, 2000.5), crate(x + 1.8, 1999.4), crate(x + 3.2, 2000.2));
    let shunts = 0, was = 0;
    const past = road.run(26, () => {
      if (d.speed < -0.1 && was >= -0.1) shunts++;
      was = d.speed;
      return d.at > x + 12;
    });
    const which = `${style}, ${before} m before ${seed === 2 ? 'a wreck' : 'crates'}`;
    assert.ok(past, `${which}: still at ${(d.at - x).toFixed(1)}`);
    assert.ok(shunts < 3, `${which}: ${shunts} times back`);
  }
});
