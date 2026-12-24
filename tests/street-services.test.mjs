// Who comes when something goes wrong. All of them come by road and work on foot, so
// most of this is played in the whole street, with everybody else in the way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Services } from '../lib/street/services.ts';
import { ashore, helper, round, stayAshore, stroll } from '../lib/street/services/afoot.ts';
import { diagnosis, foot, getIn, getOut } from '../lib/street/services/breakdowns.ts';
import { leave, respond } from '../lib/street/services/calls.ts';
import { carry, fetch } from '../lib/street/services/crates.ts';
import { createCall, createJob } from '../lib/street/services/jobs.ts';
import { chassis, garage } from '../lib/street/chassis.ts';
import { createDriver } from '../lib/street/physics/cars/driver.ts';
import { choices } from '../lib/street/physics/cars/network.ts';
import { CROSS, CUT, EAST, chainage } from '../lib/street/traffic.ts';
import { live } from './helpers/road.mjs';

// Somebody who drives along in the middle of the picture, with nobody close.
const passing = ({ drivers }) => drivers.find((d) => d.state && !d.duty && !d.apart && !d.legs && d.speed > 4 && !d.broken &&
  Math.abs(d.state.z) < 60 && d.way.gates.every((g) => d.at > g.clear || d.at < g.line - 30));
// Hit it so hard that this is what has become of it.
const hit = (street, d, t, speed) => {
  d.state.body.impactSpeed = speed;
  street.services.update(t, street.physics);
};
// That nobody is lifted, set down or beamed about. Give it the frame, every frame.
function watchful() {
  const last = new Map();
  return (street, t) => {
    const { fleet } = street.physics;
    const check = (key, x, z, most) => {
      const was = last.get(key);
      if (was && was.t > t - 0.05) assert.ok(Math.hypot(x - was.x, z - was.z) < most, `${key} moves ${Math.hypot(x - was.x, z - was.z).toFixed(2)} m in a frame at ${t.toFixed(1)}`);
      last.set(key, { x, z, t });
    };
    for (const d of fleet.drivers) if (d.state) {
      check(d.key, d.state.x, d.state.z, 0.95);
      if (d.duty) assert.ok(!d.state.lift, `${d.key} is off the ground`);
    }
    for (const { hand } of street.services.jobs.values()) if (hand) check(hand.key, hand.x, hand.z, 0.4);
    for (const { crew } of street.services.calls.values()) if (crew) check(crew.key, crew.x, crew.z, 0.4);
  };
}

test('a driver whose car has a small dent gets out, puts it right and drives on in the same car', () => {
  const watch = watchful();
  let d, job, out = false, back = 0;
  live(3, 90, (fleet, t, street) => {
    watch(street, t);
    if (!d) {
      if (t < 4 || !(d = passing(fleet))) return false;
      hit(street, d, t, 8);
      job = street.services.jobs.get(d.key);
      assert.ok(job && !job.severe && d.broken);
      return false;
    }
    if (job.hand) {
      out = true;
      assert.ok(Math.hypot(job.hand.x - d.state.x, job.hand.z - d.state.z) < 6, 'they stay by the car');
    }
    if (!d.broken) back ||= t;
    return back && d.speed > 2;
  });
  assert.ok(out && back, 'mended');
  assert.ok(!d.gone && d.speed > 2 && d.woes === 1);
});

test('a wreck is fetched by a truck that comes through the traffic, up on its bed, with its driver', () => {
  let done = 0;
  for (const seed of [1, 4]) {
    const watch = watchful();
    let d, call, truck, roped = false, aboard = 0, up = 0;
    live(seed, 230, (fleet, t, street) => {
      watch(street, t);
      const { services } = street;
      if (!d) {
        if (t < 4 || !(d = passing(fleet))) return false;
        hit(street, d, t, 14);
        assert.ok(services.jobs.get(d.key).severe);
        return false;
      }
      if (!call) {
        call = [...services.calls.values()].find((c) => c.target === d);
        if (!call) return false;
        truck = call.unit;
        assert.ok(garage.tow.includes(truck.paint) && fleet.drivers.includes(truck), 'it is one of the traffic');
        assert.ok(Math.max(Math.abs(truck.state?.x ?? 999), Math.abs(truck.state?.z ?? 999)) > 100 || truck.at > 5);
      }
      if (d.cable) {
        roped = true;
        assert.ok(Math.abs(d.speed) < 1.2, 'the rope is slow');
      }
      if (call.loaded !== undefined) {
        assert.equal(call.loaded, d.paint, 'the same car');
        assert.ok(d.gone && call.up >= up);
        up = call.up;
        if (call.phase === 'leave' && truck.speed > 2) aboard ||= t;
      }
      // Nobody came near it, and it was got going by itself: that happens too.
      return aboard > 0 || (!d.broken && !d.gone);
    });
    if (!aboard) continue;
    done++;
    assert.ok(roped && up === 1);
  }
  assert.ok(done, 'one of the two at least is fetched');
});

