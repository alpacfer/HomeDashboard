import test from 'node:test';
import assert from 'node:assert/strict';
import { besides, CELL, gather, OVERHANG, kinds, planOf, sizes } from '../lib/street/town/details.ts';
import { closeFrom, looks, seenFrom } from '../lib/street/town/details/sizes.ts';
import { rounds, shut } from '../lib/street/town/details/room.ts';
import { seen } from '../lib/street/town/details/seen.ts';
import { shopfront } from '../lib/street/town/details/shopfront.ts';
import { stationfront } from '../lib/street/town/details/stationfront.ts';
import { streetside } from '../lib/street/town/details/streetside.ts';
import { fenceSize, frontOf } from '../lib/street/town/fronts.ts';
import { plotOf } from '../lib/street/town/plots.ts';
import { BED, rail } from '../lib/street/town/rail.ts';
import { halfAt, nearest, roads, TRACK, WALK } from '../lib/street/town/roads.ts';
import { keys, SIDE, tileOf } from '../lib/street/town/tiles.ts';

const whole = (steps) => {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
};
// Every cell of the town, once for all the tests.
const plans = new Map();
for (const key of keys) {
  const [ti, tj] = key.split(',').map(Number), n = SIDE / CELL;
  for (let j = tj * n; j < tj * n + n; j++) for (let i = ti * n; i < ti * n + n; i++) plans.set(i + ',' + j, whole(planOf(i, j)));
}
const tiles = keys.map(tileOf), all = [...plans.values()].flat();
// Everything but what stands at the Lidl, at the station and along the pavements, which has its place there.
const written = new Set([...shopfront, ...stationfront, ...streetside]), reckoned = all.filter((o) => !written.has(o));
const lying = new Set(['tuft', 'litter']), standing = reckoned.filter((o) => !lying.has(o.kind));

// Near a place, by squares of 32 m, so that not everything is set against everything.
const index = (list, reach) => {
  const cells = new Map();
  for (const o of list) for (let j = Math.floor((o.z - reach(o)) / CELL); j <= Math.floor((o.z + reach(o)) / CELL); j++) for (let i = Math.floor((o.x - reach(o)) / CELL); i <= Math.floor((o.x + reach(o)) / CELL); i++) {
    const key = i + ',' + j;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(o);
  }
  return (x, z) => cells.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) ?? [];
};
const inside = (o, x, z, w = o.w / 2, d = o.d / 2) => {
  const c = Math.cos(o.angle), s = Math.sin(o.angle), u = (x - o.x) * c + (z - o.z) * s, v = (z - o.z) * c - (x - o.x) * s;
  return Math.abs(u) < w && Math.abs(v) < d;
};
const along = (o, x, z, half) => {
  const c = Math.cos(o.angle), s = Math.sin(o.angle), t = Math.max(0, Math.min(o.length, (x - o.x) * c + (z - o.z) * s));
  return Math.hypot(x - o.x - t * c, z - o.z - t * s) < half;
};
// The corners, the middles of the sides and the middle of the room that a thing takes, a
// little inside of it.
const edge = (o) => {
  const { w, d } = sizes[o.kind], c = Math.cos(o.angle), s = Math.sin(o.angle), spots = [];
  for (const { u, v, r } of rounds(w, d)) for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4, p = u + 0.95 * r * Math.cos(a), q = v + 0.95 * r * Math.sin(a);
    spots.push([o.x + c * p - s * q, o.z + s * p + c * q]);
  }
  return spots;
};
const where = (o) => `${o.kind} at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`;

test('nothing stands in a house, a hedge, a drive, a street or a car park', () => {
  const houses = index(tiles.flatMap((t) => t.houses), (o) => (o.w + o.d) / 2), hedges = index(tiles.flatMap((t) => t.hedges), (o) => o.length + 1), drives = index(tiles.flatMap((t) => t.drives), (o) => o.length + 2);
  const lanes = index(tiles.flatMap((t) => t.lanes), (o) => o.length + 6), lots = index(tiles.flatMap((t) => t.lots), (o) => (o.w + o.d) / 2);
  assert.ok(standing.length > 3000, String(standing.length));
  for (const o of standing) for (const [x, z] of edge(o)) {
    for (const h of houses(x, z)) assert.ok(!inside(h, x, z), where(o) + ' in a house');
    for (const h of hedges(x, z)) assert.ok(!along(h, x, z, Math.max(0.08, fenceSize(frontOf(h).kind)[1] / 2) - 0.02), where(o) + ' in a hedge');
    for (const h of drives(x, z)) assert.ok(!along(h, x, z, 1.4), where(o) + ' in a drive');
    for (const h of lanes(x, z)) assert.ok(!along(h, x, z, h.half + (h.kind === 'street' ? 1.5 : 0.1)), where(o) + ' in a street');
    for (const h of lots(x, z)) assert.ok(!inside(h, x, z), where(o) + ' in a car park');
  }
});

