import assert from 'node:assert/strict';
import test from 'node:test';
import { garage } from '../lib/street/chassis.ts';
import { ASTRIDE, kerbAhead, roll } from '../lib/street/physics/cars/kerbs.ts';
import { LANE } from '../lib/street/physics/cars/ways.ts';
import { Road, abandoned, paintOf, straight } from './helpers/road.mjs';

// A straight road along x at z = 2000, on flat ground but for a kerb: everything beyond
// `edge` metres to the right of the way is `high` metres above it.
const calm = { nerve: 0.5, care: 1, eager: 1, forgets: false, lively: 1.6 };
const kerbed = (edge, high) => (x, z) => 0.02 + (z - 2000 > edge ? high : 0);
function world(ground) {
  const road = new Road();
  road.physics.surface = ground;
  return road;
}

test('a car gets up a kerb, sits on it with its wheels, and comes down again', () => {
  for (const style of ['city', 'saloon', 'van']) {
    const road = world(kerbed(2.6, 0.13)), d = road.add(straight({ lanes: 1 }), { paint: paintOf(style), at: 20, speed: 4, mood: calm });
    let most = 0, tilt = 0;
    // Over to the side for a while, and back.
    d.bias = 4;
    road.run(6, () => { most = Math.max(most, d.wheels?.height ?? 0); tilt = Math.max(tilt, Math.abs(d.wheels?.side ?? 0)); });
    assert.ok(most > 0.14, `${style} stands on it, ${most.toFixed(2)} m up`);
    assert.ok(tilt > 0.02, `${style} was up with one side before the other: ${tilt.toFixed(3)}`);
    d.bias = 0;
    road.run(8);
    assert.ok(!d.wheels || d.wheels.height < 0.03, `${style} is down again`);
    assert.ok(Math.abs(d.off) < 0.6 && d.speed > 2, `${style} drives on in its lane`);
  }
});

test('climbing takes speed, and more of it the slower the car is', () => {
  const road = world((x) => (x > 60 ? 0.15 : 0.02)), d = road.add(straight({ lanes: 1 }), { at: 40, mood: calm });
  road.run(0.1);
  d.off = 1.5;
  const loss = (speed, from, to) => {
    d.speed = speed;
    d.wheels = undefined;
    roll(d, from, 2001.5, 1, 0, 0.1);
    roll(d, to, 2001.5, 1, 0, 2);
    return speed - d.speed;
  };
  const slow = loss(3, 50, 65), fast = loss(6, 50, 65);
  assert.ok(slow > 0.1 && fast > 0 && slow > fast, `${slow.toFixed(2)} and ${fast.toFixed(2)} m/s`);
  // Down again it gives a little of that back.
  const down = -loss(3, 65, 50);
  assert.ok(down > 0 && down < slow, `${down.toFixed(2)} m/s`);
});

test('too slow, and the car stands against the kerb and pulls harder', () => {
  const road = world((x) => (x > 60 ? 0.17 : 0.02)), d = road.add(straight({ lanes: 1 }), { at: 40, mood: calm });
  road.run(0.1);
  // Beside the lane, a hand's breadth before it.
  d.off = 1.5;
  d.speed = 0.3;
  const { rear, front } = d.make, before = 60 - rear - front - 0.4;
  assert.ok(roll(d, before, 2001.5, 1, 0, 0.01));
  assert.ok(!roll(d, before + 0.4, 2001.5, 1, 0, 0.4), 'it does not get up');
  assert.equal(d.speed, 0);
  assert.ok(d.steep > 1);
  // With a run-up it does.
  d.speed = 3;
  assert.ok(roll(d, before + 0.4, 2001.5, 1, 0, 0.4));
  assert.ok(d.speed < 3 && d.wheels.height > 0.05 && d.wheels.nose > 0, 'nose first');
});

test('somebody in their lane does not look at the ground at all', () => {
  let asked = 0;
  const road = world(() => (asked++, 0.02)), d = road.add(straight(), { at: 20, speed: 10, mood: calm });
  road.run(5);
  assert.equal(d.wheels, undefined);
  assert.equal(asked, 0);
  assert.ok(ASTRIDE > 0.3);
});

test('a driver knows how far it is to the next kerb on their way, and that there is none', () => {
  const road = world((x) => (x > 60 ? 0.15 : 0.02)), way = straight({ lanes: 1 }), d = road.add(way, { at: 46, speed: 5, mood: calm });
  road.run(0.1);
  const front = d.at + d.make.rear + d.make.front;
  assert.ok(Math.abs(kerbAhead(d, 0) - (60 - front)) < 1.1, `${kerbAhead(d, 0)} of ${60 - front}`);
  road.physics.surface = () => 0.02;
  road.run(0.1);
  assert.equal(kerbAhead(d, 0), Infinity);
});

