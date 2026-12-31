// People with a car of their own: out of the drive, to the Lidl, home again, and what they do
// about everybody else on the way.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chassis, makes } from '../lib/street/chassis.ts';
import { populationOf } from '../lib/street/model.ts';
import { townBlocks } from '../lib/street/people/town/blocks.ts';
import { lay, longOf } from '../lib/street/physics/cars/arcs.ts';
import { lost, shut } from '../lib/street/physics/cars/chain.ts';
import { crossable } from '../lib/street/physics/cars/ground.ts';
import { courtesies, isFree, upTo, wait } from '../lib/street/physics/cars/manners.ts';
import { bystanders, touch } from '../lib/street/physics/cars/outline.ts';
import { between } from '../lib/street/physics/cars/parking.ts';
import { Trips } from '../lib/street/physics/cars/trips.ts';
import { read } from '../lib/street/physics/cars/ways.ts';
import { homes } from '../lib/street/town/homes.ts';
import { ordinary } from '../lib/street/town/places.ts';
import { abandoned, live, Road, straight } from './helpers/road.mjs';

const owned = homes.filter(crossable), paints = ordinary.filter((paint) => makes[paint].length < 4.75);
// Somebody alone in the town, whose car stands in their drive.
function alone(home, seed, more = {}) {
  const road = Object.assign(new Road(), more), { fleet } = road.physics, trip = fleet.trips.own('own:' + seed, paints[seed % paints.length], seed * 911, home);
  assert.ok(fleet.trips.stand(trip, fleet.drivers, fleet.crowd));
  return { road, fleet, trip, run: (seconds, each) => road.run(seconds, (t) => {
    fleet.trips.update(t, fleet.crowd, fleet.drivers, 1, 28, () => 90);
    return each(t, trip.driver?.state);
  }) };
}
const touching = (o) => townBlocks.find((b) => Math.abs(b.x - o.x) < 4 + b.length / 2 && Math.abs(b.z - o.z) < 4 + b.length / 2 && between(o, b) < 0.03);

const FAR = { x: 300, z: 0, height: 5, c: 1, s: 0, pitch: 0 };
// Whoever is out of the picture has a turn only every few frames, and stands in the same place.
for (const watched of [true, false]) test(`from the drive to the Lidl and home again, and every time they stand where they meant to, ${watched ? 'seen' : 'unseen'}`, () => {
  const spots = [];
  for (const [i, home] of owned.filter((_, i) => i % (watched ? 3 : 5) === 0).entries()) {
    const { road, fleet, trip, run } = alone(home, i + 3);
    let stage = 0, place;
    const done = run(600, (t, o) => {
      if (!watched) road.physics.look(FAR, FAR);
      if (!o) return false;
      place = trip.place ? { ...trip.place } : place;
      if (trip.doing !== 'rides' && trip.doing !== 'stands') assert.ok(!touching(o), `${trip.key} ${trip.doing} against something at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`);
      if (trip.doing !== 'stands' || t < 1) return false;
      if (stage) {
        // Unseen it goes on rails, and those end exactly there.
        assert.ok(Math.hypot(o.x - place.x, o.z - place.z) < (watched ? 0.4 : 0.05) && Math.cos(o.angle - place.angle) > (watched ? 0.98 : 0.9995), `${trip.key} beside its place`);
        spots.push([place.x - o.x, trip.at, o.x, o.z, o.angle]);
      }
      if (stage === 2) return true;
      fleet.trips.go(trip, stage++ ? 'home' : 'lidl', t);
      return false;
    });
    assert.ok(done, `${trip.key} ${trip.doing}`);
  }
  assert.deepEqual([...new Set(spots.map(([, at]) => at))], ['lidl', 'home']);
  assert.ok(new Set(spots.filter(([, at]) => at === 'lidl').map(([, , x, z]) => Math.round(x) + ' ' + Math.round(z))).size > (watched ? 2 : 1));
});

