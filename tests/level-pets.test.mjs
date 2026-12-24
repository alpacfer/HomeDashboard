import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawPet, drawPetNest, drawPetShelter, eggFootLift, EGG_HEIGHT, HATCH_REVEAL, SHELL_BREAK, PETS, PET_COLORS, PET_ROUTES } from '../lib/level/pets.ts';
import { NO_FACTS } from '../lib/level/facts.ts';
import { BASE, createLevel, FEATURES, levelWish, NOTHING, PET_FOLLOW_MIN, petPosition, STEP_SECONDS, stepLevel, surfaceAt } from '../lib/level/world.ts';
import { createFrame } from '../lib/shared/pixel.ts';
import { PALETTE } from '../lib/shared/tv-art.ts';

test('five silhouettes, all 15 colorways and all pet poses use the existing palette', () => {
  const palette = new Set(Object.values(PALETTE).map(color => color.join(',')));
  const silhouettes = new Set();
  for (const pet of PETS) {
    const colors = new Set();
    for (let color = 0; color < PET_COLORS; color++) {
      const encounter = { pet, color, hatchedAt: null };
      for (const pose of ['walk', 'air', 'climb', 'low', 'sleep', 'peek']) {
        const f = createFrame(64, 64);
        drawPet(f, 32, 45, encounter, pose, 1.2);
        if (pose === 'walk') {
          if (!color) silhouettes.add(f.data.filter((_, i) => i % 4 === 3).join(','));
          colors.add(f.data.join(','));
        }
        drawPetNest(f, 12, 55, encounter, 1.2);
        drawPetNest(f, 12, 25, { ...encounter, hatchedAt: 1.1 }, 1.2);
        drawPetShelter(f, 45, 50, encounter, 1.2, true);
        for (let i = 0; i < f.data.length; i += 4) {
          if (f.data[i + 3]) assert.ok(palette.has(f.data.slice(i, i + 3).join(',')));
        }
      }
    }
    assert.equal(colors.size, PET_COLORS);
  }
  assert.equal(silhouettes.size, PETS.length);
});

test('each pet cycles through movement, a grounded breath and a blink', () => {
  for (const pet of PETS) {
    const encounter = { pet, color: 0, hatchedAt: 10 };
    const render = (pose, age) => {
      const frame = createFrame(48, 48);
      drawPet(frame, 24, 32, encounter, pose, 10 + age);
      return frame.data;
    };
    const walk = Array.from({ length: 30 }, (_, step) => render('walk', step / 30).join(','));
    assert.ok(new Set(walk).size >= 3, pet + ' has a multi-frame gait');
    const resting = render('sleep', 0.2);
    const exhale = render('sleep', 1.8);
    assert.notDeepEqual(resting, exhale, pet + ' breathes');
    const bottom = pixels => Math.floor(pixels.findLastIndex((alpha, i) => i % 4 === 3 && alpha > 0) / (48 * 4));
    assert.equal(bottom(resting), bottom(exhale), pet + ' stays grounded while breathing');
    assert.notDeepEqual(render('peek', 0.35), render('peek', 0.45), pet + ' blinks');
    assert.deepEqual(render('peek', 0.35), render('peek', 0.7), pet + ' reopens its eyes');
  }
});

