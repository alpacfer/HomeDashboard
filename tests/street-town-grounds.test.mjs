// What was planted by hand at the Lidl and the station, and how one walks up to the station.
import test from 'node:test';
import assert from 'node:assert/strict';
import { asphalt } from '../lib/street/town/carpark.ts';
import { EVERY, inFront, lights, railing, stands, ways } from '../lib/street/town/forecourt.ts';
import { frontOf } from '../lib/street/town/fronts.ts';
import { clipped, hedges, lanes, trees } from '../lib/street/town/grounds.ts';
import { LIDL } from '../lib/street/town/places.ts';
import { byRailway, house, locate, stationDoor, TUNNEL } from '../lib/street/town/rail.ts';
import { keyOf, tileOf } from '../lib/street/town/tiles.ts';
import { townNode, townNodes, townPieces } from '../lib/street/people/town/net.ts';

const inside = (list, x, z) => {
  let odd = false;
  for (let i = 0, j = list.length - 1; i < list.length; j = i++) {
    const [ax, az] = list[i], [bx, bz] = list[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};
const corners = [[0, 0], [house.long, 0], [house.long, house.deep], [0, house.deep]].map(([u, v]) => { const { x, z } = inFront(u, v); return [x, z]; });

test('what is planted by hand is on its tile with the rest of what grows', () => {
  assert.ok(trees.length > 80 && hedges.length > 20, `${trees.length} trees, ${hedges.length} hedges`);
  for (const o of trees) assert.ok(tileOf(keyOf(o.x, o.z)).trees.includes(o));
  for (const o of hedges) assert.ok(tileOf(keyOf(o.x, o.z)).hedges.includes(o));
  for (const o of lanes) assert.ok(tileOf(keyOf(o.x, o.z)).lanes.includes(o));
});

test('no tree stands in a house, on the asphalt, over the railway or in another tree', () => {
  for (const [i, o] of trees.entries()) {
    const where = `${o.kind} at ${o.x}, ${o.z}`;
    assert.ok(!inside(LIDL, o.x, o.z) && !inside(corners, o.x, o.z), where + ' in a house');
    assert.ok(!asphalt.some((piece) => inside(piece, o.x, o.z)) || o.kind === 'slim', where + ' where one drives');
    // What grows on the slopes is in lib/street/model/town/scrub.ts, which knows how deep it is there.
    // In front of the station it is deep under the slabs.
    const { d } = locate(o.x, o.z);
    assert.ok((d > TUNNEL.from && d < TUNNEL.to) || !byRailway(o.x, o.z, 0.2), where + ' over the cutting');
    for (const p of trees.slice(i + 1)) if (o.kind !== 'bush' && p.kind !== 'bush') assert.ok(Math.hypot(o.x - p.x, o.z - p.z) > 2, `${where} in the ${p.kind} at ${p.x}, ${p.z}`);
  }
});

test('a hedge of the hand has the height and the colour it was given, all along', () => {
  for (const o of hedges) {
    const front = frontOf(o);
    assert.equal(front.height, o.height);
    assert.equal(front.luck, o.luck);
    assert.ok(front.luck % 9 !== 0, 'a brown one');
    assert.ok(o.length > 1 && o.length <= 9.01);
  }
  // Round the car park they are where whoever drives and walks there keeps off them.
  for (const o of clipped) assert.ok(hedges.some((h) => Math.hypot(h.x - o.x, h.z - o.z) < Math.max(o.w, o.d)));
});

test('one walks to the station past the ends of the railing, and not through the bicycles', () => {
  const door = townNode('station'), into = townPieces.filter((o) => o.to === door || o.from === door);
  assert.equal(into.length, 2);
  assert.ok(Math.hypot(townNodes[door].x - stationDoor.x, townNodes[door].z - stationDoor.z) < 3.2);
  assert.ok(ways.east.d < railing.from - 2 && ways.west.d > railing.to + 2);
  const last = [17.7, -3];
  for (const { by } of Object.values(ways)) {
    const line = [...by, last];
    for (let i = 1; i < line.length; i++) for (let f = 0; f <= 1; f += 0.02) {
      const u = line[i - 1][0] + f * (line[i][0] - line[i - 1][0]), v = line[i - 1][1] + f * (line[i][1] - line[i - 1][1]);
      for (const o of stands) assert.ok(u < o.u - 1 || u > o.u + o.count * EVERY || Math.abs(v - o.v) > 0.9 + 0.8, `among the bicycles at ${u.toFixed(1)}, ${v.toFixed(1)}`);
      for (const [a, b] of lights) assert.ok(Math.hypot(u - a, v - b) > 1.2);
    }
  }
});
