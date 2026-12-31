import test from 'node:test';
import assert from 'node:assert/strict';
import { blocks } from '../lib/street/plan/kongelysvej.ts';
import {
  entrances,
  fronts,
  market,
  shops,
  visits,
  stations,
  plots,
  roadBounds,
  overlaps,
  opposite,
  balconyBays,
  windowLeafWidth,
  windowPose,
} from '../lib/street/plan.ts';
import { visit, CROSS } from '../lib/street/traffic.ts';

test('window doors pivot within the railing and leave space to walk to the fixed pane', () => {
  assert.deepEqual([...new Set(visits.map((v) => v.kind))], ['shop', 'window']);
  assert.equal(visits.filter((v) => v.kind === 'window').length, 4);
  for (const bay of balconyBays) {
    const closed = windowPose(bay, 0);
    for (let i = 0; i <= 30; i++) {
      const pose = windowPose(bay, i / 30);
      assert.equal(pose.x, closed.x);
      assert.equal(pose.z, closed.z);
      const swing = pose.angle - bay.angle;
      const edge = 0.114 + bay.hand * windowLeafWidth * Math.sin(swing);
      assert.ok(edge >= 0.114 && edge + 0.1 < 1.1);
      if (i === 30) assert.ok(Math.abs(Math.cos(swing)) < 0.1);
    }
    if (bay.resident) {
      const [walk] = bay.resident;
      assert.equal(Math.sign(walk), bay.hand);
      assert.ok(bay.u + walk > bay.start + 0.25 && bay.u + walk < bay.start + bay.width - 0.25);
    }
  }
});

test('all mapped and background plots leave the street corridors and each other clear', () => {
  // The houses of Kongelysvej have a list of their own.
  const all = [...plots, ...blocks.filter((o) => !o.part).map(({ x, z, w, d, angle, floors }) => [x, z, w, d, angle, floors, 0])];
  assert.ok(all.length >= 200);
  for (const [i, p] of all.entries()) {
    // Some of the flats in Kongelysvej stand right behind the pavement.
    for (const road of roadBounds) assert.ok(!overlaps(p, road, 0.2), 'road encroachment at ' + p);
    for (const q of all.slice(0, i)) assert.ok(!overlaps(p, q, 1), 'plots overlap ' + p + ' and ' + q);
  }
});

test('the stepped paint shop shares the end wall of the flats across the square', () => {
  const { flats, shop } = opposite;
  assert.deepEqual(flats.slice(3, 5), [shop[0], shop.at(-1)]);
  for (const outline of [flats, shop])
    for (const [i, [x, z]] of outline.entries()) {
      const [u, v] = outline[(i + 1) % outline.length];
      for (let j = 0; j <= 32; j++) {
        const point = [x + ((u - x) * j) / 32, z + ((v - z) * j) / 32, 0.1, 0.1, 0, 0, 0];
        for (const road of roadBounds) assert.ok(!overlaps(point, road, 0), 'wall crosses road at ' + point);
      }
    }
});

test('the three façades meet the diagonal market and keep residential entrances clear of shops', () => {
  const { ellegardsvej, lyngbyvej, parking } = fronts;
  for (const [a, b] of [
    [ellegardsvej, market],
    [market, lyngbyvej],
    [lyngbyvej, parking],
  ]) {
    const end = a.at(a.length);
    assert.ok(Math.hypot(end.x - b.x, end.z - b.z) < 1e-8);
  }
  assert.equal(entrances.parking.length, 2);
  assert.equal(entrances.ellegardsvej.length, 3);
  assert.equal(entrances.lyngbyvej.length, 1);
  for (const [name, front] of Object.entries(fronts)) {
    const positions = [
      ...entrances[name],
      ...Object.values(shops)
        .filter((s) => s.front === front)
        .map((s) => s.u),
    ].sort((a, b) => a - b);
    for (const [i, u] of positions.entries()) {
      assert.ok(u > 1 && u < front.length - 1);
      // The salon and the stairs beside it really are that close.
      if (i) assert.ok(u - positions[i - 1] >= 1.75);
    }
  }
  for (const { front, u } of Object.values(shops)) {
    const { x, z } = front.at(u);
    assert.ok(visits.some((d) => d.x === x && d.z === z && d.angle === front.angle && d.y < 1));
  }
});

test('four shops and both forecourts have a door, and those on the four balconies go back in through theirs', () => {
  assert.equal(visits.filter((d) => d.y > 1).length, 4);
  assert.equal(visits.filter((d) => d.y < 1).length, 6);
  for (const d of visits) {
    if (!d.bay) continue;
    const speed = 0.83;
    const duration = (0.65 + d.reach + Math.abs(d.along)) / speed;
    const at = (t) => visit(t, d.reach, d.along, d.pause, d.inside, speed);
    assert.ok(at(0).z < 0);
    const out = at(duration + d.pause / 2);
    assert.equal(out.moving, false);
    assert.ok(Math.abs(out.x - d.along) < 1e-6 && Math.abs(out.z - d.reach) < 1e-6);
    for (const t of [0.65 / speed, 2 * duration + d.pause - 0.65 / speed]) {
      assert.ok(Math.abs(at(t).z) < 1e-6);
      assert.equal(at(t).opening, 1);
      assert.equal(at(t).moving, true);
    }
    const back = at(2 * duration + d.pause + 1);
    assert.ok(back.z < 0 && !back.moving);
    assert.equal(back.opening, 0);
  }
  for (const station of stations) {
    const x = station.x * Math.cos(CROSS) - station.z * Math.sin(CROSS);
    const z = station.x * Math.sin(CROSS) + station.z * Math.cos(CROSS);
    assert.ok(visits.some((d) => d.x === x && d.z === z && d.angle === station.angle + CROSS));
  }
});