test('nobody backs over somebody on the pavement', () => {
  const home = owned[2], { x, z, angle } = home.drive, back = 1.5;
  const walker = { key: 'person:1', kind: 'walker', length: 0.5, width: 0.5, vx: 0, vz: 0, angle: 0 };
  // Right behind the car for half a minute, and then away.
  const at = (t) => (t < 30 ? 0.3 * Math.sin(t) : (t - 30) * 1.4);
  const { fleet, trip, run } = alone(home, 4, { others: (t) => [Object.assign(walker, { x: x - back * Math.cos(angle) - at(t) * Math.sin(angle), z: z - back * Math.sin(angle) + at(t) * Math.cos(angle) })] });
  let went = 0;
  run(60, (t, o) => {
    if (t > 1 && trip.doing === 'stands') fleet.trips.go(trip, 'lidl', t);
    assert.ok(between(o, { ...walker, angle: 0 }) > 0.1, `at ${t.toFixed(1)}`);
    if (!went && trip.doing === 'rides') went = t;
    return went;
  });
  assert.ok(went > 30, `gone at ${went}`);
});

test('a driver sees who stands beside the car where its corner swings round', () => {
  const make = chassis(paints[0]), way = lay('out', [[{ x: 0, z: 0, a: 0, gear: 1, bend: 1 / 5.5, length: 6 }]], 3);
  const d = { way, make, at: 0, off: 0, speed: 0, stood: 0, key: 'own:1' }, o = { x: make.rear, z: 0, radius: Math.hypot(make.length, make.width) / 2 };
  const standing = (x, z, more) => ({ kind: 'walker', x, z, c: 1, s: 0, vx: 0, vz: 0, length: 0.4, width: 0.5, radius: 0.32, ...more });
  const nose = make.rear + make.length / 2, sees = (one) => bystanders(d, o, { count: 1, who: [one] });
  // It goes to the right, and the front corner on the left goes round on a circle of its own, wider
  // than the lane. Somebody `beyond` that is a good step from where the car seems to be going.
  const round = Math.hypot(5.5 + make.width / 2, nose), from = Math.atan2(nose, 5.5 + make.width / 2) + 0.25;
  const by = (beyond, more) => standing((round + beyond) * Math.sin(from), 5.5 - (round + beyond) * Math.cos(from), more);
  assert.ok(sees(by(0.35)) && touch.gap > 0.3 && touch.gap < 2);
  assert.ok(!sees(by(1.2)) && !sees(standing(-3, 0)));
  // Not whoever walks on, nor whose car it is. And after a while they go by with less room.
  assert.ok(!sees(by(0.35, { vx: 1.3 })) && !sees(by(0.35, { ownerOf: 'own:1' })));
  assert.ok(sees(by(0.45)));
  d.stood = 10;
  assert.ok(!sees(by(0.45)));
});

test('whoever waits goes when nobody comes, and not before', () => {
  const road = new Road(), way = straight({ length: 60, lanes: 1 }), other = straight({ length: 200, lanes: 1, z: 2020 });
  // Round across the way of the first one, by hand: the second road crosses it at x = 30.
  other.x.forEach((_, i) => {
    other.x[i] = 30;
    other.z[i] = 1920 + i * other.step;
    other.c[i] = 0;
    other.s[i] = 1;
  });
  const d = road.add(way, { at: 20 }), him = road.add(other, { at: 40, speed: 10 });
  road.run(0.1);
  const { crowd } = road.physics.fleet;
  him.state.driver = him;
  assert.equal(isFree(d, 40, crowd), false);
  him.at = 150;
  him.state.x = 30;
  him.state.z = 2070;
  assert.equal(isFree(d, 40, { ...crowd, who: crowd.who, x: Float64Array.from([crowd.x[0], 30]), z: Float64Array.from([crowd.z[0], 2070]) }), true);
});

