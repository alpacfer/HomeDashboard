// How somebody who drives gets into a car park or up to a pump, and out again: by a way
// that they look for themselves, from the ground as it is at that moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chassis, makes } from '../lib/street/chassis.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { roadSurface } from '../lib/street/render.ts';
import { outline, touch } from '../lib/street/physics/cars/outline.ts';
import { pave, read } from '../lib/street/physics/cars/ways.ts';
import { choices } from '../lib/street/physics/cars/network.ts';
import { OVER, Planner } from '../lib/street/physics/cars/planner.ts';
import { CAR, createVisit, fedUp, reachOf, takeCarBack } from '../lib/street/physics/cars/visits.ts';
import { bays, free, links, yards } from '../lib/street/physics/cars/yards.ts';
import { Road, abandoned, live, straight } from './helpers/road.mjs';

const fixed = [];
const ground = roadSurface(neighbourhood(false, fixed));
const record = (o) => ({ ...o, vx: 0, vz: 0, c: Math.cos(o.angle), s: Math.sin(o.angle), radius: Math.hypot(o.length, o.width) / 2 });
const crowd = (more = []) => ({ count: 0, who: [], x: [], z: [], solid: [...fixed, ...more].map(record) });
// By the sides of either, how far apart two of them are: less than nothing is inside.
function apart(a, b) {
  let most = -Infinity;
  for (const o of [a, b]) for (const turn of [0, Math.PI / 2]) {
    const x = Math.cos(o.angle + turn), z = Math.sin(o.angle + turn);
    const reach = (p) => (Math.abs(Math.cos(p.angle) * x + Math.sin(p.angle) * z) * p.length + Math.abs(Math.sin(p.angle) * x - Math.cos(p.angle) * z) * p.width) / 2;
    most = Math.max(most, Math.abs((a.x - b.x) * x + (a.z - b.z) * z) - reach(a) - reach(b));
  }
  return most;
}
const usual = makes.map((m, i) => ({ ...chassis(i), i })).filter((m) => m.length <= 4.7);
const longest = usual.reduce((a, b) => (b.length > a.length ? b : a)), small = usual.reduce((a, b) => (b.length < a.length ? b : a));

function find(bay, make, into, among = crowd()) {
  const planner = new Planner(), c = Math.cos(bay.angle), s = Math.sin(bay.angle);
  planner.begin({}, bay.yard, make, bay.x - make.rear * c, bay.z - make.rear * s, bay.angle, into, among);
  let frames = 0;
  while (!planner.step(45)) assert.ok(++frames < 900, 'it never makes up its mind');
  return planner.found;
}
// The car as it stands at each point of a way, for a leg driven forwards or backwards.
function* along({ gear, x, z }, make, keep = 5) {
  for (let i = keep; i < x.length - keep; i++) {
    const angle = Math.atan2((z[i + 1] - z[i - 1]) * gear, (x[i + 1] - x[i - 1]) * gear);
    yield { x: x[i] + make.rear * Math.cos(angle), z: z[i] + make.rear * Math.sin(angle), angle, length: make.length, width: make.width };
  }
}

test('every bay has room for the longest car that stops there, and for whoever gets out of it', () => {
  assert.deepEqual(yards.map((y) => y.name).sort(), ['circle', 'parking', 'pizza', 'shell']);
  assert.ok(bays.length >= 14 && bays.filter((b) => b.pump).length >= 6);
  bays.forEach((bay, i) => {
    assert.equal(bay.index, i);
    const car = { ...bay, length: longest.length, width: longest.width }, foot = { x: bay.footX, z: bay.footZ, angle: 0, length: 0.4, width: 0.4 };
    for (const o of fixed) {
      assert.ok(apart(car, o) > 0.1, `${bay.yard.name} ${i}: ${apart(car, o).toFixed(2)} m from ${o.key}`);
      assert.ok(apart(foot, o) > 0, `${bay.yard.name} ${i}: nobody can stand beside it for ${o.key}`);
    }
    for (const other of bays.slice(0, i)) assert.ok(apart(car, { ...other, length: longest.length, width: longest.width }) > 0.3, `${i} and ${other.index}`);
  });
  for (const link of links) assert.ok(link.from < link.to && Math.abs(Math.hypot(link.c, link.s) - 1) < 1e-9);
});

test('a driver finds a way into every bay and out of it, whatever the car, and it touches nothing', () => {
  const faults = [];
  for (const bay of bays) for (const make of [small, longest]) for (const into of [true, false]) {
    const name = `${bay.yard.name} ${bay.index} ${into ? 'in' : 'out'} by ${make.style}`, plan = find(bay, make, into);
    if (!plan) {
      faults.push(name + ': no way');
      continue;
    }
    let least = Infinity, thing, last;
    for (const leg of plan.legs) {
      const n = leg.x.length - 1;
      for (const car of along(leg, make)) for (const o of fixed) {
        const gap = apart(car, o);
        if (gap < least) [least, thing] = [gap, o.key];
      }
      if (last && Math.hypot(last.x - leg.x[0], last.z - leg.z[0]) > 5.2) faults.push(name + ': the next part begins somewhere else');
      last = { x: leg.x[n], z: leg.z[n] };
    }
    if (least < 0.02) faults.push(`${name}: ${least.toFixed(2)} m from ${thing}`);
    // Nobody backs onto a road, or off it.
    if ((into ? plan.legs[0] : plan.legs.at(-1)).gear !== 1) faults.push(name + ': backs across the kerb');
  }
  assert.deepEqual(faults, []);
});

