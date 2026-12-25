// What a car can do, and what the one at the wheel makes of it. Nothing here says what
// anybody is going to do: only what they must never do, and what has to come of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chassis, makes } from '../lib/street/chassis.ts';
import { chance, createDriver } from '../lib/street/physics/cars/driver.ts';
import { follow } from '../lib/street/physics/cars/gap.ts';
import { room } from '../lib/street/physics/cars/lanes.ts';
import { curvature, towards } from '../lib/street/physics/cars/motion.ts';
import { drive } from '../lib/street/physics/cars/pilot.ts';
import { forGood } from '../lib/street/physics/cars/sight.ts';
import { LANE } from '../lib/street/physics/cars/ways.ts';
import { HZ, Road, abandoned, paintOf, straight } from './helpers/road.mjs';

const calm = { nerve: 0.5, care: 1, eager: 1, forgets: false };

test('a car gathers speed and loses it, a lorry more slowly, and neither ever jumps', () => {
  const reached = {};
  for (const style of ['hatch', 'lorry']) {
    const road = new Road(), d = road.add(straight(), { paint: paintOf(style), mood: calm });
    let before = 0, hardest = 0, jerk = 0, last = 0;
    road.run(20, (t) => {
      const change = (d.speed - before) * HZ;
      if (t > 0.1) {
        hardest = Math.max(hardest, Math.abs(change));
        jerk = Math.max(jerk, Math.abs(change - last));
      }
      last = change;
      before = d.speed;
      if (!reached[style] && d.speed > 8) reached[style] = t;
    });
    assert.ok(hardest < 5, `${style} changes speed at ${hardest.toFixed(1)} m/s2`);
    assert.ok(jerk < 2.5, `${style} is on and off the pedal by ${jerk.toFixed(1)} m/s2 in one frame`);
  }
  assert.ok(reached.hatch > 2, `nobody is at 30 km/h after ${reached.hatch} s`);
  assert.ok(reached.lorry > reached.hatch * 1.25, `lorry ${reached.lorry} s, car ${reached.hatch} s`);
});

test('the road decides how soon a car can stop, and ice on it takes that away', () => {
  const stops = [1, 0.35].map((grip) => {
    const road = new Road(), d = road.add(straight(), { at: 20, speed: 13.5, mood: calm });
    road.run(0.4, undefined, grip);
    const from = d.at;
    // Somebody is there all of a sudden, much too close.
    road.things.push(abandoned(from + 25, 2000));
    let hit = 0;
    road.run(6, () => { hit = Math.max(hit, d.state.body.impactSpeed ?? 0); }, grip);
    return hit;
  });
  assert.ok(stops[1] > stops[0] + 1, `hits at ${stops[0].toFixed(1)} on dry road, ${stops[1].toFixed(1)} on ice`);
});

test('a car goes where its wheels point, and never sideways or round on the spot', () => {
  const road = new Road(), way = straight();
  const d = road.add(way, { at: 30, speed: 9, mood: calm });
  let slip = 0, tightest = 0, moved = 0;
  // Over to the other lane and back, again and again.
  road.run(24, (t) => {
    const { state } = d;
    d.lane = Math.floor(t / 4) % 2 ? LANE : 0;
    d.think = Infinity;
    const aside = Math.abs(state.vz * state.c - state.vx * state.s);
    slip = Math.max(slip, aside);
    if (Math.abs(d.speed) > 0.5) tightest = Math.max(tightest, Math.abs(d.turn / d.speed));
    moved = Math.max(moved, d.off);
  });
  assert.ok(moved > 3, 'it did change lanes');
  assert.ok(slip < 0.7, `slides at ${slip.toFixed(2)} m/s`);
  assert.ok(tightest < 1 / 4.5, `turns round in ${(1 / tightest).toFixed(1)} m`);
  assert.ok(Math.abs(curvature(d)) < 0.25);
  assert.equal(towards(d), 1);
});

test('a standing car does not turn, tremble or roll', () => {
  const road = new Road(), way = straight({ lanes: 1 });
  // Nor any way round them, not even over the kerb.
  road.things.push(abandoned(40, 2000), abandoned(40, 2003));
  const d = road.add(way, { at: 5, mood: calm });
  assert.ok(road.run(30, () => d.stood > 1), 'it stops behind what stands there');
  const { x, z, angle } = d.state;
  road.run(20);
  assert.ok(Math.hypot(d.state.x - x, d.state.z - z) < 0.05 && Math.abs(d.state.angle - angle) < 0.005);
  assert.ok(d.brakes, 'with a foot on the brake');
  assert.ok(d.ahead.gap > 0.3 && !(d.state.body.impactSpeed > 0));
});

