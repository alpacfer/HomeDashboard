// Who comes when something goes wrong. All of them come by road and work on foot, so
// most of this is played in the whole street, with everybody else in the way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Services } from '../lib/street/services.ts';
import { Scene, patientOf } from '../lib/street/people.ts';
import { DO } from '../lib/street/people/person.ts';
import { struck } from '../lib/street/people/company.ts';
import { legOf } from '../lib/street/people/way.ts';
import { interact, populationOf, responders } from '../lib/street/model.ts';
import { StreetPhysics } from '../lib/street/physics.ts';
import { diagnosis } from '../lib/street/services/breakdowns.ts';
import { leave, respond } from '../lib/street/services/calls.ts';
import { seated } from '../lib/street/services/crew.ts';
import { createCall, createJob } from '../lib/street/services/jobs.ts';
import { chassis, garage } from '../lib/street/chassis.ts';
import { createDriver } from '../lib/street/physics/cars/driver.ts';
import { choices } from '../lib/street/physics/cars/network.ts';
import { live } from './helpers/road.mjs';

// Somebody who drives along in the middle of the picture, and is not about to leave it.
const passing = ({ drivers }) => drivers.find((d) => d.state && !d.duty && !d.apart && !d.legs && d.speed > 4 && !d.broken &&
  Math.abs(d.state.z) < 60 && Math.abs(d.state.x) < 90 && d.way.gates.every((g) => d.at > g.clear || d.at < g.line - 30));
// Hit it so hard that this is what has become of it.
const hit = (street, d, t, speed) => {
  d.state.body.impactSpeed = speed;
  street.services.update(t, street.physics);
};
// That nobody is lifted, set down or beamed about, and that whoever has got out of a
// vehicle is there until they are back in one. Give it the frame, every frame.
function watchful() {
  const last = new Map();
  let out = new Map();
  return (street, t) => {
    const { fleet } = street.physics;
    const check = (key, x, z, most) => {
      const was = last.get(key);
      if (was && was.t > t - 0.05) assert.ok(Math.hypot(x - was.x, z - was.z) < most, `${key} moves ${Math.hypot(x - was.x, z - was.z).toFixed(2)} m in a frame at ${t.toFixed(1)}`);
      last.set(key, { x, z, t });
    };
    for (const d of fleet.drivers) if (d.state) {
      check(d.key, d.state.x, d.state.z, 0.95);
      assert.ok(!d.state.lift, `${d.key} is off the ground`);
    }
    const { jobs, calls } = street.services, now = new Map();
    for (const h of [...[...jobs.values()].map((j) => j.hand), ...[...calls.values()].map((c) => c.crew)]) {
      if (!h || seated(h)) continue;
      check(h.body.key, h.body.x, h.body.z, 0.2);
      now.set(h.body.key, h.out);
      if (!out.has(h.body.key)) assert.ok(h.out < 0.1, `${h.body.key} comes from nowhere at ${t}`);
    }
    for (const [key, far] of out) if (!now.has(key)) assert.ok(far < 0.1, `${key} is gone at ${t}, and had not got in`);
    out = now;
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
    if (job.hand && !seated(job.hand)) {
      out = true;
      assert.ok(d.broken && Math.hypot(job.hand.body.x - d.state.x, job.hand.body.z - d.state.z) < 6, 'they stay by the car, and it waits for them');
    }
    if (!d.broken) back ||= t;
    return back && d.speed > 2;
  });
  assert.ok(out && back, 'mended');
  assert.ok(!d.gone && d.speed > 2 && d.woes === 1);
});