for (const route of PET_ROUTES) test('all five pets get a long outing starting with ' + route + ' and stay home', () => {
  for (const [seed, pet] of PETS.entries()) {
    const l = createLevel(seed + 11);
    const facts = { ...NO_FACTS, clock: seed % 2 ? 23 * 60 : 8 * 60 };
    l.wish = levelWish('?wish=' + pet + ',pet-' + route);
    const [length, seconds] = FEATURES['pet-nest'].build(l, 0, facts);
    assert.ok(seconds <= FEATURES['pet-nest'].seconds);
    l.genX = length;
    l.genT = seconds;
    const nest = l.props.find(p => p.kind === 'pet-nest');
    const shelter = l.props.find(p => p.kind === 'pet-shelter');
    assert.equal(nest.encounter.pet, pet);
    assert.equal(nest.encounter, shelter.encounter);
    assert.equal(petPosition(l, nest), null);
    let visited = 0, shelterFrames = 0, special = false, previous = null, firstSeen = null, duration = null;
    const seen = new Set();
    while (l.x < shelter.x + 123) {
      stepLevel(l, STEP_SECONDS, facts);
      const follower = petPosition(l, nest);
      const resident = petPosition(l, shelter);
      assert.ok(!follower || !resident, 'only one instance is drawn');
      if (follower) {
        assert.ok(l.props.includes(nest), 'the running pet is drawable after the old nest scrolls away');
        visited++;
        firstSeen ??= l.time;
        assert.ok(follower.x <= l.x || follower.x <= nest.x + 7);
        if (previous) assert.ok(Math.abs(follower.x - previous.x) <= 8);
        previous = follower;
        const surface = surfaceAt(l, follower.x);
        if (follower.pose === 'climb') seen.add('wall');
        if (follower.pose === 'low') seen.add('tunnel');
        if (follower.pose === 'air' && surface === NOTHING) seen.add('gap');
        const plankUnderfoot = l.grounds.find(p => p.crumble && p.x <= follower.x && p.x + p.w > follower.x);
        if (plankUnderfoot) {
          assert.equal(plankUnderfoot.fall, 0, 'bridge waits for the pet');
          seen.add('bridge');
        }
        if (route === 'gap' && follower.x > nest.x + 52 && surface === NOTHING) {
          assert.equal(follower.pose, 'air');
          special = true;
        }
        if (route === 'wall' && follower.pose === 'climb') special = true;
        if (route === 'tunnel' && follower.pose === 'low') special = true;
        if (route === 'hurdles' && follower.x > nest.x + 52 && follower.pose === 'air') special = true;
        if (route === 'bridge') {
          const plank = l.grounds.find(p => p.crumble && p.x <= follower.x && p.x + p.w > follower.x);
          if (plank) {
            assert.equal(plank.fall, 0, 'bridge waits for the pet');
            special = true;
          }
        }
      }
      if (resident) {
        if (!shelterFrames) {
          assert.equal(resident.pose, 'peek');
          assert.ok(Math.abs(previous.x - resident.x) <= 3);
          assert.ok(Math.abs(previous.y - resident.y) <= 1);
        }
        duration ??= l.time - firstSeen;
        shelterFrames++;
        assert.equal(resident.x, shelter.x);
        assert.equal(resident.y, BASE - 1);
      }
    }
    assert.ok(nest.encounter.hatchedAt > 0);
    assert.ok(duration >= PET_FOLLOW_MIN - STEP_SECONDS && duration < 22, [pet, route, duration].join(' '));
    assert.ok(visited >= Math.floor(duration / STEP_SECONDS) - 1, 'follower was never dropped in the middle');
    assert.ok(shelterFrames > 24 && special, [pet, route, visited, shelterFrames, special].join(' '));
    assert.deepEqual([...seen].sort(), ['bridge', 'gap', 'tunnel', 'wall']);
    assert.ok(!l.props.includes(nest), 'the completed encounter releases its old nest');
    assert.equal(l.faults, 0);
  }
});

test('egg stomp plants the fox on the crown, then settles before she hops out', () => {
  const l = createLevel(2);
  l.wish = levelWish('?wish=lantern-bat,pet-gap');
  const [length, seconds] = FEATURES['pet-nest'].build(l, 0, NO_FACTS);
  l.genX = length;
  l.genT = seconds;
  const nest = l.props.find(p => p.kind === 'pet-nest');
  while (nest.encounter.hatchedAt === null) stepLevel(l, STEP_SECONDS, NO_FACTS);
  assert.equal(l.x, nest.x);
  assert.equal(l.y, BASE - EGG_HEIGHT);
  assert.equal(l.airborne, false);
  assert.equal(l.pose, 'brace');
  assert.equal(petPosition(l, nest), null);
  const pictures = [];
  for (const age of [-0.01, 0.13, SHELL_BREAK + 0.06, 0.8]) {
    const frame = createFrame(64, 64);
    drawPetNest(frame, 32, 54, nest.encounter, nest.encounter.hatchedAt + age);
    pictures.push(frame.data.join(','));
  }
  assert.equal(new Set(pictures).size, 4, 'intact, cracked, bursting and spent shell');
  let previousY = l.y, sawNewborn = false, compressed = false;
  while (l.holdEgg) {
    const age = l.time - nest.encounter.hatchedAt;
    assert.equal(l.x, nest.x, 'fox holds on the crown and does not slide off');
    assert.equal(l.y, BASE - eggFootLift(age));
    assert.ok(l.y >= previousY);
    compressed ||= l.y > BASE - EGG_HEIGHT && age < SHELL_BREAK;
    const newborn = petPosition(l, nest);
    if (age < HATCH_REVEAL) assert.equal(newborn, null);
    else if (!sawNewborn) {
      assert.ok(newborn && Math.abs(newborn.x - nest.x) <= 12, 'first seen at the shell');
      sawNewborn = true;
    }
    previousY = l.y;
    stepLevel(l, STEP_SECONDS, NO_FACTS);
  }
  assert.ok(compressed && sawNewborn);
  assert.equal(previousY, BASE);
  assert.equal(l.faults, 0);
});
