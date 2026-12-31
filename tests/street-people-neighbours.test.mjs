// Those who live in the houses out in the town: how they choose what to go by, and whole trips
// of theirs in the traffic of the whole street, from their own front door and back to it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { populationOf } from '../lib/street/model.ts';
import { ON } from '../lib/street/physics.ts';
import { DO, outdoors } from '../lib/street/people/person.ts';
import { places, wants } from '../lib/street/people/places.ts';
import { bother, choose } from '../lib/street/people/town/means.ts';
import { NEIGHBOURS } from '../lib/street/people/town/neighbours.ts';
import { legs } from '../lib/street/people/town/outing.ts';
import { goOver, waits } from '../lib/street/people/town/ownbike.ts';
import { byKerb, cross, endOf, getOut, stroll } from '../lib/street/people/town/owncar.ts';
import { between } from '../lib/street/physics/cars/parking.ts';
import { crossable } from '../lib/street/physics/cars/ground.ts';
import { along, halfAt, nearest, TRACK } from '../lib/street/town.ts';
import { homes, riseAt } from '../lib/street/town/homes.ts';
import { stand } from '../lib/street/town/carpark.ts';
import { live } from './helpers/road.mjs';

const lots = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const like = { foot: 1, bike: 1, bus: 1, car: 1 };

test('somebody goes by what suits them there and then, and not always by the same', () => {
  const all = { far: 520, load: true, wet: false, night: false, car: true, bike: true, bus: 90, walk: 60, ride: 400 }, random = lots(3);
  const count = (choice, liking = like) => {
    const seen = {};
    for (let i = 0; i < 300; i++) {
      const by = choose(choice, liking, random);
      seen[by] = (seen[by] ?? 0) + 1;
    }
    return seen;
  };
  // Round the corner one walks, and a long way one does not if there is anything else.
  assert.ok(count({ ...all, far: 60, bus: Infinity }).foot > 200);
  assert.ok(!count({ ...all, far: 900 }).foot);
  assert.ok(Object.keys(count({ ...all, bike: false })).length > 1, JSON.stringify(count({ ...all, bike: false })));
  assert.ok(bother('bike', all) < bother('car', all) && bother('bike', { ...all, wet: true }) > bother('car', { ...all, wet: true }));
  // What is not there cannot be taken, and nobody runs for a bus that they do not get.
  assert.equal(bother('car', { ...all, car: false }), Infinity);
  assert.equal(bother('bus', { ...all, bus: 20 }), Infinity);
  assert.deepEqual(Object.keys(count({ ...all, car: false, bike: false, bus: Infinity })), ['foot']);
  // Whoever cannot stand the car goes by something else.
  assert.ok(!count({ ...all, bike: false }, { ...like, car: 4 }).car);
});

test('one gets to a car by the end of it that is nearer, and over the pavement if it is at the kerb', () => {
  const home = homes.find((one) => one.road.name === 'avenue' && one.side > 0 && crossable(one)), { drive, road, at, side } = home;
  const car = (x, z, angle, where) => ({ at: where, driver: { make: { length: 4.4, width: 1.8 }, state: { x, z, angle, c: Math.cos(angle), s: Math.sin(angle), length: 4.4, width: 1.8 } } });
  const c = Math.cos(drive.angle), s = Math.sin(drive.angle), deep = car(drive.x + (drive.length - 2.3) * c, drive.z + (drive.length - 2.3) * s, drive.angle, 'home');
  // At the back of the drive there is a wall, however near one is to that end.
  assert.equal(endOf(deep, home, drive.x + 20 * c, drive.z + 20 * s), -1);
  assert.ok(!byKerb(deep, home));
  const p = along(road, at + 14, side * (halfAt(road, at) - 1)), kerb = car(p.x, p.z, p.angle, 'home');
  assert.ok(byKerb(kerb, home));
  const way = stroll(), me = { x: home.walk[0].x, z: home.walk[0].z, state: DO.walk };
  assert.ok(cross(me, kerb, home, way, true, 0));
  assert.equal(me.state, DO.roam);
  assert.equal(way.count, 3);
  // Along the pavement first, behind the track, and round it to the side of the wheel.
  for (const { x, z } of way.by.slice(0, 2)) assert.ok(Math.abs(nearest(road, x, z).off) > halfAt(road, at) + TRACK);
  assert.ok(Math.abs(nearest(road, way.by[2].x, way.by[2].z).off) < halfAt(road, at) - 1);
  assert.ok(cross(me, kerb, home, way, false, 0) && way.count === 1);
  assert.ok(!cross(me, deep, home, way, false, 0), 'from a drive one walks straight on');
});

