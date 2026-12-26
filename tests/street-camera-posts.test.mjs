import test from 'node:test';
import assert from 'node:assert/strict';
import { land } from '../lib/street/land.ts';
import { homes, kerbOf } from '../lib/street/town.ts';
import { lidlBays } from '../lib/street/town/carpark.ts';
import { Focus } from '../lib/street/camera/focus.ts';
import { doorstep, fromTheirCar, lampPost, longLens, postsOf, ridge } from '../lib/street/camera/posts.ts';
import { perch } from '../lib/street/camera/rigs/perch.ts';
import { Subject } from '../lib/street/camera/stage.ts';
import { at } from '../lib/street/camera/ways.ts';
import { space } from './helpers/street-stage.mjs';

const FRAME = 1 / 30;
const stage = (t, actors) => ({ t, ahead: 0, actors, space, trips: [], now: 0, light: 'day' });
const shapes = { car: [4.4, 1.8], bike: [1.8, 0.6], walker: [0.44, 0.5] };
const someone = (kind, x, z, angle = 0) => ({ key: kind + ':1', kind, mesh: [], x, z, y: 0, angle, length: shapes[kind][0], width: shapes[kind][1] });

// Where they are in the picture, as a part of half its width and height.
function spot(a, high, camera) {
  const dx = a.x - camera.x, dz = a.z - camera.z, dy = high - camera.height, f = -camera.s * dx - camera.c * dz, k = 386 * camera.tele;
  const deep = Math.cos(camera.pitch) * f - Math.sin(camera.pitch) * dy;
  return { deep, x: (k * (camera.c * dx - camera.s * dz)) / deep / 320, y: (-k * (Math.sin(camera.pitch) * f + Math.cos(camera.pitch) * dy)) / deep / 180 };
}

// Films `actor`, moved by `go`, and says for how much of the time they were in the picture.
function film(post, actor, go, others = []) {
  const focus = new Focus(new Subject(actor)), rig = perch(post, focus, 5);
  let frames = 0, seen = 0, picture;
  for (let age = 0; age < rig.length; age += FRAME) {
    go(age);
    const next = rig.at(stage(age, [actor, ...others]), age, age ? FRAME : 0);
    if (!next) break;
    picture = next;
    frames++;
    const at = spot(actor, focus.up(0.6 * focus.high), picture.camera);
    seen += at.deep > 0.3 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1;
  }
  return { seconds: frames * FRAME, seen: seen / frames, picture };
}

test('along the avenue there is nearly always a lamp, a roof or a verge to film a car from', () => {
  const kinds = new Set();
  let some = 0, all = 0;
  for (let d = 40; d < 820; d += 30) for (const way of [1, -1]) {
    const { x, z, angle } = at({ road: 'avenue', d }, way * 2.4), car = someone('car', x, z), v = 12 * way;
    const who = { x, z, vx: v * Math.cos(angle), vz: v * Math.sin(angle) }, posts = postsOf(who, d, space);
    all++;
    some += posts.length > 0;
    for (const post of posts) {
      kinds.add(post.name);
      assert.ok(!space.stands(post.spot.x, post.spot.z, post.spot.y), post.name + ' in a wall at ' + d);
      const { seconds, seen } = film(post, car, (age) => Object.assign(car, at({ road: 'avenue', d: d + v * age }, way * 2.4), { angle: angle + (way < 0 ? Math.PI : 0) }));
      // A house or a tree may be in the way: then it is over soon, and the director takes another.
      if (seconds > 4) assert.ok(seen > 0.8, post.name + ' at ' + d + ' saw them for ' + seen.toFixed(2));
    }
  }
  assert.ok(some > 0.8 * all, some + ' of ' + all);
  assert.deepEqual([...kinds].sort(), ['lamp', 'lens', 'ridge']);
});

