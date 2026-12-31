import test from 'node:test';
import assert from 'node:assert/strict';
import { EDGE, land } from '../lib/street/land.ts';
import { decks } from '../lib/street/plan/paving.ts';
import { JOIN, roadHalf, roadPose } from '../lib/street/traffic.ts';
import {
  along, arms, BED, floor, gapAt, halfAt, haltOf, keys, lidl, LIDL, nearest, onArm, parked, parkedPose, poleOf, rail, roads, SIDE, stops, tileOf, TRACK, WALK, zebras,
} from '../lib/street/town.ts';
import { chassis, bus } from '../lib/street/chassis.ts';

const all = keys.map(tileOf), main = Object.values(roads);
// How far a place is behind the pavement of the nearest road.
const behind = (x, z) => Math.min(...main.map((road) => {
  const { d, off, away } = nearest(road, x, z);
  return (d < 0 || d > road.length ? away : Math.abs(off)) - halfAt(road, d) - TRACK - WALK;
}));

test('Ellegårdsvej goes on where the square leaves off, without a bend or a step', () => {
  const here = roadPose(JOIN, 0), there = along(roads.avenue, 0, 0);
  assert.ok(Math.hypot(here.x - there.x, here.z - there.z) < 0.05);
  // The square counts the other way.
  assert.ok(Math.cos(here.angle - there.angle - Math.PI) > 0.995);
  assert.ok(Math.abs(halfAt(roads.avenue, 0) - roadHalf(JOIN)) < 0.05);
});

test('no road bends more sharply than a bus can turn', () => {
  for (const road of main) for (let d = 6; d < road.length - 6; d += 2) {
    const a = along(road, d - 4, 0).angle, b = along(road, d + 4, 0).angle, turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
    assert.ok(8 / turn > 30, `${road.name} at ${d}: ${(8 / turn).toFixed(0)} m`);
  }
});

test('a place on a road is found again', () => {
  for (const road of main) for (const [d, off] of [[20, 3], [60, -5], [road.length - 30, 8]]) {
    const p = along(road, d, off), back = nearest(road, p.x, p.z);
    assert.ok(Math.abs(back.d - d) < 0.6 && Math.abs(back.off - off) < 0.15, `${road.name}: ${back.d}, ${back.off}`);
  }
});

test('the ground is as high as the scan has it, all the way to the Lidl', () => {
  // Metres above the crossing on the square, read off the scan at the middle of the road.
  for (const [x, z, h] of [[-201, -70, -6.6], [-259, -89, -7.9], [-338, -131, -7.8], [-411, -180, -7.4], [-497, -306, -4], [-585, -473, 0.3], [-669, -637, 4], [-695, -690, 5.9], [-794, -652, 6.3], [-811, -506, 3]])
    assert.ok(Math.abs(land(x, z) - h) < 0.8, `${x}, ${z}: ${land(x, z).toFixed(2)}, not ${h}`);
});

test('no road is steeper than those there', () => {
  for (const road of main) for (let d = 0; d < road.length - 8; d += 4) {
    const a = along(road, d, 0), b = along(road, d + 8, 0);
    assert.ok(Math.abs(land(a.x, a.z) - land(b.x, b.z)) / 8 < 0.085, `${road.name} at ${d}`);
  }
});

test('the houses are those of the map, off the roads and off the railway', () => {
  const houses = all.flatMap((t) => t.houses);
  assert.ok(houses.length > 800, String(houses.length));
  for (const h of houses) {
    assert.ok(h.x < EDGE && h.w > 1.5 && h.w < 80 && h.d > 1.5 && h.d < 80, JSON.stringify(h));
    assert.ok(behind(h.x, h.z) > 0, `a house in the road at ${h.x}, ${h.z}`);
  }
  for (const [i, [x, z]] of rail.entries()) if (i) assert.ok(houses.every((h) => Math.hypot(h.x - x, h.z - z) > BED));
  // All the kinds that there are, and none of them everywhere.
  const kinds = new Map();
  for (const h of houses) kinds.set(h.style, (kinds.get(h.style) ?? 0) + 1);
  assert.equal(kinds.size, 9);
  assert.ok(Math.max(...kinds.values()) < houses.length * 0.45);
});

test('hedges and trees keep off the pavement and out of the road', () => {
  for (const tile of all) {
    for (const h of tile.hedges) for (const u of [0, h.length / 2, h.length])
      assert.ok(behind(h.x + u * Math.cos(h.angle), h.z + u * Math.sin(h.angle)) > -0.15, `a hedge at ${h.x}, ${h.z}`);
    for (const t of tile.trees) assert.ok(behind(t.x, t.z) > 0.4, `a tree at ${t.x}, ${t.z}`);
  }
});