test('nobody opens their door before somebody who comes past, nor walks into one who has stopped behind', () => {
  const home = homes.find((one) => one.road.name === 'avenue' && one.side > 0 && crossable(one)), { road, at, side } = home, p = along(road, at + 14, side * (halfAt(road, at) - 1));
  const box = (u, v, speed, kind = 'car') => {
    const c = Math.cos(p.angle), s = Math.sin(p.angle);
    return { kind, x: p.x + u * c - v * s, z: p.z + u * s + v * c, angle: p.angle, c, s, length: 4.4, width: 1.8, vx: speed * c, vz: speed * s };
  };
  const out = (others) => {
    const mine = box(0, 0, 0), trip = { at: 'home', driver: { make: { length: 4.4, width: 1.8 }, state: mine, visit: { door: 0 } } }, me = { x: p.x, z: p.z, facing: p.angle, phase: 0, since: 0, speed: 0 }, to = { end: -1, home };
    let time = 0, waited = 0;
    for (; time < 60 && !getOut(me, trip, to, { time, dt: 1 / 30 }, [mine, ...others]); time += 1 / 30) {
      if (!trip.driver.visit.door) waited = time;
      for (const o of others) {
        o.x += o.vx / 30;
        o.z += o.vz / 30;
      }
    }
    return { end: to.end, waited, time };
  };
  const alone = out([]);
  assert.ok(alone.end === -1 && alone.waited < 0.1 && alone.time < 12, JSON.stringify(alone));
  // Somebody fast on the side of the wheel first, and somebody slow for as long as that takes.
  assert.ok(out([box(-14, -2.4, 9)]).waited > 1);
  assert.ok(out([box(-14, 6, 9)]).waited < 0.1);
  // One who stands beside it for good does not keep anybody in.
  assert.ok(out([box(0, -3, 0)]).time < 12);
  assert.equal(out([box(-4.8, -0.9, 0)]).end, 1);
});

test('they drive to the Lidl and home again, get out there, walk, shop, and nobody is moved by anybody else', () => {
  const trips = new Map(), last = new Map(), cars = new Set();
  let shopped, returned, swung = 0, climbed = 0;
  live(1, 1200, (fleet, t, street) => {
    const people = populationOf(street.physics);
    if (!people) return false;
    const { road } = street.physics, say = (p, what) => assert.fail(`person ${p.index} ${what} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} after ${t.toFixed(1)} s`);
    const those = people.list.filter((p) => p.house);
    assert.equal(those.length, NEIGHBOURS);
    for (const p of those) {
      const here = outdoors(p), was = last.get(p), o = p.outing, body = here && road.find((a) => a.key === p.body.key), own = fleet.trips.list.find((trip) => trip.key === 'own:' + p.house.index)?.driver?.state;
      if (own) cars.add(own.key);
      const { x, z } = body || p;
      if (here && was && Math.hypot(x - was.x, z - was.z) > 0.25) say(p, 'jumps');
      if (last.size && here !== !!was && t > 0.1) {
        // By a door that opens for them, or in and out of their own car.
        const at = here ? p : was, near = (q, far) => q && Math.hypot(q.x - at.x, q.z - at.z) < far;
        if (!places.some((q) => q.kind === 'door' && near({ x: q.inX, z: q.inZ }, 0.4)) && !near(own, 0.9) && !near(road.find((a) => a.key === 'cycle:' + p.house.index), 1.3) && !(o?.by === 'bus')) say(p, here ? 'comes from nowhere' : 'is gone');
      }
      if (here) last.set(p, { x, z });
      else last.delete(p);
      if (body && p.state !== DO.mount && p.state !== DO.dismount) for (const car of road) {
        if ((car.kind === 'car' || car.kind === 'parked') && Math.abs(car.x - x) < 6 && Math.abs(car.z - z) < 6 && between({ x, z, angle: 0, length: 0.3, width: 0.3 }, car) < 0) say(p, 'walks through ' + car.key);
      }
      if ((p.state === DO.leave || p.state === DO.enter) && places[p.goal].house === p.house.index) {
        // The door is open for them, and they stand as high as the step under their feet.
        swung = Math.max(swung, people.ajar(p.house.index));
        const { door } = p.house, out = (p.x - door.x) * Math.cos(door.angle) + (p.z - door.z) * Math.sin(door.angle);
        if (body.watched && p.speed < 0.1 && out < 1) assert.ok(Math.abs(p.body.y - riseAt(p.house, out)) < 0.05, `${p.body.y} at ${out}`);
        climbed++;
      }
      if (!o) continue;
      let trip = trips.get(o);
      if (!trip) trips.set(o, (trip = { p, by: o.by, to: o.to, legs: [] }));
      if (trip.legs.at(-1) !== o.leg) trip.legs.push(o.leg);
      if (o.by !== 'car') continue;
      assert.equal(o.own, 'own:' + p.house.index);
      // It may have left the map in this very frame, and they learn of that in the next one.
      trip.lost = o.ride && !own ? (trip.lost ?? 0) + 1 : 0;
      if (o.ride && (o.ride !== o.own || trip.lost > 1 || (own && Math.hypot(own.x - o.x, own.z - o.z) > 1))) say(p, 'is not in the car they are said to be in');
      if (['riding', 'riding home'].includes(o.leg) && !o.ride && own) say(p, 'drives in nothing');
    }
    for (const [o, { p, to, by, legs: seen }] of trips) {
      if (people.outings.includes(o) || by !== 'car') continue;
      if (to === 'lidl' && seen.length === 9) shopped ??= seen;
      if (to === 'home' && p.state === DO.inside) returned ??= seen;
    }
    return shopped && returned;
  });
  const order = (list) => list.map((leg) => legs.indexOf(leg));
  assert.ok(shopped && returned, JSON.stringify([...trips.values()].map((trip) => trip.legs)));
  assert.deepEqual(order(shopped), order(shopped).toSorted((a, b) => a - b));
  assert.deepEqual(shopped.filter((leg) => leg.includes('parking')), ['parking', 'parking at home']);
  assert.deepEqual(returned, ['riding home', 'parking at home', 'walking home']);
  assert.ok(swung > 0.9 && climbed > 10 && cars.size > 3);
});

