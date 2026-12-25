// Where bicycles can be left, and how their riders get there and away again: by a way
// that they find themselves, round whatever stands there at the time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ahead, errand, leaveAt, sendTo, takeBack } from '../lib/street/physics/bikes/errand.ts';
import { passing, spots } from '../lib/street/physics/bikes/parking.ts';
import { begins, wayIn, wayOut } from '../lib/street/physics/bikes/pathfinder.ts';
import { ON, createCyclist } from '../lib/street/physics/bikes/rider.ts';
import { Riders } from '../lib/street/physics/bikes/riders.ts';
import { choices } from '../lib/street/physics/bikes/tracks.ts';
import { StreetPhysics } from '../lib/street/physics.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { roadSurface } from '../lib/street/render.ts';
import { Road } from './helpers/road.mjs';

const fixed = [];
const ground = roadSurface(neighbourhood(false, fixed));
const wayOf = (spot) => choices[spot.line][0].way();
// How far apart two of them are, by the sides of either: less than nothing is inside.
function apart(a, b) {
  let most = -Infinity;
  for (const o of [a, b]) for (const turn of [0, Math.PI / 2]) {
    const x = Math.cos(o.angle + turn), z = Math.sin(o.angle + turn);
    const reach = (p) => (Math.abs(Math.cos(p.angle) * x + Math.sin(p.angle) * z) * p.length + Math.abs(Math.sin(p.angle) * x - Math.cos(p.angle) * z) * p.width) / 2;
    most = Math.max(most, Math.abs((a.x - b.x) * x + (a.z - b.z) * z) - reach(a) - reach(b));
  }
  return most;
}
const bicycle = ({ x, z, angle }) => ({ x, z, angle, length: 1.8, width: 0.4 });

test('there are places in the stands, along the walls and at the lamps, and nothing stands in any of them', () => {
  const kinds = Object.groupBy(spots, (spot) => spot.kind);
  assert.ok(kinds.rack.length >= 8 && kinds.wall.length >= 6 && kinds.lamp.length >= 6, Object.entries(kinds).map(([kind, list]) => kind + ' ' + list.length).join());
  spots.forEach((spot, i) => {
    assert.equal(spot.index, i);
    for (const o of fixed) assert.ok(apart(bicycle(spot), o) > -0.12, `${spot.kind} ${i} is in ${o.key}, a ${o.kind}: ${apart(bicycle(spot), o).toFixed(2)}`);
    for (const other of spots.slice(0, i)) assert.ok(apart({ ...bicycle(spot), width: 0.25 }, { ...bicycle(other), width: 0.25 }) > 0, `${i} is in ${other.index}`);
    // Whoever has left it there can walk up to it.
    const foot = { x: spot.footX, z: spot.footZ, angle: 0, length: 0.4, width: 0.4 };
    for (const o of fixed) assert.ok(apart(foot, o) > 0, `nobody can stand beside ${spot.kind} ${i} for ${o.key}`);
    assert.ok(passing(wayOf(spot), spot) > 0, `no track goes by ${spot.kind} ${i}`);
  });
});

test('a rider gets into every one of the places and out again, without touching anything', () => {
  const faults = [];
  for (const spot of spots) {
    const road = new Road(), way = wayOf(spot), d = road.ride(way, { at: passing(way, spot) - 32, speed: 4, seed: spot.index * 31 + 3 });
    road.fixed = fixed;
    road.run(0.1);
    sendTo(d, spot);
    d.light = way.lights.length;
    const name = spot.kind + spot.index, touched = () => road.physics.impact && faults.push(`${name} touches something at ${d.state.x.toFixed(1)}, ${d.state.z.toFixed(1)}`);
    if (!road.run(40, () => touched() || d.doing === ON.away)) faults.push(`${name}: never gets there, ${d.doing}`);
    if (d.doing !== ON.away) continue;
    // Somebody has to be there to push it up to where it leans.
    d.afoot = true;
    road.run(3);
    const { state: o } = d, far = Math.hypot(o.x - spot.x, o.z - spot.z);
    if (far > 0.05 || Math.abs(d.speed) > 0.01) faults.push(`${name}: stands ${far.toFixed(2)} m beside it`);
    if (spot.lean && d.lean * spot.lean < 0.1) faults.push(`${name}: leans the wrong way, ${d.lean.toFixed(2)}`);
    road.run(1);
    if (Math.hypot(o.x - spot.x, o.z - spot.z) > 0.05) faults.push(name + ': does not stay there');
    takeBack(d);
    if (!road.run(40, () => touched() || (d.doing === ON.ride && !d.spot))) faults.push(`${name}: does not get out, ${d.doing}`);
    if (!d.spot && !road.run(8, () => d.speed > 2.5)) faults.push(name + ': does not ride on');
  }
  assert.deepEqual(faults, []);
});

