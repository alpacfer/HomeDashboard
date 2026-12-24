import test from 'node:test';
import assert from 'node:assert/strict';
import { Cast, StreetPhysics, blank, castOf, createActor } from '../lib/street/physics.ts';
import { interact, neighbourhood, traffic } from '../lib/street/model.ts';
import { roadPose, signals } from '../lib/street/traffic.ts';
import { overlaps } from '../lib/street/plan.ts';
import { bayZ, parkingBay } from '../lib/street/plan/lot.ts';
import { loadOf } from '../lib/street/who.ts';

const dimensions = {
  car: [4.24, 1.86],
  parked: [4.24, 1.86],
  bike: [1.8, 0.51],
  walker: [0.42, 0.51],
  pole: [0.18, 0.18],
  wall: [20, 0.15],
};
function actor(key, kind, x, z = 0, angle = 0) {
  const [length, width] = dimensions[kind];
  return { key, kind, x, z, length, width, angle };
}
function driver(x, speed = 10, style = 'steady') {
  return { ...actor('driver', 'car', x), style, ride: { speed, distance: x, pitch: 0, roll: 0, curvature: 0 } };
}
function trial(style, kind, blocked = false) {
  const physics = new StreetPhysics();
  const frames = [];
  for (let i = 0; i < 60; i++) {
    const car = driver((i * 10) / 15, 10, style),
      target = actor('target', kind, 12);
    const others = blocked ? [actor('left', 'wall', 8, -1.34), actor('right', 'wall', 8, 1.34)] : [];
    physics.step(i / 15, [car, target, ...others]);
    frames.push({ car, target, impact: physics.impact });
  }
  return frames;
}

test('cars and cyclists change destination for a blocked exit and remember it until the trip ends', () => {
  for (const kind of ['car', 'bike']) {
    const p = new StreetPhysics();
    const direct = actor('queue', 'parked', 14);
    const turn = actor('turn', 'car', 0, 14);
    p.step(0, [actor('agent', kind, -14), actor('queue', 'car', 14)]);
    assert.equal(p.chooseExit(0.1, 'agent', false, direct, turn), true);
    p.step(0.1, [actor('agent', kind, -13), turn]);
    assert.equal(p.chooseExit(0.2, 'agent', false, direct, turn), true);
    assert.equal(p.chooseExit(5, 'agent', false, direct, turn), false);
    p.step(0.2, []);
    assert.equal(p.chooseExit(0.3, 'agent', false, direct, turn), false);
  }
});

test('approaching pedestrians sidestep locally and resume their route once clear', () => {
  const p = new StreetPhysics();
  p.step(0, [actor('one', 'walker', 0), actor('two', 'walker', 1.6, 0, Math.PI)]);
  const one = actor('one', 'walker', 0.1), two = actor('two', 'walker', 1.5, 0, Math.PI);
  p.step(0.1, [one, two]);
  assert.equal(one.intent, 'sidestep');
  assert.ok(one.z > 0 && two.z < 0);
  // The step aside eases off, instead of ending from one frame to the next.
  let free;
  for (let i = 2; i < 10; i++) p.step(i / 10, [(free = actor('one', 'walker', i / 10))]);
  assert.equal(free.intent, undefined);
  assert.ok(Math.abs(free.z) < 0.1);
});

