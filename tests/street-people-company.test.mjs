import test from 'node:test';
import assert from 'node:assert/strict';
import { People, places } from '../lib/street/people.ts';
import { LIFT, lifted, spillAt } from '../lib/street/people/fetch.ts';
import { links, nodes } from '../lib/street/people/paths.ts';
import { struck } from '../lib/street/people/company.ts';
import { taken } from '../lib/street/people/doors.ts';
import { DO, outdoors } from '../lib/street/people/person.ts';
import { legOf } from '../lib/street/people/way.ts';
import { POSE, loadOf } from '../lib/street/who.ts';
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

test('what lies in the road is fetched by those nearby, one each, and taken indoors', () => {
  const people = new People(0), { loose } = people.scene;
  const kerb = spillAt(0), crates = [0, 1, 2].map((i) => ({ key: 'cargo:0:' + i, x: kerb.x + 5 + i * 0.5, z: kerb.z + i * 1.6, angle: 0 }));
  const by = new Map(), done = new Map();
  for (const t of play(people, 0, 160)) {
    if (t < 30) continue;
    if (!by.size && !loose.size && !done.size) for (const load of crates) loose.set(load.key, { load, since: t });
    for (const load of crates) {
      const thing = loose.get(load.key);
      if (!thing) {
        if (by.has(load.key) && !done.has(load.key)) done.set(load.key, t);
        continue;
      }
      const { worker, carried } = thing;
      if (carried === undefined) continue;
      if (!by.has(load.key)) {
        by.set(load.key, worker.index);
        assert.ok(off(worker, load) < 1.5, 'picked up from ' + off(worker, load));
      }
      assert.equal(worker.task, thing);
      assert.equal(worker.load, POSE.crate);
      // Bent over it first, and then upright with it. Never with a pizza box in their hands.
      const { step } = worker.body, age = t - carried;
      if (worker.state === DO.fetch && age < LIFT / 2) assert.equal(step, POSE.heave);
      else if (age > LIFT) assert.equal(loadOf(step), POSE.crate);
      if (t > carried + LIFT) assert.ok(worker.speed <= 1.45);
    }
  }
  assert.equal(done.size, 3, done.size + ' brought in');
  assert.ok(new Set(by.values()).size >= 2);
  assert.ok(Math.max(...done.values()) < 30 + 120, 'the last after ' + Math.max(...done.values()));
  assert.ok(people.list.every((p) => !p.task));
});

test('a crate stays on the ground until somebody has hold of it, and then comes up without a jerk', () => {
  assert.equal(lifted(0), 0);
  assert.equal(lifted(LIFT * 0.15), 0);
  assert.equal(lifted(LIFT), 1);
  assert.equal(lifted(60), 1);
  for (let t = 0; t < LIFT; t += 1 / 30) {
    const step = lifted(t + 1 / 30) - lifted(t);
    assert.ok(step >= 0 && step < 0.09, 'by ' + step);
  }
});

test('whoever finds the crate gone does something else', () => {
  const people = new People(0), { loose } = people.scene, kerb = spillAt(0);
  let gone;
  for (const t of play(people, 0, 90)) {
    if (t > 30 && !loose.size && !gone) loose.set('cargo:1', { load: { key: 'cargo:1', x: kerb.x + 5, z: kerb.z, angle: 0 }, since: t });
    const worker = people.list.find((p) => p.task);
    // Just as they get there.
    if (worker?.state === DO.fetch && !gone) {
      loose.clear();
      gone = worker;
    }
  }
  assert.ok(gone);
  assert.ok(!gone.task && gone.state !== DO.fetch && (!outdoors(gone) || places[gone.goal].kind !== 'spill'));
});

test('with everybody carrying their shopping, somebody goes after a while and keeps the bag', () => {
  const people = new People(0), { loose } = people.scene, kerb = spillAt(0);
  let since, went, worker;
  for (const t of play(people, 0, 160)) {
    if (t < 30) continue;
    if (since === undefined) {
      since = t;
      loose.set('cargo:1', { load: { key: 'cargo:1', x: kerb.x + 5, z: kerb.z, angle: 0 }, since });
    }
    if (!worker) for (const p of people.list) if (!p.load) p.load = POSE.bag;
    worker ??= people.list.find((p) => p.task);
    if (!worker) continue;
    went ??= t;
    if (worker.load === POSE.crate) loose.clear();
    else assert.equal(worker.load, POSE.bag);
    if (!loose.size && !worker.task) break;
  }
  assert.ok(went - since > 14, 'gone for after ' + (went - since));
  assert.ok(!loose.size && !worker.task, 'never picked up');
  assert.equal(worker.load, POSE.bag);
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

test('a crate that somebody drops lies there until the next one has picked it up', () => {
  const people = new People(0), { loose } = people.scene, kerb = spillAt(0);
  let first, next, when;
  for (const t of play(people, 0, 200)) {
    if (t > 30 && !loose.size && !first) loose.set('cargo:1', { load: { key: 'cargo:1', x: kerb.x + 5, z: kerb.z, angle: 0 }, since: t });
    const thing = loose.get('cargo:1');
    if (!first && thing?.carried !== undefined) {
      first = thing.worker;
      Object.assign(first.body, { reaction: 'impact', shock: 1 });
      struck(first, people.scene);
      assert.ok(first.state === DO.hurt && !first.task && thing.worker === undefined && thing.carried === undefined);
      Object.assign(first.body, { reaction: undefined, shock: 0 });
    } else if (first && thing?.worker) {
      next = thing.worker;
      // Not carried by somebody who is still on the way there, or indoors.
      if (thing.carried === undefined) assert.ok(next.load !== POSE.crate);
      else {
        when = t;
        assert.ok(outdoors(next) && off(next, thing.load) < 1.5);
        break;
      }
    }
  }
  assert.ok(first && next && next !== first && when, 'and the next one does pick it up');
});