test('a rider takes a kerb slowly, and a high one only where there is no other way', () => {
  let kerbs = 0;
  const high = new Set(), fast = [];
  for (const spot of spots) {
    const road = new Road(), way = wayOf(spot), d = road.ride(way, { at: passing(way, spot) - 32, speed: 4, seed: spot.index * 31 + 3 });
    road.fixed = fixed;
    road.physics.surface = ground;
    road.run(0.1);
    sendTo(d, spot);
    d.light = way.lights.length;
    let last;
    assert.ok(road.run(45, () => {
      const height = ground(d.state.x, d.state.z), up = Math.abs(height - (last ?? height));
      last = height;
      if (up > 0.03 && d.way !== way) {
        kerbs++;
        if (up > 0.1) high.add(spot.kind + spot.index);
        if (d.speed > 2.4) fast.push(`${spot.kind}${spot.index} at ${d.speed.toFixed(1)} m/s`);
      }
      return d.doing === ON.away;
    }), `${spot.kind}${spot.index}: never gets there`);
  }
  assert.ok(kerbs > 20, kerbs + ' kerbs');
  assert.deepEqual(fast, []);
  // The one on the grass.
  assert.ok(high.size <= 1, [...high].join());
});

test('a rider finds another way when something stands in the first one, and drives on when there is none', () => {
  const spot = spots.find((s) => s.kind === 'wall'), way = wayOf(spot), pass = passing(way, spot);
  const crowd = (list) => ({ count: list.length, who: list, solid: [], x: list.map((o) => o.x), z: list.map((o) => o.z) });
  const body = (x, z, size) => ({ key: 'b', kind: 'crate', x, z, vx: 0, vz: 0, c: 1, s: 0, length: size, width: size, radius: size * 0.71 });
  const rider = () => {
    const d = createCyclist('r', way, 5, 3);
    d.at = pass - begins(d);
    return d;
  };
  const o = { x: 0, z: 0, c: 1, s: 0 }, free = wayIn(rider(), o, spot, crowd([]));
  assert.ok(free);
  // A crate on the bend that they would have taken.
  const at = Math.round(free.count * 0.72);
  const block = body(free.x[at], free.z[at], 0.4), round = wayIn(rider(), o, spot, crowd([block]));
  if (round) for (let i = 0; i < round.count - 3; i++) assert.ok(Math.hypot(round.x[i] - block.x, round.z[i] - block.z) > 0.3, 'it goes through the crate');
  assert.equal(wayIn(rider(), o, spot, crowd([body(spot.x, spot.z, 3)])), undefined);
  // In the street: somebody has filled the place while they were on the way.
  const road = new Road(), d = road.ride(way, { at: pass - 30, speed: 4 });
  road.run(0.1);
  sendTo(d, spot);
  d.light = way.lights.length;
  const home = { x: spot.x, z: spot.z, angle: 0 };
  road.things.push({ key: 'heap', kind: 'crate', length: 2.4, width: 1.2, home, ...home });
  assert.ok(road.run(25, () => d.at > pass + 10 && !d.spot && d.doing === ON.ride), 'rides on');
  assert.ok(!road.physics.impact);
});