test('somebody on foot who waits for a car stops once, faces the way they walk and sets off once', () => {
  const p = new StreetPhysics();
  let last, stops = 0, waited = false;
  for (let i = 0; i < 30 * 12; i++) {
    const t = i / 30;
    // Across the road, far from any light, and somebody in a hurry who comes along
    // it at the same moment.
    const person = actor('person', 'walker', 0, 294 + 1.4 * t, Math.PI / 2);
    const car = { ...driver(-58 + 14 * t, 14, 'reckless'), key: 'car', z: 300 };
    p.step(t, [person, car]);
    const o = p.states.get('person'), speed = Math.hypot(o.vx, o.vz);
    if (last && i > 20) {
      if (person.reaction !== 'dodge') assert.ok(Math.abs(speed - last.speed) * 30 < 4.2, 'at ' + t);
      if (speed > 0.3) assert.ok(o.vx * o.c + o.vz * o.s > 0.9 * speed, 'sideways at ' + t);
      if (last.speed > 0.2 && speed <= 0.2) stops++;
      waited ||= speed < 0.05;
    }
    last = { speed };
  }
  assert.ok(waited && stops === 1 && p.impact === undefined);
  assert.ok(p.states.get('person').z > 306);
});

test('nobody on foot moves a car by leaning on it, and that is no crash', () => {
  const p = new StreetPhysics();
  for (let i = 0; i < 90; i++) {
    const t = i / 30, car = { ...driver(0, 0), key: 'car' }, person = actor('person', 'walker', 0, -2 + t);
    p.step(t, [car, person]);
    assert.equal(car.z, 0);
    assert.equal(p.impact, undefined);
  }
});

test('the step that is shown follows the metres walked, and somebody held up stands', () => {
  const steps = new Set();
  const physics = new StreetPhysics(), assets = [];
  let still = 0;
  for (let i = 0; i < 30 * 40; i++) {
    const t = i / 30;
    for (const a of interact(physics, t, traffic(t, [], false, 3, t * 1000, physics), assets)) {
      if (!a.key?.startsWith('person:')) continue;
      const o = physics.states.get(a.key);
      if (o.striding) steps.add((a.step - loadOf(a.step)) & 7);
      else if (a.step < 8) assert.fail(a.key + ' marches on the spot at ' + t);
      else still++;
    }
  }
  assert.equal(steps.size, 8);
  assert.ok(still > 100);
});

test('the Circle K exit uses the actual signal base in both routing and collision response', () => {
  const assets = [];
  neighbourhood(false, assets);
  const base = signals.find((o) => o.deck && o.x > 50 && o.z > 20 && o.z < 28);
  const key = 'signal:' + signals.indexOf(base);
  for (const seed of [0, 2, 6, 10, 15, 17]) {
    const physics = new StreetPhysics();
    let approach = false,
      left = false;
    for (let i = 46 * 15; i <= 55 * 15; i++) {
      const actors = traffic(i / 15, [], false, seed);
      const post = actors.find((a) => a.key === key),
        car = actors.find((a) => a.id === 'circle0');
      assert.equal(post.x, base.x);
      assert.equal(post.z, base.z);
      const clear = () =>
        !overlaps(
          [car.x, car.z, car.length, car.width, car.angle],
          [post.x, post.z, post.length, post.width, post.angle],
          0.05,
        );
      assert.ok(clear(), 'planner ' + seed);
      interact(physics, i / 15, actors, assets);
      assert.ok(clear(), 'simulation ' + seed);
      approach ||= Math.hypot(car.x - base.x, car.z - base.z) < 5;
      left ||= car.x < 42;
    }
    assert.ok(approach && left);
  }
});

test('steady drivers wait at the blocked exit of Circle K, a reckless driver swerves and can hit the queue', () => {
  const assets = [];
  neighbourhood(false, assets);

  function exit(seed) {
    const physics = new StreetPhysics();
    const reactions = new Set(),
      contacts = new Set();
    for (let i = 46 * 15; i < 56 * 15; i++) {
      const actors = traffic(i / 15, [], false, seed);
      const car = actors.find((a) => a.key === 'circle0');
      // A car waits across the driveway until the queue clears.
      if (i < 51 * 15)
        actors.push({
          ...roadPose(73.5, -7.4),
          kind: 'car',
          key: 'queued',
          width: 1.9,
          length: 4.24,
          mesh: [],
          y: 0.16,
        });
      interact(physics, i / 15, actors, assets);
      reactions.add(car.reaction);
      const event = physics.impact;
      if (event?.a === car.key) contacts.add(event.b);
      if (event?.b === car.key) contacts.add(event.a);
      if (i === 56 * 15 - 1) assert.ok(car.x < 42, 'resumed after the merge opened');
    }
    assert.ok(reactions.has('brake'));
    assert.equal(reactions.has('dodge'), seed === 6);
    return contacts;
  }
  assert.equal(exit(10).size, 0);
  assert.equal(exit(2).size, 0);
  assert.ok(exit(6).has('queued'));
});

