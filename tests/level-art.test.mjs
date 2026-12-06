import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COIN, HERO, HERO_HEIGHT, HERO_PAWS, HERO_SLIDE, HERO_WIDTH, RAMPS, SKINS, SLIDE_HEIGHT, THING_LIMITS, thingSize, thingSprite, UMBRELLA, UMBRELLA_GRIP,
} from '../lib/level-art.ts';
import { PALETTE } from '../lib/tv-art.ts';

const palette = new Set(Object.values(PALETTE).map(colour => colour.join(',')));
const colours = art => new Set(art.pixels.filter(Boolean).map(colour => colour.join(',')));
const everySkin = () => Object.entries(SKINS).flatMap(([cls, drawings]) => drawings.map((drawing, skin) => ({ cls, skin, drawing })));

test('every skin draws in every ramp, from the palette, and no bigger than its jump allows', () => {
  for (const { cls, skin, drawing } of everySkin()) {
    for (let ramp = 0; ramp < RAMPS.length; ramp++) {
      for (const frame of [0, 1, 'flat']) {
        const art = thingSprite(cls, skin, ramp, frame);
        const name = cls + ' ' + drawing.name + ' ramp ' + ramp + ' frame ' + frame;
        assert.ok(art.width <= THING_LIMITS[cls].width, name + ' is ' + art.width + ' wide');
        assert.ok(art.height <= THING_LIMITS[cls].height, name + ' is ' + art.height + ' tall');
        for (const colour of colours(art)) assert.ok(palette.has(colour), name + ' uses ' + colour);
      }
    }
  }
});

test('there is variety: many creatures, many obstacles, and a ramp changes what is drawn', () => {
  assert.ok(SKINS.critter.length >= 6);
  assert.ok(SKINS.low.length >= 6);
  assert.ok(SKINS.tall.length >= 4);
  assert.ok(RAMPS.length >= 8);
  const names = everySkin().map(({ drawing }) => drawing.name);
  assert.equal(new Set(names).size, names.length, 'no skin is listed twice');
  // The snowman has no ramp letters in it; everything else does.
  for (const { cls, skin, drawing } of everySkin()) {
    const looks = new Set(RAMPS.map((_, ramp) => [...colours(thingSprite(cls, skin, ramp))].sort().join(' ')));
    if (cls === 'snowman') assert.equal(looks.size, 1);
    else assert.ok(looks.size >= 8, drawing.name + ' has ' + looks.size + ' colourways');
  }
});

test('a creature shuffles, flattens when landed on, and any number picks a skin', () => {
  for (const [skin, drawing] of SKINS.critter.entries()) {
    assert.equal(drawing.frames.length, 2, drawing.name);
    assert.notDeepEqual(thingSprite('critter', skin, 0, 0).pixels, thingSprite('critter', skin, 0, 1).pixels, drawing.name + ' moves');
    assert.equal(thingSize('critter', skin, 0).height, thingSize('critter', skin, 1).height, drawing.name + ' keeps its feet on the ground');
    assert.ok(thingSize('critter', skin, 'flat').height < thingSize('critter', skin, 0).height);
  }
  assert.equal(thingSprite('low', SKINS.low.length + 2, RAMPS.length + 3), thingSprite('low', 2, 3), 'wrapped, and from the cache');
  assert.equal(thingSize('tall', 1).height, 24, 'two crates');
});

test('the fox is seen from the side, facing the way she runs, in every pose', () => {
  const at = (art, x, y) => art.pixels[(y + art.originY) * art.width + x + art.originX];
  for (const [name, art] of Object.entries(HERO)) {
    for (const colour of colours(art)) assert.ok(palette.has(colour), name);
    // A profile: one eye, right of the middle, and a nose at the very front.
    const eyes = [];
    for (let x = 0; x < HERO_WIDTH; x++) if (at(art, x, 5) === PALETTE.ink && at(art, x - 1, 5) === PALETTE.orange && at(art, x + 1, 5) === PALETTE.orange) eyes.push(x);
    assert.deepEqual(eyes, [10], name + ' has one eye, toward the front');
    assert.equal(at(art, HERO_WIDTH - 1, 6), PALETTE.ink, name + ': the nose is the rightmost thing on her face');
    assert.ok(art.height <= HERO_HEIGHT + 2 + (name === 'up' ? 4 : 0), name + ' is ' + art.height + ' tall');
  }
  assert.notDeepEqual(HERO.runA.pixels, HERO.runB.pixels, 'a stride');
  assert.equal(at(HERO.up, HERO_PAWS[0], HERO_PAWS[1]), PALETTE.cream, 'the paws are where the wire is');
});

test('her slide is low enough for the sign, and the small things are whole', () => {
  assert.ok(SLIDE_HEIGHT + 2 <= 18, 'under a sign hung twenty pixels up');
  assert.ok(SLIDE_HEIGHT < HERO_HEIGHT);
  assert.ok(HERO_SLIDE.height <= SLIDE_HEIGHT + 2);
  assert.ok(HERO_SLIDE.width > 20, 'her legs are out in front');
  for (const art of [HERO_SLIDE, UMBRELLA, ...COIN]) for (const colour of colours(art)) assert.ok(palette.has(colour));
  assert.ok(COIN[0].width > COIN[1].width && COIN[1].width > COIN[2].width, 'a coin turns edge on');
  assert.ok(UMBRELLA_GRIP[1] <= UMBRELLA.height);
});
