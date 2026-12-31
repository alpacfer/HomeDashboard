// How cars and bicycles go that nobody sees: on rails. They are let off the springs, the tyres
// and most of the frames, and nothing else: they get there in the same time by the same way,
// stop before whatever stands there, and nobody can tell when they are looked at again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { neighbourhood } from '../lib/street/model.ts';
import { ride as roll } from '../lib/street/physics/bikes/rails.ts';
import { now } from '../lib/street/physics/body.ts';
import { move as pedal } from '../lib/street/physics/bikes/motion.ts';
import { sendTo, takeBack } from '../lib/street/physics/bikes/errand.ts';
import { passing, spots } from '../lib/street/physics/bikes/parking.ts';
import { ON } from '../lib/street/physics/bikes/rider.ts';
import { STEP, choices as tracks, lay } from '../lib/street/physics/bikes/tracks.ts';
import { move } from '../lib/street/physics/cars/motion.ts';
import { Draft, choices } from '../lib/street/physics/cars/network.ts';
import { ride } from '../lib/street/physics/cars/rails.ts';
import { CAR, createVisit, takeCarBack } from '../lib/street/physics/cars/visits.ts';
import { pave, read } from '../lib/street/physics/cars/ways.ts';
import { bays, free } from '../lib/street/physics/cars/yards.ts';
import { HZ, Road, abandoned, paintOf, straight, track } from './helpers/road.mjs';

const calm = { nerve: 0.5, care: 1, eager: 1, forgets: false };
// A camera that has its back to all of it, and one that sees it from above.
const AWAY = { x: 0, z: 9000, height: 5, c: -1, s: 0, pitch: 0 }, ABOVE = { x: 200, z: 2060, height: 60, c: 1, s: 0, pitch: 0.6, tele: 0.2 };
class Filmed extends Road {
  constructor(view = AWAY) {
    super();
    this.view = view;
  }
  run(seconds, each = () => {}, grip = 1) {
    return super.run(seconds, (t) => {
      this.physics.look(this.view, this.view);
      return each(t);
    }, grip);
  }
}
// Forty metres straight on, round a corner to the right, and on.
const BEND = 14;
function corner(put) {
  for (let i = 0; i < 40; i++) put(i, 2000, 0);
  for (let i = 0; i <= 22; i++) put(40 + BEND * Math.sin((i / 22) * Math.PI / 2), 2000 + BEND * (1 - Math.cos((i / 22) * Math.PI / 2)), 1);
  for (let i = 1; i < 120; i++) put(40 + BEND, 2000 + BEND + i, 0);
}
function street() {
  const row = { x: [], z: [], limit: [], left: [], right: [], over: [] };
  corner((x, z, bend) => [x, z, bend ? 6.5 : 12, 0, 0, 0].forEach((v, i) => Object.values(row)[i].push(v)));
  return pave('bend', row, 1);
}
function path() {
  const draft = new Draft();
  corner((x, z, bend) => draft.add(x, z, bend ? 4 : 9, 0.9, 0.9, 0));
  return lay('bend', draft);
}
// By how much one is in the other, by the sides of either. Less than nothing is a gap.
const reach = (o, u, v) => (Math.abs(o.c * u + o.s * v) * o.length + Math.abs(o.c * v - o.s * u) * o.width) / 2;
const depth = (a, b) => Math.min(...[[a.c, a.s], [-a.s, a.c], [b.c, b.s], [-b.s, b.c]].map(([u, v]) => reach(a, u, v) + reach(b, u, v) - Math.abs((b.x - a.x) * u + (b.z - a.z) * v)));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

test('nobody is let off a frame who is watched, and most are let off who are not', () => {
  for (const [view, most] of [[ABOVE, 0], [AWAY, 0.9]]) {
    const road = new Filmed(view), d = road.add(straight(), { speed: 9, mood: calm }), r = road.ride(track({ z: 2010 }), { speed: 4 });
    let rests = 0, frames = 0;
    road.run(10, (t) => {
      if (t < 1) return;
      frames += 2;
      rests += Number(d.state.rests) + Number(r.state.rests);
    });
    assert.ok(most ? rests / frames > 0.8 && rests / frames < most : !rests, `${rests} of ${frames} frames without a turn`);
  }
});