test('with a lane shut and no other, a car goes round by the kerb and comes back down', () => {
  const road = world(kerbed(1.9, 0.13)), way = straight({ lanes: 1 });
  road.things.push(abandoned(60, 2000));
  const d = road.add(way, { at: 20, speed: 8, mood: calm });
  let most = 0, blow = 0;
  assert.ok(road.run(60, () => { most = Math.max(most, d.wheels?.height ?? 0); blow = Math.max(blow, d.state?.body.impactSpeed ?? 0); return d.at > 85; }), `past it, and not at ${d.at.toFixed(0)}`);
  assert.ok(most > 0.05, `over the kerb: ${most.toFixed(2)}`);
  assert.equal(blow, 0, 'without touching it');
  road.run(5);
  assert.ok(Math.abs(d.off) < 0.6, 'and back in the lane');
});

test('a bus stays on the road', () => {
  const road = world(kerbed(1.9, 0.13)), way = straight({ lanes: 1 });
  road.things.push(abandoned(70, 2000));
  const d = road.add(way, { at: 20, speed: 6, paint: paintOf('lorry'), mood: calm });
  d.make = { ...d.make, mass: 12000 };
  road.run(40);
  assert.ok(d.at < 70 && !d.climbs);
});

test('for a siren the outer lane goes up on the right and the inner one on the left, and then back', () => {
  // A cycle track a kerb higher, 1.8 m from the middle of the outer lane, and an island.
  const ground = (x, z) => (z > 2000 + LANE + 1.8 ? 0.09 : z < 1998.75 ? 0.17 : 0.02), road = world(ground), way = straight();
  // They creep along behind somebody.
  const first = [0, LANE].map((lane) => road.add(way, { at: 80, lane, speed: 1.5, mood: { ...calm, eager: 0.12 } }));
  const cars = [0, LANE].map((lane, i) => road.add(way, { at: 68, lane, speed: 1.5, seed: 20 + i, mood: calm }));
  const help = road.add(way, { at: 20, lane: 0, speed: 8, paint: garage.ambulance[0], mood: calm });
  help.duty.urgent = true;
  const side = [0, 0];
  road.run(14, () => cars.forEach((d, i) => { if (d.wheels) side[i] = Math.abs(d.wheels.side) > Math.abs(side[i]) ? d.wheels.side : side[i]; }));
  assert.ok(side[0] * side[1] < 0, `one up on each side: ${side.map((n) => n.toFixed(3))}`);
  assert.ok(Math.min(...side.map(Math.abs)) > 0.02);
  assert.ok(help.at > cars[0].at, 'and it is through between them');
  help.duty.urgent = false;
  road.run(12);
  for (const d of [...cars, ...first]) assert.ok(!d.wheels || d.wheels.height < 0.025, 'all are down again');
});

test('nobody goes up on a track where a cyclist comes along', () => {
  const ground = (x, z) => (z > 2000 + LANE + 1.8 ? 0.09 : 0.02), road = world(ground), way = straight();
  const d = road.add(way, { at: 60, lane: LANE, speed: 1.5, mood: { ...calm, eager: 0.12 } });
  const help = road.add(way, { at: 20, lane: 0, speed: 8, paint: garage.ambulance[0], mood: calm });
  help.duty.urgent = true;
  // Beside the car all the time.
  road.others = () => (d.state ? [{ key: 'bike', kind: 'bike', length: 1.8, width: 0.6, x: d.state.x - 2, z: 2000 + LANE + 2.7, angle: 0 }] : []);
  let up = 0;
  road.run(8, () => { up = Math.max(up, d.wheels?.height ?? 0); });
  assert.ok(up < 0.025, `${up.toFixed(3)}`);
});

test('whoever has been pushed up a kerb sideways gets away from there, forwards and backwards', () => {
  for (const back of [0, 6]) for (const high of [0.07, 0.15]) {
    const road = world(kerbed(-3, high)), d = road.add(straight({ lanes: 1, limit: 4 }), { at: 60, mood: calm });
    // They were on the road when they last moved, and all of the car is up there now.
    d.off = d.aim = 1.6;
    d.bias = 1.6;
    d.wheels = { height: 0.02, nose: 0, side: 0 };
    d.back = back;
    assert.ok(road.run(12, () => (back ? d.at < 57 : d.at > 66)), `a kerb of ${high}: at ${d.at.toFixed(1)}, backing ${back} m`);
  }
});
