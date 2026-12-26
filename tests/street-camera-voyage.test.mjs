import test from 'node:test';
import assert from 'node:assert/strict';
import { land } from '../lib/street/land.ts';
import { angleOf } from '../lib/street/camera/angles.ts';
import { Focus } from '../lib/street/camera/focus.ts';
import { voyage } from '../lib/street/camera/rigs/voyage.ts';
import { Subject, vehicle } from '../lib/street/camera/stage.ts';
import { pace, space, stages } from './helpers/street-stage.mjs';

const kinds = ['car', 'bike', 'walker', 'bus'], openings = ['along', 'aloft', 'close'];

// Where somebody is in the picture, as a part of half its width and height.
function spot(me, camera, high) {
  const dx = me.x - camera.x, dz = me.z - camera.z, dy = me.up(high) - camera.height, f = -camera.s * dx - camera.c * dz;
  const deep = Math.cos(camera.pitch) * f - Math.sin(camera.pitch) * dy, k = 386 * (camera.tele ?? 1);
  return { deep, x: (k * (camera.c * dx - camera.s * dz)) / deep / 320, y: (-k * (Math.sin(camera.pitch) * f + Math.cos(camera.pitch) * dy)) / deep / 180 };
}

// Long takes of whoever is about on the real street and in the town, many at once.
function shoot(seed, seconds) {
  const last = new Map(), running = [], done = [], seen = new Map();
  let salt = seed * 100;
  for (const s of stages({ seed, seconds, ahead: 0 })) {
    if (Math.round(s.t * 30) % 150 === 0 && s.t > 4 && s.t < seconds - 34) for (const kind of kinds) {
      const list = s.actors.filter((a) => a.kind === kind && a.key && a.x > -900 && a.x < 120 && Math.abs(a.z) < 600 && last.has(a.key) && !a.queued && !a.guided &&
        Math.hypot(a.x - last.get(a.key)[0], a.z - last.get(a.key)[1]) * 30 > (kind === 'walker' ? 0.9 : 4));
      if (!list.length) continue;
      const actor = list[(salt * 7) % list.length], [x, z] = last.get(actor.key), opening = openings[salt++ % 3];
      const rig = voyage(new Focus(new Subject(actor, (actor.x - x) * 30, (actor.z - z) * 30)), salt * 977, { opening, length: 32, seen: (name) => seen.set(name, (seen.get(name) ?? 0) + 1) });
      running.push({ rig, kind, began: s.t, frames: 0, walls: 0, cars: 0, lost: 0, long: 0, run: 0, views: new Set(), top: 0, spin: 0 });
    }
    for (const a of s.actors) if (a.key) last.set(a.key, [a.x, a.z]);
    for (const one of [...running]) {
      const age = s.t - one.began, { rig } = one, picture = age < rig.length ? rig.at(s, age, age ? 1 / 30 : 0) : undefined;
      if (!picture) {
        one.length = age;
        done.push(one);
        running.splice(running.indexOf(one), 1);
        continue;
      }
      const { camera, hide } = picture, { x, z, height } = camera, me = rig.subject;
      assert.ok([x, z, height, camera.angle, camera.pitch].every(Number.isFinite), rig.view());
      one.frames++;
      one.views.add(rig.view());
      one.walls += space.stands(x, z, height);
      one.cars += !hide && vehicle(s.actors, x, z, 0) + land(x, z) > height;
      const at = spot(me, camera, one.kind === 'walker' ? 1.15 * me.tall : 0.7), off = !hide && !(at.deep > 0.3 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1);
      one.lost += off;
      one.run = off ? one.run + 1 / 30 : 0;
      one.long = Math.max(one.long, one.run);
      if (one.last) {
        const { speed, turn } = pace(one.last, camera);
        one.top = Math.max(one.top, speed);
        one.spin = Math.max(one.spin, turn);
      }
      one.last = { ...camera };
    }
  }
  return { done, seen };
}
const { done, seen } = shoot(0, 100), sum = (key) => done.reduce((n, one) => n + one[key], 0);

test('a long take stays with somebody and goes from angle to angle', () => {
  assert.ok(done.length > 25, 'only ' + done.length);
  assert.ok(done.filter((one) => one.length > 20).length > done.length * 0.55, done.map((one) => one.length.toFixed(0)).join(' '));
  const whole = done.filter((one) => one.length > 31);
  for (const { views } of whole) assert.ok(views.size >= 2, [...views].join(' '));
  // It makes up its mind: two or three of them in half a minute, and not one after another.
  assert.ok(whole.every(({ views }) => views.size <= 4), whole.map(({ views }) => views.size).join(' '));
  assert.ok(seen.size > 11, [...seen.keys()].join(' '));
  // And of more than one family.
  assert.ok(new Set([...seen.keys()].map((name) => angleOf(name).family)).size >= 5);
});

test('whoever it is about is in the picture, but for a moment on the way', () => {
  assert.ok(sum('lost') < 0.05 * sum('frames'), sum('lost') + ' of ' + sum('frames'));
  for (const { long, kind, views } of done) assert.ok(long < 3, kind + ' out of the picture for ' + long.toFixed(1) + ': ' + [...views].join(' '));
});

test('it goes neither through walls nor through cars', () => {
  assert.ok(sum('walls') < 0.012 * sum('frames'), sum('walls') + ' of ' + sum('frames'));
  assert.ok(sum('cars') < 0.004 * sum('frames'), sum('cars') + ' of ' + sum('frames'));
});

test('it has weight: no leaps, and it never whips round', () => {
  for (const { top, spin, kind, views } of done) {
    assert.ok(top < 45, kind + ' went ' + top.toFixed(0) + ' m/s: ' + [...views].join(' '));
    assert.ok(spin < 4, kind + ' turned ' + spin.toFixed(1) + ' rad/s: ' + [...views].join(' '));
  }
});

test('a camera that comes from somewhere begins with the angle that is nearest to that', () => {
  const car = { key: 'car:1', kind: 'car', mesh: [], x: -400, z: -180, y: 0, angle: 0.3, length: 4.4, width: 1.8 }, stage = { t: 1, ahead: 0, actors: [car], space, trips: [], now: 0, light: 'day' };
  const mean = (side, told) => {
    const from = { x: car.x + side * 16 * Math.cos(car.angle), z: car.z + side * 16 * Math.sin(car.angle) };
    let sum = 0;
    for (let salt = 0; salt < 12; salt++) {
      const { camera } = voyage(new Focus(new Subject(car, 9 * Math.cos(car.angle), 9 * Math.sin(car.angle))), salt, { opening: 'aloft', length: 20, from: told ? () => from : undefined }).at(stage, 0, 0);
      sum += Math.hypot(camera.x - from.x, camera.z - from.z) / 12;
    }
    return sum;
  };
  // From before them and from behind them.
  const [before, behind] = [1, -1].map((side) => mean(side, false) - mean(side, true));
  assert.ok(before >= 0 && behind >= 0 && before + behind > 4, before.toFixed(1) + ' ' + behind.toFixed(1));
});
