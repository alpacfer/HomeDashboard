// Who drives through the street, by which ways, and where they stop: the roads, the
// yards, the journeys, the buses and those who can be sent for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chassis, garage } from '../lib/street/chassis.ts';
import { StreetPhysics } from '../lib/street/physics.ts';
import { nameOf } from '../lib/street/physics/cars/buses.ts';
import { createDriver } from '../lib/street/physics/cars/driver.ts';
import { flees, send } from '../lib/street/physics/cars/duty.ts';
import { PATIENCE, breakDown, comeBack } from '../lib/street/physics/cars/fleet.ts';
import { bustle, onto, pose, roadAt, settle } from '../lib/street/physics/cars/journeys.ts';
import { choices } from '../lib/street/physics/cars/network.ts';
import { Visits, nextLeg } from '../lib/street/physics/cars/visits.ts';
import { LANE, locate, read } from '../lib/street/physics/cars/ways.ts';
import { free, yardOf } from '../lib/street/physics/cars/yards.ts';
import { live } from './helpers/road.mjs';

const every = Object.values(choices).flat();

test('every way is smooth enough for a car to drive it, and leads from edge to edge', () => {
  assert.ok(every.length > 20);
  for (const { name, way: get } of every) {
    const way = get(), n = way.count - 1;
    for (let i = 1; i <= n; i++) {
      const step = Math.hypot(way.x[i] - way.x[i - 1], way.z[i] - way.z[i - 1]);
      assert.ok(Math.abs(step - way.step) < 0.05, `${name} jumps at ${i}`);
      // With the wheel all the way over a car goes round in a little over four metres.
      assert.ok(Math.abs(way.bend[i]) < 1 / 4.1, `${name} is too tight at ${i}`);
      assert.ok(way.pace[i] > 1.5 && way.pace[i] < 16, `${name} has a pace of ${way.pace[i]}`);
      // Nobody could brake harder than this for a bend that they know.
      assert.ok(way.pace[i - 1] ** 2 - way.pace[i] ** 2 < 2 * 2.5, `${name} slows down too late at ${i}`);
    }
    for (const i of [0, n]) assert.ok(Math.max(Math.abs(way.x[i]), Math.abs(way.z[i])) > 180, `${name} ends in the picture`);
    for (const gate of way.gates) assert.ok(gate.line < gate.clear && gate.hold >= gate.line - 1);
  }
  for (const list of Object.values(choices)) assert.ok(Math.abs(list.reduce((sum, c) => sum + c.share, 0) - 1) < 0.011);
});

test('a place beside a way is found again, from anywhere near', () => {
  for (const { way: get } of every) {
    const way = get();
    for (const at of [30, 120, 200]) for (const off of [-1.2, 0, 2]) {
      const p = read(way, at), x = p.x - off * p.s, z = p.z + off * p.c, got = locate(way, x, z, at + 14);
      assert.ok(Math.abs(got.at - at) < 0.6 && Math.abs(got.off - off) < 0.15, `${way.name} at ${at}: ${got.at}, ${got.off}`);
    }
  }
});

test('the ways in and out of the yards join up, and end where the car is left', () => {
  for (const destination of ['parking', 'circle', 'shell']) for (let minute = 0; minute < 8; minute++) {
    const { ways, stand } = yardOf(destination, minute);
    let least = Infinity;
    ways.forEach((way, i) => {
      const next = ways[i + 1];
      for (let k = 0; k < way.count; k++) least = Math.min(least, Math.hypot(way.x[k] - stand.x, way.z[k] - stand.z));
      if (!next) return;
      let gap = Infinity;
      for (let k = 0; k < way.count; k++) gap = Math.min(gap, Math.hypot(way.x[k] - next.x[0], way.z[k] - next.z[0]));
      assert.ok(gap < 1.2, `${destination} ${minute}: ${gap.toFixed(1)} m between two of the ways`);
    });
    assert.ok(least < 2.2, `${destination} ${minute} passes ${least.toFixed(1)} m from its place`);
  }
  const d = createDriver('v', chassis(0), yardOf('parking', 2).ways[0], 1, 0);
  d.legs = yardOf('parking', 2).ways;
  nextLeg(d);
  assert.equal(d.leg, 0, 'not before it stands somewhere');
  const p = read(d.legs[1], 0);
  d.state = { x: p.x + d.make.rear * p.c, z: p.z + d.make.rear * p.s, c: p.c, s: p.s };
  nextLeg(d);
  assert.equal(d.way, d.legs[1]);
  assert.equal(d.leg, 1);
});