test('no wheel goes over a kerb on the way in or out, but where it is low', () => {
  const faults = [];
  for (const bay of bays) for (const make of [small, longest]) for (const into of [true, false]) for (const { gear, x, z } of find(bay, make, into).legs) {
    let was;
    // Both ends go on for a little after the place where the car stops.
    const ends = Math.ceil((OVER + make.rear + make.front) / 0.5);
    for (let i = ends; i < x.length - ends; i++) {
      const dx = (x[i] - x[i - 1]) * gear, dz = (z[i] - z[i - 1]) * gear, far = Math.hypot(dx, dz), c = dx / far, s = dz / far, base = make.rear + make.front;
      const wheels = [[0, 1], [0, -1], [base, 1], [base, -1]].map(([u, side]) => [x[i] + u * c - side * make.track * s, z[i] + u * s + side * make.track * c]);
      const height = wheels.map(([u, v]) => ground(u, v));
      const step = was ? Math.max(...height.map((y, k) => Math.abs(y - was[k]))) : 0;
      if (step > 0.075) faults.push(`${bay.yard.name} ${bay.index} ${into ? 'in' : 'out'} by ${make.style}: ${step.toFixed(2)} m at ${x[i].toFixed(1)}, ${z[i].toFixed(1)}`);
      was = height;
    }
  }
  assert.deepEqual(faults, []);
});

test('it is another way when somebody stands in the first one, and none when nobody gets through', () => {
  const bay = bays.find((b) => b.yard.name === 'parking'), make = usual[0], plan = find(bay, make, true);
  const cars = plan.legs.flatMap((leg) => [...along(leg, make)]), middle = cars[Math.floor(cars.length * 0.62)];
  const crate = { key: 'heap', kind: 'crate', x: middle.x, z: middle.z, angle: 0, length: 0.7, width: 0.7 }, other = find(bay, make, true, crowd([crate]));
  if (other) for (const leg of other.legs) for (const car of along(leg, make)) assert.ok(apart(car, crate) > 0, 'it goes through the heap');
  const wall = { key: 'shut', kind: 'wall', x: bay.yard.mouths[0].x, z: bay.yard.mouths[0].z + 4, angle: 0, length: 30, width: 1 };
  assert.equal(find(bay, make, true, crowd([wall])), undefined);
});

// A road with one car on it that is on its way to a bay.
function visit(bay, { paint = 0, before = 85, things = [], seed = 7 } = {}) {
  const link = bay.yard.links.at(-1), road = new Road(), way = choices[link.road][0].way();
  let at = 0, least = Infinity;
  for (let i = 0; i < way.count; i++) {
    const gap = (way.x[i] - link.x) ** 2 + (way.z[i] - link.z) ** 2;
    if (gap < least) [least, at] = [gap, i * way.step];
  }
  road.fixed = fixed;
  road.things.push(...things);
  const lane = link.lane ? 3.55 : 0, d = road.add(way, { paint, at: at - before, lane, speed: 7, seed, mood: { nerve: 0.5, care: 1 } });
  d.gate = way.gates.findIndex((g) => g.line > d.at + 2);
  if (d.gate < 0) d.gate = way.gates.length;
  const { fleet } = road.physics, v = (d.visit = createVisit(d));
  road.run(0.1);
  // The lights are green for them.
  if (way.gates.some((g) => g.way !== free && g.line < at)) d.gate = way.gates.length;
  assert.ok(reachOf(d, bay.yard) > 0, `${bay.yard.name} is ahead`);
  fleet.visits.send(d, v, bay);
  const go = (seconds, each = () => {}) => road.run(seconds, (t) => {
    fleet.visits.update(t, fleet.crowd);
    return each(t);
  });
  return { road, d, v, fleet, go };
}

test('a car turns in, stops in its bay, stands there, and drives back out onto the road', () => {
  const faults = [];
  for (const bay of bays) {
    const name = `${bay.yard.name} ${bay.index}`, { road, d, v, go } = visit(bay, { seed: bay.index + 3 });
    const hit = () => road.physics.impact && faults.push(`${name}: touches something at ${d.state.x.toFixed(1)}, ${d.state.z.toFixed(1)}`);
    if (!go(90, () => hit() || v.doing !== CAR.come) || v.doing !== CAR.there) {
      faults.push(`${name}: never gets there, ${v.doing}`);
      continue;
    }
    const { x, z } = d.state, far = Math.hypot(x - bay.x, z - bay.z);
    if (far > 0.7) faults.push(`${name}: stops ${far.toFixed(2)} m from its place`);
    go(5);
    if (Math.hypot(d.state.x - x, d.state.z - z) > 0.03 || !v.stands) faults.push(name + ': does not stay there');
    takeCarBack(v);
    if (!go(90, () => hit() || v.doing === CAR.ride)) faults.push(name + ': does not get out');
    else if (!go(50, () => d.speed > 5)) faults.push(name + ': does not drive on');
  }
  assert.deepEqual(faults, []);
});

