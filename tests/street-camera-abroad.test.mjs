import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetDirector } from '../lib/street/camera.ts';
import { Abroad, waysideOf } from '../lib/street/camera/abroad.ts';
import { legs, means } from '../lib/street/people/town/outing.ts';
import { outskirts } from '../lib/street/camera/viewpoints.ts';
import { along, roads } from '../lib/street/town.ts';
import { spotAt } from '../lib/street/town/rail.ts';
import { createTrain, trackOff } from '../lib/street/trains/run.ts';

const bus = (d, key = 'bus:164:west:1') => ({ kind: 'bus', key, y: 0, length: 12, width: 2.55, ...along(roads.avenue, d, 1.75) });
const walker = (key, x, z) => ({ kind: 'walker', key, y: 0, x, z, angle: 0, look: 3, step: 2 });
const outing = (key, leg, x = -400, z = -180, on) => ({ key, who: 1, by: 'bus', to: 'lidl', leg, since: 0, ride: on, own: undefined, home: undefined, x, z });
const stage = (more) => ({ t: 0, ahead: 0, actors: [], trips: [], now: 0, light: 'day', outings: [], ...more });
const still = () => undefined;
const listed = (abroad, at, paceOf = still) => {
  const offers = [];
  abroad.offers(at, offers, paceOf);
  return offers;
};

test('whoever waits may lose the camera to somebody with more to tell, and nobody who is on the way', () => {
  const abroad = new Abroad(), a = outing('person:1', 'waiting', 4, 2), b = outing('person:2', 'waiting', 5, 2);
  const actors = [walker('person:1', 4, 2), walker('person:2', 5, 2), bus(200)];
  const about = () => new Set(listed(abroad, stage({ actors, outings: [b, a] }), () => ({ vx: 1, vz: 0 })).map((o) => o.about));
  assert.deepEqual([...about()], ['person:2']);
  // Both the same, or nearly: nobody changes over for that.
  a.leg = 'walking back';
  assert.deepEqual([...about()], ['person:2']);
  // This one sets out in a car. In the bus or on foot, it is still their name that it goes by.
  Object.assign(a, { leg: 'getting in', by: 'car' });
  assert.deepEqual([...about()], ['person:1']);
  Object.assign(a, { leg: 'riding', ride: 'bus:164:west:1' });
  assert.deepEqual([...about()], ['person:1']);
  // Not left for anybody now, until they are home.
  b.leg = 'getting in';
  for (const leg of ['parking', 'walking there', 'walking back', 'riding home', 'parking at home', 'walking home']) {
    Object.assign(a, { leg, ride: leg.includes('walking') ? undefined : 'bus:164:west:1' });
    assert.deepEqual([...about()], ['person:1'], leg);
  }
  a.leg = 'inside';
  assert.deepEqual([...about()], ['person:2']);
});

test('whoever gets nowhere for long is left alone', () => {
  const abroad = new Abroad(), a = outing('person:1', 'walking there'), b = outing('person:2', 'waiting', 5, 2), actors = [walker('person:1', -400, -180), walker('person:2', 5, 2)];
  const about = (t) => [...new Set(listed(abroad, stage({ t, actors, outings: [a, b] }), () => ({ vx: 1, vz: 0 })).map((o) => o.about))];
  for (let t = 0; t < 70; t += 5) assert.deepEqual(about(t), ['person:1'], String(t));
  // On they go, and it begins anew.
  a.x += 5;
  for (let t = 70; t < 140; t += 5) assert.deepEqual(about(t), ['person:1'], String(t));
  assert.deepEqual(about(150), ['person:2']);
  // And this one is told to the end.
  b.leg = 'walking home';
  assert.deepEqual(about(155), ['person:2']);
});

test('whoever sets off home from the shop is told to the end, before anybody who only rides about', () => {
  const abroad = new Abroad(), a = { ...outing('person:1', 'getting in'), by: 'car' }, b = { ...outing('person:2', 'riding', -300, -170, 'own:2'), by: 'car' }, c = { ...outing('person:3', 'waiting', 5, 2), by: 'bus' };
  const actors = [walker('person:1', -400, -180), { ...bus(300, 'own:2'), kind: 'car' }, walker('person:3', 5, 2)], outings = [a, b, c];
  const about = () => [...new Set(listed(abroad, stage({ actors, outings }), () => ({ vx: 1, vz: 0 })).map((o) => o.about))];
  assert.deepEqual(about(), ['person:1']);
  // In the shop there is nothing to see of them, and somebody else is on the way.
  a.leg = 'inside';
  assert.deepEqual(about(), ['person:2']);
  // Out they come with a bag, and this one goes in: back to who was left there.
  a.leg = 'walking back';
  b.leg = 'inside';
  assert.deepEqual(about(), ['person:1']);
  // Told to the end now. Next time it is somebody else.
  a.leg = 'walking home';
  assert.deepEqual(about(), ['person:1']);
  outings.splice(0, 1);
  b.leg = 'waiting there';
  assert.deepEqual(about(), ['person:2']);
  outings.push({ ...outing('person:1', 'riding', -400, -180, 'own:2'), by: 'bike' });
  b.leg = 'walking back';
  assert.deepEqual(about(), ['person:2']);
});

