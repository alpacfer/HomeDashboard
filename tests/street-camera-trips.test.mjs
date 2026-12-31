// Trips that nobody makes, from a front door to the Lidl and home again, by car, by bicycle,
// on foot and by bus: for the camera to have somebody to follow the whole way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { land } from '../lib/street/land.ts';
import { lidlBays, racks, round, wayIn, wayOut } from '../lib/street/town/carpark.ts';
import { halfAt, homes, kerbOf, lidl, roads } from '../lib/street/town.ts';
import { StreetDirector } from '../lib/street/camera.ts';
import { Abroad } from '../lib/street/camera/abroad.ts';
import { Focus } from '../lib/street/camera/focus.ts';
import { voyage } from '../lib/street/camera/rigs/voyage.ts';
import { Shown } from '../lib/street/camera/shown.ts';
import { Subject, vehicle } from '../lib/street/camera/stage.ts';
import { tripOffers, whoIs, worths } from '../lib/street/camera/trips.ts';
import { markOf, way } from '../lib/street/camera/ways.ts';
import { pace, space } from './helpers/street-stage.mjs';

const SHAPES = { car: [4.4, 1.8], bike: [1.8, 0.6], bus: [12, 2.5], walker: [0.44, 0.5] };
const bend = (a) => Math.atan2(Math.sin(a), Math.cos(a)), spot = ({ x, z }) => ({ x, z });