test('the traffic swells and ebbs, but there is always some', () => {
  const lots = Array.from({ length: 400 }, (_, i) => bustle(i * 30, 5));
  assert.ok(Math.min(...lots) > 0.4 && Math.max(...lots) < 1.9);
  assert.ok(Math.max(...lots) > 1.6 && Math.min(...lots) < 0.7, 'it differs over the hours');
  for (let i = 1; i < 400; i++) assert.ok(Math.abs(bustle(i, 5) - bustle(i - 1, 5)) < 0.02);
});

test('a car knows which road it is on, and drives on from wherever it was left', () => {
  const south = choices.south[0].way(), p = { ...read(south, 100) };
  assert.equal(roadAt(p.x, p.z, p.c, p.s), 'south');
  assert.equal(roadAt(p.x, p.z, -p.c, -p.s), undefined, 'not against the traffic');
  assert.equal(roadAt(p.x + 60, p.z, p.c, p.s), undefined);
  const d = createDriver('a', chassis(0), choices.east[0].way(), 1, 0);
  assert.ok(settle(d, p.x, p.z, p.c, p.s));
  assert.equal(d.way, south);
  onto(d, south, 100, LANE);
  d.off = LANE;
  const stands = pose(d);
  assert.ok(Math.hypot(stands.x - p.x, stands.z - p.z) < LANE + d.make.rear + 0.1);
});

test('a visitor who cannot take the turn drives on, and does not go through with the errand on the road', () => {
  const { ways } = yardOf('parking', 1), north = choices.north[0].way(), p = { ...read(north, 100) };
  const d = createDriver('parking1', chassis(0), ways[0], 1, 0);
  Object.assign(d, { legs: ways, leg: 0, call: { at: 90, since: Infinity, until: 0, stay: 20 } });
  assert.ok(settle(d, p.x, p.z, p.c, p.s));
  assert.equal(d.way, north);
  assert.ok(!d.legs && !d.call && d.leg === 0);
  // For a bus or an ambulance the road is all that changes.
  const bus = createDriver('bus', chassis(0), ways[0], 1, 0);
  bus.call = { at: 150, since: Infinity, until: 0, stay: 20 };
  assert.ok(settle(bus, p.x, p.z, p.c, p.s) && bus.call);
});

test('a visitor who stands before a driveway that is taken has enough of it in the end, and drives on', () => {
  // Right at the line, or as far from it as a car across the way in keeps them.
  for (const place of ['parking', 'circle', 'shell']) for (const short of [1, 5]) {
    const { ways } = yardOf(place, 1), [way] = ways, d = createDriver(place + 1, chassis(0), way, 1, 0);
    const turn = way.gates.findIndex((g) => g.way === free), at = way.gates[turn].hold - d.nose - short, p = { ...read(way, at) };
    const stand = (stood) => {
      onto(d, way, at, 0);
      const x = p.x + d.make.rear * p.c, z = p.z + d.make.rear * p.s;
      Object.assign(d, { legs: ways, leg: 0, call: { at: at + 20, since: Infinity, until: 0, stay: 20 }, stood, state: { x, z, c: p.c, s: p.s } });
      const visits = new Visits();
      visits.live.push({ driver: d, destination: place, minute: 1, arrives: 0, leaves: 60 });
      // Nobody new comes, because there is no room for them.
      visits.run(70, 1, false, () => 0, [d]);
      assert.equal(visits.live.length, 1, 'and is not forgotten');
    };
    stand(30);
    assert.ok(d.legs && d.call && d.way === way, `${place}: half a minute is nothing`);
    stand(100);
    assert.ok(!d.legs && !d.call && d.way !== way, `${place}: is still there`);
    assert.ok(Math.abs(d.off - d.lane) < 1 && !d.way.gates.some((g) => g.way === free), `${place}: goes straight on`);
  }
});

test('the street is full from the first frame, and nobody stands in anybody', () => {
  for (const seed of [0, 3, 58]) {
    live(seed, 0.2, (fleet, t, street, i) => {
      if (i !== 2) return;
      const cars = fleet.drivers.filter((d) => d.state);
      assert.ok(cars.length >= 14, `${cars.length} drivers`);
      assert.equal(new Set(cars.map((d) => d.key)).size, cars.length);
      for (const a of cars) for (const b of cars) if (a.key < b.key) {
        assert.ok(Math.hypot(a.state.x - b.state.x, a.state.z - b.state.z) > 2, `${a.key} is in ${b.key}`);
      }
    });
  }
});