test('a driver can pass a narrow pole, or brake when both escape lanes are blocked', () => {
  const free = trial('steady', 'pole');
  assert.ok(free.some((f) => f.car.reaction === 'dodge'));
  assert.ok(free.at(-1).car.x > 20);
  assert.ok(!free.at(-1).impact);
  const blocked = trial('steady', 'pole', true);
  assert.ok(blocked.some((f) => f.car.reaction === 'brake'));
  assert.ok(blocked.every((f) => f.car.x < 10 && Math.abs(f.car.z) < 0.36));
});

test('a crashed driver checks behind, reverses and steers past a pole only when there is room', () => {
  for (const hz of [15, 30]) {
    const physics = new StreetPhysics();
    let reverse = false, bypass = false, final;
    for (let i = 0; i < hz * 15; i++) {
      const t = i / hz;
      const car = driver(t * 10, 10, 'reckless');
      const bodies = [car, actor('post', 'pole', 9)];
      if (t >= 2 && t < 5) bodies.push(actor('behind', 'walker', 3.8));
      physics.step(t, bodies);
      if (t < 5) assert.notEqual(car.intent, 'reverse');
      reverse ||= car.intent === 'reverse' && car.ride.speed < -1;
      bypass ||= car.intent === 'bypass' && Math.abs(car.z) > 1.6;
      final = car;
    }
    assert.ok(reverse && bypass);
    assert.ok(final.x > 20 && Math.abs(final.z) < 0.6);
  }
});

test('late braking hits the post and flexes it without moving its base', () => {
  const hit = trial('reckless', 'pole').find((f) => f.impact);
  assert.equal(hit.target.x, 12);
  assert.ok(hit.target.pitch || hit.target.roll);
  assert.ok(hit.car.ride.speed < 0);
  assert.ok(hit.car.ride.pitch < 0);
});

test('a steady driver stops behind a queue, a late impact transfers momentum and gets witnesses to turn', () => {
  assert.ok(!trial('steady', 'car').at(-1).impact);
  const physics = new StreetPhysics();
  let watched = false,
    pushed = false;
  for (let i = 0; i < 24; i++) {
    const car = driver((10 * i) / 15, 10, 'reckless'),
      leader = actor('leader', 'car', 12),
      witness = actor('observer', 'walker', 11, 4);
    physics.step(i / 15, [car, leader, witness]);
    watched ||= witness.reaction === 'watch' && witness.angle < 0;
    pushed ||= leader.x > 12.1;
  }
  assert.ok(watched && pushed);
});

test('backing into a parked car moves it and a clock jump drops stale impulses', () => {
  const physics = new StreetPhysics();
  let last;
  for (let i = 0; i < 20; i++) {
    const car = driver((-3 * i) / 15, -3, 'reckless');
    last = actor('parked', 'parked', -4.45);
    physics.step(i / 15, [car, last]);
  }
  assert.ok(last.x < -4.46);
  const fresh = actor('parked', 'parked', -4.45);
  physics.step(86400, [fresh]);
  assert.equal(fresh.x, -4.45);
  assert.equal(physics.impact, undefined);
});

test('walkers and cyclists evade oncoming traffic and resume after it clears', () => {
  for (const kind of ['walker', 'bike']) {
    const frames = trial('steady', kind);
    assert.ok(frames.some((f) => f.target.reaction === 'dodge' && Math.abs(f.target.z) > 0.2));
    assert.ok(frames.some((f) => f.target.reaction === 'brake'));
    assert.ok(!frames.at(-1).impact);
    assert.equal(frames.at(-1).target.reaction, undefined);
  }
});

