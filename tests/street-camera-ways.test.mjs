import test from 'node:test';
import assert from 'node:assert/strict';
import { Airway, at, markOf, SQUARE, way } from '../lib/street/camera/ways.ts';
import { centres, roads } from '../lib/street/town.ts';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('the avenue goes on to the middle of the square, with no gap where it begins', () => {
  assert.ok(Math.hypot(at({ road: 'avenue', d: SQUARE }).x, at({ road: 'avenue', d: SQUARE }).z) < 1);
  for (const off of [0, 5, -5]) assert.ok(far(at({ road: 'avenue', d: -0.5 }, off), at({ road: 'avenue', d: 0.5 }, off)) < 2);
});

test('there is a way from any road to any other, without a leap', () => {
  const marks = Object.keys(roads).flatMap((road) => [0.2, 0.8].map((u) => ({ road, d: u * roads[road].length })));
  marks.push({ road: 'avenue', d: SQUARE + 20 });
  for (const from of marks) for (const to of marks) {
    if (from === to) continue;
    const points = way(from, to), name = from.road + ' to ' + to.road;
    assert.ok(far(points[0], at(from)) < 0.1 && far(points.at(-1), at(to)) < 0.1, name);
    for (let i = 1; i < points.length; i++) assert.ok(far(points[i], points[i - 1]) < 6, name + ' leaps ' + far(points[i], points[i - 1]).toFixed(1));
    if (from.road !== to.road) assert.ok(points.some((p) => [centres.station, centres.lidl].some((c) => far(p, c) < 12)), name);
  }
});

test('a place is found on the road it is on', () => {
  for (const road of Object.keys(roads)) {
    const mark = markOf(at({ road, d: 60 }, 3));
    assert.equal(mark.road, road);
    assert.ok(Math.abs(mark.d - 60) < 2 && Math.abs(mark.away - 3) < 1.5);
  }
  assert.ok(markOf({ x: -60, z: -26 }).d < -80);
});

test('a camera on its way goes on evenly, and knows of the bends', () => {
  const air = new Airway(way({ road: 'avenue', d: 760 }, { road: 'south', d: 60 }), (u) => 10 + 5 * u);
  let last = air.at(0), sharp = 0;
  for (let d = 1; d <= air.length; d++) {
    const here = air.at(d);
    assert.ok(Math.abs(far(here, last) - 1) < 0.25, 'at ' + d);
    sharp = Math.max(sharp, air.bend(d));
    last = here;
  }
  assert.ok(sharp > 0.02 && sharp < 0.12, String(sharp));
  assert.equal(new Airway(way({ road: 'allé', d: 60 }, { road: 'allé', d: 260 }), () => 9).bend(20) < 0.01, true);
});