test('unseen, a car is as quick off the mark, and stops as soon, as one that is seen', () => {
  for (const style of ['hatch', 'lorry']) {
    const [seen, unseen] = [new Road(), new Filmed()].map((road) => {
      const d = road.add(straight({ lanes: 1 }), { paint: paintOf(style), mood: calm }), out = { hardest: 0 };
      road.things.push(abandoned(230, 2000));
      let last = 0;
      road.run(40, (t) => {
        if (d.speed > 8) out.quick ??= t;
        // Over a second: on one frame there may be the work of eight.
        if (Math.round(t * HZ) % HZ === 0) {
          out.hardest = Math.max(out.hardest, last - d.speed);
          last = d.speed;
        }
        assert.ok(d.ahead.gap > -0.1 && d.state.x + d.state.length / 2 < 230 - 2, `${style} drives into it at ${d.speed.toFixed(1)} m/s`);
      });
      out.at = d.state.x;
      out.speed = d.speed;
      return out;
    });
    assert.ok(Math.abs(unseen.quick - seen.quick) < 0.12 * seen.quick, `${style} at 8 m/s after ${unseen.quick} s, not ${seen.quick}`);
    assert.ok(unseen.hardest < 9.81 && unseen.speed === 0, `${style} brakes with ${unseen.hardest.toFixed(1)} m/s2`);
    assert.ok(Math.abs(unseen.at - seen.at) < 2, `${style} stands ${(230 - unseen.at).toFixed(1)} m before it, not ${(230 - seen.at).toFixed(1)}`);
  }
});

test('unseen they keep to the bend as well as those who are seen', () => {
  for (const kind of ['car', 'bike']) {
    const [seen, unseen] = [new Road(), new Filmed()].map((road) => {
      const d = kind === 'car' ? road.add(street(), { speed: 9, mood: calm }) : road.ride(path(), { speed: 5, mood: { side: 0, aim: 0, lane: 0 } });
      let off = 0, at = 0;
      road.run(14, (t) => {
        if (t > 1) off = Math.max(off, Math.abs(d.off - (kind === 'car' ? 0 : d.lane)));
        at = d.at;
      });
      return { off, at };
    });
    assert.ok(unseen.off < Math.max(0.45, seen.off + 0.2), `a ${kind} is ${unseen.off.toFixed(2)} m off its line, and ${seen.off.toFixed(2)} if it is seen`);
    assert.ok(Math.abs(unseen.at - seen.at) < 0.08 * seen.at, `a ${kind} has got ${unseen.at.toFixed(0)} m far, and ${seen.at.toFixed(0)} if it is seen`);
  }
});

test('looked at and looked away from, nothing jumps: not the place, nor the speed, nor the heading', () => {
  for (const kind of ['car', 'bike']) {
    const road = new Filmed(), stops = kind === 'bike' ? { until: 95 } : {};
    const d = kind === 'car' ? road.add(street(), { speed: 9, mood: calm }) : road.ride(path(), { speed: 5, mood: stops });
    if (kind === 'car') road.things.push(abandoned(40 + BEND, 2100, 0, Math.PI / 2));
    let last, turns = 0;
    road.run(24, (t) => {
      const { x, z, angle, vx, vz, watched } = d.state, v = Math.hypot(vx, vz);
      // It is on screen for eleven frames, and then for twenty-two it is not.
      road.view = Math.round(t * HZ) % 33 < 11 ? { ...ABOVE, x: 60 } : AWAY;
      if (last) {
        const far = Math.hypot(x - last.x - last.vx / HZ, z - last.z - last.vz / HZ), turn = Math.abs(wrap(angle - last.angle));
        assert.ok(far < 0.04, `a ${kind} at ${t.toFixed(2)} s is ${(100 * far).toFixed(1)} cm from where it was going`);
        assert.ok(Math.abs(v - last.v) < 9.81 * 0.17, `a ${kind} at ${t.toFixed(2)} s goes from ${last.v.toFixed(2)} to ${v.toFixed(2)} m/s`);
        assert.ok(turn < 0.2, `a ${kind} at ${t.toFixed(2)} s turns by ${turn.toFixed(2)}`);
        if (watched !== last.watched) turns++;
      }
      last = { x, z, angle, vx, vz, v, watched };
    });
    assert.ok(turns > 30, `${turns} times`);
  }
});