test('a sudden pedestrian conflict produces contact even between slow display frames', () => {
  const physics = new StreetPhysics();
  physics.step(0, [driver(0, 14, 'reckless')]);
  const walker = actor('person', 'walker', 3),
    car = driver(4.2, 14, 'reckless');
  physics.step(0.3, [car, walker]);
  assert.equal(walker.reaction, 'impact');
  assert.ok(walker.x > 3 && car.x < walker.x);
  assert.ok(walker.pitch);
});

test('the rear axle rolls along the heading through a dodge and the return to lane', () => {
  const frames = trial('steady', 'pole');
  const rear = (car) => [car.x - 1.34 * Math.cos(car.angle), car.z - 1.34 * Math.sin(car.angle)];
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1].car,
      b = frames[i].car;
    const [x, z] = rear(a),
      [u, v] = rear(b);
    const heading = (a.angle + b.angle) / 2;
    assert.ok(Math.abs((v - z) * Math.cos(heading) - (u - x) * Math.sin(heading)) < 1e-8);
  }
});

test('a stopped car stays put as its planned lane shifts sideways', () => {
  const physics = new StreetPhysics();
  for (let i = 0; i < 60; i++) {
    const car = { ...driver(0, 0), z: i / 60 };
    physics.step(i / 30, [car]);
    assert.equal(car.z, 0);
    assert.equal(car.angle, 0);
  }
});

function rider(key, x, z, speed) {
  return { ...actor(key, 'bike', x, z), ride: { speed, distance: x, pitch: 0, roll: 0.3, curvature: 0.4 } };
}

test('riders back up only with room, clear the post and limit lean changes during avoidance', () => {
  for (const rate of [15, 30, 60]) for (const blocked of [true, false]) {
    const p = new StreetPhysics();
    let backed = false, bypass = false, lean = 0, bike;
    for (let i = 0; i <= 7 * rate; i++) {
      const t = i / rate;
      bike = rider('cyclist', 4 * t, 0, 4);
      const bodies = [bike, actor('post', 'pole', 1.15)];
      if (blocked) bodies.push(actor('rear', 'pole', -1.32));
      p.step(t, bodies);
      assert.ok(Math.abs(bike.ride.roll - lean) <= 0.861 / rate);
      lean = bike.ride.roll;
      if (bike.intent === 'reverse' && bike.ride.speed < -0.5) backed = true;
      if (bike.intent === 'bypass') bypass = true;
    }
    assert.equal(backed, !blocked);
    assert.equal(bypass, !blocked);
    assert.ok(blocked ? Math.abs(bike.x) < 0.5 : bike.x > 4);
  }
});

test('close parallel riders keep their sides and settle upright despite planned lean', () => {
  for (const hz of [15, 30]) {
    const physics = new StreetPhysics();
    for (let i = 0; i <= hz * 4; i++) {
      const a = rider('left', (5 * i) / hz, -0.28, 5),
        b = rider('right', (5 * i) / hz, 0.28, 5);
      physics.step(i / hz, i % 2 ? [a, b] : [b, a]);
      assert.ok(b.z - a.z >= 0.55);
      assert.equal(physics.impact, undefined);
      if (i > hz)
        for (const bike of [a, b]) {
          assert.ok(Math.abs(bike.ride.roll) < 0.01);
          assert.ok(Math.abs(bike.angle) < 0.01);
          assert.ok(Math.abs(bike.ride.speed - 5) < 0.05);
        }
    }
  }
});