// Along some points at a speed, from rest to rest, `back` metres of it in reverse.
function* go(actor, points, top, { back = 0, soft = 3, pull = 2.2 } = {}) {
  const from = [0];
  for (let i = 1; i < points.length; i++) from.push(from[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  const all = from.at(-1), at = (d) => {
    const v = Math.max(0, Math.min(all, d));
    let i = 1;
    while (i < points.length - 1 && from[i] < v) i++;
    const u = (v - from[i - 1]) / (from[i] - from[i - 1] || 1), a = points[i - 1], b = points[i];
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u };
  };
  for (let gone = 0, v = 0, off; gone < all - 0.03; ) {
    const most = Math.min(top, Math.sqrt(2 * pull * (all - gone)) + 0.15, gone < back ? 1.6 : top);
    v = Math.max(0.15, v + Math.max(-pull / 30, Math.min(pull / 30, most - v)));
    gone += v / 30;
    // As if it had an axle in front and one behind.
    const a = at(gone - soft / 2), b = at(gone + soft / 2);
    if (Math.hypot(b.x - a.x, b.z - a.z) > 0.05) actor.angle += bend(Math.atan2(b.z - a.z, b.x - a.x) + (gone < back ? Math.PI : 0) - actor.angle) * (top < 3 ? 0.2 : 0.3);
    // From just where it stood.
    const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, k = Math.max(0, 1 - gone / 4);
    off ??= [actor.x - x, actor.z - z];
    [actor.x, actor.z] = [x + off[0] * k, z + off[1] * k];
    yield;
  }
}
function* wait(seconds) { for (let i = 0; i < seconds * 30; i++) yield; }

// Whoever lives nearest to so far down a road.
const at = (name, d) => homes.filter(({ road }) => road === roads[name]).reduce((best, one) => (Math.abs(one.at - d) < Math.abs(best.at - d) ? one : best));
const trips = { car: at('avenue', 750), bike: at('allé', 173), foot: at('south', 88), bus: at('allé', 191) };

// One frame on at each call: who is there, and what is told of it. Nothing once they are home.
function trip({ by, home = trips[by], bay = 27, inside = 9 }) {
  const door = lidl.door, kerb = kerbOf(home), mark = markOf(kerb);
  const one = (kind, key, { x, z, angle }) => ({ y: 0, lift: 0, mesh: [], key, kind, x, z, angle, length: SHAPES[kind][0], width: SHAPES[kind][1] });
  const me = one('walker', 'person:1000', home.door), kind = by === 'foot' ? undefined : by, { drive } = home, bus = by === 'bus';
  const inDrive = { x: drive.x + 0.55 * drive.length * Math.cos(drive.angle), z: drive.z + 0.55 * drive.length * Math.sin(drive.angle), angle: drive.angle };
  const pavement = halfAt(roads[mark.road], 0) + 2, lane = by === 'foot' ? pavement : by === 'bike' ? 4.2 : 2.4, shop = { road: 'bridge', d: 88 };
  const there = way(mark, shop, lane), back = way(shop, mark, lane), stop = way(mark, shop, pavement)[0], other = way(shop, mark, pavement);
  const ride = kind && one(kind, bus ? 'bus:164' : kind + ':1000', bus ? { ...there[0], angle: Math.atan2(there[1].z - there[0].z, there[1].x - there[0].x) } : inDrive);
  const place = by === 'bike' ? racks[1] : lidlBays[bay], mouth = { x: lidlBays[bay].x - 5.5 * Math.cos(lidlBays[bay].angle), z: lidlBays[bay].z - 5.5 * Math.sin(lidlBays[bay].angle) };
  const loop = round.map(([x, z]) => ({ x, z })), far = (p) => Math.hypot(p.x - mouth.x, p.z - mouth.z), near = loop.reduce((b, p, i) => (far(p) < far(loop[b]) ? i : b), 0);
  const outing = { key: me.key, who: 1000, by, to: 'lidl', leg: 'getting in', since: 0, ride: undefined, own: bus ? undefined : ride?.key, x: me.x, z: me.z, home: home.door };
  const path = lidl.path.map(([x, z]) => ({ x, z })), front = { x: door.x + 3 * Math.cos(door.angle), z: door.z + 3 * Math.sin(door.angle) };
  const beside = (a, out = 1.5) => ({ x: a.x + out * Math.sin(a.angle), z: a.z - out * Math.cos(a.angle) }), slow = { soft: 0.5 };
  let here = true, runs = !bus;
  const board = () => { here = false; outing.ride = ride.key; };
  const leave = () => { Object.assign(me, beside(ride), { angle: ride.angle }); here = true; outing.ride = undefined; };
  const through = function* (points) { me.guided = true; yield* go(me, points, 1.1, { soft: 0.3 }); me.guided = undefined; };
  function* story() {
    const walk = [...home.walk].reverse(), stopThere = there.at(-1), offAt = { x: other[0].x, z: other[0].z };
    if (bus) outing.leg = 'to the stop';
    yield* through([home.door, walk[0]]);
    if (kind && !bus) {
      yield* go(me, [...walk, beside(ride)], 1.4, slow);
      board();
      yield* wait(1.2);
      if (by === 'car') yield* go(ride, [ride, drive, kerb, there[1]].map(spot), 2, { back: 99, soft: 2 });
      outing.leg = 'riding';
      yield* go(ride, [spot(ride), ...there.slice(2)], by === 'car' ? 13 : 6);
      outing.leg = 'parking';
      if (by === 'car') yield* go(ride, [ride, wayIn, ...loop.slice(0, near + 1), mouth, place].map(spot), 4, { soft: 2 });
      else yield* go(ride, [ride, wayIn, place].map(spot), 3, { soft: 1 });
      yield* wait(1.2);
      leave();
      outing.leg = 'walking there';
      yield* go(me, [spot(me), front], 1.4, slow);
    } else {
      if (!bus) outing.leg = 'walking there';
      yield* go(me, bus ? [...walk, stop] : [...walk, ...there, ...path, front], 1.5, slow);
      if (bus) {
        outing.leg = 'waiting';
        yield* wait(4);
        runs = true;
        yield* wait(2);
        board();
        outing.leg = 'riding';
        yield* go(ride, [spot(ride), ...there.slice(1)], 11);
        yield* wait(1);
        leave();
        outing.leg = 'walking there';
        yield* go(me, [spot(me), stopThere, ...path, front].map(spot), 1.5, slow);
      }
    }
    yield* through([front, spot(door)]);
    here = false;
    outing.leg = 'inside';
    yield* wait(inside);
    here = true;
    outing.leg = 'walking back';
    yield* through([spot(door), front]);
    if (kind && !bus) {
      yield* go(me, [front, beside(ride)], 1.3, slow);
      board();
      outing.leg = 'riding home';
      yield* wait(1.2);
      if (by === 'car') yield* go(ride, [spot(ride), mouth, loop[near]], 2, { back: 99, soft: 2 });
      yield* go(ride, [ride, ...(by === 'car' ? loop.slice(near + 1) : []), wayOut, ...back.slice(4), kerb].map(spot), by === 'car' ? 12 : 6, { pull: 1.4 });
      outing.leg = 'parking at home';
      yield* go(ride, [ride, drive, inDrive].map(spot), 2.2, { soft: 2 });
      yield* wait(1);
      leave();
      outing.leg = 'walking home';
      yield* go(me, [spot(me), ...home.walk.slice(1)], 1.3, slow);
    } else {
      if (bus) {
        yield* go(me, [front, ...[...path].reverse(), offAt], 1.5, slow);
        outing.leg = 'waiting there';
        yield* wait(3);
        Object.assign(ride, spot(back[0]), { angle: Math.atan2(back[1].z - back[0].z, back[1].x - back[0].x) });
        yield* wait(2);
        board();
        outing.leg = 'riding home';
        yield* go(ride, [spot(ride), ...back.slice(1)], 11);
        yield* wait(1);
        leave();
      }
      outing.leg = 'walking home';
      yield* go(me, bus ? [spot(me), ...home.walk] : [front, ...back, ...home.walk], 1.5, slow);
    }
    yield* through([home.walk.at(-1), spot(home.door)]);
  }
  const run = story();
  let last = '', t = 0;
  return () => {
    if (run.next().done) return;
    t += 1 / 30;
    if (outing.leg !== last) [last, outing.since] = [outing.leg, t];
    [outing.x, outing.z] = [outing.ride ? ride.x : me.x, outing.ride ? ride.z : me.z];
    return { t, ahead: 0, outings: [outing], actors: [...(here ? [me] : []), ...(ride && runs ? [ride] : [])], space, trips: [], now: 0, light: 'day' };
  };
}

// Whether there is anything to see of somebody: their wheels or shoes, or the most of them, and
// either end of a bus.
const seen = (focus, camera) => [-0.4, 0, 0.4].some((part) => [0.2, 0.7].some((high) => shows(focus, focus.place(part * focus.length, 0), camera, high * focus.high)));
function shows(focus, at, { x, z, height, s, c, pitch, tele = 1 }, high) {
  const dx = at.x - x, dz = at.z - z, dy = focus.up(high) - height, f = -s * dx - c * dz, deep = Math.cos(pitch) * f - Math.sin(pitch) * dy;
  return deep > 0.3 && Math.abs((386 * tele * (c * dx - s * dz)) / deep) < 320 && Math.abs((386 * tele * (Math.sin(pitch) * f + Math.cos(pitch) * dy)) / deep) < 180;
}

// Whether they are a step from the door that they go in at, where no take begins any more.
function goingIn({ actors, outings: [{ key, leg, home }] }) {
  const me = actors.find((actor) => actor.key === key), door = leg === 'walking there' ? lidl.door : leg === 'walking home' ? home : undefined;
  return !!door && !!me?.guided && Math.hypot(me.x - door.x, me.z - door.z) < 2.5;
}

test('one long take after another is with somebody from door to door, whatever they go by', () => {
  for (const by of Object.keys(trips)) {
    const next = trip({ by }), told = new Set(), known = new Map(), legs = new Set(), openings = ['along', 'aloft', 'close'];
    const who = whoIs('person:1000'), sum = { there: 0, with: 0, lost: 0, solid: 0, fast: 0, takes: 0, own: 0, inside: 0 };
    let rig, focus, began = 0, last, run = 0, longest = 0, inside = false;
    for (let stage = next(); stage; stage = next()) {
      const { t } = stage, actor = who(stage), { leg } = stage.outings[0];
      legs.add(leg);
      if (actor) sum.there++;
      else inside = true;
      if (!rig && actor) {
        focus = new Focus(new Subject(actor), who);
        rig = voyage(focus, 31 * sum.takes + 16, { opening: openings[sum.takes++ % 3], length: 34, unseen: (angle) => t - (known.get(angle) ?? -999), seen: (angle) => known.set(angle, t), holds: true });
        [began, last] = [t, undefined];
      }
      const picture = rig && t - began < 34 ? rig.at(stage, t - began, last ? 1 / 30 : 0) : undefined;
      if (!picture) {
        rig = undefined;
        continue;
      }
      const { camera, hide } = picture;
      if (actor) {
        sum.with++;
        told.add(leg);
        // Out of their own eyes one does not see them.
        const off = !hide && !seen(focus, camera);
        sum.own += !!hide;
        sum.lost += off;
        longest = Math.max(longest, (run = off ? run + 1 / 30 : 0));
      }
      // Nobody has planned this trip, and it may lead through a tree. The camera is with them.
      sum.solid += space.stands(camera.x, camera.z, camera.height) && !(actor && [0.5, 1.5].some((high) => space.stands(actor.x, actor.z, land(actor.x, actor.z) + high)));
      sum.inside += !hide && vehicle(stage.actors, camera.x, camera.z, 0) + land(camera.x, camera.z) > camera.height;
      if (last) sum.fast = Math.max(sum.fast, pace(last, camera).speed);
      last = { ...camera };
    }
    const say = by + ' ' + JSON.stringify(sum) + ' ' + longest.toFixed(1);
    assert.ok(inside, 'was never at the shop');
    for (const leg of legs) assert.ok(leg === 'inside' || told.has(leg), `${by}: nothing of ${leg}`);
    assert.ok(sum.with > sum.there * 0.98, say);
    assert.ok(sum.lost < sum.with * 0.03 && longest < 2.2, say);
    assert.ok(sum.solid < sum.with * 0.01, say);
    // They get out of a bus right beside it, and it is the guard that keeps it out of that.
    assert.ok(sum.inside < sum.with * 0.01, say);
    assert.ok(sum.fast < 30, say);
    assert.ok(known.size > 6, `${say}: ${[...known.keys()].join(' ')}`);
  }
});

test('one take goes on with them from the front door into the car and down the drive', () => {
  const next = trip({ by: 'car' }), who = whoIs('person:1000'), kinds = new Set();
  let rig, focus, stage, began;
  while ((stage = next())) {
    const actor = who(stage);
    if (!rig) {
      if (stage.t < 6) continue;
      focus = new Focus(new Subject(actor), who);
      [rig, began] = [voyage(focus, 5, { opening: 'along', length: 40, holds: true }), stage.t];
    }
    if (!rig.at(stage, stage.t - began, stage.t > began ? 1 / 30 : 0)) break;
    kinds.add(rig.subject.actor.kind);
  }
  assert.deepEqual([...kinds], ['walker', 'car']);
  assert.ok(stage.t - began > 25, 'over after ' + (stage.t - began).toFixed(1));
});

test('in every part of a trip there are several ways to film it, and all of them show who it is about', () => {
  for (const by of Object.keys(trips)) {
    const next = trip({ by }), last = new Map(), running = [], tried = new Map(), known = new Shown();
    let leg, since = 0;
    for (let stage = next(); stage; stage = next()) {
      const { t, actors, outings: [one] } = stage, paceOf = (key) => last.get(key)?.pace;
      for (const { key, x, z } of actors) {
        const was = last.get(key);
        last.set(key, { x, z, pace: was ? { vx: (x - was.x) * 30, vz: (z - was.z) * 30 } : undefined });
      }
      if (one.leg !== leg) [leg, since] = [one.leg, t];
      // Two seconds into each part of it, and twelve.
      if (paceOf(whoIs(one.key)(stage)?.key) && [2, 12].some((s) => Math.abs(t - since - s) < 0.016)) {
        const offers = tripOffers(stage, one, paceOf, known);
        assert.ok(offers.length >= (leg.startsWith('waiting') ? 1 : goingIn(stage) ? 0 : 3), `${by}, ${leg}: ${offers.length}`);
        for (const offer of offers) {
          assert.ok(offer.story && offer.about === one.key && offer.where, offer.rig);
          running.push({ name: `${by}, ${leg}: ${offer.rig}`, short: offer.rig, rig: offer.make(112 + running.length), began: t, frames: 0, lost: 0 });
        }
      } else if (!whoIs(one.key)(stage)) assert.equal(tripOffers(stage, one, paceOf, known).length, 0, leg);
      for (const take of running) if (!take.over) {
        const age = t - take.began, picture = age < 6 && take.rig.at(stage, age, age > 0.001 ? 1 / 30 : 0);
        if (!picture) {
          take.over = true;
          if (take.frames) tried.set(take.short, (tried.get(take.short) ?? 0) + 1);
          // A garden may be flown over before they are there, and to get into a bus takes a moment.
          if (take.frames && take.short !== 'garden') assert.ok(take.lost < Math.max(12, take.frames * 0.25), `${take.name} lost them for ${take.lost} of ${take.frames}`);
          continue;
        }
        const actor = whoIs(one.key)(stage), focus = actor && new Focus(new Subject(actor));
        focus?.follow(stage);
        take.frames++;
        if (focus && !(picture.hide && picture.hide === actor)) take.lost += !seen(focus, picture.camera);
      }
    }
    for (const rig of ['along', 'aloft', 'close']) assert.ok(tried.get(rig) > 4, `${by}: ${rig} ${tried.get(rig)}`);
  }
});

test('what one must not miss of a trip is worth more than the way in between', () => {
  for (const leg of ['getting in', 'parking', 'parking at home', 'walking home']) assert.ok(worths[leg] > worths.riding && worths[leg] > worths['riding home'], leg);
  assert.equal(worths.inside, 0);
});

test('the star stays the star until they are home, and the next one is somebody else', () => {
  const abroad = new Abroad(), next = trip({ by: 'car' }), others = [['person:7', 'bike'], ['person:8', 'car']].map(([key, by], i) => ({
    key, who: 7 + i, by, to: 'lidl', leg: 'getting in', since: 0, ride: undefined, own: undefined, x: trips.foot.door.x, z: trips.foot.door.z, home: trips.foot.door,
  }));
  const extras = others.map(({ key, x, z }) => ({ key, kind: 'walker', x, z, angle: 0, length: 0.44, width: 0.5, mesh: [], y: 0, lift: 0 }));
  const about = (stage) => {
    const offers = [];
    abroad.offers(stage, offers, () => ({ vx: 1, vz: 0 }));
    return new Set(offers.filter(({ story, about }) => story && about.startsWith('person')).map(({ about }) => about));
  };
  let first = true, stage;
  for (let at = next(); at; at = next()) {
    stage = first ? at : { ...at, outings: [...others, ...at.outings], actors: [...at.actors, ...extras] };
    first = false;
    const told = about(stage);
    // Not while they are inside: then there is time to look at somebody else.
    if (at.outings[0].leg === 'inside') break;
    assert.deepEqual([...told], goingIn(at) ? [] : ['person:1000'], at.outings[0].leg);
  }
  // Home again. Whoever goes by something else is next.
  assert.deepEqual([...about({ ...stage, outings: others, actors: extras })], ['person:7']);
});

// One film more or less is lost to a hedge or a bend: it is what most of them do that counts.
test('the director stays with a trip, and comes back to it after a siren', () => {
  const films = [1, 2, 3, 4, 5, 6].map(filmed), stays = films.filter(({ theirs, total }) => theirs > total * 0.55);
  assert.ok(stays.length >= 4, films.map(({ theirs, total, about }) => `${theirs} of ${total}: ${about.join(', ')}`).join('\n'));
  for (const { about } of stays) {
    const other = about.findIndex((whom) => whom !== 'person:1000' && whom !== 'still');
    assert.ok(other < 0 || about.slice(other).includes('person:1000'), about.join(', '));
  }
});
function filmed(seed) {
  const home = at('avenue', 600), director = new StreetDirector(seed), next = trip({ by: 'car', home, inside: 4 }), about = [];
  // The film is there already.
  director.operator.begin({ x: home.door.x + 12 * Math.cos(home.door.angle), z: home.door.z + 12 * Math.sin(home.door.angle), height: land(home.door.x, home.door.z) + 7, angle: 0, pitch: 0.2, tele: 1 });
  const police = { key: 'police:1', kind: 'car', service: 'police', signal: true, x: -100, z: 0, angle: 0, length: 5, width: 2, mesh: [], y: 0, lift: 0 };
  let total = 0, theirs = 0, eye;
  for (let stage = next(); stage; stage = next()) {
    // Who films it gets ready what the camera must not run into: see lib/street/film.ts.
    if (eye) space.tend(eye.x, eye.z);
    const { t } = stage, siren = t > 60 && t < 75;
    if (siren) police.x = -100 + (t - 60) * 14;
    const cue = director.frame({ ...stage, near: () => true, actors: siren ? [...stage.actors, police] : stage.actors }, true);
    if (cue.next) director.cut(t);
    eye = cue.moving?.camera ?? eye;
    const whom = director.shot === 'still' ? 'still' : director.take?.about;
    if (whom !== about.at(-1)) about.push(whom);
    total++;
    theirs += whom === 'person:1000';
  }
  return { theirs, total, about };
}

test('no take begins with somebody who is on their way in at a door', () => {
  const { x, z, angle } = lidl.door, person = { key: 'person:1', kind: 'walker', mesh: [], x: x + 2 * Math.cos(angle), z: z + 2 * Math.sin(angle), y: 0, angle: angle + Math.PI };
  const offered = (guided, leg) => {
    const one = { key: 'person:1', who: 1, by: 'foot', to: 'lidl', leg, x: person.x, z: person.z };
    return tripOffers({ t: 1, ahead: 0, actors: [Object.assign(person, { guided })], space, trips: [], outings: [one], now: 0, light: 'day' }, one, () => ({ vx: -1, vz: -0.7 }), new Shown());
  };
  assert.ok(offered(false, 'walking there').length > 2);
  assert.equal(offered(true, 'walking there').length, 0);
  // Out of it they may be met.
  assert.ok(offered(true, 'walking back').length > 2);
});
