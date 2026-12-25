// The 164 between the square and the Lidl, out and home: on its way, at its stops, at the
// lights, and past everything that stands or comes there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bus, makes } from '../lib/street/chassis.ts';
import { calls, haltsOf, townRun } from '../lib/street/physics/cars/coaches.ts';
import { JOIN, STOPS } from '../lib/street/traffic.ts';
import { gapAt, haltOf, nearest, parked, parkedPose, roads, stops } from '../lib/street/town.ts';
import { Road } from './helpers/road.mjs';

// The four corners of a body that stands there.
const corners = ({ x, z, angle, length, width }) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([u, v]) => {
  const c = Math.cos(angle), s = Math.sin(angle), a = (u * length) / 2, b = (v * width) / 2;
  return [x + a * c - b * s, z + a * s + b * c];
});
// How far two bodies are apart, or less than 0 if one stands in the other.
function between(a, b) {
  let most = -Infinity;
  for (const angle of [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]) {
    const c = Math.cos(angle), s = Math.sin(angle), [p, q] = [a, b].map((o) => corners(o).map(([x, z]) => x * c + z * s));
    most = Math.max(most, Math.min(...p) - Math.max(...q), Math.min(...q) - Math.max(...p));
  }
  return most;
}
const cars = parked.map((p) => ({ ...parkedPose(p), length: makes[p.make].length, width: makes[p.make].width }));
const inIsland = (x, z) => Object.values(roads).some((road) => {
  const { d, off } = nearest(road, x, z);
  return d > road.trim[0] && d < road.length - road.trim[1] && gapAt(road, d) >= 0.4 && Math.abs(off) < gapAt(road, d);
});

// A street with nothing on it but the 164s. `each` sees every frame of theirs. With `out`
// one stands at its stop on the square, and with `home` one comes in from Ballerup. With
// `asks` somebody wants to get on or off at every stop.
function alone({ out, home, asks = true, seconds, each }) {
  const road = new Road(), { fleet } = road.physics, start = 1e9, bodies = new Map();
  let trips = [];
  fleet.schedule([], 0, start);
  if (home) fleet.buses.resting.push(0);
  road.others = (t) => {
    // Whoever is at the end of the map is gone.
    for (const d of [...fleet.drivers]) if (d.at > (d.way.count - 4) * d.way.step) fleet.drivers.splice(fleet.drivers.indexOf(d), 1);
    trips = out && t < 1 ? [{ ...STOPS.west, line: '164', direction: 'west', due: start + 20000, realtime: true }] : [];
    fleet.schedule(trips, t, start + t * 1000);
    return trips.map((trip) => {
      const { key } = trip.town;
      if (asks && !trip.town.at) trip.town.asked = trip.town.next;
      if (!bodies.has(key)) bodies.set(key, { key, kind: 'bus', length: bus.length, width: bus.width, driver: fleet.driverOf(trip), ride: { speed: 0, distance: 0, curvature: 0, pitch: 0, roll: 0 } });
      return Object.assign(bodies.get(key), { x: trip.x, z: trip.z, angle: trip.angle });
    });
  };
  road.run(seconds, (t) => each(trips.filter((trip) => fleet.driverOf(trip).state), t, fleet));
}

test('its stops lie on its way, in the order in which it comes to them', () => {
  for (const [home, names] of [[false, ['kærvangen', 'stationWest', 'lidl']], [true, ['stationEast', 'ellemosevej']]]) {
    const halts = haltsOf(home);
    assert.deepEqual(halts.map((h) => h.stop), names);
    for (let i = 1; i < halts.length; i++) assert.ok(halts[i].at > halts[i - 1].at + 50);
    const run = townRun('bus:164', home);
    assert.deepEqual([run.key, run.home, run.next, run.at], ['bus:164', home, names[0], undefined]);
  }
  // Where nobody wants to get on or off it does not stop.
  const [halt] = haltsOf(false), d = { at: halt.at - 10, nose: 9, speed: 9, bias: 0, call: undefined }, trip = { town: townRun('bus:164', false) };
  assert.ok(calls(d, trip, 0, 0));
  assert.ok(!d.call && trip.town.next === halt.stop);
  d.at = halt.at + 5;
  assert.ok(calls(d, trip, 0, 0));
  assert.equal(trip.town.next, 'stationWest');
});