test('a faster rider matches a slower leader without pushing it or weaving', () => {
  const physics = new StreetPhysics();
  for (let i = 0; i < 150; i++) {
    const a = rider('leader', 5 + (3 * i) / 30, 0, 3),
      b = rider('follower', (6 * i) / 30, 0, 6);
    physics.step(i / 30, [a, b]);
    assert.ok(a.x - b.x > 2);
    assert.equal(b.z, 0);
    assert.ok(Math.abs(a.ride.speed - 3) < 1e-8);
  }
});
test('fixtures that are kept between frames take a blow like fresh ones, and recover from it', () => {
  const post = { ...actor('asset:0', 'pole', 12), mesh: [0], y: 0 };
  const fence = { ...actor('asset:1', 'wall', 0, 6), mesh: [], y: 0 };
  const parked = { ...actor('asset:2', 'parked', 17, 1), mesh: [0], y: 0 };
  const run = (assets) => {
    const physics = new StreetPhysics();
    const frames = [];
    for (let i = 0; i < 53 * 15; i++) {
      const cars = i < 45 ? [{ ...driver((i * 14) / 15, 14, 'reckless'), mesh: [0], y: 0 }] : [];
      const bodies = interact(physics, i / 15, cars, assets());
      frames.push(bodies.map(({ x, z, angle, y, mesh, shock, broken, pitch, roll }) =>
        ({ x, z, angle, y, mesh, shock, broken, pitch, roll })));
    }
    return frames;
  };
  const assets = [post, fence, parked];
  const kept = run(() => assets);
  assert.deepEqual(kept, run(() => assets.map((a) => ({ ...a }))));
  const posts = kept.map((bodies) => bodies.at(-3));
  assert.ok(posts.some((p) => p.broken && p.mesh !== post.mesh));
  assert.ok(posts.some((p) => p.pitch));
  assert.equal(posts.at(-1).broken, false);
  assert.equal(posts.at(-1).mesh, post.mesh);
  assert.equal(posts.at(-1).pitch, undefined);
});

test('an actor that is used again has nothing left of its last use', () => {
  const fresh = createActor(), used = createActor();
  for (const field of Object.keys(used)) used[field] = 'left over';
  blank(used);
  // The room its parts are put together in is the one thing it takes along.
  assert.deepEqual(used, { ...fresh, parts: 'left over' });
  assert.deepEqual(Object.keys(used), Object.keys(fresh), 'the fields keep their order');
});

test('a frame made of used actors is the same as one made of clean ones', () => {
  const physics = new StreetPhysics(), clean = new StreetPhysics();
  const ground = (x, z) => 0.02 * Math.sin(x) + 0.01 * Math.cos(z);
  const plain = (list) => list.map((a) => ({
    ...a, parts: undefined,
    near: a.assemble?.(ground, true).map((part) => ({ ...part })),
    far: a.assemble?.(ground, false).map((part) => ({ ...part })),
  }));
  for (let i = 0; i < 40; i++) {
    // Far enough apart for everybody to have become somebody else.
    const t = i * 13.7;
    const actors = traffic(t, [], i % 2 === 1, 3, t * 1000, physics);
    assert.deepEqual(plain(actors), plain(traffic(t, [], i % 2 === 1, 3, t * 1000, clean)), 'at ' + t);
    // The people who live here have a body of their own, which nobody else ever is.
    for (const a of actors) if (!a.minded)
      Object.assign(a, {
        spin: 9, pitch: 9, roll: 9, pivot: 9, bulb: 9, broken: true, shock: 9, lift: 9, incline: 9, cable: a,
        disabled: true, service: 'tow', urgent: true, pursuit: 'x', cruise: 9, laneError: 9, pushed: true,
        intent: 'pass', reaction: 'impact', impactSpeed: 9, circuit: 9, action: 'x', open: true,
      });
  }
});

test('what stood in one frame can be read all through the next', () => {
  const physics = new StreetPhysics();
  let before = [], poses = [];
  for (let i = 0; i < 30; i++) {
    const actors = traffic(i / 30, [], false, 0, 0, physics).filter((a) => !a.minded);
    assert.deepEqual(before.map((a) => [a.key, a.x, a.z, a.angle]), poses);
    assert.ok(actors.every((a) => !before.includes(a)));
    before = [...actors];
    poses = actors.map((a) => [a.key, a.x, a.z, a.angle]);
  }
});

