import assert from 'node:assert/strict';
import test from 'node:test';
import { Model } from '../lib/street/render.ts';
import { worn } from '../lib/street/render/mesh.ts';
import { facesOf } from '../lib/street/render/pack.ts';
import { crate } from '../lib/street/model/furniture.ts';
import { mechanics, medics, otherMechanics } from '../lib/street/model/crews.ts';
import { asWalker, inStep, pedestrian, walker } from '../lib/street/model/people.ts';
import { FAR, figure } from '../lib/street/model/people/figure.ts';
import { looks } from '../lib/street/model/people/looks.ts';
import { DYES, pieces } from '../lib/street/model/people/shape.ts';
import { stanceOf } from '../lib/street/model/people/stance.ts';
import { CREW, CREW_POSES, LOOKS, POSE, POSES, isChild, isSenior } from '../lib/street/who.ts';

const everybody = Array.from({ length: LOOKS }, (_, who) => who), poses = Array.from({ length: POSES }, (_, step) => step);
const underUmbrella = (step) => step >= POSE.umbrella && step <= POSE.shelter;
function reach(mesh, axis = 1) {
  let low = Infinity, high = -Infinity;
  for (const { points } of mesh) for (const p of points) {
    low = Math.min(low, p[axis]);
    high = Math.max(high, p[axis]);
  }
  return [low, high];
}
// Everything a mesh draws, as text and as numbers.
const drawn = (mesh) => mesh.map(({ points, colour, shade }) => points.map((p) => p.slice(0, 3).map((n) => n.toFixed(4))) + ' ' + worn(mesh, colour) + ' ' + shade).join('|');
const numbers = (mesh) => mesh.flatMap(({ points, colour, shade }) => [worn(mesh, colour), shade, ...points.flatMap((p) => p.slice(0, 3))]);
const alike = (a, b) => a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) < 2e-4);

test('there is a row for everybody, in as many colours as there are', () => {
  assert.equal(looks.length, LOOKS);
  for (const [who, { dyes, build }] of looks.entries()) {
    assert.equal(dyes.length, DYES);
    // None glows, and none is one of the low numbers that stand for a dye.
    for (const colour of dyes) assert.ok(colour === 0 || (colour >= DYES && colour <= 0xffffff), who + ': ' + colour);
    assert.equal(isSenior(who), build.startsWith('old'), 'who ' + who);
    assert.equal(isChild(who), build === 'little' || build === 'pupil', 'who ' + who);
  }
});

test('no two people are drawn alike, near or far, and those next to each other differ in most of what they wear', () => {
  for (const version of [(mesh) => mesh, (mesh) => mesh.distant]) for (const step of [POSE.walk, POSE.stand])
    assert.equal(new Set(everybody.map((who) => drawn(version(walker(who, step))))).size, LOOKS);
  const traits = ({ build, hair, hat, top, bottom, gear, dyes }) =>
    [build, hair, hat, top, bottom, gear, dyes[0], dyes[1], dyes[4], dyes[8], dyes[10]];
  for (let who = 1; who < LOOKS; who++) {
    const one = traits(looks[who - 1]), other = traits(looks[who]);
    const differ = one.filter((trait, i) => trait !== other[i]).length;
    assert.ok(differ >= 7, `${who - 1} and ${who} differ in ${differ} of ${one.length}`);
  }
  // Nobody has the outline and the coat of somebody else.
  assert.equal(new Set(looks.map(({ build, hair, hat, top, dyes }) => [build, hair, hat, top, dyes[4]].join())).size, LOOKS);
});