test('whoever has a long way to walk is left for a while when there is more to see, and seen again at the door', () => {
  const abroad = new Abroad(), door = { x: -500, z: -200, angle: 0 }, a = { ...outing('person:1', 'walking there'), by: 'foot', home: door }, b = { ...outing('person:2', 'waiting', 5, 2), by: 'car' };
  const actors = [walker('person:1', -400, -180), walker('person:2', 5, 2)];
  // They get on, all the time.
  const about = (t) => [...new Set(listed(abroad, stage({ t, actors, outings: [a, b] }), () => ({ vx: 1, vz: 0 })).map((o) => o.about))], walk = () => (a.x += a.x > -400 ? -4 : 4);
  for (let t = 0; t < 100; t += 5, walk()) assert.deepEqual(about(t), ['person:1'], 'nobody has more to tell at ' + t);
  b.leg = 'getting in';
  assert.deepEqual(about(100), ['person:2']);
  // Not back to them for walking on, but when they are nearly home.
  for (const leg of ['riding', 'parking']) {
    b.leg = leg;
    assert.deepEqual(about(105), ['person:2'], leg);
  }
  Object.assign(a, { leg: 'walking home' });
  b.leg = 'inside';
  assert.ok(!about(110).includes('person:1'));
  a.x = -480;
  assert.deepEqual(about(115), ['person:1']);
  // Nobody is left at their own door.
  for (let t = 120; t < 185; t += 5) assert.deepEqual(about(t), ['person:1']);
});

test('somebody who has another name after the ride into the town is still the star', () => {
  const abroad = new Abroad(), a = { ...outing('person:1', 'riding', -200, -150, 'own:1'), by: 'car' }, b = { ...outing('person:2', 'getting in'), by: 'bike' };
  const actors = [{ ...bus(300, 'own:1'), kind: 'car' }, walker('person:2', -400, -180)];
  const about = () => [...new Set(listed(abroad, stage({ actors, outings: [b, a] }), () => ({ vx: 1, vz: 0 })).map((o) => o.about))];
  b.leg = 'waiting';
  assert.deepEqual(about(), ['person:1']);
  b.leg = 'getting in';
  a.key = 'person:50';
  assert.deepEqual(about(), ['person:50']);
});

test('whatever somebody goes by and however far they are, the camera knows what to make of it', () => {
  for (const by of means) for (const leg of legs) {
    const one = { ...outing('person:1', leg, -400, -180, 'bus:164:west:1'), by }, offers = listed(new Abroad(), stage({ actors: [walker('person:1', -400, -180), bus(300)], outings: [one] }), () => ({ vx: -10, vz: 0 }));
    assert.ok(offers.every(({ make, heat }) => make && heat > 0), by + ' ' + leg);
    // Nobody begins with somebody who is as good as home.
    if (leg !== 'walking home') assert.ok(offers.length, by + ' ' + leg);
  }
});

test('a 164 with nobody on it whom one knows is worth a look, but not a story', () => {
  const trip = { line: '164', direction: 'west', town: { key: 'bus:164:west:1' }, x: -400, z: -180, angle: 0, due: 0 };
  const offers = listed(new Abroad(), stage({ actors: [bus(300)], trips: [trip] }), () => ({ vx: -10, vz: 0 }));
  assert.ok(offers.length > 4 && offers.every(({ story, heat }) => !story && heat < 40));
  assert.equal(listed(new Abroad(), stage({ actors: [bus(300)], trips: [{ ...trip, x: 0 }] })).length, 0);
});

const train = Object.assign(createTrain({ id: 5, way: -1, at: 0, cars: 8 }), { d: 1050, speed: 14 });
const front = { ...spotAt(1050, trackOff(-1, 1050)), key: 'train:city:0', length: 10, width: 3.6, y: 0 };
const rail = { trains: [train], due: (way) => (way < 0 ? 25 : 400) };

test('a train that comes in cuts in, once everything there is ready', () => {
  const urgent = (more) => {
    const offers = [];
    new Abroad().urgent(stage({ actors: [front], rail, ...more }), offers);
    return offers;
  };
  assert.ok(urgent({}).length && urgent({}).every(({ hot, about }) => hot && about === 'train:5'));
  assert.equal(urgent({ near: () => false }).length, 0);
  assert.equal(urgent({ rail: { ...rail, trains: [{ ...train, doing: 'leaving' }] } }).length, 0);
  // Not while there is something of the star that one must not miss. That may cut in itself.
  assert.ok(urgent({ outings: [outing('person:1', 'riding')] }).length);
  const parks = { outings: [outing('person:1', 'parking')], actors: [front, walker('person:1', -400, -180)] };
  assert.equal(urgent(parks).length, 0);
  const cuts = [];
  new Abroad().urgent(stage({ rail, ...parks }), cuts, () => ({ vx: 1, vz: 0 }));
  assert.ok(cuts.length > 2 && cuts.every(({ hot, story, about }) => hot && story && about === 'person:1'));
});