test('unseen, whoever changes to a way that begins a little further on drives there, and is not put there', () => {
  // Where one road of the town goes over into the next there can be a gap of a metre or two.
  const street = (from) => {
    const row = { x: [], z: [], limit: [], left: [], right: [], over: [] };
    for (let i = 0; i < 100; i++) [from + i, 2000, 14, 0, 0, 0].forEach((v, k) => Object.values(row)[k].push(v));
    return pave('on', row, 1);
  };
  const path = (from) => {
    const draft = new Draft();
    for (let x = 0; x < 100; x += STEP) draft.add(from + x, 2000, 9, 0.7, 0.7, 0);
    return lay('on', draft);
  };
  for (const [name, start, on] of [
    ['car', (road) => road.add(straight({ lanes: 1 }), { at: 40, speed: 12, mood: calm }), street],
    ['bike', (road) => road.ride(track(), { at: 40, speed: 5, mood: { nerve: 0.5, care: 1, side: 0, cruise: 5 } }), path],
  ]) {
    const road = new Filmed(), d = start(road);
    let changed, last;
    road.run(14, (t) => {
      const o = d.state;
      if (last && !o.rests) {
        const far = Math.hypot(o.x - last.x, o.z - last.z), most = Math.max(d.speed, last.speed) * (t - last.t);
        assert.ok(far < most + 0.12, `${name} gets ${far.toFixed(2)} m on and not ${most.toFixed(2)}`);
      }
      if (!last || !o.rests) last = { x: o.x, z: o.z, t, speed: d.speed };
      if (changed || d.at < 60) return;
      changed = on(d.at + 1.6);
      Object.assign(d, { way: changed, at: 0 });
    });
    assert.ok(changed && d.way === changed && d.at > 20, `${name} goes on along it, and is at ${d.at.toFixed(1)}`);
  }
});

test('a queue forms behind whoever stands, and nobody drives into the next one', () => {
  const road = new Filmed(), way = straight({ lanes: 1 });
  const cars = [0, 1, 2, 3, 4].map((i) => road.add(way, { at: 110 - i * 24, speed: 12, seed: 30 + i, mood: { nerve: 0.9, care: 0.7 } }));
  road.things.push(abandoned(170, 2000));
  let stood = false;
  road.run(30, (t) => {
    stood ||= cars.every((d) => !d.speed);
    for (let i = 1; i < cars.length; i++) {
      const a = cars[i - 1].state, b = cars[i].state;
      assert.ok(a.x - b.x > (a.length + b.length) / 2, `at ${t.toFixed(1)} s number ${i} is in the one before it`);
      assert.ok(!a.watched || t < 1);
    }
  });
  assert.ok(stood, 'at one time all of them stand');
});

test('two who meet at a crossing without a light do not go through each other', () => {
  const over = () => {
    const row = { x: [], z: [], limit: [], left: [], right: [], over: [] };
    for (let i = 0; i <= 200; i++) [100, 1900 + i, 12, 0, 0, 0].forEach((v, k) => Object.values(row)[k].push(v));
    return pave('over', row, 1);
  };
  let met = 0;
  for (let late = -8; late <= 8; late += 2) {
    const road = new Filmed(), a = road.add(straight({ length: 200, lanes: 1 }), { at: 30, speed: 10, seed: 3, mood: calm }), b = road.add(over(), { at: 30 + late, speed: 10, seed: 4, mood: calm });
    let deepest = -Infinity, sides = new Set();
    road.run(16, () => {
      const d = depth(a.state, b.state);
      deepest = Math.max(deepest, d);
      // While they touch, neither gets to the other side of the other.
      if (d > 0) sides.add(Math.sign(b.state.x - a.state.x) + ' ' + Math.sign(b.state.z - a.state.z));
    });
    if (deepest > -3) met++;
    assert.ok(deepest < 0.6, `${late} m later they are ${deepest.toFixed(2)} m in each other`);
  }
  assert.ok(met > 3, `they come near each other ${met} times`);
});