test('everybody can do everything, on the ground, no taller than people are, and with few faces', () => {
  let faces = 0;
  for (const who of everybody) for (const step of poses) {
    const mesh = walker(who, step), when = who + ' in pose ' + step, [low, high] = reach(mesh), [farLow, farHigh] = reach(mesh.distant);
    faces += mesh.length;
    assert.equal(walker(who, step), mesh);
    assert.ok(low >= -1e-9 && farLow >= -1e-9, when + ' is below the ground: ' + low + ', ' + farLow);
    // Somebody small on a bench has feet that do not reach it.
    if (step !== POSE.sit) assert.ok(farLow < 0.06, when + ' floats');
    assert.ok(underUmbrella(step) || high < 2.2, when + ' is ' + high);
    assert.ok(Math.abs(high - farHigh) < 0.06, when + ' is ' + high + ', and ' + farHigh + ' from afar');
    assert.ok(mesh.length <= 141 && mesh.distant.length <= FAR, when + ': ' + mesh.length);
    for (const version of [mesh, mesh.distant]) for (const { points, colour, shade, texture } of version) {
      assert.ok(colour < DYES || colour > 0xff, when);
      assert.ok(worn(version, colour) !== 0, when + ' wears a colour nobody chose: ' + colour);
      // Only the screen of a phone lights up.
      assert.ok(colour <= 0xffffff || step === POSE.phone, when);
      assert.ok(shade > 0.4 && shade < 1.2 && texture.pixels.length === 128 * 128);
      for (const p of points) assert.ok(p.every(Number.isFinite), when);
    }
  }
  assert.ok(faces / LOOKS / POSES < 110, 'on average ' + faces / LOOKS / POSES);
});

test('nobody has a gap in them, from the shoes to the hat', () => {
  for (const who of everybody) for (const step of [...poses].filter((step) => !underUmbrella(step))) for (const version of ['near', 'far']) {
    const mesh = version === 'near' ? walker(who, step) : walker(who, step).distant;
    // What is over the feet or the seat, as stretches of height, the lowest first.
    const parts = mesh.map(({ points }) => reach([{ points }])).sort((a, b) => a[0] - b[0]), [low, high] = reach(mesh);
    let up = low;
    for (const [from, to] of parts) {
      assert.ok(from < up + 0.03, `${who} in pose ${step}, ${version}: nothing from ${up} to ${from}`);
      up = Math.max(up, to);
    }
    assert.equal(up, high);
  }
});

test('a piece has a name that says all it depends on: shared ones are those that would be drawn anew', () => {
  const before = everybody.map((who) => poses.map((step) => [numbers(walker(who, step)), numbers(walker(who, step).distant)]));
  const shared = pieces.size;
  for (const who of everybody) for (const step of poses) {
    if ((who + step) % 5) continue;
    pieces.clear();
    const mesh = figure(looks[who], stanceOf(step));
    assert.ok(alike(numbers(mesh), before[who][step][0]), who + ' in pose ' + step);
    assert.ok(alike(numbers(mesh.distant), before[who][step][1]), who + ' in pose ' + step + ' from afar');
  }
  // Each of the three thousand people and poses is made of twenty pieces.
  assert.ok(shared < 6500, shared + ' pieces');
});

test('the faces and corners of clothes are shared, and each wearer has colours of their own', () => {
  // Two of the same build in trousers of the same cut have the same legs.
  const [one, other] = [0, 25].map((who) => walker(who, POSE.stand)), next = new Set(walker(0, POSE.listen));
  const legs = (mesh) => mesh.filter(({ colour }) => colour === 8 || colour === 9);
  assert.equal(looks[0].bottom, looks[36].bottom);
  assert.deepEqual(new Set(legs(one)), new Set(legs(walker(36, POSE.stand))));
  assert.notEqual(looks[0].build, looks[25].build);
  assert.ok(!legs(other).some((face) => one.includes(face)));
  assert.ok(one.filter((face) => next.has(face)).length > one.length / 4);
  const corners = legs(one).flatMap(({ points }) => points);
  assert.ok(new Set(corners).size <= corners.length / 2);
  for (const who of [0, 1, 50]) {
    const mesh = walker(who, POSE.stand), { inks, levels } = facesOf(mesh);
    assert.deepEqual(inks, facesOf(mesh.map((face) => ({ ...face, colour: worn(mesh, face.colour) }))).inks);
    assert.ok(levels.every((level) => level > 0 && level < 32));
  }
});

test('somebody drawn into something else looks as they do on their own', () => {
  for (const distant of [false, true]) for (const [who, step] of [[4, POSE.stand], [50, 3], [57, POSE.box], [9, POSE.phone]]) {
    const own = walker(who, step), mesh = [];
    pedestrian(new Model(mesh), step, who, distant);
    assert.ok(alike(numbers(mesh), numbers(distant ? own.distant : own)));
    const aside = [];
    pedestrian(new Model(aside).at(3, 1, -2, 0.7), step, who, distant);
    assert.equal(aside.length, mesh.length);
    assert.ok(Math.abs(reach(aside)[1] - reach(mesh)[1] - 1) < 1e-9);
  }
  const pushing = [];
  pedestrian(new Model(pushing), 2, 5, false, true);
  const hands = (mesh) => reach(mesh.filter(({ points }) => points.every((p) => p[1] > 0.8 && p[1] < 1.4)), 0)[1];
  assert.ok(hands(pushing) > hands(walker(5, POSE.stand)) + 0.2);
});

