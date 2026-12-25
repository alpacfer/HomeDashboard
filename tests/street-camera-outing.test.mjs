import test from 'node:test';
import assert from 'node:assert/strict';
import { outingOffers } from '../lib/street/camera/outing.ts';
import { along, lidl, roads } from '../lib/street/town.ts';

const bus = { kind: 'bus', key: 'bus:164', y: 0, length: 12, width: 2.55, ...along(roads.avenue, 300, 1.75) };
const person = { kind: 'walker', key: 'walker:7', y: 0, x: lidl.door.x + 9, z: lidl.door.z - 6, angle: 2.5 };
const offers = (leg, pace = 10, actors = [bus, person]) => outingOffers({ actors, t: 0, ahead: 0 }, { leg, person: 'walker:7', bus: 'bus:164' }, () => ({ vx: -pace, vz: 0 }));
const names = (list) => list.map(({ rig }) => rig);

test('the ride has shots of every kind, so that no two in a row are alike', () => {
  const ride = offers('riding');
  assert.ok(new Set(ride.map(({ family }) => family)).size >= 5);
  for (const rig of ['drone', 'escort', 'mast', 'seat', 'roof']) assert.ok(names(ride).includes(rig), rig);
  assert.ok(ride.every(({ story, about }) => story && about === 'bus:164'));
  // It is less of a story on the way home.
  assert.ok(Math.max(...offers('returning').map(({ heat }) => heat)) < Math.min(...ride.map(({ heat }) => heat)));
});

test('a bus at a stop is seen from above, and one in the square as any other', () => {
  assert.deepEqual(names(offers('riding', 0)), ['drone']);
  const home = { ...bus, x: 0, z: 0 };
  assert.ok(!names(offers('riding', 10, [home, person])).some((rig) => ['drone', 'escort', 'mast'].includes(rig)));
});

test('whoever gets off is followed to the door, and nobody is followed inside', () => {
  assert.deepEqual(names(offers('arriving')), ['stroll', 'portrait', 'eyes', 'tower']);
  assert.ok(!names(offers('leaving')).includes('tower'));
  assert.ok(offers('shopping').every(({ about }) => about !== 'walker:7'));
  assert.equal(offers('home').length, 0);
  // Gone from the list of actors: nothing to follow.
  assert.equal(offers('riding', 10, []).length, 0);
});

test('every shot on offer can be set up', () => {
  const space = { ready: () => true, reach: () => 1, stands: () => false, roof: () => -Infinity };
  for (const leg of ['waiting', 'riding', 'arriving', 'shopping', 'leaving', 'returning']) for (const { make, rig, family } of offers(leg)) {
    const one = make(12), { camera } = one.at({ actors: [bus, person], t: 0, ahead: 0.1, space, trips: [], now: 0, light: 'day' }, 0, 0);
    assert.equal(one.family, family, rig);
    assert.equal(one.name, rig);
    assert.ok(Number.isFinite(camera.x + camera.z + camera.height + camera.angle + camera.pitch), rig);
  }
});