test('whoever has been hit slides as far as anybody, and has a turn on every frame until that is over', () => {
  const road = new Filmed(), d = road.add(straight(), { speed: 8, mood: calm });
  road.run(3);
  assert.ok(!d.state.watched);
  d.state.vz += 3;
  let slides = 0;
  road.run(0.5, () => {
    if (!d.slip) return;
    slides++;
    assert.ok(!d.state.rests);
  });
  assert.ok(slides > 3 && Math.abs(d.state.z - 2000) > 0.1, `${slides} frames, and ${(d.state.z - 2000).toFixed(2)} m to the side`);
});

test('one long step is as good as many small ones', () => {
  for (const [kind, simply, really] of [['car', ride, move], ['bike', roll, pedal]]) {
    const [a, b] = [simply, really].map((go) => {
      const road = new Road(), d = kind === 'car' ? road.add(street(), { at: 38, speed: 6, mood: calm }) : road.ride(path(), { at: 38, speed: 4, mood: { lane: 0, aim: 0 } });
      road.run(2);
      const { x, z, angle } = d.state;
      // A quarter of a second round the corner, all at once.
      Object.assign(now, { dt: 0.25, decay: Math.exp(-0.45), answer: 1 - Math.exp(-1.75), settle: Math.exp(-1) });
      go(d.state, d);
      return { x: d.state.vx * 0.25, z: d.state.vz * 0.25, turn: wrap(d.state.angle - angle), speed: d.speed, from: x + z };
    });
    assert.equal(a.from, b.from);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.08, `a ${kind} gets ${Math.hypot(a.x, a.z).toFixed(2)} m far, and not ${Math.hypot(b.x, b.z).toFixed(2)}`);
    assert.ok(Math.abs(a.turn - b.turn) < 0.06 && Math.abs(a.speed - b.speed) < 0.15, `a ${kind} turns ${a.turn.toFixed(3)}, not ${b.turn.toFixed(3)}, and does ${a.speed.toFixed(2)}, not ${b.speed.toFixed(2)}`);
  }
});

// Cars that come down a road to a bay each, some seconds after one another.
const walls = [];
neighbourhood(false, walls);
class Yard extends Filmed {
  constructor(view, ...wanted) {
    super(view);
    this.fixed = walls;
    this.cars = wanted.map(({ bay, before = 85, seed = bay.index + 3 }) => {
      const link = bay.yard.links.at(-1), way = choices[link.road][0].way();
      let at = 0, least = Infinity;
      for (let i = 0; i < way.count; i++) {
        const gap = (way.x[i] - link.x) ** 2 + (way.z[i] - link.z) ** 2;
        if (gap < least) [least, at] = [gap, i * way.step];
      }
      const d = this.add(way, { at: at - before, lane: link.lane ? 3.55 : 0, speed: 7, seed, mood: calm });
      d.visit = createVisit(d);
      // The lights are green for them.
      d.gate = way.gates.findIndex((g) => g.line > d.at + 2);
      if (d.gate < 0 || way.gates.some((g) => g.way !== free && g.line < at)) d.gate = way.gates.length;
      return d;
    });
    this.run(0.1);
    this.cars.forEach((d, i) => this.physics.fleet.visits.send(d, d.visit, wanted[i].bay));
  }
  run(seconds, each = () => {}) {
    const { fleet } = this.physics;
    return super.run(seconds, (t) => {
      fleet.visits.update(t, fleet.crowd);
      return each(t);
    });
  }
}
// How far the back axle is from the point of the way where it was to stop.
function short(d) {
  const { x, z } = read(d.way, d.call.at), { state: o, make } = d;
  return Math.hypot(o.x - make.rear * o.c - x, o.z - make.rear * o.s - z);
}

