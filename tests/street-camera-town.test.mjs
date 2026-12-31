import test from 'node:test';
import assert from 'node:assert/strict';
import { Clearance, StreetDirector } from '../lib/street/camera.ts';
import { TownClearance } from '../lib/street/camera/town.ts';
import { EDGE, land } from '../lib/street/land.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { along, keys, roads, tileOf } from '../lib/street/town.ts';

const mesh = neighbourhood(false), space = new Clearance(mesh);
space.ready(Infinity);
const houses = keys.flatMap((key) => tileOf(key).houses).filter(({ x, w, d, style }) => x < EDGE - 30 && w > 7 && d > 7 && style !== 'shed' && style !== 'garage');

test('a camera cannot go through the houses of the town, and the roads are free', () => {
  assert.ok(houses.length > 200);
  let blocked = 0;
  for (const { x, z, w, d } of houses.slice(0, 150)) {
    const y = land(x, z) + 1.6, far = Math.max(w, d) + 2;
    if (space.reach(x, z, y, x + far, z, y) < 1 && space.reach(x, z, y, x, z + far, y) < 1) blocked++;
    // Over the ridge there is nothing.
    assert.equal(space.reach(x - 6, z, y + 40, x + 6, z, y + 40), 1);
  }
  assert.ok(blocked > 145, blocked + ' of 150');
  for (let d = 10; d < roads.avenue.length - 30; d += 12) {
    const a = along(roads.avenue, d, 1.75), b = along(roads.avenue, d + 6, 1.75);
    assert.equal(space.reach(a.x, a.z, land(a.x, a.z) + 2.2, b.x, b.z, land(b.x, b.z) + 2.2), 1, 'something stands in the road at ' + d);
  }
});

test('a roof of the town is as high as it is built, and a road as the land', () => {
  for (const { x, z } of houses.slice(0, 60)) {
    const over = space.roof(x, z, 1) - land(x, z);
    assert.ok(over > 2 && over < 40, over.toFixed(1));
  }
  const { x, z } = along(roads.avenue, 200, 1.75);
  assert.ok(space.roof(x, z) - land(x, z) < 0.6);
  assert.ok(space.roof(x, z, 14) > space.roof(x, z));
});

test('what is around a camera is looked up a little at a time, and the memory of it is bounded', () => {
  const town = new TownClearance(mesh);
  const work = () => town.walls.made + town.tops.made;
  // A street of houses is built for that as well, a little in each frame.
  for (let i = 0; i < 900; i++) {
    const before = work();
    town.tend(-500, -300);
    assert.ok(work() - before <= 1);
  }
  const { made } = town.walls, tops = town.tops.made;
  for (let x = -520; x < -480; x += 3) for (let z = -320; z < -280; z += 3) {
    town.stands(x, z, 5);
    town.roof(x, z, 2);
  }
  assert.deepEqual([town.walls.made, town.tops.made], [made, tops], 'it was not ready');
  assert.equal(town.trial(() => town.free(-500, -300, land(-500, -300) + 60, 0.7)), true);
  for (let x = -900; x < -170; x += 20) for (let z = -800; z < 0; z += 15) {
    town.stands(x, z, 3);
    town.roof(x, z, 0);
  }
  assert.ok(town.walls.made > 400 && town.bytes < 1.7e6, town.bytes + ' bytes');
  // On the square there is nothing to do.
  // Whoever only wonders what a place is like gets no answer from one that nobody has been to.
  const fresh = new TownClearance(mesh), none = fresh.walls.made;
  assert.equal(fresh.trial(() => fresh.free(-500, -300, 3, 0.7)), undefined);
  assert.equal(fresh.walls.made, none);
  const before = work();
  town.tend(0, 0);
  assert.equal(work(), before);
});

test('nobody is gone to who is far off, and where the camera goes is told while it is on its way', () => {
  const director = new StreetDirector(), bus = { key: 'bus:164', kind: 'bus', mesh: [], x: -500, z: -300, angle: 0, y: 0, length: 12, width: 2.6 };
  const at = () => ({ camera: { x: bus.x + 9, z: bus.z, height: land(bus.x, bus.z) + 9, angle: 0, c: 1, s: 0, pitch: 0.4 } });
  director.scout.urgent = () => [];
  director.scout.offers = () => [{ rig: 'follow', family: 'behind', about: bus.key, heat: 50, make: () => ({ name: 'follow', family: 'behind', length: 8, at }) }];
  let t = 1;
  const frame = () => director.frame({ t: (t += 1 / 30), ahead: 0, actors: [bus], space, trips: [], now: 0, light: 'day' }, true);
  for (let i = 0; i < 30 * 20; i++) assert.ok(frame().shot !== 'follow', 'across the whole map');
  // Now it drives by right there.
  let soon, after = 0, last;
  for (let i = 0; i < 30 * 60 && after < 2; i++) {
    const { camera } = frame().moving, near = director.place.includes('>') ? 0 : 1;
    [bus.x, bus.z] = near && !soon && director.shot !== 'follow' ? [camera.x + 14, camera.z + 9] : [bus.x, bus.z];
    const cue = frame();
    if (cue.shot !== 'follow') continue;
    last = cue.moving.camera;
    if (cue.soon) soon = cue.soon;
    else after++;
  }
  assert.ok(soon && last, 'never filmed');
  assert.ok(Math.hypot(soon.x - last.x, soon.z - last.z, soon.height - last.height) < 3, 'it said it would be elsewhere');
});

test('a bridge over the rails is in the way from below, and nothing on it is', () => {
  // The street in front of the station goes over the cutting here, as low as any other street.
  const x = -721.9, z = -631.9, deck = land(x, z) + 0.2;
  assert.ok(!space.free(x, z, deck, 0.3));
  assert.ok(space.free(x, z, deck + 1.6) && space.free(x, z, deck - 1.8));
});
