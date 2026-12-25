import test from 'node:test';
import assert from 'node:assert/strict';
import { edgeAt, spotAt, STAIRS } from '../lib/street/town/rail.ts';
import { carAt, Railway } from '../lib/street/trains.ts';
import { Lift } from '../lib/street/trains/lift.ts';
import { chooseDoor, choosePlace, hurries, open, paceOf } from '../lib/street/trains/minds.ts';
import { blocks, deckAt } from '../lib/street/trains/places.ts';
import { comers, createRider, howMany, leavers } from '../lib/street/trains/riders.ts';
import { MOST } from '../lib/street/trains/station.ts';
import { allowed, seatCount, seatOf } from '../lib/street/trains/walk.ts';

const WEDNESDAY = Date.parse('2026-12-23T07:00:00Z'), eye = spotAt(960, 0), STEP = 1 / 30;
const play = (railway, from, to, now, each) => {
  for (let i = Math.round(from / STEP); i * STEP < to; i++) {
    railway.step(i * STEP, now + i * STEP * 1000);
    railway.look(eye.x, eye.z);
    each?.(i * STEP);
  }
};

test('for an hour people get on and off, and nobody jumps, walks on the tracks or through anything', () => {
  const railway = new Railway(3), { station } = railway, seen = new Map(), calls = new Map(), lines = { right: true, left: true };
  let most = 0;
  play(railway, 0, 3600, WEDNESDAY, (t) => {
    const { riders } = station;
    most = Math.max(most, riders.length);
    for (const train of railway.trains) {
      if (!calls.has(train.key)) calls.set(train.key, { way: train.way, before: { ...station.count }, stood: false });
      const call = calls.get(train.key);
      if (train.doing === 'standing') call.stood = true;
      if (train.doing !== 'leaving') call.after = { ...station.count };
    }
    for (const p of riders) {
      assert.ok(Number.isFinite(p.d + p.off + p.angle), 'nowhere');
      const q = seen.get(p.id);
      if (!q) {
        seen.set(p.id, { d: p.d, off: p.off, zone: p.zone, born: t });
        // They come by the stairs, by the lift or in a train. Only when the camera comes is
        // somebody on the platform already.
        if (t > 1) assert.ok(p.zone === 'hall' || p.zone === 'cage' || p.zone === 'train', `${t.toFixed(1)}: ${p.id} appears in the ${p.zone}`);
        continue;
      }
      const far = Math.hypot(p.d - q.d, p.off - q.off);
      // Neither the inside of a train nor the way between lift and hall is walked in sight.
      if (p.zone !== 'train' && q.zone !== 'train' && q.zone !== 'cage' && p.zone !== 'hall') assert.ok(far < 0.14, `${t.toFixed(1)}: ${p.id} jumps ${far.toFixed(2)} m, ${q.zone} to ${p.zone}`);
      Object.assign(q, { d: p.d, off: p.off, zone: p.zone });
      if (p.zone === 'platform') {
        assert.ok(Math.abs(p.off) < edgeAt(p.d) - 0.3, `${t.toFixed(1)}: ${p.id} on the edge`);
        if (!p.sits) assert.ok(allowed(p, p.d, p.off, lines), `${t.toFixed(1)}: ${p.id} in a post or a bench`);
      }
      // Over the edge only through an open door.
      if (p.zone === 'door' && Math.abs(p.off) > edgeAt(p.d)) {
        const train = railway.trains.find(({ way, doing }) => way === p.way && doing === 'standing');
        assert.ok(train && train.opening > 0.6, `${t.toFixed(1)}: ${p.id} through a door that is shut`);
        assert.ok(Math.abs(p.d - carAt(train, p.car)) < 0.9, `${t.toFixed(1)}: ${p.id} through the side of the train`);
      }
      if (p.aim !== 'rides') assert.ok(t - q.born < 1500, `${p.id} is left behind`);
    }
    for (let a = 0; a < riders.length; a++) for (let b = a + 1; b < riders.length; b++) {
      const p = riders[a], q = riders[b];
      if (p.zone === 'hall' || q.zone === 'hall') continue;
      const far = Math.hypot(p.d - q.d, p.off - q.off);
      if (far < 0.36) assert.fail(`${t.toFixed(1)}: ${p.id} and ${q.id} are in each other, ${p.zone} and ${q.zone}`);
    }
  });
  const { boarded, alighted, up } = station.count, trains = [...calls.values()].filter(({ stood, after }) => stood && after);
  assert.ok(boarded > 60 && alighted > 20 && up > 20, JSON.stringify(station.count));
  assert.ok(trains.length >= 10);
  for (const { way, before, after } of trains) assert.ok(after.boarded + after.alighted > before.boarded + before.alighted, `nobody uses a train to ${way > 0 ? 'Farum' : 'the city'}`);
  assert.ok(most <= MOST + 2, `${most} people`);
});