test('a wreck is fetched by a truck that comes through the traffic, up on its bed, with its driver', () => {
  let done = 0;
  for (const seed of [8, 10, 9, 1]) {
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
      // A truck that cannot get there hands the job on, and then the next one has it.
      if (!call || (call.phase === 'leave' && call.loaded === undefined)) {
        const next = [...services.calls.values()].find((c) => c.target === d && c.phase !== 'leave');
        if (!next) return !!call && !d.broken && !d.gone;
        call = next;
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
    assert.ok(roped && up === 1);
    if (++done === 2) break;
  }
  assert.equal(done, 2, 'two of the four at least are fetched');
});

test('a wreck that is pushed away from the truck is off the rope, and drives on in the end', () => {
  let d, pushed = 0, off = 0, on;
  live(8, 230, (fleet, t, street) => {
    if (!d) {
      if (t < 4 || !(d = passing(fleet))) return false;
      hit(street, d, t, 14);
      return false;
    }
    if (d.cable && !pushed) {
      // Somebody shoves it back down the road, further than the rope is long.
      pushed = t;
      d.at -= 12;
      d.state.x -= 12 * d.state.c;
      d.state.z -= 12 * d.state.s;
    }
    if (pushed && !d.cable) off ||= t;
    on = pushed > 0 && !d.broken && d.speed > 1;
    return on || d.gone;
  });
  assert.ok(pushed, 'the rope was on');
  assert.ok(off && off - pushed < 1, `and is off again after ${(off - pushed).toFixed(1)} s`);
  assert.ok(on, 'they have it going where it stands');
});

test('out in the town nobody is sent for, and even a wreck goes on by itself in the end', () => {
  const watch = watchful(), sent = new Set();
  let d, job, stood = 0;
  live(3, 200, (fleet, t, street) => {
    watch(street, t);
    if (!d) {
      if (t < 4 || !(d = fleet.drivers.find((o) => o.state && o.way.town && !o.apart && o.speed > 4 && !o.broken && o.state.x < -300 && o.state.x > -600 && o.at < 500))) return false;
      hit(street, d, t, 17);
      job = street.services.jobs.get(d.key);
      assert.ok(job && !job.severe && d.broken);
      return false;
    }
    for (const o of fleet.drivers) if (o.duty) sent.add(o.duty.role);
    if (d.broken) stood = t;
    return !d.broken && d.speed > 4;
  });
  assert.ok(d && !d.broken && d.speed > 4, 'it stands there for good');
  assert.ok(!sent.has('tow'), 'a truck has come');
  assert.ok(stood < 120, `${stood.toFixed(0)} s`);
});

test('whoever drives as one should not is stopped and spoken to, and is wiser after it', () => {
  // They do not catch everybody, so it takes more than one street.
  let stopped = 0, d, before;
  // Most of them are out of the street before anybody has caught up with them.
  for (const seed of [10, 5, 6, 11, 1, 3]) {
    const watch = watchful();
    live(seed, 200, (fleet, t, street) => {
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
    if (stopped) break;
  }
  assert.ok(stopped, 'somebody was given a talking-to');
  assert.ok(d.nerve < before && d.chased === 0);
});

test('a medic comes to the driver of a wreck, who waits for them, and goes back to the ambulance', () => {
  let call, car, seen = 0, away = 0, least = Infinity;
  const watch = watchful();
  live(2, 200, (fleet, t, street, i) => {
    watch(street, t);
    const { services, physics } = street;
    if (!call) {
      if (t < 6 || i % 15) return false;
      const d = passing(fleet);
      if (!d) return false;
      d.state.body.impactSpeed = 9;
      physics.impact = { angle: 0, x: d.state.x, z: d.state.z, speed: 9, time: t, a: d.key, b: 'nobody' };
      services.next = 0;
      services.update(t, physics);
      call = [...services.calls.values()].find((c) => c.role === 'ambulance');
      if (!call) return false;
      car = d;
      assert.equal(call.target, d);
      assert.ok(call.unit.duty.urgent && garage.ambulance.includes(call.unit.paint));
      return false;
    }
    const { hand } = services.jobs.get(car.key) ?? {};
    if (!call.returning && call.phase !== 'leave') assert.ok(car.broken, 'they do not drive off before that');
    if (call.crew?.does) {
      seen = Math.max(seen, call.work);
      least = Math.min(least, Math.hypot(call.crew.body.x - (hand?.x ?? car.state.x), call.crew.body.z - (hand?.z ?? car.state.z)));
    }
    if (call.phase === 'leave') away ||= t;
    return away && call.unit.speed > 2;
  });
  assert.ok(call, 'one is sent for');
  assert.ok(seen > 5 && least < 2, `seen to for ${seen} s, from ${least} m`);
  assert.ok(away && !call.unit.duty.urgent, 'and it does not stay for ever');
});

test('nobody sends for an ambulance when a cyclist touches a post or a medic is bumped into', () => {
  live(2, 12, (fleet, t, street) => {
    const { services, physics } = street, { count, who } = fleet.crowd;
    if (t < 6) return false;
    const rider = who.slice(0, count).find((o) => o.kind === 'bike');
    if (!rider) return false;
    for (const key of [rider.key, 'medic:ambulance:1']) {
      physics.impact = { angle: 0, x: rider.x, z: rider.z, speed: 5, time: t, a: key, b: 'asset:1' };
      services.next = services.lastImpact = 0;
      services.update(t, physics);
      assert.ok(![...services.calls.values()].some((c) => c.role === 'ambulance'));
    }
    return true;
  });
});

test('whoever was knocked over waits at the side for the medic, who finds them there', () => {
  let who, call, least = Infinity, over = false;
  const watch = watchful();
  live(6, 240, (fleet, t, street) => {
    watch(street, t);
    const { services, physics } = street, { list, scene } = populationOf(physics);
    if (!who) {
      if (t < 6) return false;
      who = list.find((p) => p.state === DO.walk && p.leader < 0 && p.follower < 0 && legOf(p) && legOf(p).way !== 'walk');
      if (!who) return false;
      Object.assign(who.body, { reaction: 'impact', shock: 1 });
      struck(who, scene);
      physics.impact = { angle: 0, x: who.x, z: who.z, speed: 5, time: t, a: who.body.key, b: 'nobody' };
      services.next = 0;
      services.update(t, physics);
    }
    call ??= [...services.calls.values()].find((c) => c.role === 'ambulance' && c.patient === who.body.key);
    if (call?.crew && call.work > 0) least = Math.min(least, Math.hypot(call.crew.body.x - who.x, call.crew.body.z - who.z));
    over ||= !!call && who.state !== DO.hurt;
    return over && call.phase === 'leave';
  });
  assert.ok(call, 'one is sent for');
  assert.ok(least < 1.8, `the medic was ${least} m from them`);
  assert.ok(over, 'they go on in the end');
  assert.equal(patientOf(who.body.key, new Scene(0)), undefined);
});

test('what lies in the road is there for whoever is about to fetch, until the clock jumps', () => {
  const services = new Services(), scene = new Scene(0), load = { key: 'cargo:1:0', x: 0, z: 40, angle: 0 };
  services.prepare(1, scene);
  services.clearProp(load, 1);
  services.prepare(1.1, scene);
  assert.equal(scene.loose.get(load.key).load, load);
  services.prepare(9000, scene);
  assert.ok(!scene.loose.size && !services.calls.size && !services.jobs.size);
});

test('something in the hands of somebody who is not there does not stop the picture', () => {
  const physics = new StreetPhysics(), services = new Services(), load = { key: 'cargo:1:0', x: 0, z: 40, angle: 0 };
  services.prepare(1, new Scene(0));
  services.cleanup.set(load.key, { load, since: 1, worker: { body: { key: 'person:indoors', x: 3, z: 4, angle: 0 } }, carried: 1 });
  const actors = [...physics.stage().close()];
  assert.doesNotThrow(() => {
    responders(services, 2, actors);
    interact(physics, 2, actors, []);
  });
});

test('a hard blow needs a truck and a light one does not, and an old engine may go either way', () => {
  const drivers = Array.from({ length: 200 }, (_, i) => createDriver('c' + i, chassis(0), choices.south[0].way(), i * 977, 0));
  assert.ok(drivers.every((d) => diagnosis(d, 12).severe && !diagnosis(d, 8).severe));
  const severe = drivers.filter((d) => diagnosis(d, 0).severe).length;
  assert.ok(severe > 50 && severe < 130, `${severe} of 200`);
  const needs = drivers.map((d) => diagnosis(d, 8).needs);
  assert.ok(Math.min(...needs) >= 6 && Math.max(...needs) <= 18 && new Set(needs.map(Math.round)).size > 8);
  assert.equal(createJob(drivers[0], 10, true, 7).done, false);
});

test('a unit that has done its job goes home without lights, and a loaded truck takes no other', () => {
  const way = choices.south[0].way();
  for (const loaded of [undefined, 3]) {
    const unit = createDriver('tow:1', chassis(garage.tow[0]), way, 1, 0), target = createDriver('c', chassis(0), way, 2, 0);
    Object.assign(unit.duty, { urgent: true, busy: true, pursuit: 'c' });
    unit.call = { at: 5, since: 0, until: Infinity, stay: 0 };
    const call = createCall(unit, 'tow', target, { x: 0, z: 0, angle: 0 }, 0);
    call.loaded = loaded;
    target.cable = { x: 0, z: 0 };
    leave(call);
    assert.equal(call.phase, 'leave');
    assert.equal(target.cable, undefined, 'and does not leave its rope behind');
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
  for (const kind of ['calls', 'jobs', 'cleanup', 'props']) assert.equal(street.services[kind].size, 0, kind);
});