test('before a pavement and before a road there is a place to wait', () => {
  const home = owned[0], { x, z, angle } = home.drive, way = straight({ length: 30, lanes: 1 }), d = { nose: 3, tail: 1 };
  // Straight out of the drive and across.
  way.x.forEach((_, i) => {
    const far = 8 - i * way.step;
    way.x[i] = x + far * Math.cos(angle);
    way.z[i] = z + far * Math.sin(angle);
    way.c[i] = -Math.cos(angle);
    way.s[i] = -Math.sin(angle);
  });
  courtesies(way, home, 0, 20, 1, d);
  assert.ok(way.gates.length >= 2 && way.gates.length <= 3);
  assert.ok(way.gates.every((gate) => gate.way.mouth && !gate.way.open && upTo(gate) > gate.line - d.nose));
  assert.ok(way.gates[0].line < 8.1 && way.gates[0].line > 7);
  const { length } = way.gates;
  wait(way, 25, 28, 0, d);
  assert.equal(way.gates.length, length + 1);
  assert.equal(upTo(way.gates.at(-1)), 28);
});

test('in the whole street they get there and back as well, with everybody in it', () => {
  let trips;
  const count = { lidl: 0, home: 0, away: 0 };
  live(3, 900, (fleet, t, street) => {
    if (!trips) {
      // Of the houses whose drive is empty: somebody else lives in the others.
      const taken = populationOf(street.physics)?.neighbours.list.map((n) => n.home);
      if (!taken) return false;
      trips = owned.filter((home) => !taken.includes(home)).slice(0, 6).map((home, i) => fleet.trips.own('own:' + home.index, paints[(i * 5) % paints.length], home.index * 31, home));
      for (const trip of trips) assert.ok(fleet.trips.stand(trip, fleet.drivers, fleet.crowd));
      return false;
    }
    for (const trip of trips) {
      const { doing, driver } = trip;
      if (doing === 'stands' && trip.was !== 'stands') {
        if (trip.was) count[trip.at]++;
        // One of them goes to work first.
        fleet.trips.go(trip, trip.at === 'lidl' ? 'home' : trip === trips[1] && !trip.was ? 'away' : 'lidl', t);
      }
      if (doing === 'away' && trip.was !== 'away') {
        count.away++;
        fleet.trips.go(trip, 'home', t + 20);
      }
      trip.was = doing;
      if (driver?.state && Trips.moves(trip)) assert.ok(driver.at <= longOf(driver.way) + 1);
    }
    return count.lidl > 3 && count.home > 2 && count.away;
  });
  assert.ok(count.lidl > 3 && count.home > 2 && count.away, JSON.stringify(count));
});

test('they notice when somebody has left a car in their way, and not before', () => {
  const home = owned[2], { fleet, trip, run } = alone(home, 6);
  fleet.trips.go(trip, 'lidl', 0);
  assert.ok(run(30, () => trip.doing === 'leaves' && trip.driver.at > 0.3));
  const { driver } = trip, first = driver.legs[0], { x, z, c, s } = read(first, driver.legs.length > 1 ? longOf(first) : trip.joint);
  const crowd = { count: 1, who: [{ ...abandoned(x + 2.6 * c, z + 2.6 * s), vx: 0, vz: 0, c, s }] };
  assert.ok(!shut(driver, { count: 0, who: [] }));
  assert.ok(shut(driver, crowd));
  assert.ok(!lost(driver));
});

test('somebody who finds a car in their drive leaves theirs somewhere else, or behind it', () => {
  const home = owned.find(({ drive }) => drive.length > 11), { x, z, angle } = home.drive, { road, fleet, trip, run } = alone(home, 7);
  const far = home.drive.length - 2.6, stranger = abandoned(x + far * Math.cos(angle), z + far * Math.sin(angle), 0, angle);
  let out = false;
  assert.ok(run(500, (t) => {
    if (trip.doing !== 'stands' || t < 1) return false;
    if (out && trip.at === 'home') return true;
    // While they are at the Lidl somebody leaves another car there.
    if (out) road.things.push(stranger);
    fleet.trips.go(trip, out ? 'home' : 'lidl', t);
    out = true;
    return false;
  }));
  assert.ok(between(trip.driver.state, { ...stranger, ...stranger.home }) > 0.15);
  assert.ok(read(trip.driver.way, 0));
});