test('without a camera there is nobody, and one that comes finds a platform in use', () => {
  const railway = new Railway(5);
  for (let t = 0; t < 400; t += 0.1) {
    railway.step(t, WEDNESDAY + t * 1000);
    assert.equal(railway.look(0, 0), false);
  }
  assert.equal(railway.station.riders.length, 0);
  assert.equal(railway.look(eye.x, eye.z), true);
  assert.ok(railway.station.riders.length > 2);
  assert.equal(railway.look(eye.x, eye.z), false);
  // The next shot is somewhere else, but this one is still on screen; and the other way round.
  railway.look(eye.x, eye.z, 0, 0);
  railway.look(0, 0, eye.x, eye.z);
  assert.equal(railway.awake, true);
  railway.look(0, 0);
  assert.equal(railway.station.riders.length, 0);
  assert.equal(railway.awake, false);
});

test('who comes in from the town goes down and takes a train, and who came by train can go out into it', () => {
  const railway = new Railway(4);
  assert.equal(railway.enterStation(77, 1), false, 'nobody looks');
  play(railway, 0, 1, WEDNESDAY + 60_000);
  assert.equal(railway.enterStation(77, 1), true);
  const zones = new Set();
  let out = 0, guest;
  play(railway, 1, 1300, WEDNESDAY + 60_000, () => {
    guest ??= railway.station.riders.find(({ who }) => who === 77);
    if (railway.station.riders.includes(guest)) zones.add(guest.zone);
    while (railway.leaveStation() !== undefined) out++;
  });
  assert.equal(guest.way, 1);
  assert.ok(zones.has('platform') && zones.has('train'), [...zones].join());
  assert.ok(!railway.station.riders.includes(guest));
  assert.ok(out > 5);
  // If nobody asks for them, they are not kept for ever.
  play(railway, 1300, 2500, WEDNESDAY + 60_000);
  assert.ok(railway.station.out.length <= 12, `${railway.station.out.length}`);
});

test('more people go into town in the morning, and back in the afternoon', () => {
  assert.ok(comers(-1, 8 * 60, 2) > comers(1, 8 * 60, 2));
  assert.ok(leavers(1, 17 * 60, 2) > leavers(1, 8 * 60, 2));
  assert.ok(comers(-1, 3 * 60, 5) < comers(-1, 8 * 60, 2));
  let sum = 0;
  for (let id = 0; id < 4000; id++) sum += howMany(3, id, 1);
  assert.ok(Math.abs(sum / 4000 - 3) < 0.3, `${sum / 4000}`);
});

test('they choose a free place, the nearest door with room, and run only for a train that is there', () => {
  const scene = { riders: [], trains: [], due: () => 300, wet: false, random: () => 0.4 };
  // Number 12 is a grown-up.
  const p = createRider(12, 1, 'waits', 'platform', 990, 3, 1.3);
  choosePlace(p, scene);
  assert.ok(p.toD < STAIRS.from && Math.abs(p.toOff) < edgeAt(p.toD) - 0.3);
  const train = { way: 1, cars: 8, d: 1000, doing: 'standing', opening: 1, closing: false, since: 4, speed: 0 };
  chooseDoor(p, train, [], () => false);
  const door = p.car;
  for (let car = 0; car < 8; car++) assert.ok(Math.abs(carAt(train, car) - p.d) >= Math.abs(carAt(train, door) - p.d) - 11);
  chooseDoor(p, train, [], (car) => car === door);
  assert.notEqual(p.car, door);
  assert.ok(open(train) && !open({ ...train, closing: true }) && !open(undefined));
  assert.equal(hurries(p, []), false);
  assert.equal(hurries({ ...p, zone: 'stairs' }, [train]), true);
  p.hurry = true;
  assert.ok(paceOf(p) > 2);
});

test('seats are on benches, benches are in nobody\'s way, and the lift opens where it stands', () => {
  for (let seat = 0; seat < seatCount; seat++) {
    const { d, side } = seatOf(seat);
    assert.ok(blocks.some(([x, , long]) => Math.abs(d - x) <= long + 0.01));
    assert.ok(side === 1 || side === -1);
  }
  assert.ok(deckAt(960, 0) < deckAt(1018, STAIRS.off));
  assert.equal(new Lift().opening, 0);
});

test('whoever does not get out before the doors shut rides on, and is not kept for ever', () => {
  const railway = new Railway(5), { station } = railway;
  let held;
  play(railway, 0, 420, WEDNESDAY, () => {
    for (const train of railway.trains) {
      // The doors are stuck: it stands there for its time and goes, with everybody still in it.
      if (train.doing === 'standing' && (!held || held === train)) {
        held = train;
        train.opening = 0;
        if (train.closing) train.since = Math.max(train.since, 1.7);
      }
      if (train === held && train.doing === 'leaving') assert.ok(station.riders.every((p) => p.train !== train || p.aim !== 'alights'));
    }
  });
  assert.ok(held && held.doing === 'leaving');
  assert.ok(station.riders.every((p) => p.train !== held), 'somebody is still in a train that has gone');
});
