import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, createLevel, CYCLE_SECONDS, FEATURES, HUD_HEIGHT, stepLevel, surfaceAt, WISHES, levelWish, doorProgress, lookOf, REMEMBER } from '../lib/level/world.ts';
import { NO_FACTS } from '../lib/level/facts.ts';
import { HERO_HEIGHT } from '../lib/level/art.ts';
import { demo, body, hazards, overlap, play, playHours } from './helpers/level-world.mjs';

test('every obstacle in the bag clears itself and takes no longer than it says, whatever it rolls', () => {
  for (const [name, feature] of Object.entries(FEATURES)) {
    for (let seed = 1; seed <= 60; seed++) {
      const level = createLevel(seed);
      const [length, seconds] = feature.build(level, 0, demo());
      assert.ok(length > 0 && seconds > 0, name);
      assert.ok(seconds <= feature.seconds + 0.01, name + ' takes ' + seconds.toFixed(2) + ' s, not the ' + feature.seconds + ' it says');
      // What it lays down is in the order she meets it: the runner takes the first of each.
      for (const list of [level.jumps.map(move => move.x0), level.holds.map(hold => hold.x)]) {
        for (let i = 1; i < list.length; i++) assert.ok(list[i] >= list[i - 1], name + ', seed ' + seed + ': laid down out of order');
      }
    }
  }
  assert.ok(Object.keys(FEATURES).length >= 21);
});

// The obstacles of the bag that came with the shaft and the swings, each laid
// down on its own between two stretches of flat ground, as the strip does.
const NEWER = ['wardrobe', 'shaft', 'swings', 'minecart', 'pipe', 'swim', 'boulder', 'wrecking', 'seesaw', 'barrels', 'grind', 'vents', 'drawbridge', 'loop', 'shrink', 'huge', 'portals',
  'crab', 'pogo', 'chimneys', 'toadstools', 'timber', 'girder', 'neon', 'swans', 'hook', 'avalanche', 'skijump', 'chairlift'];

function alone(name, seed) {
  const level = createLevel(seed);
  level.theme = FEATURES[name].theme ?? 0;
  const flat = (x, w) => level.grounds.push({ x, w, top: BASE, skin: 'grass', night: false, hidden: false, thin: false, crumble: false, fall: 0 });
  const [length, seconds] = FEATURES[name].build(level, 30, NO_FACTS);
  flat(0, 30);
  flat(30 + length, 4000);
  level.genX = 4030 + length;
  return { level, length, seconds };
}

test('the fox jumps into every station, changes only while hidden, and jumps back out', () => {
  for (const kind of ['phone-booth', 'oak-wardrobe', 'laundromat', 'ufo-closet', 'mimic-chest']) {
    const level = createLevel(7);
    level.wish = levelWish('?wish=' + kind);
    const [length] = FEATURES.wardrobe.build(level, 30, NO_FACTS);
    const station = level.props.find(prop => prop.kind === 'wardrobe');
    assert.equal(station.station, kind);
    const flat = (x, w) => level.grounds.push({ x, w, top: BASE, skin: 'grass', night: false, hidden: false, thin: false, crumble: false, fall: 0 });
    flat(0, 30);
    flat(30 + length, 2500);
    level.genX = 2530 + length;
    let entered = false, exited = false, hid = false;
    for (let frame = 0; frame < 110; frame++) {
      const was = level.wardrobeChanges;
      stepLevel(level, 1 / 30, { ...NO_FACTS, outfit: frame < 18 ? 'rain' : 'snow' });
      if (level.wardrobeChanges !== was) {
        assert.ok(level.hidden, kind + ': changed out of sight');
        assert.equal(doorProgress(level.holdLeft), 1, 'fully shut');
      }
      if (level.pose === 'change') assert.equal(level.hidden, doorProgress(level.holdLeft) === 1);
      if (!level.hidden && level.airborne && level.x < station.x) entered = true;
      if (level.hidden) hid = true;
      if (!level.hidden && level.airborne && level.x > station.x) exited = true;
      assert.equal(level.dressed.outfit, level.wardrobeChanges === 0 ? 'rain' : 'snow');
    }
    assert.ok(entered && hid && exited, kind + ': completed all three phases');
    assert.equal(level.wardrobeChanges, 1);
    assert.equal(level.faults, 0);
  }
});