test('nothing is in the way: on a road, a pavement or the railway, or before a door', () => {
  const doors = index(tiles.flatMap((t) => t.houses).filter((o) => o.style !== 'shed' && o.style !== 'garage' && plotOf(o).door), (o) => o.d + 4);
  for (const o of standing) {
    const spots = edge(o);
    for (const road of Object.values(roads)) for (const [x, z] of spots) {
      const { d, off } = nearest(road, x, z);
      if (d > 0 && d < road.length) assert.ok(Math.abs(off) > halfAt(road, d) + TRACK + WALK, where(o) + ' on a pavement');
    }
    for (let i = 1; i < rail.length; i++) {
      const [ax, az] = rail[i - 1], [bx, bz] = rail[i];
      assert.ok(!along({ x: ax, z: az, angle: Math.atan2(bz - az, bx - ax), length: Math.hypot(bx - ax, bz - az) }, o.x, o.z, BED), where(o) + ' on the railway');
    }
    assert.ok(!shut(o.x, o.z), where(o) + ' on the ground of the Lidl or the station');
    // The way to a door, a metre wide and two metres long.
    for (const h of doors(o.x, o.z)) {
      const { door, foot } = plotOf(h), c = Math.cos(h.angle), s = Math.sin(h.angle), v = h.d / 2 + 1 + foot;
      for (const [x, z] of spots) assert.ok(!inside({ x: h.x + c * door.x - s * v, z: h.z + s * door.x + c * v, angle: h.angle }, x, z, 0.5, 1), where(o) + ' before a door');
    }
  }
});

test('no two things stand in each other, in one garden or in two', () => {
  const near = index(standing, (o) => sizes[o.kind].w / 2 + sizes[o.kind].d / 2);
  let touching = 0;
  for (const o of standing) for (const p of near(o.x, o.z)) if (p !== o) {
    const a = Math.min(sizes[o.kind].w, sizes[o.kind].d) / 2, b = Math.min(sizes[p.kind].w, sizes[p.kind].d) / 2;
    if (Math.hypot(o.x - p.x, o.z - p.z) < (a + b) * 0.95) touching++;
  }
  // Cells do not ask each other, and a drive between two gardens has bins from both sides.
  assert.ok(touching / 2 <= standing.length * 0.004, `${touching / 2} of ${standing.length}`);
});

test('it is the same every time, whichever cell is asked for first', () => {
  const some = [...plans.keys()].filter((key) => plans.get(key).length > 12).reverse();
  assert.ok(some.length > 60, String(some.length));
  for (const key of some) {
    const [i, j] = key.split(',').map(Number);
    assert.deepEqual(whole(planOf(i, j)), plans.get(key), key);
  }
});

test('no garden is like the next', () => {
  // What stands round each house, seen from it.
  const gardens = tiles.flatMap((t) => t.houses).filter((o) => o.near && o.style !== 'shed' && o.style !== 'garage').map((o) => {
    const c = Math.cos(o.angle), s = Math.sin(o.angle);
    return (plans.get(Math.floor(o.x / CELL) + ',' + Math.floor(o.z / CELL)) ?? []).filter((p) => !lying.has(p.kind) && Math.hypot(p.x - o.x, p.z - o.z) < 13)
      .map((p) => [p.kind, ((p.x - o.x) * c + (p.z - o.z) * s).toFixed(0), ((p.z - o.z) * c - (p.x - o.x) * s).toFixed(0)].join(' ')).sort();
  }).filter((g) => g.length > 3);
  assert.ok(gardens.length > 150, String(gardens.length));
  assert.equal(new Set(gardens.map((g) => g.join())).size, gardens.length);
});

test('a cell stays near its place, and there is some of everything', () => {
  const found = new Set(all.map((o) => o.kind));
  for (const [key, items] of plans) {
    const [i, j] = key.split(',').map(Number);
    assert.ok(items.length < 120, `${key}: ${items.length}`);
    for (const o of items) assert.ok(Math.max(Math.abs(o.x / CELL - i - 0.5), Math.abs(o.z / CELL - j - 0.5)) * CELL <= CELL / 2 + OVERHANG, `${where(o)} for ${key}`);
  }
  // A boat was seen once in all of the way, and the rails belong to the square.
  for (const kind of kinds) if (kind !== 'boat' && kind !== 'guardRail') assert.ok(found.has(kind), kind);
  // Everything that was seen at a place is there, or a few steps from it.
  for (const o of seen) assert.ok(all.some((p) => p.seed === o.seed && p.kind === o.kind && Math.hypot(p.x - o.x, p.z - o.z) <= 7), where(o));
  for (const o of shopfront) assert.ok(all.includes(o), where(o));
  assert.ok(streetside.filter((o) => all.includes(o)).length > streetside.length * 0.8);
});

test('a square of any size has what stands in it, whichever cell reckoned it, and nothing twice', () => {
  for (const side of [16, 32, 64]) {
    let count = 0;
    for (let x = -640; x < -384; x += side) for (let z = -512; z < -256; z += side) {
      const items = whole(gather(x, z, side));
      for (const o of items) assert.ok(o.x >= x && o.x < x + side && o.z >= z && o.z < z + side, where(o));
      count += items.length;
    }
    assert.equal(count, all.filter((o) => o.x >= -640 && o.x < -384 && o.z >= -512 && o.z < -256).length, String(side));
  }
  // A hedge is dressed in whichever square it passes, and a house in one of them.
  const { houses, hedges } = besides(-608, -448, 32);
  assert.ok(houses.length < 6 && hedges.length > 0);
});

test('the larger a thing is the sooner it is there, and it is plain before it is not', () => {
  for (const kind of kinds) {
    const size = sizes[kind], seen = seenFrom(size), close = closeFrom(size);
    assert.ok(close <= seen && seen <= 140 && close <= 20, kind);
    // Never before a camera could make out three pixels of it.
    assert.ok((386 * looks(size)) / seen >= 3, `${kind}: ${((386 * looks(size)) / seen).toFixed(1)} pixels`);
    if (size.ring < 3) assert.ok(close < seen * 0.8, kind);
  }
  assert.ok(seenFrom(sizes.trampoline) > seenFrom(sizes.bin) && seenFrom(sizes.bin) > seenFrom(sizes.letterBox) && seenFrom(sizes.letterBox) > seenFrom(sizes.pot));
});
