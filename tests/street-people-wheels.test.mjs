// Those who come by bicycle and by car. They are the same people before and after: they
// see something that they want, leave what they came on, go there on foot, and come back
// for it. Nobody has told them any of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { populationOf } from '../lib/street/model.ts';
import { askAround } from '../lib/street/people/fetch.ts';
import { DO, createPerson } from '../lib/street/people/person.ts';
import { places, wants } from '../lib/street/people/places.ts';
import { Saddle } from '../lib/street/people/saddle.ts';
import { become, doors, goOnTo, short, somewhere, stayAt, wonder, worth } from '../lib/street/people/wishes.ts';
import { CAR, ON, spots } from '../lib/street/physics.ts';
import { leaveAt } from '../lib/street/physics/bikes/errand.ts';
import { createCyclist } from '../lib/street/physics/bikes/rider.ts';
import { choices } from '../lib/street/physics/bikes/tracks.ts';
import { POSE } from '../lib/street/who.ts';
import { live } from './helpers/road.mjs';

// Numbers from 0 to 1, the same ones every time.
const lots = (seed = 1) => () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
const scene = (more = {}) => ({ taken: places.map(() => 0), wet: false, night: false, random: lots(), dt: 1 / 30, time: 0, ...more });
const REACH = { far: 45, metre: 0.018 };
const need = (want) => Float32Array.from(wants, (w) => (w === want ? 1 : 0));

test('a place is worth more to whoever is short of what it has, and less the further it is', () => {
  const shop = doors.find((p) => p.kind === 'door' && !p.home && Object.keys(p.offers).length), [want] = Object.keys(shop.offers);
  const near = worth(shop, need(want), -1, shop.x + 2, shop.z, scene(), REACH), far = worth(shop, need(want), -1, shop.x + 30, shop.z, scene(), REACH);
  assert.ok(near > far && far > 0);
  assert.equal(worth(shop, need(want), -1, shop.x + 60, shop.z, scene(), REACH), 0, 'too far to walk');
  assert.ok(worth(shop, need(undefined), -1, shop.x + 2, shop.z, scene(), REACH) <= 0, 'and nothing to whoever has it all');
  const full = scene();
  full.taken[shop.index] = shop.room;
  assert.equal(worth(shop, need(want), -1, shop.x + 2, shop.z, full, REACH), 0);
  // Nobody goes in at the door of somebody else.
  const home = doors.find((p) => p.home && p.name !== 'rover');
  assert.equal(worth(home, need(want), -1, home.x + 2, home.z, scene(), REACH), 0);
  assert.ok(worth(home, need(want), home.index, home.x + 2, home.z, scene(), REACH) > 0.5);
  const open = doors.find((p) => p.open);
  if (open) assert.equal(worth(open, need(Object.keys(open.offers)[0]), -1, open.x, open.z, scene({ wet: true }), REACH), 0, 'nor sits in the rain');
});

test('whoever gets off knows what they came for, and goes back once there is nothing else', () => {
  const random = lots(5), d = { needs: undefined, home: -1, load: POSE.walk, errand: 3 };
  wonder(d, random);
  assert.ok(d.needs.length === wants.length && d.needs.some((n) => n > 0));
  const { needs } = d;
  wonder(d, random);
  assert.equal(d.needs, needs, 'they do not change their mind on the way');
  const p = { body: {}, need: new Float32Array(wants.length), who: 0, last: -1, before: -1 };
  become(p, d, 7, random);
  assert.ok(p.who === 7 && p.body.look === 7 && p.need[wants.indexOf('away')] === 0);
  assert.equal(goOnTo(p, d, 0, 0, 99, scene(), REACH), 3, 'what they came for is first');
  assert.equal(d.errand, -1);
  p.need.fill(0);
  assert.equal(goOnTo(p, d, 0, 0, 99, scene(), REACH), 99);
  // With something in their hands they do not go shopping.
  short(p.need, random);
  p.load = POSE.bag ?? POSE.box;
  assert.ok([99, ...places.filter((q) => q.kind === 'table').map((q) => q.index)].includes(goOnTo(p, d, 0, 0, 99, scene(), REACH)));
});

test('they stay as long as the place takes, and longest at home', () => {
  const random = lots(9), shop = doors.find((p) => p.kind === 'door' && !p.home);
  for (let i = 0; i < 50; i++) assert.ok(stayAt(shop, random) >= shop.least && stayAt(shop, random) <= shop.most * 2.5);
  const found = Array.from({ length: 80 }, () => somewhere(random));
  assert.ok(found.every((p) => p.kind === 'door') && found.some((p) => p.home) && found.some((p) => !p.home));
});

