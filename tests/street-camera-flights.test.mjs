import test from 'node:test';
import assert from 'node:assert/strict';
import { land } from '../lib/street/land.ts';
import { homes } from '../lib/street/town.ts';
import { flights, flightFrom, garden, meeting, route, routeNames, startFor } from '../lib/street/camera/flights.ts';
import { sight, sightNames, sightOffers } from '../lib/street/camera/sights.ts';
import { at } from '../lib/street/camera/ways.ts';
import { pace, space } from './helpers/street-stage.mjs';

const FRAME = 1 / 30;
const stage = (t, actors = []) => ({ t, ahead: 0, actors, space, trips: [], now: 0, light: 'day' });

// Plays a take without anybody in it, and says how fast it went and turned.
function play(rig, name, move, walls = 0) {
  let last, blocked = 0, frames = 0, top = 0, spin = 0, picture;
  for (let age = 0; age < rig.length; age += FRAME) {
    const actors = move ? move(age) : [];
    const next = rig.at(stage(age, actors), age, age ? FRAME : 0);
    if (!next) break;
    picture = next;
    const { camera } = picture;
    frames++;
    assert.ok([camera.x, camera.z, camera.height, camera.angle, camera.pitch].every(Number.isFinite), name);
    blocked += space.stands(camera.x, camera.z, camera.height);
    assert.ok(blocked <= walls, name + ' in a wall at ' + age.toFixed(1));
    assert.ok(camera.height > land(camera.x, camera.z) + 1, name + ' at the ground');
    if (last) {
      const { speed, turn } = pace(last, camera);
      top = Math.max(top, speed);
      spin = Math.max(spin, turn);
    }
    last = { ...camera };
  }
  return { seconds: frames * FRAME, top, spin, last };
}

test('the long ways along the roads are flown slowly enough for the town to be built ahead', () => {
  for (const name of routeNames) for (const salt of [1, 8]) {
    const { seconds, top, spin } = play(route(name, salt), name);
    assert.ok(seconds > 18, name + ' lasts ' + seconds.toFixed(1));
    assert.ok(top < 15 && spin < 0.95, name + ' ' + top.toFixed(1) + ' m/s ' + spin.toFixed(2) + ' rad/s');
  }
});

test('the moves at places in the town keep clear of everything there', () => {
  for (const name of sightNames) for (const salt of [2, 5, 9]) {
    const { seconds, top, spin } = play(sight(name, salt), name);
    assert.ok(seconds > 14, name + ' lasts ' + seconds.toFixed(1));
    assert.ok(top < 9 && spin < 0.95, name + ' ' + top.toFixed(1) + ' m/s ' + spin.toFixed(2) + ' rad/s');
  }
});

test('up out of nearly every garden, and down into it', () => {
  let whole = 0;
  for (const home of homes) for (const down of [false, true]) {
    const { seconds, top, spin } = play(garden(home, home.index, down), 'garden ' + home.index);
    whole += seconds > 14;
    assert.ok(top < 9 && spin < 0.95, 'garden ' + home.index + ' ' + top.toFixed(1) + ' m/s ' + spin.toFixed(2) + ' rad/s');
  }
  assert.ok(whole > homes.length * 1.7, String(whole));
});

test('each of them says where it begins, for the tiles there to be ready', () => {
  for (const offer of [...flights, ...sightOffers]) {
    assert.ok(offer.where.x < 0 && offer.heat < 35);
    const { camera } = offer.make(4).at(stage(0), 0, 0);
    assert.ok(Math.hypot(camera.x - offer.where.x, camera.z - offer.where.z) < 45, offer.rig);
  }
});

test('it flies over to a cyclist and stays with them', () => {
  const start = at({ road: 'avenue', d: 620 }, 4), bike = { key: 'rider:1', kind: 'bike', mesh: [], y: 0, length: 1.8, width: 0.6, ...start };
  const move = (age) => (Object.assign(bike, at({ road: 'avenue', d: 620 - 5 * age }, 4)), (bike.angle += Math.PI), [bike]);
  const next = move(0.1)[0], to = { x: start.x, z: start.z, vx: (next.x - start.x) * 10, vz: (next.z - start.z) * 10 };
  const from = startFor(to, 3);
  const { seconds, top, last } = play(meeting(bike, to, from, 3, {}), 'meeting', move, 12);
  assert.ok(seconds > 25, String(seconds));
  assert.ok(top < 26, String(top));
  // It may have seen them off in the end.
  assert.ok(Math.hypot(last.x - bike.x, last.z - bike.z) < 38);
});

test('it does not hang about over the road if whom it was on its way to turns off', () => {
  const start = at({ road: 'avenue', d: 620 }, 4), car = { key: 'car:1', kind: 'car', mesh: [], y: 0, length: 4.4, width: 1.8, ...start };
  for (let salt = 0; salt < 6; salt++) {
    const from = startFor({ ...start, vx: 0, vz: 0 }, salt), rig = meeting(car, { ...start, vx: 0, vz: 0 }, from, salt, {});
    let last, seconds = 0, slow = 0;
    for (let age = 0; age < rig.length; age += FRAME) {
      // Up a side road and out of reach.
      const away = Math.min(150, 9 * age), next = rig.at(stage(age, [Object.assign(car, { x: start.x - away * Math.sin(start.angle), z: start.z + away * Math.cos(start.angle) })]), age, age ? FRAME : 0);
      if (!next) break;
      seconds = age;
      if (last && age > 2 && pace(last, next.camera).speed < 1) slow += FRAME;
      last = next.camera;
    }
    assert.ok(seconds > 5 && seconds < 24 && slow < 1, [salt, seconds.toFixed(1), slow.toFixed(1)].join(' '));
  }
});

test('nobody flies after a car that is off the road or drives away', () => {
  assert.equal(startFor({ x: -470, z: -100, vx: 0, vz: 0 }, 1), undefined);
  // It comes from the front, whatever the chance says.
  const { x, z, angle } = at({ road: 'avenue', d: 400 }), to = { x, z, vx: 12 * Math.cos(angle), vz: 12 * Math.sin(angle) };
  for (let salt = 0; salt < 6; salt++) {
    const start = flightFrom(startFor(to, salt), salt).at(0);
    assert.ok((start.x - x) * to.vx + (start.z - z) * to.vz > 0);
  }
  // And it begins where a picture can be had, or not at all.
  const spot = at({ road: 'avenue', d: 560 }), near = (px, pz) => Math.hypot(px - spot.x, pz - spot.z) < 60;
  const start = at(startFor(to, 2, near));
  assert.ok(near(start.x, start.z));
  assert.equal(startFor(to, 2, () => false), undefined);
});