test('whoever drives as one should not is stopped and spoken to, and is wiser after it', () => {
  let stopped = 0, d, before;
  const watch = watchful();
  live(5, 200, (fleet, t, street) => {
    watch(street, t);
    const { calls } = street.services;
    for (const call of calls.values()) {
      if (call.role !== 'police') continue;
      assert.ok(call.unit.duty.role === 'police' && fleet.drivers.includes(call.unit));
      if (call.phase !== 'attend' || !call.target?.state) continue;
      if (d !== call.target) {
        d = call.target;
        before = d.nerve;
        assert.ok(Math.abs(d.speed) < 0.5, 'they have stopped for it');
      }
      if (call.returning) stopped++;
    }
    if (!calls.size && t > 5) {
      const one = passing(fleet);
      if (one) Object.assign(one, { sinned: t, watched: 1, nerve: Math.min(one.nerve, 0.7) });
    }
    return stopped > 0;
  });
  assert.ok(stopped, 'somebody was given a talking-to');
  assert.ok(d.nerve < before && d.chased === 0);
});

test('a medic comes to somebody who was hurt, by ambulance, and goes back to it', () => {
  let call, seen = 0, away = 0;
  const watch = watchful();
  live(2, 200, (fleet, t, street, i) => {
    watch(street, t);
    const { services, physics } = street;
    if (!call) {
      if (t < 6 || i % 15) return false;
      const d = passing(fleet);
      if (!d) return false;
      physics.impact = { angle: 0, x: d.state.x, z: d.state.z, speed: 9, time: t, a: d.key, b: 'nobody' };
      services.next = 0;
      services.update(t, physics);
      call = [...services.calls.values()].find((c) => c.role === 'ambulance');
      if (call) assert.ok(call.unit.duty.urgent && garage.ambulance.includes(call.unit.paint));
      return false;
    }
    if (call.crew && call.work > 0) seen = Math.max(seen, call.work);
    if (call.phase === 'leave') away ||= t;
    return away && call.unit.speed > 2;
  });
  assert.ok(call, 'one is sent for');
  assert.ok(away, 'and it does not stay for ever');
  assert.ok(seen > 0 && !call.unit.duty.urgent);
});

test('nobody walks off a bridge, and everybody finds round a car', () => {
  for (let x = CUT.west; x <= CUT.east; x += 3) for (let z = -40; z < 80; z += 7) {
    const p = ashore({ x, z, angle: 0 });
    assert.ok(Math.abs(chainage(p.x, p.z).off) < 9.2 || Math.abs(chainage(p.x, p.z, true).off) < 6.9);
  }
  const over = { x: EAST / 2, z: 60, angle: 0 };
  stayAshore(over);
  assert.ok(over.x <= 1.6 || over.x >= EAST - 1.6);
  for (const angle of [0, CROSS, 2.2]) for (const [ahead, right] of [[2.8, 0], [-2.8, 0.4], [0.3, 1.5], [0.3, -1.5]]) {
    const car = { x: -30, z: 20, angle, length: 4.2, width: 1.8 }, c = Math.cos(angle), s = Math.sin(angle);
    const who = helper('h', { x: car.x - 4 * c + 2 * s, z: car.z - 4 * s - 2 * c, angle: 0 });
    let left = Infinity;
    for (let i = 0; i < 400 && left > 0.05; i++) {
      left = round(who, car, ahead, right, 0.06);
      const dx = who.x - car.x, dz = who.z - car.z;
      assert.ok(Math.abs(dx * c + dz * s) > 2.05 || Math.abs(dz * c - dx * s) > 0.85, 'not across the bonnet');
    }
    assert.ok(left <= 0.05, `${left} m short of ${ahead}, ${right}`);
  }
  // From every side to every door.
  for (let a = 0; a < 6.3; a += 0.3) for (const right of [-1.35, 1.35]) {
    const car = { x: 0, z: 0, angle: 0.4, length: 4.2, width: 1.8 }, who = helper('h', { x: 4 * Math.cos(a), z: 4 * Math.sin(a), angle: 0 });
    let i = 0;
    while (round(who, car, 0.3, right, 0.06) > 0.3) assert.ok(++i < 240, `from ${a.toFixed(1)} to ${right}: ${who.x.toFixed(1)}, ${who.z.toFixed(1)}`);
  }
});

test('people get out by a door and in again by the same one', () => {
  const d = createDriver('car:1', chassis(3), choices.south[0].way(), 1, 0);
  d.state = { x: -10, z: 4, angle: 0.4 };
  const who = getOut(d, 'hand:1');
  assert.equal(who.ownerOf, 'car:1');
  assert.ok(who.led && Math.hypot(who.x + 10, who.z - 4) < 2);
  assert.ok(getIn(d, who, 1 / 30));
  stroll(who, -14, 9, 5);
  assert.ok(!getIn(d, who, 1 / 30));
  let i = 0;
  while (!getIn(d, who, 1 / 30)) assert.ok(++i < 300);
  assert.equal(foot(d).length, d.make.length);
});

