import test from 'node:test';
import assert from 'node:assert/strict';
import { land } from '../lib/street/land.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { bodyOf, cabinOf, crowdOf, lightAt, trains } from '../lib/street/model/trains.ts';
import { under } from '../lib/street/model/trains/light.ts';
import { createActor } from '../lib/street/physics/cast.ts';
import { GATE, halfAt, locate, PLATFORM, railAt, spotAt, TUNNEL } from '../lib/street/town/rail.ts';
import { Railway } from '../lib/street/trains.ts';
import { deckAt } from '../lib/street/trains/places.ts';

const eye = spotAt(960, 0), START = Date.parse('2026-12-23T07:00:00Z') / 1000;
const stage = () => {
  const actors = [];
  return { actors, place: () => (actors.push(createActor()), actors[actors.length - 1]) };
};
// The station at a moment of that morning, with a camera on the platform.
function at(clock, night = false) {
  const railway = new Railway(1), t = Date.parse('2026-12-23T' + clock + 'Z') / 1000, view = stage();
  for (let s = Math.max(START, t - 240); s <= t; s += 1 / 30) {
    railway.step(s, s * 1000);
    railway.look(eye.x, eye.z);
  }
  trains(view, railway, t, night);
  return { railway, actors: view.actors, t };
}
const box = (mesh) => mesh.reduce(([low, high], { points }) => points.reduce(([a, b], p) => [a.map((v, i) => Math.min(v, p[i])), b.map((v, i) => Math.max(v, p[i]))], [low, high]), [[9, 9, 9], [-9, -9, -9]]);

test('a car is as long, wide and high as it is, and never as wide as the gap to the platform', () => {
  for (const end of [-1, 0, 1]) for (const detail of ['close', 'near', 'far']) {
    const [low, high] = box(bodyOf(end, detail, false));
    assert.ok(high[2] <= 1.85 && low[2] >= -1.85, `${end} ${detail}: ${low[2]} to ${high[2]} wide`);
    assert.ok(high[1] < 3.9 && low[1] >= -0.02, `${end} ${detail}: ${low[1]} to ${high[1]} high`);
    assert.ok(high[0] < 5.7 && low[0] > -5.7, `${end} ${detail}: ${low[0]} to ${high[0]} long`);
  }
  // But for the doors, what is in there stays behind the sides.
  for (const end of [-1, 0, 1]) for (const mesh of [cabinOf(end, true), cabinOf(end, false), ...[0, 1, 2, 3, 4, 5].map((fill) => crowdOf(end, fill))]) {
    const [low, high] = box(mesh);
    assert.ok(high[2] < 1.76 && low[2] > -1.76 && low[1] >= 1.07 && high[1] < 3.4, 'the inside is inside');
  }
});

test('far away a train is a tenth of what it is near, and near it is less than two buses', () => {
  const faces = (detail) => [1, 0, 0, 0, 0, 0, 0, -1].reduce((sum, end) => sum + bodyOf(end, detail, false).length, 0);
  assert.ok(faces('far') < 150, `${faces('far')}`);
  assert.ok(faces('near') < 480, `${faces('near')}`);
});

test('the night changes the colours of a car, and not its shape', () => {
  for (const end of [-1, 0, 1]) for (const detail of ['near', 'far']) {
    const shape = (night) => bodyOf(end, detail, night).map(({ points }) => points.map(([x, y, z]) => [x, y, z]));
    assert.deepEqual(shape(true), shape(false));
  }
});

test('everything of the railway stands at its own height, and not at that of the land', () => {
  const { actors, railway } = at('07:15:44');
  const cars = actors.filter(({ key }) => key?.startsWith('train:')), riders = actors.filter(({ key }) => key?.startsWith('traveller:'));
  assert.ok(cars.length >= 8 && riders.length === railway.station.riders.length && riders.length > 5);
  assert.equal(new Set([...cars, ...riders].map(({ key }) => key)).size, cars.length + riders.length, 'two of the same name');
  for (const a of actors) {
    assert.equal(a.kind, undefined, 'the physics would take hold of it');
    assert.ok(Number.isFinite(a.x + a.y + a.z + a.angle) && a.mesh);
  }
  for (const a of cars) assert.ok(Math.abs(a.y + land(a.x, a.z) - railAt(locate(a.x, a.z).d)) < 0.05);
  railway.station.riders.forEach((p, i) => {
    const y = riders[i].y + land(riders[i].x, riders[i].z);
    if (p.zone === 'platform') assert.ok(Math.abs(y - deckAt(p.d, p.off)) < 0.01);
    if (p.zone === 'train') assert.ok(Math.abs(y - railAt(p.d) - 1.1) < 0.01);
  });
  assert.equal(cars.filter(({ id }) => id === 'train-farum').length, 1);
});