test('whoever stands before a driveway that is taken has enough of it in the end, and drives on', () => {
  const bay = bays.find((b) => b.yard.name === 'pizza'), { d, v, fleet, go } = visit(bay);
  assert.ok(go(40, () => !!d.legs), 'has found a way');
  const turn = d.way.gates.find((g) => g.way === free);
  Object.assign(d, { at: turn.hold - d.nose - 2, gate: d.way.gates.indexOf(turn), stood: 20, going: false });
  assert.ok(!fedUp(d), 'half a minute is nothing');
  d.stood = 100;
  assert.ok(fedUp(d));
  const p = read(d.way, d.at);
  Object.assign(d.state, { x: p.x + d.make.rear * p.c, z: p.z + d.make.rear * p.s, c: p.c, s: p.s });
  fleet.visits.update(50, fleet.crowd);
  assert.ok(!d.legs && !d.call, 'and is on the road again');
  fleet.visits.update(50.1, fleet.crowd);
  assert.ok(!v.bay && v.doing === CAR.ride && !fleet.visits.live.length, 'with nothing on their mind');
});

test('on a tight bend a driver reckons with the corner that swings out, and on a straight road with none', () => {
  // The same bicycle stands a metre and a third beside the way: once by the bend, once by the road.
  const R = 6, row = { x: [], z: [], limit: [], left: [], right: [], over: [] }, wide = 1.35;
  for (let a = 0; a <= 28; a++) {
    const t = Math.max(0, a - 6) / R;
    row.x.push(Math.min(a, 6) + R * Math.sin(t));
    row.z.push(3000 + R - R * Math.cos(t));
    for (const list of [row.left, row.right, row.over]) list.push(0);
    row.limit.push(5);
  }
  const bend = pave('test', row, 1), road = new Road(), d = road.add(bend, { paint: 0, at: 5, speed: 3 }), stood = road.add(straight({ z: 4000 }), { paint: 0, at: 5, speed: 3 });
  road.run(0.05);
  const bike = (x, z, angle) => record({ kind: 'bike', x, z, angle, length: 1.8, width: 0.54 }), among = (o) => ({ count: 1, who: [o] });
  // To the outside of it, which is on the left.
  const t = 0.8, out = bike(6 + (R + wide) * Math.sin(t), 3000 + R - (R + wide) * Math.cos(t), t);
  assert.ok(outline(d, d.state, among(out)) && touch.gap > 0 && touch.gap < 6, `${touch.gap} m to it`);
  assert.equal(touch.who, out);
  assert.ok(!outline(stood, stood.state, among(bike(12, 4000 - wide, 0))), 'there is room enough beside a straight road');
  // Whoever is on the move is gone by then, and whoever stands behind the car is no reason to stay.
  assert.ok(!outline(d, d.state, among({ ...out, vx: 2 })));
  assert.ok(!outline(d, d.state, among(bike(d.state.x - 2.6, d.state.z, 0))));
});

test('nobody heads for a bay that somebody has, or that something stands in', () => {
  const [bay, other] = bays, { v, fleet } = visit(bay), { visits, crowd: seen } = fleet;
  assert.ok(!visits.isFree(bay, seen) && visits.isFree(other, seen));
  const { x, z, angle } = other, road = new Road();
  road.things.push(abandoned(x, z, 0, angle));
  road.run(0.1);
  assert.ok(!road.physics.fleet.visits.isFree(other, road.physics.fleet.crowd));
  assert.equal(v.doing, CAR.come);
});

test('in the street, those who drive by choose for themselves whether to stop, and where', () => {
  const chosen = new Set(), did = new Set();
  // Some have nothing to do here, so it may take a while, and more than one street. In the
  // longest of them nobody leaves for two minutes, so there are more of them than it takes.
  for (const seed of [8, 1, 4, 7, 17, 10]) if (chosen.size < 2 || did.size < 3) live(seed, 150, (fleet, t, street, i) => {
    if (i % 10) return false;
    for (const v of fleet.visits.live) {
      if (!v.driver.key.startsWith('left')) chosen.add(v.driver.key + ' ' + v.bay.index);
      did.add(v.doing);
    }
    return chosen.size >= 2 && did.size >= 3;
  });
  assert.ok(chosen.size >= 2, `${chosen.size} have turned in`);
  assert.ok(did.has(CAR.come) && did.has(CAR.there) && did.has(CAR.leave), [...did].join());
});