test('nothing stands in a street of the square, where that goes on past the edge of it', () => {
  const lines = decks.map(({ north, from, to, edge }) => {
    const a = roadPose(from, 0, north), b = roadPose(to, 0, north), length = Math.hypot(b.x - a.x, b.z - a.z);
    return { x: a.x, z: a.z, c: (b.x - a.x) / length, s: (b.z - a.z) / length, length, edge };
  });
  const off = (what, x, z, room) => {
    for (const o of lines) {
      const u = (x - o.x) * o.c + (z - o.z) * o.s, away = Math.abs((z - o.z) * o.c - (x - o.x) * o.s) - o.edge;
      assert.ok(u < 0 || u > o.length || away > room, `${what} at ${x}, ${z}`);
    }
  };
  for (const { houses, hedges, trees } of all) {
    for (const t of trees) off('a tree', t.x, t.z, 0.4);
    for (const h of hedges) for (let d = 0; d <= h.length; d += 0.5) off('a hedge', h.x + d * Math.cos(h.angle), h.z + d * Math.sin(h.angle), 0);
    for (const h of houses) for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) {
      const c = Math.cos(h.angle), s = Math.sin(h.angle);
      off('a house', h.x + u * h.w * c - v * h.d * s, h.z + u * h.w * s + v * h.d * c, 0.3);
    }
  }
});

test('everything is on the tile that has it', () => {
  for (const [n, key] of keys.entries()) {
    const [i, j] = key.split(',').map(Number), { houses, hedges, trees, drives, lanes } = all[n];
    for (const o of [...houses, ...hedges, ...trees, ...drives, ...lanes])
      assert.ok(o.x >= i * SIDE && o.x <= (i + 1) * SIDE && o.z >= j * SIDE && o.z <= (j + 1) * SIDE);
  }
  assert.deepEqual(tileOf('99,99'), { houses: [], hedges: [], drives: [], trees: [], lanes: [], lots: [] });
});

test('one stands on the asphalt, on the track, on the pavement and on the island', () => {
  const { avenue } = roads, at = (d, off) => { const p = along(avenue, d, off); return floor(p.x, p.z); };
  assert.equal(at(200, 1), 0.02);
  assert.equal(at(200, halfAt(avenue, 200) + 1), 0.09);
  assert.equal(at(200, -halfAt(avenue, 200) - TRACK - 1), 0.15);
  assert.equal(at(200, 30), 0);
  assert.ok(gapAt(avenue, 330) > 1);
  assert.equal(at(330, 0), 0.17);
  // And in the middle of a crossing.
  assert.equal(floor(-706, -707), 0.02);
  for (const name of ['station', 'lidl']) for (const arm of arms[name]) {
    const p = onArm(arm, 1, 3);
    assert.equal(floor(p.x, p.z), 0.02);
  }
});

test('a bus gets past every parked car and stops at the kerb', () => {
  for (const o of parked) {
    const p = parkedPose(o), { off } = nearest(roads.avenue, p.x, p.z), inner = Math.abs(off) - chassis(o.make).width / 2;
    assert.ok(inner > 1.75 + bus.width / 2 - 0.02, `${o.at}: ${inner.toFixed(2)}`);
    for (const d of zebras) assert.ok(Math.abs(d - o.at) > 9);
  }
  assert.ok(parked.length > 25);
  for (const stop of Object.values(stops)) {
    const halt = haltOf(stop), pole = poleOf(stop);
    assert.equal(floor(halt.x, halt.z), 0.02, stop.name);
    assert.ok(floor(pole.x, pole.z) > 0.08, stop.name);
  }
});

test('the door of the Lidl is in its wall, and one can walk up to it', () => {
  const { door, path } = lidl;
  let least = Infinity;
  for (const [i, [x, z]] of LIDL.entries()) {
    const [u, v] = LIDL[(i + 1) % LIDL.length], far = Math.hypot(u - x, v - z);
    const t = Math.max(0, Math.min(1, ((door.x - x) * (u - x) + (door.z - z) * (v - z)) / far ** 2));
    least = Math.min(least, Math.hypot(door.x - x - t * (u - x), door.z - z - t * (v - z)));
  }
  assert.ok(least < 1.2, String(least));
  const [x, z] = path.at(-1);
  assert.ok(Math.hypot(x - door.x, z - door.z) < 5);
});
