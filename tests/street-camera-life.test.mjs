import test from 'node:test';
import assert from 'node:assert/strict';
import { homes, roads, zebras } from '../lib/street/town.ts';
import { round } from '../lib/street/town/carpark.ts';
import { lifeOffers, passer } from '../lib/street/camera/life.ts';
import { Focus } from '../lib/street/camera/focus.ts';
import { Shown } from '../lib/street/camera/shown.ts';
import { Subject } from '../lib/street/camera/stage.ts';
import { at } from '../lib/street/camera/ways.ts';
import { space } from './helpers/street-stage.mjs';

const SHAPES = { car: [4.4, 1.8], bike: [1.8, 0.6], walker: [0.44, 0.5] };
const one = (key, kind, { x, z }, angle, speed, more) => {
  const actor = { key, kind, x, z, angle, y: 0, lift: 0, mesh: [], length: SHAPES[kind][0], width: SHAPES[kind][1], ...more };
  return { actor, x, z, vx: speed * Math.cos(angle), vz: speed * Math.sin(angle) };
};
const listed = (traces, more = {}) => {
  const offers = [], stage = { t: 5, ahead: 0, actors: traces.map(({ actor }) => actor), space, trips: [], now: 0, light: 'day', ...more };
  lifeOffers(stage, traces, offers, (key) => traces.find(({ actor }) => actor.key === key), new Shown());
  return { stage, offers, of: (key) => offers.filter(({ about }) => about === key), best: (key) => Math.max(0, ...offers.filter(({ about }) => about === key).map(({ heat }) => heat)) };
};
const road = (d, off = 2.4) => at({ road: 'avenue', d }, off);

test('whoever goes through the town is worth a look, for as long as they go on', () => {
  const spot = road(500), car = one('car:1', 'car', spot, spot.angle, 11), bike = one('rider:1', 'bike', road(520, 4), spot.angle, 5), { of, stage } = listed([car, bike]);
  for (const key of ['car:1', 'rider:1']) {
    const rigs = new Set(of(key).map(({ rig }) => rig));
    for (const rig of ['along', 'aloft', 'close', 'lamp', 'lens', 'meet']) assert.ok(rigs.has(rig), key + ' ' + rig);
    assert.ok(of(key).every(({ where, story }) => where && !story));
  }
  const rig = of('car:1')[0].make(3);
  assert.ok(rig.length >= 22 && rig.at(stage, 0, 0));
  // Not at a red light, nor in at a door, nor on their way out of the world.
  const end = at({ road: 'north', d: roads.north.length - 60 }), last = one('car:2', 'car', end, end.angle, 11);
  assert.equal(listed([last]).of('car:2').length, 0);
  assert.equal(listed([{ ...car, actor: { ...car.actor, queued: true } }]).of('car:1').length, 0);
});

test('to park, to come home and to cross the road is more than to go by', () => {
  const [x, z] = round[2], spot = road(500), plain = listed([one('car:1', 'car', spot, spot.angle, 9)]).best('car:1');
  assert.ok(listed([one('car:2', 'car', { x, z }, 0, 2)]).best('car:2') > plain + 8);
  const { walk } = homes[4], home = listed([one('person:1', 'walker', walk.at(-1), homes[4].door.angle + Math.PI, 1.2)]);
  assert.ok(home.best('person:1') > plain + 8);
  assert.ok(['doorstep', 'garden'].every((rig) => home.of('person:1').some((offer) => offer.rig === rig)));
  const zebra = at({ road: 'avenue', d: zebras[0] }), crosses = listed([one('person:2', 'walker', zebra, zebra.angle + Math.PI / 2, 1.3)]).of('person:2');
  assert.ok(crosses.find(({ rig }) => rig === 'lamp').heat > plain);
});

test('a flight to somebody begins where a picture can be had', () => {
  const spot = road(600), start = road(720, 0), near = (x, z) => Math.hypot(x - start.x, z - start.z) < 70;
  let found = 0;
  // Of those who are far off only some are looked at, each time others.
  for (const speed of [11, -11]) for (const key of ['car:1', 'car:2', 'car:3']) {
    const meet = listed([one(key, 'car', spot, spot.angle, speed)], { near }).offers.find(({ rig }) => rig === 'meet');
    if (meet) found++;
    if (meet) assert.ok(near(meet.where.x, meet.where.z));
  }
  assert.ok(found);
});

test('on the way the camera may turn to somebody else who goes the same way', () => {
  const spot = road(500), car = one('car:1', 'car', spot, spot.angle, 9), focus = new Focus(new Subject(car.actor, car.vx, car.vz));
  const other = (...more) => {
    const traces = [car, ...more], { stage } = listed(traces);
    focus.follow({ ...stage, t: Math.random() + 6 });
    return passer((key) => traces.find(({ actor }) => actor.key === key))(stage, focus)?.actor.key;
  };
  assert.equal(other(), undefined);
  assert.equal(other(one('rider:1', 'bike', road(508, 4), spot.angle, 5)), 'rider:1');
  // Not to one that is just like it, or comes the other way, or is far off.
  assert.equal(other(one('car:2', 'car', road(510), spot.angle, 9)), undefined);
  assert.equal(other(one('rider:1', 'bike', road(508, -4), spot.angle + Math.PI, 5)), undefined);
  assert.equal(other(one('rider:1', 'bike', road(540, 4), spot.angle, 5)), undefined);
});