test('unseen, a car goes into its bay, stands where the way ends, and comes out again', () => {
  for (const bay of bays) {
    const name = `${bay.yard.name} ${bay.index}`, road = new Yard(AWAY, { bay }), [d] = road.cars, v = d.visit;
    const touch = () => assert.ok(!road.physics.impact, `${name}: touches something at ${d.state.x.toFixed(1)}, ${d.state.z.toFixed(1)}`);
    assert.ok(road.run(90, () => touch() || v.doing === CAR.there), `${name}: gets there`);
    road.run(4);
    const { x, z } = d.state;
    assert.ok(Math.hypot(x - bay.x, z - bay.z) < 0.6, `${name}: stands ${Math.hypot(x - bay.x, z - bay.z).toFixed(2)} m from its place`);
    assert.ok(Math.abs(d.at - d.call.at) < 0.01 && short(d) < 0.2, `${name}: stands ${(100 * short(d)).toFixed(1)} cm from where the way ends, and ${(100 * (d.call.at - d.at)).toFixed(1)} before it`);
    road.run(4);
    assert.ok(d.state.x === x && d.state.z === z && v.stands, `${name}: and stays there`);
    takeCarBack(v);
    assert.ok(road.run(90, () => touch() || v.doing === CAR.ride), `${name}: gets out`);
    assert.ok(road.run(40, () => d.speed > 5), `${name}: and drives on`);
  }
});

test('when the camera comes while it is half way in, nothing jumps, and it ends in the same bay', () => {
  for (const bay of bays) for (const share of [0.3, 0.6, 0.8]) {
    const above = { x: bay.x, z: bay.z + 8, height: 60, c: 1, s: 0, pitch: 1.4, tele: 0.05 }, road = new Yard(AWAY, { bay }), [d] = road.cars, v = d.visit;
    const name = `${bay.yard.name} ${bay.index} seen from ${share} on`, last = {};
    let come = 0, was = 0, moved = 0;
    assert.ok(road.run(90, (t) => {
      const { x, z, angle, vx, vz, watched } = d.state, speed = Math.hypot(vx, vz);
      if (d.legs && d.leg === d.legs.length - 1 && d.at > share * d.call.at && d.speed) road.view = above;
      if (last.speed !== undefined && last.legs === d.legs) {
        const far = Math.hypot(x - last.x - last.vx / HZ, z - last.z - last.vz / HZ), turn = Math.abs(wrap(angle - last.angle));
        // On a turn of its own it does as much at once as in eight frames, and a car in a bend is
        // then a little beside where it was going. On screen there is none of that.
        assert.ok(far < (watched && last.watched ? 0.03 : 0.15), `${name}: ${(100 * far).toFixed(1)} cm from where it was going at ${t.toFixed(2)} s`);
        assert.ok(Math.abs(speed - last.speed) < (watched && last.watched ? 0.35 : 2.2), `${name}: from ${last.speed.toFixed(2)} to ${speed.toFixed(2)} m/s at ${t.toFixed(2)} s`);
        assert.ok(turn < 0.02 + 0.3 * (watched && last.watched ? 1 / HZ : 9 / HZ) * Math.max(speed, last.speed), `${name}: turns by ${turn.toFixed(3)} at ${t.toFixed(2)} s`);
        // No swerve in the first second that somebody sees it: it stays as near its line as anybody
        // does who drives round such a bend.
        const beside = Math.abs(d.off - d.aim);
        if (watched && !last.watched) [come, was] = [t, beside];
        if (come && t < come + 1) moved = Math.max(moved, beside - was);
      }
      Object.assign(last, { x, z, angle, vx, vz, speed, watched, legs: d.legs });
      return v.doing === CAR.there;
    }), `${name}: gets there`);
    assert.ok(come && !d.state.rests, `${name}: is seen in the end`);
    assert.ok(moved < 0.3, `${name}: goes ${moved.toFixed(2)} m to the side as it comes into the picture`);
    assert.ok(Math.hypot(d.state.x - bay.x, d.state.z - bay.z) < 0.7, `${name}: stands ${Math.hypot(d.state.x - bay.x, d.state.z - bay.z).toFixed(2)} m from its place`);
  }
});

