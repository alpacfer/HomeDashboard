// Those on foot out in the town: where they walk, who comes and goes there, the ride on the
// 164, and what somebody on the way to the Lidl does next. The whole trip in the traffic of
// the whole street is in street-people-shopping.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { edgeOf } from '../lib/street/town/creek.ts';
import { circle } from '../lib/street/plan/kongelysvej.ts';
import { People, places } from '../lib/street/people.ts';
import { board, buses, departed, fareTo } from '../lib/street/people/boarding.ts';
import { away } from '../lib/street/people/ground.ts';
import { Router, links, nodeOf, nodes, townNodeOf } from '../lib/street/people/paths.ts';
import { DO, outdoors } from '../lib/street/people/person.ts';
import { town, townPlace } from '../lib/street/people/places.ts';
import { show } from '../lib/street/people/show.ts';
import { townBlocks } from '../lib/street/people/town/blocks.ts';
import { FOLK } from '../lib/street/people/town/folk.ts';
import { stationDoor } from '../lib/street/town/rail.ts';
import { aisles, paths, townNode, townNodes, townPieces, waitingAt } from '../lib/street/people/town/net.ts';
import { begin, end, isOpen, next, patience, tempted, watch } from '../lib/street/people/town/shopping.ts';
import { townRun } from '../lib/street/physics/cars/coaches.ts';
import { STOPS } from '../lib/street/traffic.ts';
import { floor, haltOf, lidl, stops, TRACK } from '../lib/street/town.ts';
import { POSE, isChild, isSenior } from '../lib/street/who.ts';
import { alone } from './helpers/street-people.mjs';

const noon = Date.parse('2026-12-19T12:00:00+01:00');
// With half their size, as ../lib/street/people/ground keeps them.
const blocks = townBlocks.map((b) => ({ x: b.x, z: b.z, length: b.length / 2, width: b.width / 2, c: Math.cos(b.angle), s: Math.sin(b.angle) }));

// The ways along the creek, and what leads there from the end of Kongelysvej, are no higher than the grass.
const onEnd = (x, z) => Math.hypot(x - circle.x, z - circle.z) < 11 || Math.hypot(x + 325.6, z - 2.4) < 14;