test('from their doorstep one sees them come up the drive and in at the door', () => {
  // There may be a tree right beside it. Then the director takes another shot.
  let grown = 0;
  for (const home of homes) {
    const walk = [kerbOf(home), ...home.walk, home.door], me = someone('walker', walk[0].x, walk[0].z), post = doorstep({ x: me.x, z: me.z, vx: 0, vz: 0 }, home.door, 3);
    if (!post) continue;
    if (space.stands(post.spot.x, post.spot.z, post.spot.y)) {
      grown++;
      continue;
    }
    const { seen } = film(post, me, (age) => {
      let left = 1.4 * age;
      for (let i = 1; i < walk.length; i++) {
        const [a, b] = [walk[i - 1], walk[i]], far = Math.hypot(b.x - a.x, b.z - a.z), u = Math.min(1, left / far);
        [me.x, me.z] = [a.x + u * (b.x - a.x), a.z + u * (b.z - a.z)];
        if ((left -= far) < 0) break;
      }
    });
    assert.ok(seen > 0.8, 'house ' + home.index + ' ' + seen.toFixed(2));
  }
  assert.ok(grown < homes.length / 6, String(grown));
});

test('their own car looks out for them, with the boot open or through the windscreen', () => {
  const { x, z, angle } = lidlBays[3], car = someone('car', x, z, angle), names = new Set();
  for (const side of [0, Math.PI]) {
    const me = { ...someone('walker', x + 12 * Math.cos(angle + side), z + 12 * Math.sin(angle + side)), key: 'me' }, post = fromTheirCar({ x: me.x, z: me.z, vx: 0, vz: 0 }, car, 2);
    names.add(post.name);
    const { picture, seconds } = film(post, me, () => {}, [car]);
    if (!seconds) continue;
    assert.equal(picture.hide, car);
    assert.ok(['wheel', 'boot'].includes(picture.overlay));
  }
  assert.deepEqual([...names].sort(), ['boot', 'windscreen']);
  // Nobody can be seen from there who stands beside it.
  assert.equal(fromTheirCar({ x: x - 9 * Math.sin(angle), z: z + 9 * Math.cos(angle), vx: 0, vz: 0 }, car, 2), undefined);
});

test('nobody climbs on a roof that has another one in front of it, or waits at a door for somebody who is off', () => {
  let some = 0;
  for (let d = 40; d < 820; d += 30) for (const way of [1, -1]) {
    const { x, z, angle } = at({ road: 'avenue', d }, way * 2.4), v = 11 * way, who = { x, z, vx: v * Math.cos(angle), vz: v * Math.sin(angle) }, post = ridge(who, d, space);
    if (!post) continue;
    some++;
    const seen = [1.2, 3.5, 6, 8.5].filter((s) => space.reach(x + s * who.vx, z + s * who.vz, land(x + s * who.vx, z + s * who.vz) + 1.3, post.spot.x, post.spot.z, post.spot.y) === 1);
    assert.ok(seen.length >= 3, 'at ' + d);
  }
  assert.ok(some > 4, some + ' roofs');
  const { door } = homes[0], c = Math.cos(door.angle), s = Math.sin(door.angle), who = (far, v) => ({ x: door.x + far * c, z: door.z + far * s, vx: v * c, vz: v * s });
  assert.ok(doorstep(who(8, 1.4), door, 3), 'on the way to the gate');
  assert.equal(doorstep(who(20, 1.4), door, 3), undefined);
  assert.ok(doorstep(who(20, -1.4), door, 3), 'on the way home');
});

test('nobody is filmed from a place that they have passed', () => {
  const { x, z, angle } = at({ road: 'avenue', d: 300 }), who = { x, z, vx: 12 * Math.cos(angle), vz: 12 * Math.sin(angle) };
  for (const post of [lampPost(who, 1), ridge(who, 1, space), longLens(who, 1)]) if (post) assert.ok((post.spot.x - x) * who.vx + (post.spot.z - z) * who.vz > 0, post.name);
});
