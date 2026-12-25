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
  for (let i = 0; i < 40; i++) {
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
  for (let x = -900; x < -170; x += 20) for (let z = -800; z < 0; z += 15) {
    town.stands(x, z, 3);
    town.roof(x, z, 0);
  }
  assert.ok(town.walls.made > 400 && town.bytes < 1.7e6, town.bytes + ' bytes');
  // On the square there is nothing to do.
  const before = work();
  town.tend(0, 0);
  assert.equal(work(), before);
});

test('whoever is far out in the town is got ready for, followed, and filmed once that is done', () => {
  const director = new StreetDirector(), bus = { key: 'bus:164', kind: 'bus', mesh: [], x: -500, z: -300, angle: 0, y: 0 };
  // The only thing there is to see. The scout itself does not look that far yet.
  const at = () => ({ camera: { x: bus.x + 9, z: bus.z, height: 60, angle: 0, c: 1, s: 0, pitch: 0.4 } });
  director.scout.urgent = () => [];
  director.scout.offers = () => [{ rig: 'follow', family: 'beside', about: bus.key, heat: 50, make: () => ({ name: 'follow', family: 'beside', length: 8, subject: { actor: bus, speed: 9 }, at }) }];
  let ready = false, t = 1;
  const frame = (more) => {
    const cue = director.frame({ t: (t += 1 / 30), ahead: 0, actors: [bus], space, trips: [], now: 0, light: 'day', near: (x) => x > EDGE || ready, ...more }, true);
    if (cue.next) director.cut(t);
    return cue;
  };
  const soon = [];
  for (let i = 0; i < 30 * 90 && soon.length < 200; i++) {
    const cue = frame();
    assert.equal(cue.moving, undefined, 'cut to a place that is not ready');
    if (cue.soon) soon.push(cue.soon);
    bus.x += 0.3;
    if (cue.soon) assert.ok(Math.hypot(cue.soon.x - bus.x, cue.soon.z - bus.z) < 28, 'left behind');
  }
  assert.ok(soon.length === 200 && new Set(soon).size > 1);
  ready = true;
  let shown;
  for (let i = 0; i < 30 * 90 && !shown; i++) shown = frame().moving;
  assert.ok(shown, 'never filmed');
  // Whoever has gone is not waited for.
  ready = false;
  for (let i = 0; i < 30; i++) assert.equal(frame({ actors: [] }).soon, undefined);
});