test('a bicycle can be too far on to turn off, and a place is taken from when somebody is on the way there', () => {
  const [spot, other] = spots, way = wayOf(spot), pass = passing(way, spot);
  assert.equal(ahead(way, pass - 10, spot), -1);
  assert.ok(Math.abs(ahead(way, pass - 40, spot) - 40) < 1e-6);
  const riders = new Riders(), d = createCyclist('r', way, 5, 3);
  riders.list.push(d);
  assert.ok(riders.isFree(spot));
  sendTo(d, spot);
  assert.ok(!riders.isFree(spot) && riders.isFree(other));
  const left = riders.park(other, 0.4);
  assert.ok(left.doing === ON.away && left.afoot && !riders.isFree(other));
  // What is parked stays where it is when the clock jumps.
  riders.begin(500, 3);
  assert.ok(riders.list.includes(left) && d.gone);
  const again = createCyclist('r', way, 5, 3);
  leaveAt(again, spot);
  assert.ok(Math.abs(again.lean) > 0 && again.stands === 0);
  assert.ok(errand(createCyclist('q', way, 5, 3), {}, {}), 'whoever has no errand just rides');
});

test('the way out of a place goes backwards first where the wall is in front', () => {
  const rack = spots.find((s) => s.kind === 'rack' && s.line === 'south'), d = createCyclist('r', wayOf(rack), 5, 0);
  const crowd = { count: 0, who: [], solid: fixed.map((o) => ({ ...o, c: Math.cos(o.angle), s: Math.sin(o.angle), radius: Math.hypot(o.length, o.width) / 2 })), x: [], z: [] };
  const o = { x: rack.stopX, z: rack.stopZ, angle: rack.angle, c: Math.cos(rack.angle), s: Math.sin(rack.angle) }, legs = wayOut(d, o, rack, crowd);
  assert.deepEqual(legs.map((leg) => leg.gear), [-1, 1]);
  const [back, on] = legs, n = back.count - 1;
  assert.ok(Math.hypot(back.x[n] - on.x[0], back.z[n] - on.z[0]) < 0.6, 'and the one goes on where the other ends');
});

test('a wall holds people back, whatever makes them walk at it', () => {
  const physics = new StreetPhysics();
  const body = (key, kind, z, length, width) => ({ key, kind, x: 2000, z, angle: 0, length, width, y: 0 });
  const wall = body('wall', 'wall', 2000, 20, 0.42);
  let least = Infinity;
  for (let i = 0; i < 120; i++) {
    // The way they are given leads through it, at a walking pace.
    const who = body('person', 'walker', 2002 - i / 25, 0.46, 0.52);
    physics.step(i / 30, [who], 1, [wall]);
    least = Math.min(least, who.z);
  }
  assert.ok(least > 2000.35 && least < 2001, `got to ${(least - 2000).toFixed(2)} m from the middle of it`);
});

test('nobody on foot pushes a parked bicycle along by walking into it', () => {
  // Along it from behind, where it would roll, and from the side.
  for (const turn of [0, Math.PI, Math.PI / 2]) {
    const spot = spots.find((s) => s.kind === 'lamp'), road = new Road(), d = road.physics.riders.park(spot, 0.4);
    road.run(0.5);
    const { x, z } = d.state, angle = spot.angle + turn, c = Math.cos(angle), s = Math.sin(angle), at = { x: x - 2.2 * c, z: z - 2.2 * s };
    const who = () => road.physics.states.get('person');
    // One of the people of the street, but one who sees nothing: always straight on.
    road.others = () => {
      const { x: px, z: pz } = who() ?? at;
      return [{ key: 'person', kind: 'walker', led: true, minded: true, x: px + 0.04 * c, z: pz + 0.04 * s, angle, length: 0.44, width: 0.51 }];
    };
    let gone = 0, near = Infinity;
    road.run(6, () => {
      gone = Math.max(gone, Math.hypot(d.state.x - x, d.state.z - z));
      near = Math.min(near, Math.hypot(who().x - x, who().z - z));
    });
    assert.ok(near < 1.2, `they never got to it, ${near.toFixed(2)} m`);
    assert.ok(gone < 0.01, `it was pushed ${gone.toFixed(2)} m`);
  }
});