test('its parts are few, and follow the car they belong to', () => {
  const { actors } = at('07:15:44');
  let near = 0, far = 0;
  for (const a of actors) {
    if (!a.assemble) continue;
    far += a.assemble(land, false).reduce((sum, { mesh }) => sum + mesh.length, 0);
    const parts = a.assemble(land, true);
    near += parts.reduce((sum, { mesh }) => sum + mesh.length, 0);
    // A door that has slid open is a hair higher or lower, as the rails climb.
    const high = a.y + land(a.x, a.z), climb = parts[0].pitch;
    assert.ok(Math.abs(climb) < 0.012, 'as steep as a railway');
    for (const { x, y, z, pitch } of parts) {
      const away = Math.hypot(x - a.x, z - a.z);
      assert.ok(away < 0.9 && pitch === climb && Math.abs(y + land(x, z) - high) <= Math.abs(climb) * away + 1e-9);
    }
  }
  assert.ok(far < 160 && near < 1100, `${far} and ${near} faces`);
});

test('what a frame places does not grow, nor does it make a mesh for every frame', () => {
  const railway = new Railway(2), meshes = new Set();
  let most = 0, before = 0;
  for (let i = 0; i < 1500 * 10; i++) {
    railway.step(START + i / 10, (START + i / 10) * 1000);
    railway.look(eye.x, eye.z);
    const view = stage();
    trains(view, railway, i / 10, i > 7500);
    most = Math.max(most, view.actors.length);
    for (const { mesh } of view.actors) meshes.add(mesh);
    if (i === 7400) before = meshes.size;
  }
  assert.ok(most < 62, `${most} actors`);
  assert.ok(before < 700 && meshes.size < 1400, `${meshes.size} meshes`);
});

test('in the tunnel it is dark by day, and under the lamps light by night', () => {
  const middle = (TUNNEL.from + TUNNEL.to) / 2;
  assert.equal(lightAt(600, false), 'plain');
  assert.equal(lightAt(middle, false), 'dark');
  assert.equal(lightAt(PLATFORM.from + 50, true), 'lit');
  assert.equal(lightAt(GATE.from + 5, false), 'dark');
  const mesh = bodyOf(0, 'far', false), dark = under(mesh, 'dark');
  assert.equal(under(mesh, 'dark'), dark);
  assert.equal(under(mesh, 'plain'), mesh);
  assert.equal(dark[0].points, mesh[0].points);
  assert.ok(dark[0].shade < mesh[0].shade);
  const people = Object.assign([{ points: [], colour: 1, shade: 1 }], { dyes: [0x102030, 0x405060] }), lit = under(people, 'lit');
  assert.equal(lit[0].colour, 1);
  assert.ok(lit.dyes.every((colour) => colour > 0xffffff));
});

test('nothing of the town stands where a train goes, by the platform, in the tunnel and at the end', () => {
  const { beyond } = neighbourhood(false), wanted = new Set(), blocked = [];
  for (let d = 780; d < GATE.to; d += 12) {
    const { x, z } = spotAt(d, 0);
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) wanted.add([Math.floor(x / 128) + i, Math.floor(z / 128) + j].join());
  }
  for (const key of wanted) {
    const [i, j] = key.split(',').map(Number);
    if (!beyond.holds(i, j)) continue;
    const steps = beyond.build(i, j);
    let step = steps.next();
    while (!step.done) step = steps.next();
    for (const { points, colour } of step.value) {
      // A wire: it hangs over the train, and what holds it stands beside.
      if (points.length < 3) continue;
      const [a, b, c, e = c] = points, long = Math.max(Math.hypot(a[0] - b[0], a[2] - b[2]), Math.hypot(e[0] - c[0], e[2] - c[2])), high = Math.max(Math.hypot(a[0] - e[0], a[1] - e[1], a[2] - e[2]), Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]));
      const n = Math.min(40, Math.ceil(long / 0.8)), m = Math.min(40, Math.ceil(high / 0.8));
      // Two that are far from the line, and their neighbours, need no further look.
      const { d: along, off } = locate(a[0], a[2]);
      if (Math.abs(off) > 12 + long + high || along < 780) continue;
      for (let u = 0; u <= n; u++) for (let v = 0; v <= m; v++) {
        const at = [0, 1, 2].map((k) => (a[k] + (b[k] - a[k]) * (u / n)) * (1 - v / m) + (e[k] + (c[k] - e[k]) * (u / n)) * (v / m));
        const place = locate(at[0], at[2]), up = at[1] - railAt(place.d);
        if (place.d > GATE.to - 1 || up < 0.25 || up > 4.3 || Math.abs(Math.abs(place.off) - halfAt(place.d)) > 1.8) continue;
        blocked.push(`${place.d.toFixed(1)}, ${place.off.toFixed(1)}, ${up.toFixed(1)} up, ${colour.toString(16)}`);
      }
    }
  }
  assert.equal(blocked.length, 0, `${blocked.length}: ${blocked.slice(0, 6).join(' | ')}`);
});
