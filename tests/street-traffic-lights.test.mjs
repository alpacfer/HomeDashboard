// The lights of the two crossings in the town: who has green when, what is before them, and
// what stands there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townLights } from '../lib/street/model/town/signals.ts';
import { Cast } from '../lib/street/physics.ts';
import { LINE, approachOf, townApproaches, watchTown } from '../lib/street/physics/crossings.ts';
import { SIGNAL_OFFSET } from '../lib/street/traffic.ts';
import { townGreenMan, townPosts, townSignal, townWalk, townWindow } from '../lib/street/traffic/lights.ts';
import { armHalf, arms, floor, nearest, TRACK, ZEBRA } from '../lib/street/town.ts';

const crossings = Object.entries(arms), side = { station: 'avenue', lidl: 'bridge' };

test('the road from the side and the one that runs on never have anything but red together', () => {
  for (const [crossing, list] of crossings) {
    const seen = new Map();
    let clear = 0, last;
    for (let t = 0; t < 120; t += 0.25) {
      const colours = Object.fromEntries(list.map(({ road }) => [road.name, townSignal(crossing, road.name, t)]));
      const main = list.filter(({ road }) => road.name !== side[crossing]).map(({ road }) => colours[road.name]);
      assert.equal(new Set(main).size, 1, 'both ends of it go together');
      assert.ok(main[0] === 'red' || colours[side[crossing]] === 'red', `${crossing} at ${t}`);
      for (const [name, colour] of Object.entries(colours)) seen.set(name + colour, (seen.get(name + colour) ?? 0) + 0.25);
      // Everybody is off the crossing before the others come.
      const go = main[0] === 'green' ? 'main' : colours[side[crossing]] === 'green' ? 'side' : undefined;
      if (go && last && go !== last) assert.ok(clear >= 5, `${clear} s in between`);
      clear = go ? 0 : clear + 0.25;
      last = go ?? last;
    }
    for (const { road } of list) assert.ok(seen.get(road.name + 'green') >= 40 && seen.get(road.name + 'amber') > 0, road.name);
  }
});

test('people walk while the cars across have red, and are over before those come', () => {
  for (const [crossing, list] of crossings) for (const arm of list) {
    const name = arm.road.name, wide = 2 * (armHalf(arm, ZEBRA) + TRACK);
    assert.ok(townWindow(crossing, name) >= 10);
    let set = 0;
    for (let t = 0; t < 60; t += 0.25) {
      if (townWalk(crossing, name, t) <= 0) continue;
      set++;
      // Somebody who sets out at the very last moment, at a brisk walk.
      for (let k = 0; k <= wide / 1.35; k++) assert.notEqual(townSignal(crossing, name, t + k), 'green', `${crossing} ${name} at ${t}, ${k} s later`);
      // The green man is on the post of those who go the same way.
      assert.ok(list.some(({ road }) => road.name !== name && townGreenMan(crossing, road.name, t)));
    }
    assert.ok(set > 40);
  }
});

test('every arm has a way in that knows its light, and a line before the zebra', () => {
  assert.equal(townApproaches.length, 6);
  for (const [crossing, list] of crossings) for (const arm of list) {
    const way = approachOf(crossing, arm.road.name);
    // In by it is towards the middle, and out by it away from there.
    assert.ok(Math.abs(way.c + way.outC) < 1e-9 && Math.abs(way.s + way.outS) < 1e-9);
    assert.ok(LINE > ZEBRA);
    for (const t of [5, 40]) {
      watchTown(t);
      assert.equal(way.open, townSignal(crossing, arm.road.name, t + SIGNAL_OFFSET) === 'green');
    }
  }
});

test('two posts stand at every arm, off the road and the track, and show what the light is', () => {
  assert.equal(townPosts.length, 12);
  assert.equal(new Set(townPosts.map((p) => p.key)).size, 12);
  for (const { x, z, road, crossing } of townPosts) {
    const { road: line } = arms[crossing].find((a) => a.road.name === road), { d, off } = nearest(line, x, z);
    assert.ok(d > -1 && d < line.length + 1 && Math.abs(off) > 5, `${crossing} ${road}`);
    assert.ok(floor(x, z) >= 0.1, 'on the pavement');
  }
  const cast = new Cast(), meshes = new Set();
  for (let t = 0; t < 60; t++) {
    cast.clear();
    townLights(cast, t);
    const list = cast.close();
    assert.equal(list.length, 12);
    assert.ok(list.every((a) => a.kind === 'pole' && a.mesh.length));
    for (const a of list) meshes.add(a.mesh);
  }
  assert.ok(meshes.size >= 4, 'red, amber, green, and green with the man');
});