test('the platform is got ready before a train comes, and not when it is, or for nothing', () => {
  const abroad = new Abroad(), camera = abroad.soon(stage({ rail, near: () => false }));
  assert.ok(Math.hypot(camera.x - spotAt(930, 0).x, camera.z - spotAt(930, 0).z) < 60);
  assert.equal(abroad.soon(stage({ rail, near: () => true })), undefined);
  assert.equal(abroad.soon(stage({ rail: { ...rail, due: () => 300 }, near: () => false })), undefined);
  assert.equal(abroad.soon(stage({})), undefined);
});

test('a place by the way is ahead of whoever comes past, and beside whoever walks there', () => {
  let found = 0;
  for (let d = 60; d < roads.avenue.length - 60; d += 20) {
    const p = along(roads.avenue, d, 0), v = { vx: 11 * Math.cos(p.angle), vz: 11 * Math.sin(p.angle) }, places = waysideOf({ x: p.x, z: p.z, ...v });
    if (places.length) found++;
    for (const i of places) {
      const [, , , x, z] = outskirts[i], ahead = ((x - p.x) * v.vx + (z - p.z) * v.vz) / 11;
      assert.ok(ahead > 10 && ahead < 150, String(ahead));
    }
  }
  assert.ok(found > 12, 'there is one most of the way: ' + found);
  assert.deepEqual(waysideOf({ x: 900, z: 900, vx: 0, vz: 0 }), []);
  assert.ok(waysideOf({ x: -830, z: -645, vx: 1, vz: 0 }).includes(0), 'the doors of the Lidl');
});

test('nobody cuts to a place in the town that is not ready, and says which it is', () => {
  // Everything stands open, so any shot will do.
  const space = { ready: () => true, reach: () => 1, stands: () => false, roof: () => -Infinity }, director = new StreetDirector(3), asked = new Set();
  let shown = 0;
  for (const [from, ready] of [[0, false], [40, true]]) for (let i = 0; i < 1200; i++) {
    const t = from + i / 30, one = bus(200 + t * 4), near = (x) => ready || x > -160;
    const cue = director.frame(stage({ t, space, near, actors: [one], outings: [outing('person:1', 'riding', one.x, one.z, one.key)], trips: [] }), true);
    if (cue.next) director.cut(t);
    const { camera } = cue.moving ?? cue.next ?? {};
    if (cue.soon) asked.add(Math.round(cue.soon.x));
    if (!camera || camera.x > -160) continue;
    // To fly out there from the square is another matter: that is got ready on the way.
    assert.ok(ready || !(cue.fresh || cue.next), 'in the town after ' + t);
    shown += ready;
  }
  assert.ok(asked.size > 1 && shown > 400, `${asked.size} asked for, ${shown} shown`);
});

test('what cannot wait and cannot be filmed either leaves the take that is on alone', () => {
  const play = (closed) => {
    // Nothing is to be seen from any side of the place where it happens.
    const space = { ready: () => true, reach: (x, z) => (closed && Math.hypot(x - 20, z - 90) < 1 ? 0 : 1), stands: () => false, roof: () => -Infinity }, director = new StreetDirector(5), shots = [];
    for (let i = 0; i < 1200; i++) {
      const t = i / 30, one = { ...bus(300, 'bus:150S:1'), x: -40 + t * 2.6, z: 3, angle: 0 };
      const actors = [one, { kind: 'car', key: 'car:1', disabled: t > 17, y: 0, x: 20, z: 90, angle: 0, length: 4.4, width: 1.8 }];
      const cue = director.frame(stage({ t, space, actors, trips: [], impact: t > 17 ? { x: 20, z: 90, speed: 6, time: 17 } : undefined }), true);
      if (cue.next) director.cut(t);
      if (cue.fresh || cue.next) shots.push([director.shot, t]);
      // What only was tried does not count as a shot.
      assert.equal(director.count, shots.length, t.toFixed(1));
    }
    return shots;
  };
  // It cuts in, if it can.
  assert.ok(play(false).some(([shot, t]) => shot === 'incident' && t > 17 && t < 19), JSON.stringify(play(false)));
  const shots = play(true);
  assert.ok(!shots.some(([shot, t]) => (shot === 'incident' || shot === 'still') && t > 16.9 && t < 20), JSON.stringify(shots));
});
