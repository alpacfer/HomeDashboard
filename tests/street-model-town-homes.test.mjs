import test from 'node:test';
import assert from 'node:assert/strict';
import { Model } from '../lib/street/render.ts';
import { home } from '../lib/street/model/town/homes.ts';
import { hedges } from '../lib/street/model/town/gardens/fences.ts';
import { portraitOf, portraits, shapes } from '../lib/street/town/portraits.ts';
import { edgeAt, edges, fenceSize, frontOf } from '../lib/street/town/fronts.ts';
import { keys, tileOf } from '../lib/street/town/tiles.ts';
import { along, halfAt, roads, TRACK, WALK } from '../lib/street/town/roads.ts';

const houses = keys.flatMap((key) => tileOf(key).houses), all = keys.flatMap((key) => tileOf(key).hedges);
const build = (house, night = false) => {
  const mesh = [];
  home(new Model(mesh), house, night);
  return mesh;
};
// How far a face reaches out of the rectangle that the map has for the house.
const beyond = (mesh, { x, z, w, d, angle }) => Math.max(...mesh.flatMap((f) => f.points.map(([px, , pz]) => {
  const c = Math.cos(angle), s = Math.sin(angle), u = (px - x) * c + (pz - z) * s, v = (pz - z) * c - (px - x) * s;
  return Math.max(Math.abs(u) - w / 2, Math.abs(v) - d / 2);
})));

test('every house that was written down stands on the map, and is found by where it is', () => {
  assert.ok(portraits.length > 90, String(portraits.length));
  const seen = new Set();
  for (const p of portraits) {
    const there = houses.filter((h) => portraitOf(h.x, h.z) === p);
    assert.equal(there.length, 1, `${p.x}, ${p.z}`);
    assert.ok(p.storeys >= 1 && p.storeys <= 3);
    seen.add(p.shape);
  }
  // All the shapes there are words for were seen.
  for (const shape of shapes) if (shape !== 'none') assert.ok(seen.has(shape), shape);
  assert.equal(portraitOf(0, 0), undefined);
});

test('a house stays within its plot, and none is dear', () => {
  for (const house of houses) {
    const mesh = build(house);
    assert.ok(mesh.length < 200, `${house.x}, ${house.z}: ${mesh.length}`);
    // The steps and a porch reach out furthest.
    assert.ok(beyond(mesh, house) < 2.8, `${house.x}, ${house.z}: ${beyond(mesh, house).toFixed(1)} m`);
  }
});

test('it is as high as its storeys', () => {
  const high = (p) => Math.max(...build(houses.find((h) => portraitOf(h.x, h.z) === p)).flatMap((f) => f.points.map((v) => v[1])));
  for (const p of portraits) {
    const h = high(p);
    if (p.shape === 'hut') assert.ok(h < 4, `${p.x}: ${h}`);
    else if (p.shape === 'flat') assert.ok(Math.abs(h - (p.storeys * 2.8 + 0.5)) < 1, `${p.x}: ${h}`);
    else if (p.storeys === 2 && p.shape !== 'mansard') assert.ok(h > 7, `${p.x}: ${h}`);
    else if (p.storeys === 1) assert.ok(h < 8.6, `${p.x}: ${h}`);
  }
});

test('no two houses side by side are alike', () => {
  const front = portraits.map((p) => houses.find((h) => portraitOf(h.x, h.z) === p));
  const looks = front.map((h) => {
    const mesh = build({ ...h, angle: 0 });
    return mesh.map((f) => f.colour + ':' + f.points.map((v) => (v[0] - h.x).toFixed(1) + ',' + v[1].toFixed(1)).join(' ')).join(';');
  });
  assert.equal(new Set(looks).size, looks.length);
});

test('what runs along the road is what stands there, and elsewhere what the map has', () => {
  for (const e of edges) assert.ok(e.to > e.from && e.height >= 0 && e.height < 2.6 && (!e.over || e.over > e.height), `${e.road} ${e.from}`);
  const { avenue } = roads, behind = (d, side) => along(avenue, d, side * (halfAt(avenue, d) + TRACK + WALK + 0.4));
  const paling = behind(450, 1);
  assert.equal(edgeAt(paling.x, paling.z, paling.angle).kind, 'paling');
  assert.equal(edgeAt(paling.x, paling.z, paling.angle + Math.PI / 2), undefined);
  // Everything that is on the list comes to stand somewhere, but for a gap between two hedges.
  const used = new Set(all.map((h) => edgeAt(h.x + (h.length / 2) * Math.cos(h.angle), h.z + (h.length / 2) * Math.sin(h.angle), h.angle)));
  assert.ok(edges.filter((e) => !used.has(e)).length <= 5);
  assert.ok(all.filter((h) => frontOf(h).seen).length > 70);
});

test('a fence is as high as it is said to be, and a low wall has its shrubs', () => {
  const kinds = new Set();
  for (const h of all) {
    const mesh = [], { kind, height, over } = frontOf(h);
    kinds.add(kind);
    hedges(new Model(mesh), [h]);
    if (kind === 'open' || kind === 'bare') { assert.equal(mesh.length, 0); continue; }
    const top = Math.max(...mesh.flatMap((f) => f.points.map((v) => v[1])));
    assert.ok(Math.abs(top - Math.max(height, over)) < 0.12, `${kind} ${height} ${over}: ${top}`);
    assert.ok(fenceSize(kind)[0] > 0);
  }
  assert.ok(kinds.size >= 14, [...kinds].join());
});