test('an actor somebody keeps is not used for anybody else', () => {
  const physics = new StreetPhysics();
  const box = physics.stage().place();
  box.key = 'box';
  box.kept = true;
  for (let i = 0; i < 4; i++) assert.notEqual(physics.stage().place(), box);
  assert.equal(box.key, 'box');
});

test('actors leave a cast in order, and a list made by hand gets one too', () => {
  const cast = new Cast();
  for (let i = 0; i < 6; i++) cast.place().paint = i;
  cast.dismiss((a) => a.paint % 3 === 1);
  assert.deepEqual(cast.list.map((a) => a.paint), [0, 2, 3, 5]);
  assert.equal(castOf(cast.list), cast);
  const list = [createActor()];
  castOf(list).place();
  assert.equal(list.length, 2);
  // Others can add to the list between two times that it is asked for.
  list.push(createActor());
  assert.equal(castOf(list).size, 3);
});

test('two streets in one program do not disturb each other', () => {
  const play = (streets, frames) => {
    const seen = streets.map(() => []);
    for (let i = 0; i < frames; i++)
      for (const [n, { physics, seed, from }] of streets.entries()) {
        const t = from + i / 15, actors = traffic(t, [], false, seed, t * 1000, physics);
        interact(physics, t, actors, []);
        seen[n].push(actors.map((a) => [a.key, a.x, a.z, a.angle, a.ride?.distance]));
      }
    return seen;
  };
  const street = (seed, from) => ({ physics: new StreetPhysics(), seed, from });
  const [a, b] = play([street(0, 100), street(8, 430)], 150);
  assert.deepEqual(a, play([street(0, 100)], 150)[0]);
  assert.deepEqual(b, play([street(8, 430)], 150)[0]);
});

test('visitors get between two parked cars, and round the pumps', () => {
  const physics = new StreetPhysics(), still = [];
  neighbourhood(false, still);
  const at = (t, key) => {
    const actors = traffic(t, [], false, 58, t * 1000, physics);
    interact(physics, t, actors, still);
    return actors.find((a) => a.key === key);
  };
  for (let i = 0; i < 46 * 15; i++) at(i / 15);
  const { x, z } = at(46, 'parking0');
  assert.ok(Math.hypot(x - parkingBay(4), z - bayZ) < 1, `the car stands at ${x}, ${z}`);
  for (let i = 46 * 15 + 1; i < 58 * 15; i++) at(i / 15);
  // The pumps are far behind by then, and the car is on the bridge again.
  assert.ok(at(58, 'circle0').x < 60);
});

test('a car whose driver has got out stays where it is, even halfway round an obstacle', () => {
  const run = (leaves) => {
    const physics = new StreetPhysics();
    let car, from;
    for (let i = 0; i < 20 * 30; i++) {
      const x = car?.x ?? 0, z = car?.z ?? 0, moving = car?.ride.speed ?? 0;
      if (from === undefined && i > 90 && moving > 0.4) from = { i, x, z };
      const out = leaves && from;
      car = { ...actor('own', 'car', x + (out ? 0 : 8 / 30), z, car?.angle ?? 0), cruise: out ? 0 : 8, ride: { speed: moving, distance: 0, pitch: 0, roll: 0, curvature: 0 } };
      physics.step(i / 30, [car, actor('post', 'parked', 5.4, 0.9)]);
      if (from && i > from.i + 60) return Math.hypot(car.x - from.x, car.z - from.z);
    }
    return NaN;
  };
  assert.ok(run(false) > 1.5, 'goes round it: ' + run(false));
  assert.ok(run(true) < 0.3, 'rolls on: ' + run(true));
});
