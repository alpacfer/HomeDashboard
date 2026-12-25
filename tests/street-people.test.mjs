import test from 'node:test';
import assert from 'node:assert/strict';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { interact, neighbourhood, populationOf, traffic } from '../lib/street/model.ts';
import { StreetPhysics } from '../lib/street/physics.ts';
import { People, places } from '../lib/street/people.ts';
import { away } from '../lib/street/people/ground.ts';
import { DO, outdoors } from '../lib/street/people/person.ts';
import { streetBuses } from '../lib/street/traffic.ts';
import { isChild } from '../lib/street/who.ts';

const RATE = 15;
// The people by themselves, on an empty street where everybody gets where they mean to.
function* alone(seconds, { seed = 0, night = false, wet = false, from = 0, rate = RATE, people = new People(seed) } = {}) {
  for (let i = 0; i <= seconds * rate; i++) {
    const t = from + i / rate;
    people.step(t, [], t * 1000, undefined, night, wet);
    yield { t, people, list: people.list };
  }
}
const track = (run) => {
  const seen = [];
  for (const { list } of run) seen.push(list.map((p) => [p.state, p.goal, p.x, p.z]));
  return seen;
};

test('among cars and buses nobody appears or vanishes in the open, jumps, or goes through a thing', () => {
  const fixtures = [];
  neighbourhood(false, fixtures);
  // By a door, off a bus, a bicycle or out of a car, or at the far end of the street.
  const gate = (x, z, buses, road) => road.some((o) => (o.kind === 'bike' || o.kind === 'car') && Math.hypot(o.vx, o.vz) < 0.3 && Math.hypot(x - o.x, z - o.z) < 1.5) ||
    places.some((p) => (p.kind === 'door' && Math.hypot(x - p.inX, z - p.inZ) < 0.6) || (p.kind === 'edge' && Math.hypot(x - p.x, z - p.z) < 2.5)) ||
    buses.some((b) => Math.abs((x - b.x) * Math.cos(b.angle) + (z - b.z) * Math.sin(b.angle)) < 6 && Math.abs((z - b.z) * Math.cos(b.angle) - (x - b.x) * Math.sin(b.angle)) < 1.5);
  let came = 0, went = 0;
  for (const seed of [0, 8]) {
    const physics = new StreetPhysics(), data = demoTransitData(0);
    let trips = [], last;
    for (let i = 0; i < 80 * 30; i++) {
      const t = i / 30, now = t * 1000;
      trips = streetBuses(data, now, trips, t);
      interact(physics, t, traffic(t, trips, false, seed, now, physics), fixtures);
      const { list, scene } = populationOf(physics), seen = new Map();
      for (const p of list) {
        if (!outdoors(p)) continue;
        const { x, z, shock = 0, guided } = p.body, at = `${seed}@${t.toFixed(2)} person ${p.index} at ${x.toFixed(1)}, ${z.toFixed(1)}`;
        seen.set(p.index, { x, z });
        const before = last?.get(p.index);
        if (before) assert.ok(Math.hypot(x - before.x, z - before.z) < 0.12 || shock > 0.02 || p.body.reaction, at + ' jumps');
        else if (last && ++came) assert.ok(gate(x, z, trips, physics.road), at + ' comes from nowhere');
        if (!guided && !shock) for (const block of scene.ground.around(x, z)) assert.ok(away(block, x, z) > -0.05, at + ' is inside something');
      }
      if (last) for (const [index, { x, z }] of last) if (!seen.has(index) && ++went) assert.ok(gate(x, z, trips, physics.road), `${seed}@${t.toFixed(2)} person ${index} vanishes at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      last = seen;
    }
  }
  assert.ok(came > 12 && went > 12, `${came} came and ${went} went`);
});

test('everybody has something to do, and not the same as the last time or as the others', () => {
  const visits = new Map(), states = new Set();
  let chats = 0;
  const last = new Map();
  for (const { list } of alone(900)) for (const p of list) {
    states.add(p.state);
    if (p.state === DO.chat && last.get(p.index) !== DO.chat) chats++;
    last.set(p.index, p.state);
    // Whoever is not in the street, because their bicycle or their car is not.
    if (p.goal < 0) continue;
    if (p.state !== DO.visit && p.state !== DO.inside && p.state !== DO.away) continue;
    const been = visits.get(p.index) ?? [];
    if (been.at(-1) !== p.goal) been.push(p.goal);
    visits.set(p.index, been);
  }
  for (const state of ['walk', 'kerb', 'enter', 'inside', 'leave', 'settle', 'visit', 'rise', 'chat', 'away']) assert.ok(states.has(DO[state]), 'nobody has ' + state);
  assert.ok(chats > 8, chats + ' stopped to talk');
  const kinds = new Set([...visits.values()].flat().map((i) => places[i].name));
  assert.ok(kinds.size >= 10, [...kinds].join());
  // The children go where the others go.
  assert.ok(new Set([...visits.values()].map((been) => been.join())).size > 32);
  for (const been of visits.values()) for (let i = 1; i < been.length; i++) assert.notEqual(been[i], been[i - 1]);
  assert.ok([...visits.values()].filter((been) => been.length > 2).length > 25);
});

test('the same street has the same people, and another one has a day of its own', () => {
  const one = track(alone(60, { seed: 5 }));
  assert.deepEqual(track(alone(60, { seed: 5 })), one);
  assert.notDeepEqual(track(alone(60, { seed: 6 })).at(-1), one.at(-1));
});

test('there are fewer about at night and in the rain, and nobody sits out in it', () => {
  const about = (options) => {
    let sum = 0, frames = 0, sitting = 0;
    for (const { t, list } of alone(240, options)) {
      if (t < 120) continue;
      frames++;
      sum += list.filter(outdoors).length;
      sitting += list.filter((p) => p.state === DO.visit && places[p.goal].kind === 'seat').length;
    }
    return { count: sum / frames, sitting };
  };
  const day = about({}), night = about({ night: true }), rain = about({ wet: true });
  assert.ok(day.count > 18 && day.count < 27, 'by day ' + day.count);
  assert.ok(night.count > 6 && night.count < 0.75 * day.count, 'at night ' + night.count);
  assert.ok(rain.count < 0.9 * day.count, 'in the rain ' + rain.count);
  assert.ok(day.sitting > 0);
  assert.equal(rain.sitting, 0);
});

test('a child is never out alone', () => {
  let pairs = 0;
  const since = new Map();
  for (const { t, list } of alone(400)) for (const p of list) {
    if (!isChild(p.who)) continue;
    assert.ok(p.leader >= 0);
    const other = list[p.leader], beside = outdoors(p) && outdoors(other) && Math.hypot(p.x - other.x, p.z - other.z) < 9;
    if (beside) pairs++;
    if (!outdoors(p) || beside) since.set(p.index, t);
    // The other one may be through a door already.
    assert.ok(t - (since.get(p.index) ?? t) < 15, `child ${p.index} alone at ${t}`);
  }
  assert.ok(pairs > 1000);
});

test('after a jump of the clock everybody goes on from where they were', () => {
  const people = new People(3);
  let before;
  for (const { list } of alone(60, { people })) before = list.map(({ x, z, state }) => [x, z, state]);
  for (const from of [4000, 20]) {
    people.step(from, [], from * 1000);
    people.list.forEach(({ x, z, state }, i) => assert.ok(Math.hypot(x - before[i][0], z - before[i][1]) < 0.2 && state === before[i][2]));
    let moved = 0;
    const at = people.list.map(({ x, z }) => [x, z]);
    for (const { list } of alone(20, { people, from })) moved = list.filter((p, i) => Math.hypot(p.x - at[i][0], p.z - at[i][1]) > 4).length;
    assert.ok(moved > 6, moved + ' went on');
    before = people.list.map(({ x, z, state }) => [x, z, state]);
  }
});

test('hours later there are as many about as at first, and nobody has got stuck', () => {
  for (const seed of [0, 11]) {
    const since = new Map();
    let sum = 0, frames = 0;
    for (const { t, list } of alone(3 * 3600, { seed, rate: 10 })) {
      if (t > 3 * 3600 - 900) {
        frames++;
        sum += list.filter(outdoors).length;
      }
      for (const p of list) {
        const last = since.get(p.index);
        if (!last || last.state !== p.state || Math.hypot(last.x - p.x, last.z - p.z) > 1) since.set(p.index, { state: p.state, x: p.x, z: p.z, t });
        else if (outdoors(p)) assert.ok(t - last.t < 100, `${seed}@${t.toFixed(0)} person ${p.index} stands at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} for ever in state ${p.state}`);
      }
    }
    assert.ok(sum / frames > 20, `${sum / frames} about`);
  }
});
