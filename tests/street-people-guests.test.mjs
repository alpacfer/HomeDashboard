// Those who come to the Lidl on wheels from anywhere else: by the road out there, or from the
// square with the car or the bicycle that they have left there, and home to it again. Whole trips
// in the traffic of the whole street. The way there has to be thought of by themselves; here they
// are only made to be short of something.
import assert from 'node:assert/strict';
import test from 'node:test';
import { populationOf } from '../lib/street/model.ts';
import { DO, outdoors } from '../lib/street/people/person.ts';
import { homes, places, wants } from '../lib/street/people/places.ts';
import { GUESTS, roadTo } from '../lib/street/people/town/guests.ts';
import { legs } from '../lib/street/people/town/outing.ts';
import { bays } from '../lib/street/physics.ts';
import { live } from './helpers/road.mjs';

const GOODS = wants.indexOf('goods'), REST = wants.indexOf('rest');
// Nobody is in two places, jumps, or comes from nowhere, whichever of the two they are just now.
function watcher(kind) {
  const last = new Map();
  return (people, street, t) => {
    const { road } = street.physics;
    for (const p of people.list) {
      if (!p.host && !p.outing) {
        last.delete(p);
        continue;
      }
      const body = outdoors(p) && road.find((a) => a.key === p.body.key), was = last.get(p), say = (what) => assert.fail(`person ${p.index} ${what} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} after ${t.toFixed(1)} s`);
      if (body && was && Math.hypot(body.x - was.x, body.z - was.z) > 0.3) say('jumps');
      if (body && last.has(p) && !was && !p.town) {
        // By a door, off what they came with, or off a bus.
        const near = (x, z, far) => Math.hypot(x - body.x, z - body.z) < far;
        if (!places.some((q) => q.kind === 'door' && near(q.inX, q.inZ, 0.6)) && !road.some((o) => (o.kind === 'car' && near(o.x, o.z, 1.3)) || (o.kind === 'bike' && near(o.x, o.z, 1.3))) && p.state !== DO.alight) say('comes from nowhere');
      }
      last.set(p, body ? { x: body.x, z: body.z } : undefined);
    }
    for (const o of people.outings) {
      const who = people.list.filter((p) => p.outing === o);
      assert.equal(who.length, 1, `${who.length} of them make this trip ${kind}`);
      if (o.own && o.ride) assert.equal(o.ride, o.own);
    }
  };
}

test('somebody who drives by turns in to the Lidl, shops and drives on', () => {
  const look = watcher('from the road'), seen = [];
  live(1, 900, (fleet, t, street) => {
    const people = populationOf(street.physics);
    if (!people) return false;
    look(people, street, t);
    const { list } = people.guests;
    assert.equal(list.length, GUESTS);
    for (const g of list) {
      if (g.trip && !g.p.outing && !seen.some((s) => s.g === g && !s.over)) seen.push({ g, key: g.trip.key, d: g.trip.driver, did: [] });
      const one = seen.find((s) => s.g === g && !s.over);
      if (!one) continue;
      const doing = g.trip ? `${g.trip.doing}${g.inside ? '' : g.p.state === DO.inside ? ' inside' : ' on foot'}` : 'over';
      if (one.did.at(-1) !== doing) one.did.push(doing);
      if (!g.trip) one.over = true;
      // It is the same car all the way, and nobody has taken it out of the street.
      else if (g.trip.doing === 'stands') assert.ok(fleet.drivers.includes(one.d) && g.trip.driver === one.d);
    }
    return seen.some((s) => s.over && s.did.includes('stands inside'));
  });
  const whole = seen.find((s) => s.over && s.did.includes('stands inside'))?.did;
  assert.ok(whole, JSON.stringify(seen.map((s) => s.did)));
  assert.deepEqual(whole.filter((did, i) => !['starts', 'looks', 'leaves', 'parks'].includes(did) && whole.indexOf(did) === i), ['rides', 'stands', 'stands on foot', 'stands inside', 'away', 'over'].filter((did) => whole.includes(did)));
});

for (const by of ['car', 'bike']) test(`somebody who lives on the square goes to the Lidl by ${by}, and home to the square with a bag`, () => {
  // On one street or another every space at home is taken for as long as this lasts, and they go
  // round and round the square. Which one that is changes with every tree that the camera has to avoid.
  let whole, home;
  const all = [];
  for (const seed of by === 'car' ? [3, 4, 5] : [2, 6, 7]) {
    if (whole) break;
    const look = watcher('by ' + by), trips = new Map();
    home = undefined;
    live(seed, 1100, (fleet, t, street) => {
      const people = populationOf(street.physics);
      if (!people) return false;
      look(people, street, t);
      // Whoever has one here lives here, and has nothing in the fridge.
      if (t < 1) for (const p of people.list) if (p.rides && !p.host && (by === 'car' ? p.car : p.bike)) {
        if (p.home < 0) p.home = homes[p.index % homes.length];
        const own = p.car ?? p.bike;
        own.home = p.home;
        p.need[GOODS] = 2;
        p.until = Math.min(p.until, 20);
      }
      for (const o of people.outings) if (o.from === 'square' && o.by === by && !o.seen) {
        o.seen = [];
        trips.set(o, o.seen);
      }
      for (const [o, seen] of trips) {
        if (people.outings.includes(o)) {
          if (seen.at(-1) !== o.leg) seen.push(o.leg);
          const p = people.list.find((q) => q.outing === o);
          if (o.leg === 'walking home') home ??= { p, need: p.need[REST] };
        } else if (seen.includes('walking home')) whole ??= seen;
      }
      return !!whole;
    });
    all.push(...trips.values());
  }
  assert.deepEqual(whole, legs.filter((leg) => !['to the stop', 'waiting', 'waiting there'].includes(leg)), JSON.stringify(all));
  assert.ok(home.need > 1 && !home.p.host, 'they are one of those of the square again');
});

test('nobody comes home by the end of Kongelysvej, which is closed, whichever bay is free', () => {
  for (const free of bays) {
    if (free.pump) continue;
    const road = roadTo({ x: free.footX, z: free.footZ }, { visits: { isFree: (bay) => bay === free }, crowd: undefined }, false);
    assert.ok(road && road !== 'farEast', `${free.yard.name} ${free.index} by ${road}`);
  }
  // When all of them are taken they stay away, and at last they come and look for themselves.
  const full = { visits: { isFree: () => false }, crowd: undefined };
  assert.equal(roadTo({ x: -30, z: -60 }, full, false), undefined);
  assert.notEqual(roadTo({ x: -30, z: -60 }, full, true), 'farEast');
});
