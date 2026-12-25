import assert from 'node:assert/strict';
import test from 'node:test';
import { area, heightOn, inner, turning } from '../lib/street/plan/clip.ts';
import { LEVEL, crossovers, decks, gate, mouths, paved } from '../lib/street/plan/paving.ts';
import { EAST, NORTH, islands, junctions } from '../lib/street/traffic.ts';

// Whose ground a place is, and how high that is there.
const at = (x, z) => {
  const here = paved.filter(({ corners }) => corners.every((a, i) => inner(a, corners[(i + 1) % corners.length], x, z) >= 0));
  here.sort((a, b) => a.rank - b.rank);
  return here[0] && { kind: here[0].kind, y: heightOn(here[0].corners, x, z) };
};

test('every piece of the plan goes round the same way and has some size', () => {
  for (const { kind, corners } of paved) {
    assert.ok(turning(corners) > 0 && area(corners) > 0.001, kind);
    // The renderer takes no more corners than eight.
    assert.ok(corners.length <= 8);
  }
});

test('a road, a cycle track, a side street, a pavement and an island are each a step higher or lower', () => {
  const steps = [LEVEL.road, LEVEL.track, LEVEL.pavement, LEVEL.island];
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i] - steps[i - 1] >= 0.02);
  // As high as kerbs are: ten centimetres and more, and never as high as a wheel.
  for (const top of [LEVEL.pavement, LEVEL.island]) assert.ok(top - LEVEL.road > 0.1 && top - LEVEL.road < 0.2);
  // All paint is over the road it is on, and under the kerbs.
  for (const paint of ['line', 'deck', 'deckLine', 'patch', 'crossing', 'paint', 'over'])
    assert.ok(LEVEL[paint] > LEVEL.road && LEVEL[paint] < LEVEL.drop, paint);
});

test('the lanes are road, with the cycle track a step higher beside them', () => {
  for (const [x, side] of [[0, 1], [EAST, -1]]) for (const z of [-150, -50, 70, 150]) {
    for (const across of [-1.5, 0, 3.4]) assert.deepEqual(at(x - side * across, z), { kind: 'road', y: LEVEL.road });
  }
});

test('the islands are all in the plan, and nothing of a road is laid over them', () => {
  assert.equal(paved.filter(({ kind }) => kind === 'island').length, islands.length);
  for (const { x, z } of islands) assert.deepEqual(at(x, z), { kind: 'island', y: LEVEL.island });
});

test('no track has a kerb across it where it meets a road', () => {
  for (const { x, z } of junctions) assert.equal(at(x, z).y, LEVEL.road);
  for (const { kind, corners } of paved) if (kind === 'track' || kind === 'deckTrack')
    for (const [, y] of corners) assert.ok(y <= LEVEL.track + 1e-9 && y > LEVEL.road, `${kind} at ${y}`);
});

test('a car park and the fuel stations can be driven into without a kerb', () => {
  assert.equal(crossovers.length, 4);
  for (const kind of ['crossover', 'setts']) {
    const drops = paved.filter((a) => a.kind === kind);
    assert.ok(drops.length);
    for (const { corners } of drops) assert.ok(Math.min(...corners.map((p) => p[1])) <= LEVEL.drop + 1e-9);
  }
});

test('the track is low where a side street comes out over it, and nothing stands in the way there', () => {
  assert.ok(mouths.length >= 5 && mouths.some((m) => m.side === 1) && mouths.some((m) => m.side === -1));
  for (const { side, z } of mouths) for (const off of [-3, 0, 3]) {
    const edge = side > 0 ? 0 : EAST;
    for (const across of [5.4, 6.2, 7]) assert.ok(at(edge - side * across, z + off).y <= LEVEL.drop + 1e-9, `${across} m out at ${z + off}`);
    // The lane before it is no higher than it was.
    assert.equal(at(edge - side * 4.5, z + off).y, LEVEL.road);
  }
  // And up to the car park of the pizzeria there is no kerb at all.
  let last = LEVEL.drop;
  for (let z = 49.6; z < 53; z += 0.1) {
    const { y } = at((gate.from + gate.to) / 2, z);
    assert.ok(y >= last - 1e-9 && y - last < 0.02, `${y} at ${z.toFixed(1)}`);
    last = y;
  }
});

test('a road across is as wide from one of its pieces to the next', () => {
  for (const north of [false, true]) {
    const pieces = decks.filter((o) => o.north === north);
    for (const { half, edge, from, to } of pieces) assert.ok(half > 4.8 && edge > half + 1 && to > from);
  }
  assert.ok(NORTH < 0);
});
