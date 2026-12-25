import test from 'node:test';
import assert from 'node:assert/strict';
import { land } from '../lib/street/land.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { Ground, away } from '../lib/street/people/ground.ts';
import { LONGEST } from '../lib/street/people/person.ts';
import { Router, edges, linkBetween, links, names, nodes } from '../lib/street/people/paths.ts';
import { homes, places, spills } from '../lib/street/people/places.ts';

const fixtures = [], mesh = neighbourhood(false, fixtures);
const ground = new Ground();
ground.learn(fixtures);
const name = (i) => names[i] ?? 'the town ' + (i - names.length);
const room = (x, z) => ground.around(x, z).reduce((least, block) => Math.min(least, away(block, x, z)), 9);

test('there is a way on foot from every node to every other, and each step of it is a link', () => {
  const router = new Router(), out = new Int16Array(LONGEST);
  for (let from = 0; from < nodes.length; from += 5) for (let to = 0; to < nodes.length; to++) {
    const count = router.find(from, to, out, 0);
    assert.ok(count, `no way from ${name(from)} to ${name(to)}`);
    assert.deepEqual([out[0], out[count - 1]], [from, to]);
    for (let i = 1; i < count; i++) assert.ok(linkBetween(out[i - 1], out[i]) >= 0);
  }
});

test('a link that was blocked is left out for as long as there is another way', () => {
  const router = new Router(), first = new Int16Array(48), second = new Int16Array(48);
  const from = names.indexOf('w13'), to = names.indexOf('a1');
  router.find(from, to, first, 0);
  const link = linkBetween(first[0], first[1]);
  router.blocked[link] = 100;
  const count = router.find(from, to, second, 50);
  assert.notEqual(linkBetween(second[0], second[1]), link);
  assert.ok(count > 2);
  router.find(from, to, second, 101);
  assert.equal(linkBetween(second[0], second[1]), link);
});

test('it is as far to a node as the way there is long, and further over a zebra', () => {
  const router = new Router(), from = names.indexOf('w14'), far = router.distances(from, 0);
  assert.equal(far[from], 0);
  // On the square, and to the far end of the town.
  assert.ok(far.every((d, to) => d < (to < names.length ? 900 : 2400)), `${Math.max(...far)}`);
  const over = links.find((l) => l.way === 'zebra' && (l.from === from || l.to === from));
  assert.ok(far[over.from === from ? over.to : over.from] > over.length + 8);
});

test('nothing stands on a pavement, and there is room to walk beside its middle', () => {
  for (const { from, to, length, way, room: wide } of links) {
    const a = nodes[from], b = nodes[to], steps = Math.ceil(length / 0.4);
    for (let i = 0; i <= steps; i++) {
      const x = a.x + ((b.x - a.x) * i) / steps, z = a.z + ((b.z - a.z) * i) / steps;
      const least = way === 'walk' ? Math.max(0.33, wide + 0.04) : 0.3;
      assert.ok(room(x, z) > least, `${name(from)} to ${name(to)}: ${room(x, z).toFixed(2)} m at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
});

test('one can stand at every place, and there is one for all that somebody can miss', () => {
  assert.ok(homes.length >= 8 && edges.length >= 8);
  const offers = new Set();
  for (const place of places) {
    assert.ok(room(place.x, place.z) > 0.15, `${place.name} at ${place.x.toFixed(1)}, ${place.z.toFixed(1)}: ${room(place.x, place.z).toFixed(2)} m`);
    const { x, z } = nodes[place.node];
    assert.ok(Math.hypot(place.x - x, place.z - z) < 24, place.name + ' is far from its node');
    for (const want in place.offers) offers.add(want);
  }
  assert.ok(offers.size >= 5, [...offers].join());
  assert.deepEqual(spills.map((i) => places[i].kind), ['spill', 'spill']);
});

// What is drawn between the knee and the head has to be known to those who walk there,
// or they go through it.
test('whatever is drawn where people walk has a footprint', () => {
  // Asked a million times, so what a link has to say is worked out once.
  const walks = links.filter((l) => l.way === 'walk').map(({ from, to, length, room }) => {
    const a = nodes[from], b = nodes[to];
    return { x: a.x, z: a.z, u: (b.x - a.x) / length, w: (b.z - a.z) / length, length, reach: (room + 0.2) ** 2 };
  });
  const near = (x, z) => {
    for (const { x: ax, z: az, u, w, length, reach } of walks) {
      const on = Math.max(0, Math.min(length, (x - ax) * u + (z - az) * w)), dx = x - ax - u * on, dz = z - az - w * on;
      if (dx * dx + dz * dz < reach) return true;
    }
    return false;
  };
  const bare = new Set();
  for (const { points } of mesh) {
    const heights = points.map(([x, y, z]) => y - land(x, z)), xs = points.map((p) => p[0]), zs = points.map((p) => p[2]);
    if (Math.max(...heights) < 0.4 || Math.min(...heights) > 1.7 || Math.min(...xs) > 90 || Math.max(...xs) < -60 || Math.min(...zs) > 125 || Math.max(...zs) < -125) continue;
    for (let i = 1; i + 1 < points.length; i++) {
      const [a, b, c] = [points[0], points[i], points[i + 1]];
      const size = Math.max(...[b, c].map((p) => Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]))), n = Math.min(300, Math.ceil(size / 0.2));
      for (let s = 0; s <= n; s++) for (let t = 0; s + t <= n; t++) {
        const at = (k) => a[k] + ((b[k] - a[k]) * s + (c[k] - a[k]) * t) / n, x = at(0), z = at(2), y = at(1) - land(x, z);
        if (y < 0.4 || y > 1.7 || room(x, z) < 0.2 || !near(x, z)) continue;
        bare.add(`${x.toFixed(0)}, ${z.toFixed(0)}`);
      }
    }
  }
  assert.deepEqual([...bare], []);
});