test('a hard blow needs a truck and a light one does not, and an old engine may go either way', () => {
  const drivers = Array.from({ length: 200 }, (_, i) => createDriver('c' + i, chassis(0), choices.south[0].way(), i * 977, 0));
  assert.ok(drivers.every((d) => diagnosis(d, 12).severe && !diagnosis(d, 8).severe));
  const severe = drivers.filter((d) => diagnosis(d, 0).severe).length;
  assert.ok(severe > 50 && severe < 130, `${severe} of 200`);
  const needs = drivers.map((d) => diagnosis(d, 8).needs);
  assert.ok(Math.min(...needs) >= 6 && Math.max(...needs) <= 18 && new Set(needs.map(Math.round)).size > 8);
  assert.equal(createJob(drivers[0], 10, true, 7).done, Infinity);
});

test('a unit that has done its job goes home without lights, and a loaded truck takes no other', () => {
  const way = choices.south[0].way();
  for (const loaded of [undefined, 3]) {
    const unit = createDriver('tow:1', chassis(garage.tow[0]), way, 1, 0), target = createDriver('c', chassis(0), way, 2, 0);
    Object.assign(unit.duty, { urgent: true, busy: true, pursuit: 'c' });
    unit.call = { at: 5, since: 0, until: Infinity, stay: 0 };
    const call = createCall(unit, 'tow', target, { x: 0, z: 0, angle: 0 }, 0);
    call.loaded = loaded;
    leave(call);
    assert.equal(call.phase, 'leave');
    assert.deepEqual(unit.duty, { role: 'tow', urgent: false, busy: loaded !== undefined, pursuit: undefined });
    assert.equal(unit.call, undefined);
  }
});

test('a truck whose way no longer leads to the car gives the job up, and does not stop just anywhere', () => {
  const way = choices.south[0].way(), i = Math.round(way.count / 2), at = i * way.step;
  for (const aside of [3, 120]) {
    const unit = createDriver('tow:1', chassis(garage.tow[0]), way, 1, 0), target = createDriver('c', chassis(0), way, 2, 0);
    unit.at = at - 60;
    unit.state = { x: way.x[i], z: way.z[i] - 60 };
    target.state = { x: way.x[i] - aside * way.s[i], z: way.z[i] + aside * way.c[i] };
    const call = createCall(unit, 'tow', target, { ...target.state, angle: 0 }, 0);
    call.near = at;
    respond(call, createJob(target, 0, true, 9), 1);
    assert.equal(call.phase, aside < 14 ? 'respond' : 'leave');
    assert.equal(unit.call !== undefined, aside < 14);
  }
});

test('a crate is walked to, picked up and carried off the road', () => {
  for (const x of [0.9, -5.9, EAST + 2]) {
    const load = { key: 'cargo:1:0', x, z: 40, angle: 0.3 }, task = fetch(load, 0);
    let t = 0, near = Infinity;
    for (; t < 60 && !carry(task, t, 1 / 30); t += 1 / 30) {
      if (!(task.carried < t)) near = Math.min(near, Math.hypot(task.worker.x - x, task.worker.z - 40));
    }
    assert.ok(t < 40, 'it is gone in the end');
    assert.ok(near < 1.4, 'somebody was there for it');
    const off = x < EAST / 2 ? task.worker.x : EAST - task.worker.x;
    assert.ok(off < -8 || off > 1.5, `${task.worker.key} stands at ${task.worker.x}`);
  }
});

test('a clock that jumps leaves nobody behind who was at work', () => {
  let street;
  live(3, 40, (fleet, t, s) => {
    street = s;
    const d = !s.services.jobs.size && t > 4 && passing(fleet);
    if (d) hit(s, d, t, 14);
    return s.services.calls.size > 0;
  });
  assert.ok(street.services.jobs.size && street.services.calls.size);
  street.services.prepare(4000);
  for (const kind of ['calls', 'jobs', 'cleanup', 'homeward', 'props']) assert.equal(street.services[kind].size, 0, kind);
});

test('services that have nothing to do have nobody on the road, and forget a crew when the clock jumps', () => {
  const services = new Services();
  services.prepare(1);
  services.homeward.set('someone', { worker: { x: 0, z: 0, angle: 0 }, home: { x: 4, z: 0, angle: 0 } });
  for (let t = 1; t < 5 && services.homeward.size; t += 1 / 30) services.prepare(t);
  assert.equal(services.homeward.size, 0, 'home');
  services.homeward.set('someone', { worker: { x: 0, z: 0, angle: 0 }, home: { x: 400, z: 0, angle: 0 } });
  services.prepare(9000);
  assert.ok(!services.homeward.size && !services.calls.size && !services.jobs.size && !services.cleanup.size);
});