test('one can walk from the square to every place in the town, on pavements and zebras', () => {
  const router = new Router(), route = new Int16Array(200);
  for (const name of ['lidl', 'station', 'north', 'south', 'allé', 'lidlStop', 'stationEast', 'kærvangen']) {
    const count = router.find(nodeOf('b5'), townNodeOf(name), route, 0);
    assert.ok(count > 3, name + ' cannot be got to');
  }
  const gardens = new Set([...paths.flatMap((path) => path.nodes), ...aisles, townNode('post')]);
  for (const { from, to, way } of townPieces) {
    const a = townNodes[from], b = townNodes[to], length = Math.hypot(b.x - a.x, b.z - a.z);
    for (let d = 0; d <= length; d += 0.25) {
      const x = a.x + ((b.x - a.x) * d) / length, z = a.z + ((b.z - a.z) * d) / length;
      for (const block of blocks) if (Math.hypot(block.x - x, block.z - z) < 40) assert.ok(away(block, x, z) > 0.24, `${way} at ${x.toFixed(1)}, ${z.toFixed(1)} runs into something`);
      // Off the road, but for the zebras. A garden and the car park are as low as that.
      if (way === 'walk' && !gardens.has(to) && !gardens.has(from)) assert.ok(floor(x, z) > 0.05 || z < -640 || edgeOf(x, z) < 0.2 || onEnd(x, z), `on the road at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
  // Over a road with lights one goes when they say so, and over the others when it is free.
  assert.equal(townPieces.filter((p) => p.way === 'zebra').length, 3);
  assert.ok(townPieces.every((p) => (p.way === 'zebra') === !!p.lights));
  assert.equal(townPieces.filter((p) => p.way === 'road').length, 3);
});

test('in the wing one buys something at the kiosk, and eats a pizza outside while it is hot', () => {
  const from = noon / 1000, did = new Set(), boxed = new Set();
  for (const { people } of alone(2400, { seed: 5, from })) for (const p of people.folk.list) {
    const place = p.goal >= 0 ? places[p.goal] : undefined;
    if (place?.name === 'lago' && p.state === DO.inside) boxed.add(p.index);
    if (place && p.state === DO.visit && ['terrace', 'wingBench'].includes(place.name)) {
      did.add(place.name);
      if (place.name === 'terrace') assert.ok(boxed.has(p.index) && p.pose === POSE.eat, 'with nothing to eat');
      else assert.ok(p.pose === POSE.sit || p.load, 'beside it for no reason');
    }
  }
  assert.deepEqual([...did].sort(), ['terrace', 'wingBench']);
  assert.ok(['kiosk', 'lago'].every((name) => town.some((place) => place.name === name && place.kind === 'door')));
});

test('at a stop there is room for four, none of them on the track or inside of something', () => {
  for (const name of Object.keys(stops)) for (let i = 0; i < 4; i++) {
    const { x, z, angle } = waitingAt(name, i), halt = haltOf(stops[name]);
    assert.ok(floor(x, z) > 0.1, `${name} ${i}`);
    assert.ok(Math.hypot(halt.x - x, halt.z - z) < 7 + TRACK);
    // They look for the bus.
    assert.ok(Math.cos(angle) * (halt.x - x) + Math.sin(angle) * (halt.z - z) > 0);
    for (const block of blocks) assert.ok(away(block, x, z) > 0.1, `${name} ${i}`);
  }
  assert.ok(Math.hypot(places[townPlace('lidl')].x - lidl.door.x, places[townPlace('lidl')].z - lidl.door.z) < 4);
});

test('somebody can be brought in at a door, and whoever goes into the station is given away', () => {
  const people = new People(3), { folk } = people, gone = [];
  folk.gone = (who, p) => gone.push([who, p.index]);
  let p, seen = false, steps = 0;
  for (const { t } of alone(900, { people, from: 0 })) {
    if (!p) {
      p = t > 1 ? folk.bring('station', 47) : undefined;
      if (p) {
        assert.equal(p.who, 47);
        assert.ok(!outdoors(p), 'behind the door yet');
      }
      continue;
    }
    if (outdoors(p) && !seen) {
      seen = true;
      assert.ok(Math.hypot(p.x - stationDoor.x, p.z - stationDoor.z) < 2.5);
      assert.equal(p.body.look, 47);
    }
    if (seen) steps++;
    if (gone.length && steps > 100) break;
  }
  assert.ok(seen, 'they come out');
  assert.ok(gone.length, 'somebody has gone in there');
  for (const [who, index] of gone) {
    assert.ok(who >= 32 && !isChild(who));
    assert.ok(people.list[index].town);
  }
  // They are gone, and the place is not theirs any more.
  const one = folk.list.find((q) => q.state === DO.walk);
  assert.ok(!folk.goneIn(one, places[townPlace('lidl')]));
  assert.ok(folk.goneIn(one, places[townPlace('station')]));
  assert.equal(one.state, DO.away);
  // No more of them than there may be.
  let more = 0;
  while (folk.bring('north')) assert.ok(++more <= FOLK);
});

test('a few are about in the town at any time, up to different things, and never on the square', () => {
  const goals = new Set(), looks = new Set();
  let most = 0, least = Infinity;
  for (const { t, people } of alone(900, { seed: 5 })) {
    const out = people.folk.list.filter(outdoors);
    if (t > 60) [most, least] = [Math.max(most, out.length), Math.min(least, out.length)];
    for (const p of out) {
      assert.ok(p.x < -170, 'on the square');
      looks.add(p.who);
      if (p.goal >= 0) goals.add(places[p.goal].name);
    }
    assert.equal(new Set(out.map((p) => p.who)).size, out.length, 'two who look the same');
  }
  assert.ok(least >= 1 && most <= FOLK, `${least} to ${most}`);
  assert.ok(goals.size >= 4 && looks.size >= 8, `${[...goals]}, ${looks.size}`);
});

// A 164 that stands where a test puts it.
const coach = (stop, now, { home = false, at, asked } = {}) => {
  const { x, z, angle } = stop, run = townRun('bus:164:test', home);
  Object.assign(run, { at, asked, opens: now - 3000, closes: now + 9000 }, at && { next: at });
  return { line: '164', direction: home ? 'east' : 'west', due: now, realtime: true, x: x - 6 * Math.cos(angle), z: z - 6 * Math.sin(angle), angle, town: run, docked: false };
};

test('whoever rides has the bus halt where they want to get off, and is where it is', () => {
  const people = new People(0), { list, scene } = people;
  for (const _ of alone(1, { people })) void _;
  const p = list[0], halt = haltOf(stops.lidl), bus = coach(halt, 0);
  bus.town.next = 'stationWest';
  p.fare = fareTo('lidl');
  board(p, bus.town);
  buses(list, [bus], 0, scene);
  assert.equal(p.state, DO.ride);
  assert.deepEqual([p.x, p.z], [bus.x, bus.z]);
  assert.equal(bus.town.asked, undefined, 'not at the one before');
  bus.town.next = 'lidl';
  buses(list, [bus], 0, scene);
  assert.equal(bus.town.asked, 'lidl');
  // The doors are open: off they get, at the door in the middle.
  bus.town.at = 'lidl';
  bus.town.opens = -4000;
  bus.town.closes = 8000;
  buses(list, [bus], 0, scene);
  assert.equal(p.state, DO.alight);
  assert.ok(Math.hypot(p.x - bus.x, p.z - bus.z) < 5 && Math.hypot(p.spotX - p.x, p.spotZ - p.z) < 2.5);
  // Somebody whom it takes past the last stop is out of the picture with it, and whoever
  // was on the step when it drove off is on it.
  const q = list[1];
  q.goal = townPlace('stationEast');
  q.state = DO.board;
  q.tries = -1;
  q.fare = fareTo('square');
  q.fare.run = bus.town;
  departed(q, [], scene.time);
  assert.equal(q.state, DO.ride);
});

test('the Lidl is open from seven to ten, and lets nobody in shortly before', () => {
  const at = (hour, minutes = 0) => isOpen(noon + ((hour - 12) * 60 + minutes) * 6e4);
  assert.deepEqual([at(6, 59), at(7), at(12), at(21, 25), at(21, 35), at(22, 5), at(23)], [false, true, true, true, false, false, false]);
});

test('somebody whose fridge is empty goes for a bus that they can still get, and nobody else', () => {
  const people = new People(0), { list, scene, outings } = people;
  for (const _ of alone(1, { people })) void _;
  const p = list.find((q) => !q.rides && q.leader < 0 && q.follower < 0);
  Object.assign(p, { x: STOPS.west.x + 20, z: STOPS.west.z, load: POSE.walk, task: undefined, pace: 1.4 });
  p.need.fill(1);
  scene.trading = true;
  scene.expected = 60;
  scene.wet = true;
  assert.equal(tempted(p, scene, outings), 'bus');
  for (const [what, set, back] of [
    ['no bus', () => (scene.expected = Infinity), () => (scene.expected = 60)],
    ['too late for it', () => (scene.expected = 12), () => (scene.expected = 60)],
    ['a long time to go', () => (scene.expected = 300), () => (scene.expected = 60)],
    ['shut', () => (scene.trading = false), () => (scene.trading = true)],
    ['hands full', () => (p.load = POSE.bag), () => (p.load = POSE.walk)],
    ['nothing needed', () => p.need.fill(0.1), () => p.need.fill(1)],
  ]) {
    set();
    assert.ok(!tempted(p, scene, outings), what);
    back();
  }
  // In dry weather one can walk as well, but only one of them at a time does.
  scene.wet = scene.night = false;
  scene.expected = Infinity;
  p.need.fill(2);
  Object.assign(p, { who: list.find((q) => !isChild(q.who) && !isSenior(q.who)).who });
  assert.equal(tempted(p, scene, outings), 'foot');
  assert.equal(tempted(p, scene, [{ from: 'square', by: 'foot' }]), undefined);
  scene.wet = true;
  assert.equal(tempted(p, scene, outings), undefined);
  scene.expected = 60;
  begin(p, 'bus', scene, outings);
  assert.equal(outings.length, 1);
  assert.equal(outings[0].key, p.body.key);
  assert.equal(places[next(p, scene)].stop, 'west');
  assert.equal(p.fare.to, 'lidl');
  assert.ok(patience(p) < 200);
  // The bus has not come: they think better of it.
  scene.time += 400;
  assert.equal(next(p, scene), -1);
  end(p, outings);
  assert.ok(!p.outing && !outings.length);
});

test('with their shopping done they wait for the bus, and walk home if none comes', () => {
  const people = new People(0), { list, scene, outings } = people, legs = [];
  let p, last, home = false;
  for (const { t } of alone(2600, { people, rate: 10 })) {
    if (t < 1) continue;
    if (!p) {
      p = list.find((q) => !q.rides && q.leader < 0 && q.follower < 0 && places[q.home]?.kind === 'door');
      const door = places[townPlace('lidl')];
      begin(p, 'bus', scene, outings);
      Object.assign(p, { state: DO.inside, goal: door.index, since: t, until: t + 5, x: door.inX, z: door.inZ, tries: 0, bike: undefined });
      p.outing.leg = 'walking there';
      watch(p, scene);
    }
    if (p.outing && p.outing.leg !== legs.at(-1)) legs.push(p.outing.leg);
    if (last && outdoors(p)) assert.ok(Math.hypot(p.x - last.x, p.z - last.z) < 0.4, `jumps at ${t}`);
    last = { x: p.x, z: p.z };
    if (!p.outing) {
      home = p.state === DO.inside && p.goal === p.home;
      break;
    }
  }
  assert.deepEqual(legs, ['inside', 'walking back', 'waiting there', 'walking home']);
  assert.ok(home, 'and are at home in the end');
});

test('somebody who has been shopping is seen with their bag', () => {
  const people = new People(0), p = people.folk.list[0];
  for (const _ of alone(1, { people })) void _;
  const { scene } = people, node = nodes[links.find((l) => l.way === 'walk' && l.from > nodeOf('b5')).from];
  Object.assign(p, { state: DO.walk, x: node.x, z: node.z, speed: 1.2, aimX: 1, aimZ: 0, load: POSE.bag, goal: town[0].index });
  scene.dt = 1 / 15;
  show(p, scene, 0, true);
  assert.equal(p.body.step, POSE.bag);
  assert.ok(Math.abs(p.body.x - p.x - 0.08) < 1e-9 && !p.body.guided);
});