test('every newer obstacle is cleared on its own, whatever it rolls, in the time it says it takes', () => {
  for (const name of NEWER) {
    assert.ok(FEATURES[name], name);
    for (let seed = 1; seed <= 30; seed++) {
      const { level, length, seconds } = alone(name, seed);
      let t = 0, sunk = '', hit = '';
      for (; level.x < 30 + length && t < 20; t += 1 / 30) {
        stepLevel(level, 1 / 30, NO_FACTS);
        if (!sunk && level.y > surfaceAt(level, level.x) + 2) sunk = (level.y - surfaceAt(level, level.x)).toFixed(1) + ' px in, ' + level.pose;
        if (!hit && !level.hidden && level.pose !== 'pipe' && level.pose !== 'warp') {
          const box = hazards(level).find(candidate => overlap(body(level), candidate));
          if (box) hit = 'a ' + box.what + ', she ' + level.pose + ' at ' + (level.x - 30).toFixed(0);
        }
        assert.ok(level.y - HERO_HEIGHT >= HUD_HEIGHT - 2, name + ': under the header');
      }
      assert.equal(level.faults, 0, name + ', seed ' + seed);
      assert.equal(sunk, '', name + ', seed ' + seed);
      assert.equal(hit, '', name + ', seed ' + seed);
      // From her first step onto it to her last, as long as it said, to a couple of frames.
      assert.ok(Math.abs(t - 0.5 - seconds) < 0.07, name + ': ' + (t - 0.5).toFixed(2) + ' s, not ' + seconds.toFixed(2));
    }
  }
});

test('an obstacle that belongs to a backdrop only comes up under it, and every newer one comes up in a few hours', () => {
  const home = { chimney: 0, toadstool: 1, timber: 1, girder: 2, neon: 2, swan: 3, hook: 3, avalanche: 4, skijump: 4, chairlift: 4 };
  const seen = new Set(), checked = new Set();
  for (const seed of [5, 6, 7]) {
    const level = createLevel(seed);
    for (let t = 0; t < 3600; t += 1 / 30) {
      stepLevel(level, 1 / 30, demo());
      for (const prop of level.props) {
        seen.add('prop ' + prop.kind);
        if (!(prop.kind in home) || checked.has(prop)) continue;
        checked.add(prop);
        const under = level.props.find(other => other.kind === 'scenery' && prop.x >= other.x && prop.x < other.x + other.w);
        assert.ok(under, prop.kind + ' under a backdrop');
        assert.equal(under.theme, home[prop.kind], prop.kind + ' under backdrop ' + under.theme);
      }
      seen.add('pose ' + level.pose);
    }
  }
  for (const kind of ['shaft', 'swing', 'minecart', 'pipe', 'pool', 'boulder', 'wrecking', 'seesaw', 'blaster', 'rail', 'vent', 'drawbridge', 'loop', 'mushroom', 'mousehole', 'portal', 'crab', 'pogo', ...Object.keys(home)]) {
    assert.ok(seen.has('prop ' + kind), kind);
  }
  for (const pose of ['kick', 'rope', 'pipe', 'swim', 'grind', 'loop', 'tiny', 'giant', 'pogo', 'soar', 'ride', 'warp', 'brace']) assert.ok(seen.has('pose ' + pose), pose);
});

test('an obstacle wished for comes up wherever it fits, and stays clean', () => {
  for (const name of ['loop', 'wrecking', 'chimneys']) {
    const { level } = play(demo(), 4, 2 * CYCLE_SECONDS, 1 / 30, { obstacle: name });
    assert.equal(level.faults, 0, name);
  }
  const level = createLevel(4);
  level.wish = levelWish('?wish=loop');
  let loops = 0;
  const met = new Set();
  for (let t = 0; t < CYCLE_SECONDS; t += 1 / 30) {
    stepLevel(level, 1 / 30, demo());
    for (const prop of level.props) if (prop.kind === 'loop' && !met.has(prop)) { met.add(prop); loops++; }
  }
  assert.ok(loops >= 4, loops + ' loops in a loop of the level');
  assert.ok(WISHES.obstacle.includes('chairlift') && !WISHES.obstacle.includes('hop'), 'a name already wished for elsewhere is not an obstacle wish');
});

test('no obstacle is laid looking like one laid in the last ten minutes, and each rolls many looks', () => {
  for (const seed of [1, 5, 9]) {
    const level = createLevel(seed), seen = new Set(), laid = [];
    for (let t = 0; t < 2 * REMEMBER; t += 0.25) {
      stepLevel(level, 0.25, NO_FACTS);
      for (const entry of level.recent) if (!seen.has(entry)) { seen.add(entry); if (!entry.key.startsWith('gear:')) laid.push(entry); }
    }
    assert.ok(laid.length > 200, seed + ': ' + laid.length + ' laid');
    laid.forEach((entry, i) => {
      const again = laid.slice(0, i).find(before => before.key === entry.key && entry.at - before.at < REMEMBER);
      assert.ok(!again, seed + ': ' + entry.key.split(':')[0] + ' at ' + Math.round(entry.at) + ' s looks as it did at ' + Math.round(again?.at) + ' s');
    });
  }
  // Alone, from forty seeds: a different layout, colour or skin most times.
  for (const [name, feature] of Object.entries(FEATURES)) {
    const looks = new Set();
    for (let seed = 1; seed <= 40; seed++) {
      const level = createLevel(seed);
      level.theme = feature.theme ?? 0;
      feature.build(level, 30, NO_FACTS);
      looks.add(lookOf(level, 30, [0, 0, 0, 0, 0, 0]));
    }
    assert.ok(looks.size >= 12, name + ': ' + looks.size + ' looks in forty');
  }
});

test('every kind of forecast hour is clean with each of the obstacles wished for', () => {
  playHours(['obstacle']);
});