test('riders and drivers get off, go about their errand on foot, and take the same thing home again', () => {
  const said = { bike: new Set(), car: new Set() }, left = new Map(), faults = [], doing = new Set();
  let back = 0;
  live(8, 130, (fleet, t, street) => {
    const { riders } = street.physics;
    for (const p of populationOf(street.physics).list) {
      const thing = p.bike ?? p.car, was = left.get(p.index);
      if (thing) {
        said[p.bike ? 'bike' : 'car'].add(thing.key);
        doing.add(p.state);
        // One person for each of them, for as long as they are away from it.
        if (was && was.thing !== thing) faults.push(`${p.index} has changed to ${thing.key} at ${t.toFixed(0)}`);
        if (p.state === DO.dismount && was?.state !== DO.dismount && Math.hypot(p.x - thing.state.x, p.z - thing.state.z) > 1.6) faults.push(`${p.index} gets out beside it`);
        left.set(p.index, { thing, state: p.state, x: p.x, z: p.z });
      } else if (was) {
        // Back in the saddle or at the wheel, and it was the same one that they came on.
        const o = was.thing.state;
        if (o && Math.hypot(was.x - o.x, was.z - o.z) > 2.2) faults.push(`${p.index} vanishes ${Math.hypot(was.x - o.x, was.z - o.z).toFixed(1)} m from ${was.thing.key}`);
        if (was.thing.afoot && was.thing.doing !== ON.fetch) faults.push(was.thing.key + ' is left alone');
        back++;
        left.delete(p.index);
      }
    }
    // Nobody rides a bicycle that stands, or drives a car with nobody in it.
    for (const d of riders.list) if (d.doing === ON.away && d.afoot && Math.abs(d.speed) > 0.01) faults.push(d.key + ' rolls away');
    for (const v of fleet.visits.live) if (v.doing === CAR.there && v.afoot && Math.abs(v.driver.speed) > 0.05) faults.push(v.key + ' drives off');
  });
  assert.deepEqual([...new Set(faults)].slice(0, 5), []);
  assert.ok(said.bike.size >= 8 && said.car.size >= 4, `${said.bike.size} bicycles, ${said.car.size} cars`);
  assert.ok(back >= 4, `${back} have come back to it`);
  for (const state of ['walk', 'inside', 'mount']) assert.ok(doing.has(DO[state]), state);
});

test('a bicycle does not stir before its owner has a hand on it, also when it has got somewhere else', () => {
  const now = scene(), saddle = new Saddle([], now), p = createPerson(0, 0, now.random), spot = spots.find((s) => s.kind === 'lamp');
  const d = createCyclist('r', choices[spot.line][0].way(), 5, 0);
  leaveAt(d, spot);
  // Something has taken it six metres along the pavement in the meantime.
  d.state = { x: spot.x, z: spot.z + 6, angle: spot.angle };
  Object.assign(p, { x: spot.footX, z: spot.footZ, bike: d, state: DO.mount, phase: 0 });
  const far = () => Math.hypot(p.x - d.state.x, p.z - d.state.z);
  let seconds = 0;
  for (; d.doing === ON.away && seconds < 30; seconds += now.dt) assert.equal(saddle.mount(p), false);
  assert.equal(d.doing, ON.fetch);
  assert.ok(far() < 0.5 && seconds > 4, `takes it from ${far().toFixed(1)} m away after ${seconds.toFixed(1)} s`);
  // And they are gone from the street once it is under way.
  d.afoot = false;
  assert.ok(saddle.mount(p) && p.state === DO.away && !p.bike);
});

test('whoever stops at a pump gets out, fills up beside the car, and the hose is back before they drive', () => {
  let filled = 0, beside = true;
  for (const seed of [42, 5, 177, 0]) {
    if (filled) break;
    live(seed, 150, (fleet, t, street) => {
      for (const p of populationOf(street.physics).list) if (p.state === DO.fuel && p.car?.fuels) {
        filled++;
        const { x, z } = p.car.state;
        beside &&= Math.hypot(p.x - x, p.z - z) < 3;
      }
      for (const v of fleet.visits.live) assert.ok(!v.fuels || v.stands, v.key + ' drives with the hose in');
      return filled > 60;
    });
  }
  assert.ok(filled > 60 && beside, `${filled} frames at a pump`);
});

test('nobody who has a bicycle or a car waiting goes for a crate in the road', () => {
  const list = [true, false].map((rides, index) => ({ index, rides, task: undefined, leader: -1, follower: -1, who: 3, shy: 0, load: 0, state: DO.inside, goal: doors.find((p) => !p.home && p.x < 20).index, pose: 0, until: 9, sociable: 0 }));
  const thing = { load: { key: 'cargo', x: -2, z: -30, angle: 0 }, since: 0 };
  const router = { distances: () => new Float64Array(4000) };
  askAround([list[0]], { loose: new Map([['cargo', thing]]), time: 60, router });
  assert.equal(thing.worker, undefined);
  askAround(list, { loose: new Map([['cargo', thing]]), time: 60, router });
  assert.equal(thing.worker, list[1]);
});
