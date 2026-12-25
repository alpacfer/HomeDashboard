import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BED, byRailway, DECK, edgeAt, FLOOR, GATE, halfAt, house, LENGTH, LIFT, locate, PLATFORM, railAt, spotAt, STAIRS, stationDoor, trackAt, TUNNEL, underpass,
} from '../lib/street/town/rail.ts';
import { deckAt, HALL, stairAt } from '../lib/street/trains/places.ts';
import { land } from '../lib/street/land.ts';

// Off the map: the two tracks, and the edges of the platform between them.
const farum = [[-457, 70], [-472, -35], [-495, -139], [-528, -242], [-558, -316], [-686.5, -577], [-710.4, -620.8], [-720, -637], [-888, -948]];
const city = [[-459.5, 96], [-472, -8], [-492, -110], [-525, -221], [-553, -294], [-589, -373], [-638, -465.5], [-723.6, -613.4], [-790, -753], [-892, -947]];
const edges = [[-711.7, -620.1], [-702.8, -604.2], [-694.9, -589.3], [-688.1, -576.3], [-664.3, -528.9], [-670.8, -525.3], [-705, -583.3], [-713.6, -598.5], [-722.1, -614.3]];

test('the two tracks lie where the map has them, and the platform between them', () => {
  for (const [side, track] of [[1, farum], [-1, city]]) for (const [x, z] of track) {
    const { d, off } = locate(x, z);
    assert.ok(Math.abs(off - side * halfAt(d)) < 1.3, `${x},${z}: ${off.toFixed(2)} and not ${(side * halfAt(d)).toFixed(2)}`);
  }
  for (const [x, z] of edges) {
    const { d, off } = locate(x, z);
    assert.ok(Math.abs(Math.abs(off) - edgeAt(d)) < 1.3, `${x},${z}: ${off.toFixed(2)}, ${edgeAt(d).toFixed(2)}`);
  }
  assert.ok(Math.abs(PLATFORM.to - PLATFORM.from - 169) < 2);
});

test('a place by the line and a place in the street are the same one', () => {
  for (let d = 5; d < LENGTH; d += 37) for (const off of [-9, 0, 4]) {
    const at = spotAt(d, off), back = trackAt(at.x, at.z);
    assert.ok(Math.abs(back.d - d) < 0.25 && Math.abs(back.off - off) < 0.05, `${d}, ${off}`);
    assert.ok(Math.abs(Math.atan2(Math.sin(back.angle - at.angle), Math.cos(back.angle - at.angle))) < 0.02);
  }
});

test('no bend is too tight for a train, no slope too steep, and the tracks never meet', () => {
  for (let d = 2; d < LENGTH - 2; d++) {
    const turn = spotAt(d + 1, 0).angle - spotAt(d - 1, 0).angle;
    assert.ok(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 2 / 380, `bend at ${d}`);
    assert.ok(Math.abs(railAt(d + 1) - railAt(d - 1)) / 2 < 0.03, `slope at ${d}`);
    assert.ok(halfAt(d) * 2 > 3.52 + 0.5, `tracks at ${d}`);
  }
});

test('station house and road have room for a train under them, and the ground lies over the tunnel', () => {
  assert.ok(TUNNEL.high > 4.8 && GATE.high > 4.8);
  for (let d = TUNNEL.from + 8; d < TUNNEL.to - 1; d += 2) for (const off of [-halfAt(d) - BED, 0, halfAt(d) + BED]) {
    const { x, y, z } = spotAt(d, off);
    assert.ok(land(x, z) - y > TUNNEL.high, `${d}, ${off}: ${(land(x, z) - y).toFixed(2)}`);
  }
  // The feet of those who come under the line at Ellegårdsvej are well below the rails.
  assert.ok(underpass);
});

test('from the platform the stairs and the lift go up to a floor at the height of the street', () => {
  assert.ok(Math.abs(deckAt(980, 0) - railAt(980) - DECK) < 0.02);
  let before = deckAt(STAIRS.from - 1, STAIRS.off);
  for (let d = STAIRS.from - 1; d < STAIRS.to + 1; d += 0.05) {
    const y = deckAt(d, STAIRS.off);
    assert.ok(y >= before - 0.001 && y - before < 0.2, `${d.toFixed(2)}: ${(y - before).toFixed(2)}`);
    before = y;
  }
  assert.ok(Math.abs(before - FLOOR) < 0.03);
  assert.equal(typeof stairAt(1010), 'number');
  const door = spotAt(HALL.in, HALL.up);
  assert.ok(Math.hypot(door.x - house.x, door.z - house.z) < 30);
  assert.ok(LIFT.off + LIFT.half < edgeAt(LIFT.d) && LIFT.off - LIFT.half > STAIRS.off + STAIRS.half);
});

test('the door of the station is on the street, with room before and behind it', () => {
  assert.ok(Math.abs(land(stationDoor.x, stationDoor.z) - FLOOR) < 0.25);
  for (const at of [stationDoor.in, stationDoor.out]) assert.ok(Math.hypot(at.x - stationDoor.x, at.z - stationDoor.z) > 1);
});

test('what may not be built on the railway is told so', () => {
  const at = spotAt(600, 3), far = spotAt(600, 40);
  assert.ok(byRailway(at.x, at.z) && !byRailway(far.x, far.z));
});
