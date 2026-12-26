// To the Lidl and home again, in the traffic of the whole street, and nobody told to. A 164 is
// due: somebody on the square sees that, and goes for it. One long run, looked at once a frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { populationOf } from '../lib/street/model.ts';
import { SIGNAL_OFFSET } from '../lib/street/traffic.ts';
import { townSignal } from '../lib/street/traffic/lights.ts';
import { outdoors } from '../lib/street/people/person.ts';
import { places } from '../lib/street/people/places.ts';
import { armHalf, arms, nearest, ZEBRA } from '../lib/street/town.ts';
import { POSE } from '../lib/street/who.ts';
import { live } from './helpers/road.mjs';

// The bus may stand there already when they come to the stop, and then nobody waits.
const LEGS = ['to the stop', 'riding', 'walking there', 'inside', 'walking back', 'riding home', 'walking home'], waits = new Set(['waiting', 'waiting there']);
const lit = Object.entries(arms).flatMap(([crossing, list]) => list.map((arm) => ({ crossing, arm, half: armHalf(arm, ZEBRA) })));
const FROM = 60, LONGEST = 1500;

test('somebody goes to the Lidl with the 164 and comes home with a bag, a step at a time', () => {
  const trips = new Map(), last = new Map();
  let done, frames = 0, crossed = 0;
  const say = (p, what, t) => assert.fail(`person ${p.index} ${what} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} after ${t.toFixed(1)} s`);
  live(2, LONGEST, (fleet, t, street) => {
    const people = populationOf(street.physics);
    if (!people) return;
    // One has gone out already, so that one comes back when they have done their shopping.
    if (!frames++) fleet.buses.resting.push(FROM + 640);
    const buses = fleet.buses.running.map(({ trip }) => trip);
    for (const o of people.outings) {
      let seen = trips.get(o);
      // Those with a car or a bicycle of their own are in tests/street-people-neighbours.test.mjs and -guests.
      if (!seen) trips.set(o, (seen = { legs: [], buses: [], bag: false }));
      if (seen.legs.at(-1) !== o.leg) seen.legs.push(o.leg);
      const p = people.list.find((q) => q.outing === o), body = street.physics.road.find((a) => a.key === o.key);
      if ((o.by === 'car' || o.by === 'bike') && o.ride) {
        const car = street.physics.road.find((a) => a.key === o.ride);
        // It may have left the map in this very frame, and they learn of that in the next one.
        seen.lost = car && car.key === o.own && Math.hypot(car.x - o.x, car.z - o.z) < 2 ? 0 : (seen.lost ?? 0) + 1;
        if (seen.lost > 1) say(p, 'is not in their car, or on their bicycle', t);
      } else if (o.by === 'bus' && (o.leg === 'riding' || o.leg === 'riding home')) {
        const bus = buses.find((b) => b.town && b.town.key === o.ride);
        if (!bus) say(p, 'rides on no bus', t);
        if (Math.hypot(bus.x - o.x, bus.z - o.z) > 7) say(p, 'is not where the bus is', t);
        if (seen.buses.at(-1) !== o.ride) seen.buses.push(o.ride);
      } else if (outdoors(p) && last.has(p) && !(body && Math.hypot(body.x - o.x, body.z - o.z) < 0.7)) say(p, 'has no actor of that name', t);
      if (o.leg === 'walking back' && outdoors(p)) seen.bag ||= p.body.step === POSE.bag;
    }
    for (const p of people.list) {
      // Where their body is: they only know of it themselves when it is their turn to move.
      const here = outdoors(p), { x, z } = (here && street.physics.road.find((a) => a.key === p.body.key)) || p, was = last.get(p);
      if (!p.town && !p.outing) {
        // One of those on the square, and no affair of this.
      } else if (here && was) {
        // Not further than a stride from one frame to the next. Out of the picture they only have
        // a turn now and then, and whatever is in their way moves them aside all at once.
        const seen = street.physics.road.find((a) => a.key === p.body.key)?.watched !== false;
        if (Math.hypot(x - was.x, z - was.z) > (seen ? 0.2 : 0.6)) say(p, 'jumps', t);
        // Over a road with lights nobody sets foot while its cars have green.
        for (const { crossing, arm, half } of lit) {
          if (Math.abs(x - was.x) + Math.abs(z - was.z) < 1e-6) break;
          const a = nearest(arm.road, x, z), b = nearest(arm.road, was.x, was.z), d = arm.end ? arm.road.length - a.d - arm.road.trim[1] : a.d - arm.road.trim[0];
          if (Math.abs(d - ZEBRA) > 3 || Math.abs(a.off) >= half || Math.abs(b.off) < half) continue;
          crossed++;
          if (townSignal(crossing, arm.road.name, t + SIGNAL_OFFSET) === 'green') say(p, 'walks at red', t);
        }
      } else if (here !== !!was && last.size) {
        // Into the picture and out of it by a door, by a bus or at the end of a road.
        const at = here ? { x, z } : was;
        const by = places.some((o) => (o.kind === 'door' && Math.hypot(o.inX - at.x, o.inZ - at.z) < 0.8) || (o.kind === 'edge' && Math.hypot(o.x - at.x, o.z - at.z) < 2.5)) || buses.some((o) => Math.hypot(o.x - at.x, o.z - at.z) < 7) || ((p.host || p.car || p.bike) && ([...fleet.trips.list, ...fleet.visits.live].some(({ driver }) => driver?.state && Math.hypot(driver.state.x - at.x, driver.state.z - at.z) < 1) || street.physics.riders.list.some(({ state }) => state && Math.hypot(state.x - at.x, state.z - at.z) < 1.4)));
        if (!by && frames > 3) say(p, here ? 'comes from nowhere' : 'is gone', t);
      }
      if (here) last.set(p, { x, z });
      else last.delete(p);
    }
    for (const [o, seen] of trips) if (!people.outings.includes(o) && o.from === 'square' && seen.legs.filter((leg) => !waits.has(leg)).join() === LEGS.join()) done ??= seen;
    return !!done;
  }, FROM);
  assert.ok(done, 'nobody has got home: ' + [...trips.values()].map((s) => s.legs.at(-1)));
  assert.deepEqual(done.buses.map((key) => key.split(':').slice(0, 3).join(':')), ['bus:164:west', 'bus:164:east']);
  assert.ok(done.bag, 'they carry a bag');
  assert.ok(crossed > 2, 'they walk over the zebras with lights');
});