test('two unseen cars that want to turn into the same yard do it one after the other', () => {
  for (const name of ['parking', 'pizza', 'circle', 'shell']) {
    const [one, two] = bays.filter((b) => b.yard.name === name), road = new Yard(AWAY, { bay: one, before: 60 }, { bay: two, before: 85 }), [a, b] = road.cars;
    let deepest = -Infinity, in1 = false, in2 = false;
    road.run(200, () => {
      deepest = Math.max(deepest, depth(a.state, b.state));
      in1 ||= a.visit.doing === CAR.there;
      in2 ||= b.visit.doing === CAR.there;
      return in1 && in2;
    });
    assert.ok(in1, `${name}: the first one gets there`);
    assert.ok(deepest < 0.02, `${name}: they are ${deepest.toFixed(2)} m in each other`);
  }
});

test('unseen, nobody on foot is driven through: not on the road, and not in a yard', () => {
  const person = (x, z) => ({ key: 'person:1', kind: 'walker', x, z, angle: -Math.PI / 2, length: 0.4, width: 0.5 });
  // Somebody stands in the road, and goes on after a while.
  const road = new Filmed(), d = road.add(straight({ lanes: 1 }), { at: 20, speed: 10, mood: calm });
  let least = Infinity;
  road.others = (t) => [person(110, 2000 - Math.max(0, t - 25) * 1.2)];
  road.run(45, () => {
    const p = road.physics.traffic.find((o) => o.kind === 'walker');
    if (p) least = Math.min(least, -depth(d.state, p));
  });
  assert.ok(least > 0.3 && d.state.x > 125, `comes to ${least.toFixed(2)} m from them, and gets to ${d.state.x.toFixed(0)}`);
  // And on the way into a bay, once the car has set out on it.
  const bay = bays.find((b) => b.yard.name === 'parking'), yard = new Yard(AWAY, { bay }), [car] = yard.cars;
  let stands, since, near = Infinity;
  yard.others = () => (stands ? [person(stands.x, stands.z)] : []);
  assert.ok(yard.run(150, (t) => {
    if (!since && car.legs && car.leg === 0 && car.speed < 4 && car.way.count * car.way.step - car.at > 12) {
      since = t;
      stands = { ...read(car.way, car.at + car.nose + 5) };
    }
    if (since && t > since + 12) stands.x += 1.2 / HZ;
    const p = yard.physics.traffic.find((o) => o.kind === 'walker');
    // Whoever steps up to a car that stands is not driven into.
    if (p && car.speed) near = Math.min(near, -depth(car.state, p));
    return car.visit.doing === CAR.there;
  }), 'gets into the bay after that');
  assert.ok(since && near > 0.3, `in the yard it comes to ${near.toFixed(2)} m from them`);
});

test('unseen, a bicycle gets into its place and out of it, and touches nothing', () => {
  const faults = [];
  for (const spot of spots) {
    const road = new Filmed(), way = tracks[spot.line][0].way(), d = road.ride(way, { at: passing(way, spot) - 32, speed: 4, seed: spot.index * 31 + 3 });
    road.fixed = walls;
    road.run(0.1);
    sendTo(d, spot);
    d.light = way.lights.length;
    const name = spot.kind + spot.index, touched = () => road.physics.impact && faults.push(`${name} touches something at ${d.state.x.toFixed(1)}, ${d.state.z.toFixed(1)}`);
    if (!road.run(40, () => touched() || d.doing === ON.away)) {
      faults.push(`${name}: never gets there, ${d.doing}`);
      continue;
    }
    // Somebody has to be there to push it up to where it leans.
    d.afoot = true;
    road.run(3);
    const far = Math.hypot(d.state.x - spot.x, d.state.z - spot.z);
    if (far > 0.05 || Math.abs(d.speed) > 0.01) faults.push(`${name}: stands ${far.toFixed(2)} m beside it`);
    takeBack(d);
    if (!road.run(40, () => touched() || (d.doing === ON.ride && !d.spot))) faults.push(`${name}: does not get out, ${d.doing}`);
  }
  assert.deepEqual(faults, []);
});
