import test from 'node:test';
import assert from 'node:assert/strict';
import { People } from '../lib/street/people.ts';
import { goesAlong, waitsFor } from '../lib/street/people/company.ts';
import { links, nodes } from '../lib/street/people/paths.ts';
import { taken } from '../lib/street/people/doors.ts';
import { DO } from '../lib/street/people/person.ts';
import { legOf } from '../lib/street/people/way.ts';
import { POSE, isChild } from '../lib/street/who.ts';
import { quiet } from './helpers/quiet.mjs';

const RATE = 15;
function* play(people, from, seconds, road = []) {
  const physics = { ...quiet(road), traffic: road, turn: (_, dt) => dt };
  for (let i = 0; i <= seconds * RATE; i++) {
    people.step(from + i / RATE, [], (from + i / RATE) * 1000, physics);
    yield from + i / RATE;
  }
}
const off = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// How far a place is from the nearest pavement.
const astray = ({ x, z }) => Math.min(...links.filter((l) => l.way === 'walk').map(({ from, to, length }) => {
  const a = nodes[from], b = nodes[to], u = (b.x - a.x) / length, w = (b.z - a.z) / length;
  const on = Math.max(0, Math.min(length, (x - a.x) * u + (z - a.z) * w));
  return Math.hypot(x - a.x - u * on, z - a.z - w * on);
}));

test('two who know each other stop on the pavement, face each other, take turns and go on', () => {
  const people = new People(0), talks = new Map();
  for (const t of play(people, 0, 400)) for (const p of people.list) {
    if (p.state !== DO.chat) continue;
    const other = people.list[p.friend];
    if (other.state !== DO.chat || t - p.since < 1.5 || p.until - t < 1.5) continue;
    assert.equal(other.friend, p.index);
    assert.ok(off(p, other) > 0.5 && off(p, other) < 2, `${off(p, other)} m apart`);
    assert.equal(legOf(p).way, 'walk');
    assert.ok(Math.cos(p.facing - other.facing) < -0.8, 'they look past each other');
    assert.notEqual(p.pose, other.pose);
    const key = p.index + ' ' + p.since;
    talks.set(key, (talks.get(key) ?? new Set()).add(p.pose));
  }
  assert.ok(talks.size > 4, talks.size + ' talks');
  assert.ok([...talks.values()].filter((poses) => poses.has(POSE.tell) && poses.has(POSE.listen)).length > 2);
});

test('two who are heard stay until all of it is said, and move their hands when it is their turn', () => {
  const people = new People(0), { scene } = people;
  let p, from, stayed = 0;
  for (const t of play(people, 0, 200)) {
    if (!p) {
      p = people.list.find((o) => o.state === DO.chat && o.until - t > 3 && t - o.since > 2);
      if (p) from = t;
      continue;
    }
    if (t < from + 30) {
      // A dialog of half a minute, by turns of three seconds.
      const [speaker, listener] = Math.floor((t - from) / 3) & 1 ? [p.friend, p.index] : [p.index, p.friend];
      if (scene.talk && t > from + 0.2 && (t - from) % 3 > 0.2) {
        assert.equal(p.state, DO.chat, 'went away in the middle of it');
        assert.equal(p.pose, speaker === p.index ? POSE.tell : POSE.listen);
      }
      scene.talk = { speaker, listener, until: t + 2, last: t > from + 28 };
      stayed = t;
    } else {
      scene.talk = undefined;
      if (t > from + 34) break;
    }
  }
  assert.ok(stayed > from + 29);
  // Unless somebody else has stopped them since.
  assert.ok(p.state !== DO.chat || p.since > from + 30);
});

test('whoever a car knocks over gets off the road and waits there, for the medic if one comes', () => {
  const waited = [false, true].map((helped) => {
    const people = new People(2), road = [];
    let p, since;
    for (const t of play(people, 0, 200, road)) {
      // Somebody in the middle of a road.
      if (!p) {
        p = people.list.find((o) => o.leader < 0 && o.follower < 0 && o.state === DO.walk && legOf(o)?.way === 'zebra' && astray(o) > 2.5);
        if (!p) continue;
        Object.assign(p.body, { reaction: 'impact', shock: 0.9 });
        since = t;
        continue;
      }
      if (since === t - 1 / RATE) assert.equal(p.state, DO.hurt);
      if (t > since + 0.5) Object.assign(p.body, { reaction: undefined, shock: 0 });
      if (p.state !== DO.hurt) return t - since;
      if (t > since + 9) assert.ok(astray(p) < 0.8 && !p.speed, `${astray(p)} m from the pavement`);
      // One who came with a vehicle, and is nobody of these.
      if (helped && t > since + 9) road[0] = { key: 'medic:1', kind: 'walker', minded: true, ownerOf: 'ambulance', x: p.x + 1, z: p.z, vx: 0, vz: 0 };
    }
    return NaN;
  });
  assert.ok(waited[0] > 20 && waited[0] < 32, 'alone for ' + waited[0]);
  assert.ok(waited[1] > 9 && waited[1] < 16, 'with help ' + waited[1]);
});

test('two who wait on the same side of a door stand beside each other, not on one spot', () => {
  const at = (x, z, goal = 3, state = DO.queue) => ({ x, z, goal, state });
  const near = at(0.1, 0), far = at(0.5, 0.2);
  assert.ok(taken(far, 0, 0, [near, far]), 'the one further off stops');
  assert.ok(!taken(near, 0, 0, [near, far]), 'the nearer one goes on to it');
  // Not for somebody at another door, who only walks past, or while they are still far off.
  assert.ok(!taken(far, 0, 0, [at(0.1, 0, 4), at(0.1, 0, 3, DO.walk), far]));
  assert.ok(!taken(at(0.9, 0), 0, 0, [near]));
});

test('a child goes over the road with whoever it is with, and is not left in a doorway', () => {
  const people = new People(0), { list } = people, child = list.find((p) => p.leader >= 0 && isChild(p.who)), adult = list[child.leader];
  let last = 0;
  for (const t of play(people, 0, 600)) {
    last = t;
    if (adult.state !== DO.walk || child.state !== DO.kerb || legOf(child) !== legOf(adult) || off(child, adult) > 5) continue;
    assert.equal(goesAlong(child, list), true);
    assert.equal(goesAlong(adult, list), false, 'the other way round');
  }
  // The doorway by hand: whether that happens is up to them.
  Object.assign(child, { state: DO.leave, goal: -1, x: adult.x + 2, z: adult.z });
  Object.assign(adult, { state: DO.walk });
  assert.equal(waitsFor(adult, list, last), true, 'gone without it');
  child.x += 30;
  assert.equal(waitsFor(adult, list, last), false);
  Object.assign(child, { state: DO.leave, x: adult.x + 2 });
  Object.assign(adult, { state: DO.kerb, since: last - 100 });
  assert.equal(waitsFor(adult, list, last), false, 'they would stand there for ever');
});
