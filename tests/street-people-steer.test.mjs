import test from 'node:test';
import assert from 'node:assert/strict';
import { APART, People, Scene, headFor, lead, look, roomAt } from '../lib/street/people.ts';
import { clearLine, green } from '../lib/street/people/crossing.ts';
import { claim, doors, face, letGo } from '../lib/street/people/doors.ts';
import { Ground, away } from '../lib/street/people/ground.ts';
import { links } from '../lib/street/people/paths.ts';
import { DO, createPerson } from '../lib/street/people/person.ts';
import { survey } from '../lib/street/people/steer.ts';
import { places } from '../lib/street/people/places.ts';
import { getUnstuck, legOf } from '../lib/street/people/way.ts';
import { northSignal, signal } from '../lib/street/traffic.ts';
import { townSignal } from '../lib/street/traffic/lights.ts';
import { quiet } from './helpers/quiet.mjs';

const walker = (x, z, more = {}) => ({
  x, z, vx: 0, vz: 0, turned: 0, hug: 0, hand: 1, side: 0, aimX: 1, aimZ: 0, walled: false, apart: APART,
  speed: 0, thinkAt: 0, turnAt: 0, stuck: 0, body: { key: 'walker' }, ...more,
});
const vehicle = (x, z, more = {}) => {
  const o = { key: 'car', kind: 'car', x, z, angle: 0, length: 4.24, width: 1.86, vx: 0, vz: 0, lift: 0, ...more };
  return { ...o, c: Math.cos(o.angle), s: Math.sin(o.angle), radius: Math.hypot(o.length, o.width) / 2 };
};
// Goes to (x, z) for at most `seconds`, and keeps the least room there was on the way.
function walk(p, x, z, scene, seconds = 20) {
  let least = Infinity;
  scene.dt = 1 / 30;
  for (let i = 0; i < seconds * 30; i++) {
    scene.time += scene.dt;
    if (headFor(p, x, z, 1.4, scene) < 0.3) return { least, time: i / 30 };
    p.vx = p.aimX * p.speed;
    p.vz = p.aimZ * p.speed;
    p.x += p.vx * scene.dt;
    p.z += p.vz * scene.dt;
    look(p, scene.ground, scene.vehicles, scene.crowd, undefined, 'walker');
    least = Math.min(least, roomAt(p.x, p.z));
  }
  return { least, time: Infinity };
}

test('they go round a wall, a car that stands there and somebody else, without touching any of them', () => {
  const wall = new Scene(0);
  wall.ground.learn([{ kind: 'wall', x: 0, z: 0, angle: 0.3, length: 0.4, width: 5 }]);
  const car = new Scene(0);
  car.vehicles.push(vehicle(0, 0.2, { angle: 1.2 }));
  const other = new Scene(0);
  other.crowd.push({ key: 'other', x: 0, z: 0, vx: 0, vz: 0 });
  for (const [name, scene, room] of [['wall', wall, 0.2], ['car', car, 0.2], ['somebody', other, 0.18]]) {
    const { least, time } = walk(walker(-5, 0), 5, 0, scene);
    assert.ok(time < 12, `${name}: ${time} s`);
    assert.ok(least > room, `${name}: ${least} m`);
  }
});

test('a survey of the frame leaves out nobody who is near, nor whoever has turned up since', () => {
  const scene = new Scene(0), { ground, vehicles, crowd } = scene;
  for (let i = 0; i < 40; i++) {
    crowd.push({ key: 'p' + i, x: (i * 7.3) % 31, z: (i * 3.1) % 17, vx: 0, vz: 0 });
    vehicles.push(vehicle((i * 5.9) % 37, (i * 11.3) % 41, { key: 'v' + i, angle: i, vx: i % 5 ? 0 : 3 }));
  }
  const rooms = () => {
    const seen = [];
    for (let x = 0; x < 36; x += 1.3) for (let z = 0; z < 40; z += 1.7) {
      look({ x, z }, ground, vehicles, crowd);
      seen.push(roomAt(x, z));
    }
    return seen;
  };
  const before = rooms();
  survey(vehicles, crowd);
  assert.deepEqual(rooms(), before);
  // They all go on a little after it, and somebody else comes.
  for (const o of [...crowd, ...vehicles]) o.x += 0.9;
  crowd.push({ key: 'late', x: 5, z: 5, vx: 0, vz: 0 });
  const moved = rooms();
  survey(vehicles, crowd);
  assert.deepEqual(rooms(), moved);
  assert.notDeepEqual(moved, before);
});

test('what stands on the ground is found from everywhere within three metres of it', () => {
  const ground = new Ground(), hedge = { kind: 'wall', x: 13, z: -40, angle: 0.7, length: 22, width: 1.1 };
  ground.learn([hedge, { ...hedge, kind: 'crate', x: 200 }]);
  let seen = 0;
  for (let x = 0; x < 28; x += 0.9) for (let z = -52; z < -28; z += 0.9) {
    const block = { x: 13, z: -40, c: Math.cos(0.7), s: Math.sin(0.7), length: 11, width: 0.55 };
    if (away(block, x, z) > 3) continue;
    seen++;
    assert.equal(ground.around(x, z).length, 1);
  }
  assert.ok(seen > 100);
  assert.equal(ground.around(200, -40).length + ground.around(9000, 0).length, 0);
  assert.ok(away({ x: 0, z: 0, c: 1, s: 0, length: 2, width: 1 }, 1, 0) < 0);
});