test('whoever sits rests on the bench, and those who talk do not reach each other', () => {
  for (const who of everybody) {
    // What is behind the knees is on the seat or above it.
    for (const { points } of walker(who, POSE.sit)) if (points.every((p) => p[0] < 0.05)) for (const p of points)
      assert.ok(p[1] > 0.449, who + ' sinks into the bench: ' + p[1]);
    for (const pose of [POSE.listen, POSE.tell]) assert.ok(reach(walker(who, pose), 0)[1] < 0.66, who + ': ' + reach(walker(who, pose), 0)[1]);
  }
});

test('the walk is chosen by the metres walked, with what is in the hands, and whoever stops stands', () => {
  for (const [who, rate, width] of [[3, 5.6, 0.51], [50, 8, 0.51], [60, 7.2, 0.36]]) {
    const a = {};
    asWalker(a, who, POSE.bag + 3);
    assert.deepEqual([a.kind, a.length, a.width, a.look], ['walker', 0.44, width, who]);
    for (const walked of [0.01, 0.31, 4.44]) {
      inStep(Object.assign(a, { walked }));
      assert.equal(a.step, POSE.bag + (Math.floor(walked * rate) & 7));
      assert.equal(a.mesh, walker(who, a.step));
    }
    inStep(Object.assign(a, { walked: undefined }));
    assert.equal(a.step, POSE.bag + 2);
    asWalker(a, who, POSE.umbrella + 5);
    inStep(a);
    assert.equal(a.step, POSE.shelter);
    asWalker(a, who, 5);
    inStep(a);
    assert.equal(a.step, POSE.stand);
  }
});

test('the crews have a picture for all they do, and wear what nobody else does', () => {
  const crews = [medics, mechanics, otherMechanics], skins = new Set(everybody.map((who) => looks[who].dyes[0]));
  for (const crew of crews) {
    assert.equal(crew.length, CREW_POSES);
    assert.equal(new Set(crew.map(drawn)).size, CREW_POSES);
    for (const mesh of crew) {
      const [low, high] = reach(mesh);
      assert.ok(low >= -1e-9 && high < 2.2 && mesh.length <= 141 && mesh.distant.length <= FAR);
    }
    // The hands are at the crate, which begins 0.37 m ahead and is 0.64 m up.
    const { dyes } = crew[0], near = 0.8 - (reach(crate, 0)[1] - reach(crate, 0)[0]) / 2;
    for (let i = 0; i < 8; i++) {
      const hands = crew[CREW.carry + i].filter(({ colour, points }) => colour === 7 && points.every((p) => p[0] > 0.2));
      assert.ok(hands.length >= 10);
      assert.ok(Math.abs(reach(hands, 0)[1] - near) < 0.16 && reach(hands)[0] > 0.6 && reach(hands)[0] < 0.95, reach(hands).join());
    }
    // One picture of the two is clearly not the other.
    const [a, b] = [0, 1].map((i) => reach(crew[CREW.work + i])[1]);
    assert.ok(Math.abs(a - b) > 0.05 && Math.max(a, b) < reach(crew[CREW.stand])[1] - 0.1);
    assert.ok(skins.has(dyes[0]));
  }
  const [medic, one, other] = crews.map((crew) => crew[0].dyes);
  assert.ok(medic[4] !== one[4] && one[4] === other[4] && one[8] === one[4]);
  assert.notEqual(drawn(mechanics[0]), drawn(otherMechanics[0]));
  // Orange from top to toe, or yellow over red.
  for (const { dyes } of looks) for (const [top, bottom] of [[medic[4], medic[8]], [one[4], one[8]]]) assert.ok(dyes[4] !== top || dyes[8] !== bottom);
  for (const { dyes } of looks) assert.notEqual(dyes[4], medic[4]);
});