test('the brake lights go with the brakes', () => {
  const road = new Road(), way = straight({ lanes: 1 });
  road.things.push(abandoned(150, 2000));
  const d = road.add(way, { at: 5, mood: calm });
  let dark = 0, wrong = 0, before = 0;
  road.run(30, () => {
    const change = (d.speed - before) * HZ;
    before = d.speed;
    if (d.brakes && change > 0.3) wrong++;
    dark = !d.brakes && change < -1.6 ? dark + 1 : 0;
    assert.ok(dark < 6, `slows down by ${change.toFixed(1)} m/s2 without lights`);
  });
  assert.equal(wrong, 0, 'no lights while it pulls away');
});

test('nearer and faster means harder on the brakes, and everybody in their own way', () => {
  const way = straight(), d = createDriver('a', chassis(0), way, 3, 10);
  d.pace = 13;
  assert.ok(follow(d, 60, 10) > follow(d, 14, 10) && follow(d, 14, 10) > follow(d, 8, 10));
  assert.ok(follow(d, 14, 10) > follow(d, 14, 5));
  assert.ok(follow(d, Infinity, 0) > 0, 'with nobody there they pull');
  const people = Array.from({ length: 200 }, (_, seed) => createDriver('p' + seed, chassis(0), way, seed * 7919, 0));
  for (const key of ['nerve', 'headway', 'gap', 'lively', 'eager']) {
    assert.ok(new Set(people.map((p) => p[key].toFixed(2))).size > 12, `they differ in ${key}`);
  }
  assert.equal(new Set(people.map((p) => p.temper)).size, 4);
  const lots = Array.from({ length: 400 }, () => chance(d));
  assert.ok(Math.min(...lots) >= 0 && Math.max(...lots) < 1 && new Set(lots).size > 390);
});

test('a driver goes round a car that has been left there, says so first, and touches nothing', () => {
  for (let seed = 1; seed < 9; seed++) {
    const road = new Road(), way = straight();
    road.things.push(abandoned(120, 2000));
    const d = road.add(way, { at: 20, speed: 9, seed, mood: { forgets: false } });
    let said = 0, off = 0, hit = 0;
    const past = road.run(60, (t) => {
      if (!off && d.signal === 1) said ||= t;
      if (d.off > 1) off ||= t;
      hit = Math.max(hit, d.state.shock);
      return d.at > 140;
    });
    assert.ok(past, `seed ${seed} is stuck at ${d.at.toFixed(0)}`);
    assert.ok(said && said < off, `seed ${seed} pulls out unannounced`);
    assert.equal(hit, 0, `seed ${seed} touches it`);
  }
});

test('with one lane each way they wait for whoever comes, and then go round by the other side', () => {
  const road = new Road(), way = straight({ lanes: 1, over: true });
  const other = straight({ lanes: 1, over: true, z: 2000 - LANE, back: true });
  road.things.push(abandoned(120, 2000));
  const d = road.add(way, { at: 60, speed: 6, mood: calm });
  const oncoming = [0, 1, 2].map((i) => road.add(other, { key: 'other:' + i, at: 170 - i * 14, speed: 9, mood: calm }));
  let early = false;
  const past = road.run(90, () => {
    if (d.off < -1.6 && oncoming.some((o) => Math.abs(o.state.x - d.state.x) < 9)) early = true;
    for (const o of [d, ...oncoming]) assert.ok(!o.state.shock, `${o.key} is hit`);
    return d.at > 140;
  });
  assert.ok(past && !early);
  assert.ok(Math.abs(d.lane) < 0.1 || d.lane < 0, 'and back to their own side after it');
});

test('somebody in a hurry goes past a slow one, and not where there is no other lane', () => {
  for (const lanes of [2, 1]) {
    const road = new Road(), way = straight({ lanes });
    const slow = road.add(way, { key: 'slow', at: 30, speed: 6, mood: { eager: 0.5, nerve: 0.1, care: 1 } });
    const fast = road.add(way, { key: 'fast', at: 14, speed: 8, mood: { eager: 1.15, nerve: 0.9, care: 1 } });
    const past = road.run(30, () => {
      assert.ok(!slow.state.shock && !fast.state.shock, 'they touch');
      return fast.at - fast.tail > slow.at + slow.nose;
    });
    assert.equal(past, lanes === 2);
  }
});

test('with both lanes and the kerb blocked they stand and wait, and before backing they look behind', () => {
  const road = new Road(), way = straight();
  road.things.push(abandoned(120, 2000), abandoned(119, 2000 + LANE), abandoned(119, 2000 + 2 * LANE - 0.6));
  const a = road.add(way, { key: 'a', at: 70, speed: 9 }), b = road.add(way, { key: 'b', at: 55, speed: 9, seed: 12 });
  road.run(60, () => {
    for (const d of [a, b]) assert.ok(!d.state.shock && d.at + d.nose < 118.2, `${d.key} hits something at ${d.at.toFixed(1)}`);
  });
  assert.ok(a.stood > 1 || Math.abs(a.speed) < 1.5);
});