test('whoever has a bicycle rides it to the stand by the shop, walks from there, and rides home', () => {
  const trips = new Map(), last = new Map(), stood = [];
  let whole;
  live(2, 900, (fleet, t, street) => {
    const people = populationOf(street.physics);
    if (!people) return false;
    const those = people.neighbours.list.filter((n) => n.cycle);
    if (!last.size) {
      assert.ok(those.length > 1 && those.every((n) => !n.trip));
      // They like it, and the fridge is empty.
      for (const n of those) {
        n.liking.bike = 0.1;
        n.p.need[wants.indexOf('goods')] = 2;
      }
    }
    for (const { p, cycle, on } of those) {
      const o = p.outing, { rider: d, key } = cycle, body = street.physics.road.find((a) => a.key === p.body.key), was = last.get(p), say = (what) => assert.fail(`person ${p.index} ${what} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} after ${t.toFixed(1)} s`);
      const at = { x: (body ?? p).x, z: (body ?? p).z, body: !!body, on };
      if (was && Math.hypot(at.x - was.x, at.z - was.z) > (body && was.body ? 0.3 : 0.9) && (body || was.body)) say('jumps');
      last.set(p, at);
      // One sits on it or stands beside it, and never both.
      if (on && body && was.on) say('is there twice');
      if (on && d.afoot) say('sits on it and pushes it');
      if (!o) continue;
      let trip = trips.get(o);
      if (!trip) trips.set(o, (trip = { by: o.by, legs: [] }));
      if (trip.legs.at(-1) !== o.leg) trip.legs.push(o.leg);
      if (o.by !== 'bike') continue;
      assert.equal(o.own, key);
      assert.equal(o.ride, on && d.state ? key : undefined);
      if (d.doing === ON.away && d.afoot && o.leg === 'inside' && !stood.some((s) => s.o === o)) stood.push({ o, x: d.state.x, z: d.state.z });
    }
    whole ??= [...trips].find(([o, trip]) => trip.by === 'bike' && !people.outings.includes(o) && trip.legs.length > 8)?.[1];
    return whole && stood.length > 1;
  });
  assert.deepEqual(whole?.legs, ['getting in', 'riding', 'parking', 'walking there', 'inside', 'walking back', 'riding home', 'parking at home', 'walking home'], JSON.stringify([...trips.values()]));
  assert.ok(Math.hypot(stood[0].x - stood[1].x, stood[0].z - stood[1].z) > 0.5);
});

test('one goes round the end of the row to a bicycle that stands in it', () => {
  const way = stroll(), p = { x: 0, z: 0 };
  assert.ok(goOver(p, { at: 'lidl', rider: { spot: { kind: 'rack', footX: 3, footZ: 4 } } }, way, true, 0, 5));
  assert.equal(way.count, 2);
  assert.deepEqual([way.by[1].x, way.by[1].z, p.state, p.since], [3, 4, DO.roam, 5]);
  // From the ground beyond it back round the other end, and from a drive one walks straight on.
  assert.ok(goOver(p, { at: 'lidl', rider: { spot: { kind: 'wall', footX: 3, footZ: 4 } } }, way, false, 0, 5));
  assert.ok(way.count === 2 && way.by[0].z < way.by[1].z);
  // Somebody else is there already: they wait, though not for ever.
  const other = { x: stand.x + 2, z: stand.z - 1, state: DO.roam, goal: -1 };
  assert.ok(waits(p, { at: 'lidl' }, [p, other], 20) && !waits(p, { at: 'home' }, [p, other], 20) && !waits(p, { at: 'lidl' }, [p, other], 90));
  assert.ok(!waits(p, { at: 'lidl' }, [p, { ...other, state: DO.walk }], 20));
});