test('cars come and go, each with its own trip, and nobody appears or vanishes in the picture', () => {
  const seen = new Map(), left = [];
  live(3, 150, (fleet, t, street, i) => {
    if (i % 3) return;
    const here = new Set();
    for (const { key, state, apart } of fleet.drivers) {
      if (!state || apart) continue;
      here.add(key);
      const last = seen.get(key);
      if (!last && t > 1) assert.ok(Math.max(Math.abs(state.x), Math.abs(state.z)) > 170, `${key} appears at ${state.x.toFixed(0)}, ${state.z.toFixed(0)}`);
      if (last) assert.ok(Math.hypot(state.x - last.x, state.z - last.z) < 2.6, `${key} jumps`);
      seen.set(key, { x: state.x, z: state.z });
    }
    for (const [key, at] of seen) if (!here.has(key)) {
      left.push(key);
      assert.ok(Math.max(Math.abs(at.x), Math.abs(at.z)) > 170, `${key} vanishes at ${at.x.toFixed(0)}, ${at.z.toFixed(0)}`);
      seen.delete(key);
    }
  });
  assert.ok(left.length > 20, `${left.length} have driven through`);
});

test('a bus drives to its stop, opens the doors there for a while, and drives on', () => {
  let docked = 0, trip, at;
  live(0, 100, (fleet, t, street) => {
    for (const bus of street.trips) {
      const d = fleet.driverOf(bus);
      if (!d || (trip && trip !== bus)) continue;
      if (bus.docked) {
        trip = bus;
        docked++;
        at ??= { x: bus.x, z: bus.z };
        assert.ok(Math.hypot(bus.x - at.x, bus.z - at.z) < 0.4, 'and stands still for as long');
        assert.ok(Math.abs(d.speed) < 0.1);
      }
    }
  });
  assert.ok(docked > 5 * 30, `the doors were open for ${(docked / 30).toFixed(1)} s`);
  assert.notEqual(nameOf({ line: '4A', direction: 'east', due: 1 }), nameOf({ line: '4A', direction: 'west', due: 1 }));
});

test('whoever is sent for comes in by road, from the side that is right for the place', () => {
  const south = choices.south[0].way(), p = { ...read(south, 260) }, free = () => 90;
  for (const role of Object.keys(garage)) {
    const drivers = [], d = send(role, p.x, p.z, p.c, p.s, 0.4, drivers, free, { count: 0 });
    assert.ok(garage[role].includes(d.paint));
    assert.ok(d.at < 3 && drivers.includes(d) && d.duty.busy);
    const { at } = locate(d.way, p.x, p.z, 260), i = Math.round(at);
    assert.ok(Math.hypot(d.way.x[i] - p.x, d.way.z[i] - p.z) < 6, 'its way leads there');
    assert.ok(d.way.c[i] * p.c + d.way.s[i] * p.s > 0.7, 'in the direction of the traffic');
    // The one that is passing anyway takes the job.
    d.duty.busy = false;
    assert.equal(send(role, p.x, p.z, p.c, p.s, 0.9, drivers, free, { count: 0 }), d);
    assert.equal(send(role, p.x, p.z, p.c, p.s, 0.9, [], () => 5, { count: 0 }), undefined, 'nobody squeezes in');
  }
  const d = createDriver('a', chassis(0), south, 1, 9);
  d.chased = 2;
  d.nerve = 0.2;
  assert.ok(!flees(d));
  d.nerve = 0.95;
  assert.ok(flees(d));
});

test('a car that breaks down stays where it stops, and goes again when it is mended', () => {
  const physics = new StreetPhysics(), { fleet } = physics;
  assert.ok(PATIENCE > 1);
  fleet.begin(0, 1);
  const way = choices.south[0].way(), d = createDriver('car:x', chassis(0), way, 3, 10);
  onto(d, way, 60, 0);
  fleet.drivers.push(d);
  let t = 0;
  const run = (seconds) => {
    for (const end = t + seconds; t < end; t += 1 / 30) {
      const cast = physics.stage();
      fleet.place(cast);
      const bodies = [...cast.close()];
      for (const a of bodies) Object.assign(a, { kind: 'car', length: 4, width: 1.8 });
      physics.step(t, bodies);
    }
  };
  run(2);
  assert.ok(d.speed > 6);
  breakDown(d, false);
  run(12);
  const { x, z } = d.state;
  assert.ok(Math.abs(d.speed) < 0.01 && d.state.body.disabled);
  run(3);
  assert.ok(Math.hypot(d.state.x - x, d.state.z - z) < 0.01);
  assert.ok(comeBack(d));
  run(8);
  assert.ok(d.speed > 3 && Math.hypot(d.state.x - x, d.state.z - z) > 10);
});