test('whoever waits at the kerb for a bus holds nobody up, and nobody is held up for ever by one in the road', () => {
  for (const off of [1.35, 0.2]) {
    const road = new Road(), d = road.add(straight(), { at: 40, speed: 8 });
    // Their feet on the edge of the platform, 40 cm from the side of a car, or in the road.
    road.others = () => [{ key: 'waits', kind: 'walker', x: 70, z: 2000 + off, angle: 0, length: 0.5, width: 0.5 }];
    assert.ok(road.run(off > 1 ? 25 : 70, () => {
      assert.ok(!road.physics.impact, `touches them at ${d.at}`);
      return d.at > 80;
    }), `still at ${d.at.toFixed(1)} for one at ${off}`);
  }
});

test('the heavier it is, the longer it takes to get going and to stop', () => {
  const metres = {}, seconds = {};
  for (const style of ['hatch', 'lorry', 'freight']) {
    const road = new Road(), d = road.add(straight(), { at: 40, paint: paintOf(style), mood: { eager: 1 } });
    road.run(40, (t) => {
      seconds[style] = t;
      return d.speed > 9.5;
    });
    const from = d.at, wall = abandoned(d.at + 12, 2000);
    road.things.push(wall);
    d.next = 0;
    road.run(8, () => d.speed < 0.1 || d.state.shock > 0);
    metres[style] = d.state.shock ? 99 : d.at - from;
  }
  assert.ok(seconds.hatch < seconds.lorry && seconds.lorry < seconds.freight, JSON.stringify(seconds));
  assert.ok(metres.hatch < 12 && metres.freight === 99, JSON.stringify(metres));
});

test('a queue pulls away one after the other, and never all at once', () => {
  const steps = [];
  for (const seed of [11, 40, 90, 200]) {
    const road = new Road(), way = straight({ lanes: 1 });
    road.things.push(abandoned(100, 2000), abandoned(100, 2003));
    const cars = [0, 1, 2, 3, 4].map((i) => road.add(way, { at: 80 - i * 12, seed: seed + i }));
    road.run(25);
    assert.ok(cars.every((d) => d.stood > 1), 'they all stand');
    road.things.length = 0;
    const start = road.time, left = cars.map(() => 0);
    road.run(24, (t) => { cars.forEach((d, i) => { if (!left[i] && d.speed > 0.8) left[i] = t - start; }); });
    for (let i = 1; i < 5; i++) {
      steps.push(left[i] - left[i - 1]);
      assert.ok(left[i] > left[i - 1] + 0.25, `seed ${seed}: after ${left.map((t) => t.toFixed(1))} s`);
    }
  }
  assert.ok(Math.max(...steps) - Math.min(...steps) > 0.4, 'some are slower to notice than others');
});

test('the same driver does the same again, and another one does something else', () => {
  const tour = (seed) => {
    const road = new Road(), way = straight();
    road.things.push(abandoned(120, 2000));
    const d = road.add(way, { at: 20, speed: 8, seed }), track = [];
    road.run(20, () => { track.push(d.state.x.toFixed(3), d.state.z.toFixed(3)); });
    return track.join();
  };
  assert.equal(tour(5), tour(5));
  assert.equal(new Set([5, 6, 7, 8].map(tour)).size, 4);
});

test('nose to nose nobody drives through the other, and one of them backs', () => {
  const road = new Road(), way = straight({ lanes: 1 }), back = straight({ lanes: 1, back: true });
  const a = road.add(way, { at: 60, speed: 3 }), b = road.add(back, { key: 'b', at: 325, speed: 3, seed: 40 });
  let backed = 0;
  road.run(40, () => {
    assert.ok(b.state.x - a.state.x > (a.make.length + b.make.length) / 2 - 0.05);
    backed = Math.min(backed, a.speed, b.speed);
  });
  assert.ok(backed < -0.2, 'somebody makes room');
});

test('what stands there for good is not waited for, and a wider thing needs more room', () => {
  assert.ok(!forGood(undefined));
  const d = createDriver('a', chassis(0), straight(), 3, 0);
  const narrow = room(d);
  d.ahead.who = { width: 2.6 };
  assert.ok(room(d) > narrow);
  assert.ok(makes.every((m) => room(createDriver('b', m, straight(), 1, 0)) >= 3));
  assert.equal(typeof drive, 'function');
});