test('nobody sets off in front of a car, but behind it, or when it is far away or slow', () => {
  const across = (x, vx) => clearLine(0, 0, 0, 7, 1.4, [vehicle(x, 3.5, { vx })]);
  assert.equal(across(-25, 10), false);
  assert.equal(across(4, 10), true);
  assert.equal(across(-58, 3), true);
  assert.equal(across(-90, 10), true);
  // One that stands there can be gone round, and a bicycle track is only for bicycles.
  assert.equal(across(0, 0), true);
  assert.equal(clearLine(0, 0, 0, 2, 1.4, [vehicle(-12, 1, { vx: 10 })], 1, true), true);
  assert.equal(clearLine(0, 0, 0, 2, 1.4, [vehicle(-6, 1, { vx: 5, kind: 'bike' })], 1, true), false);
});

test('the green man comes only while the cars that cross that way have red', () => {
  const lit = links.filter((l) => l.lights), seen = new Set();
  assert.equal(lit.filter((l) => !l.lights.crossing).length, 12);
  assert.equal(lit.filter((l) => l.lights.crossing).length, 3);
  for (const link of lit) for (let t = 0; t < 120; t += 0.25) {
    if (green(link.lights, t) <= 0) continue;
    seen.add(link);
    const { side, north, arm, crossing, road } = link.lights;
    const colour = crossing ? townSignal(crossing, road, t) : north ? northSignal(t, side < 0, !arm) : signal(t, !arm).colour;
    assert.notEqual(colour, 'green', JSON.stringify(link.lights) + ' at ' + t);
  }
  assert.equal(seen.size, lit.length);
});

test('through a door there is one at a time, and it is open before they are in it', () => {
  const scene = new Scene(0), goal = places.findIndex((p) => p.name === 'market'), place = places[goal];
  const one = { index: 0, goal, state: DO.queue, x: place.x, z: place.z }, other = { ...one, index: 1 };
  assert.ok(claim(one, scene));
  assert.ok(!claim(other, scene));
  scene.dt = 0.1;
  for (let i = 0; i < 4; i++) doors([one, other], scene);
  assert.ok(scene.openings[goal] > 0.6);
  letGo(one, scene);
  assert.ok(claim(other, scene));
  // Whoever has gone elsewhere keeps no door, and it closes behind them.
  other.goal = 0;
  for (let i = 0; i < 10; i++) doors([one, { ...other, state: DO.walk }], scene);
  assert.equal(scene.busy[goal], -1);
  assert.equal(scene.openings[goal], 0);
});

test('nobody turns or reaches full pace at once', () => {
  const p = { x: 0, z: 0, facing: Math.PI, speed: 0 };
  let last = p.facing, fastest = 0, frames = 0;
  while (!lead(p, 3, 0, 1.2, 1 / 30) && ++frames < 300) {
    assert.ok(Math.abs(p.facing - last) < 0.21 && p.speed - fastest < 0.16);
    last = p.facing;
    fastest = Math.max(fastest, p.speed);
  }
  assert.ok(frames < 130 && fastest > 1.1 && Math.abs(Math.cos(p.facing) - 1) < 0.01, frames + ' frames');
  assert.ok(Math.abs(face({ facing: 3 }, -3, 0.01)) < 0.3, 'the short way round');
});

test('whoever waits for a car that never gets away looks for another way in the end', () => {
  const people = new People(3), { scene } = people, physics = { ...quiet(), traffic: [], turn: (_, dt) => dt };
  for (let i = 0; i < 600; i++) people.step(i / 15, [], (i / 15) * 1000, physics);
  const p = people.list.find((o) => o.state === DO.walk && o.leader < 0 && legOf(o)?.way === 'walk');
  const begin = scene.time, wait = () => {
    scene.dt = 1 / 30;
    scene.time += scene.dt;
    p.body.reaction = 'brake';
    return getUnstuck(p, scene, false);
  };
  while (scene.time < begin + 10) assert.ok(!wait() && !p.tries, 'a car may take its time');
  let over = false;
  while (!over && scene.time < begin + 180) over = wait();
  assert.ok(over || p.state !== DO.walk, 'still there after three minutes');
});

test('whoever has got in between two parked bicycles squeezes out again', () => {
  const scene = new Scene(0), bike = (x, z) => vehicle(x, z, { key: 'bike:' + x, kind: 'bike', angle: Math.PI / 2, length: 1.8, width: 0.54 });
  scene.vehicles.push(bike(0, 0), bike(1.16, 0.64));
  scene.dt = 1 / 30;
  // With one on either side, and too near to both. Where they want to go is behind them.
  const p = Object.assign(createPerson(0, 0, () => 0.5), walker(0.61, -0.48), { goal: 0, leg: 0, count: 0, state: DO.walk, near: 0 });
  let seconds = 0;
  for (; Math.hypot(p.x - 0.61, p.z + 0.48) < 1 && seconds < 40; seconds += scene.dt) {
    scene.time += scene.dt;
    if (p.state === DO.aside && scene.time > p.until) p.state = DO.walk;
    if (p.state === DO.walk) getUnstuck(p, scene, false);
    if (p.state === DO.aside) headFor(p, p.spotX, p.spotZ, 1.1, scene);
    else headFor(p, 0.6, 8, 1.4, scene);
    p.vx = p.aimX * p.speed;
    p.vz = p.aimZ * p.speed;
    p.x += p.vx * scene.dt;
    p.z += p.vz * scene.dt;
  }
  assert.ok(seconds < 12, `they stand there for ${seconds.toFixed(0)} s`);
});