test('out and home it keeps to its lane, halts where it should, waits at red and touches nothing', () => {
  const seen = { home: [], out: [] }, waits = [];
  let met = Infinity, gone = 0;
  alone({ out: true, home: true, seconds: 420, each(trips, t, fleet) {
    for (const trip of trips) {
      const d = fleet.driverOf(trip), { town } = trip, body = { x: trip.x, z: trip.z, angle: trip.angle, length: bus.length, width: bus.width };
      if (trip.x < -176) {
        // Up to the kerb at a stop, and in the middle of its lane everywhere else.
        const near = haltsOf(town.home).some((halt) => Math.abs(d.at + d.nose - halt.at) < 45);
        assert.ok(Math.abs(d.off) < (near ? 1.95 : 0.3), `${town.key} is ${d.off.toFixed(2)} m out of its lane`);
        assert.ok(!town.at || Math.abs(d.speed) < 0.4);
        for (const [x, z] of corners(body)) assert.ok(!inIsland(x, z), `on the island at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        for (const car of cars) if (Math.hypot(car.x - trip.x, car.z - trip.z) < 10) assert.ok(between(body, car) > 0.02, `touches a car at ${car.x.toFixed(0)}, ${car.z.toFixed(0)}`);
      }
      const gate = d.way.gates[d.gate], list = town.home ? seen.home : seen.out;
      if (gate && !gate.way.open && gate.way.crossing && !d.going) {
        assert.ok(d.at + d.nose < gate.line + 0.3, 'over the line at red');
        if (d.stood > 1) waits.push(town.key);
      }
      if (town.at && town.at !== list.at(-1)?.at) {
        const halt = haltOf(stops[town.at]), c = Math.cos(trip.angle), s = Math.sin(trip.angle), front = bus.length / 2;
        const away = Math.hypot(trip.x + front * c - halt.x, trip.z + front * s - halt.z);
        assert.ok(away < 1, `${away.toFixed(2)} m from where it halts at ${town.at}`);
        assert.ok(town.opens <= 1e9 + t * 1000 + 40 && town.closes >= town.opens + 8000);
        list.push({ at: town.at });
      }
    }
    if (trips.length === 2) {
      const [a, b] = trips.map((o) => ({ x: o.x, z: o.z, angle: o.angle, length: bus.length, width: bus.width }));
      if (Math.hypot(a.x - b.x, a.z - b.z) < 14) met = Math.min(met, between(a, b));
    } else if (seen.out.length === 3 && !trips.some((o) => o.direction === 'west')) gone ||= t;
    return gone && !trips.length;
  } });
  assert.deepEqual(seen.out.map((o) => o.at), ['kærvangen', 'stationWest', 'lidl']);
  assert.deepEqual(seen.home.map((o) => o.at), ['stationEast', 'ellemosevej']);
  assert.ok(gone, 'and leaves the map at the end of the allé');
  assert.ok(met > 0.1 && met < 5, `they meet ${met.toFixed(2)} m apart`);
  assert.ok(waits.length, 'one of them had to wait at a red light');
});

test('for each that has gone out one comes back some minutes later, and through the square', () => {
  let left, back, docked = false, joins = false;
  alone({ out: true, asks: false, seconds: 900, each(trips, t) {
    const west = trips.find((o) => o.direction === 'west'), east = trips.find((o) => o.direction === 'east');
    assert.ok(trips.length < 2 || !east, 'one bus, one way back');
    if (!west && !east && !left && t > 60) left = t;
    if (!east) return !!back;
    back ||= t;
    joins ||= east.x > JOIN && !!east.town;
    if (east.docked) docked = true;
    return false;
  } });
  assert.ok(left && back - left > 200 && back - left < 480, `${back - left} s later`);
  assert.ok(joins && docked, 'it calls at the stop across the road, and drives on to the east');
});
