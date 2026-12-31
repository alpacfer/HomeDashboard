import test from 'node:test';
import assert from 'node:assert/strict';
import { Model } from '../lib/street/render.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { draw } from '../lib/street/model/details.ts';
import { links, nodes } from '../lib/street/people/paths.ts';
import { gapAt, halfAt, lidl, nearest, roads, TRACK } from '../lib/street/town.ts';
import { gather } from '../lib/street/town/details.ts';

const whole = (steps) => {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
};
const all = [];
for (let x = -1024; x < 160; x += 128) for (let z = -1024; z < 384; z += 128) all.push(...whole(gather(x, z, 128)));
// One walks over these.
const flat = new Set(['manhole', 'gully', 'tuft', 'litter']);
// The ground under what somebody would run into: whatever hangs over their head is not in it.
function under(o) {
  const mesh = [];
  draw(new Model(mesh), o.kind, o.seed, false, false);
  const low = mesh.flatMap(({ points }) => points).filter(([, y]) => y < 1.95), c = Math.cos(o.angle), s = Math.sin(o.angle), out = [];
  const [x0, x1, z0, z1] = [Math.min(...low.map((p) => p[0])), Math.max(...low.map((p) => p[0])), Math.min(...low.map((p) => p[2])), Math.max(...low.map((p) => p[2]))];
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
    const u = x0 + ((x1 - x0) * i) / 6, v = z0 + ((z1 - z0) * j) / 6;
    out.push([o.x + c * u - s * v, o.z + s * u + c * v]);
  }
  return out;
}
const solid = all.filter(({ kind }) => !flat.has(kind));

test('nothing that one could run into stands where people walk', () => {
  // The last steps to the doors of the Lidl are no piece of the net.
  const end = lidl.path.at(-1), lines = [[{ x: end[0], z: end[1] }, { x: lidl.door.x, z: lidl.door.z }, 0.35]];
  for (const piece of links) if (piece.way !== 'road') lines.push([nodes[piece.from], nodes[piece.to], Math.min(piece.room ?? 0.35, 0.7)]);
  assert.ok(lines.length > 200 && solid.length > 3000, `${lines.length} pieces, ${solid.length} things`);
  const off = ([a, b, room], x, z) => {
    const ux = b.x - a.x, uz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz || 1)));
    return Math.hypot(x - a.x - t * ux, z - a.z - t * uz) - room;
  };
  const wrong = solid.flatMap((o) => {
    const close = lines.filter((line) => off(line, o.x, o.z) < 3);
    if (!close.length) return [];
    const least = Math.min(...under(o).flatMap(([x, z]) => close.map((line) => off(line, x, z))));
    return least < 0 ? [`${o.kind} at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}: ${least.toFixed(2)}`] : [];
  });
  assert.deepEqual(wrong, []);
});

test('nor on a cycle track or a road of the town', () => {
  const wrong = solid.flatMap((o) => {
    const found = Object.values(roads).some((road) => {
      if (nearest(road, o.x, o.z).away > 14) return false;
      return under(o).some(([x, z]) => {
        const { d, off } = nearest(road, x, z);
        // The sign at the end of an island stands on it, and all of it does.
        if (o.kind === 'keepRight' && Math.abs(off) < gapAt(road, d)) return false;
        return d > road.trim[0] && d < road.length - road.trim[1] && Math.abs(off) < halfAt(road, d) + TRACK - 0.02;
      });
    });
    return found ? [`${o.kind} at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`] : [];
  });
  assert.deepEqual(wrong, []);
});

test('a tile, and everything small in it, is the same by night but for its lights', () => {
  const [day, night] = [false, true].map((night) => neighbourhood(night)), key = ({ points }) => points.map((p) => p.map((v) => v.toFixed(2)).join()).join(' ');
  // The tiles and the things. What is behind a window is only drawn while that is dark.
  for (const [a, b] of [[day.beyond, night.beyond], ...[0, 1, 2].map((n) => [day.close[n], night.close[n]])])
    for (let i = Math.floor(-1100 / a.side); i * a.side < -160; i++) for (let j = Math.floor(-1100 / a.side); j * a.side < 300; j += 2) if (a.holds(i, j)) {
      const dark = new Map();
      for (const face of whole(b.build(i, j))) dark.set(key(face), [...(dark.get(key(face)) ?? []), face.colour]);
      for (const face of whole(a.build(i, j))) assert.ok(dark.get(key(face))?.some((colour) => colour === face.colour || colour > 0xffffff), `${face.colour.toString(16)} at ${i}, ${j}`);
    }
});
