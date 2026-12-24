import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BALL_SIZE, COIN, DASH_GHOST, DASH_HEIGHT, DRIVER_HEIGHT, DRIVERS, PASSENGER_HEIGHT, PASSENGERS, DUCK_HEIGHT, HERO, HERO_DUCK, HERO_SURF, HERO_BALL, HERO_CLIMB, HERO_CROUCH, HERO_DASH, HERO_DIVE, HERO_HEIGHT, HERO_KONG, HERO_LAUNCH,
  HERO_PAWS, HERO_RUN, HERO_SLIDE, HERO_THROUGH, HERO_WIDTH, RAMPS, RUN_STEP, SKINS, SLIDE_HEIGHT, THING_LIMITS, thingGrip, thingSize, thingSprite, UMBRELLA, UMBRELLA_GRIP, VAULT_HEIGHT,
} from '../lib/level/art.ts';
import { DUCK_CLEAR, HANG } from '../lib/level/world.ts';
import { PALETTE } from '../lib/shared/tv-art.ts';

const palette = new Set(Object.values(PALETTE).map(colour => colour.join(',')));
const colours = art => new Set(art.pixels.filter(Boolean).map(colour => colour.join(',')));
const everySkin = () => Object.entries(SKINS).flatMap(([cls, drawings]) => drawings.map((drawing, skin) => ({ cls, skin, drawing })));

test('every skin draws in every ramp, from the palette, and no bigger than its jump allows', () => {
  for (const { cls, skin, drawing } of everySkin()) {
    for (let ramp = 0; ramp < RAMPS.length; ramp++) {
      for (const frame of [0, 1, 'flat', 'blink']) {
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
  assert.equal(at(HERO.up, HERO_PAWS[0], HERO_PAWS[1]), PALETTE.cream, 'the paws are where the wire is');
});

// A pixel of a drawing by the standing fox's grid, which every pose is placed on.
const cell = (art, x, y) => x + art.originX < 0 || x + art.originX >= art.width || y + art.originY < 0 || y + art.originY >= art.height ? null : art.pixels[(y + art.originY) * art.width + x + art.originX];
// The grid row under the lowest thing in a drawing: 22 is the ground she stands on.
const floor = art => art.height - art.originY - 1;

test('her run is eight drawings, two steps of four, and she bobs and blinks in it', () => {
  assert.equal(HERO_RUN.length, 8);
  assert.equal(RUN_STEP * 2, 8, 'a drawing every two frames at her pace: fifteen a second');
  const look = art => art.pixels.map(colour => colour ? colour.join() : '').join('|');
  for (const [index, stride] of HERO_RUN.entries()) {
    const next = HERO_RUN[(index + 1) % HERO_RUN.length];
    assert.notEqual(look(stride.art), look(next.art), 'drawing ' + index + ' is not the one after it');
    assert.notEqual(look(stride.art), look(stride.blink), 'drawing ' + index + ' blinks');
    assert.equal(floor(stride.art), HERO_HEIGHT, 'drawing ' + index + ' has a foot on the ground it is placed on');
    assert.ok(stride.art.height <= HERO_HEIGHT + 2, 'drawing ' + index + ' is ' + stride.art.height + ' tall');
    for (const colour of [...colours(stride.art), ...colours(stride.blink)]) assert.ok(palette.has(colour));
  }
  // The second step is the first with the other arm leading, not the first again.
  for (let index = 0; index < 4; index++) assert.equal(HERO_RUN[index].lift, HERO_RUN[index + 4].lift);
  assert.notEqual(look(HERO_RUN[0].art), look(HERO_RUN[4].art), 'her arms swap');
  assert.deepEqual([...new Set(HERO_RUN.map(stride => stride.lift))].sort(), [0, 1], 'off the ground for part of each step, by a pixel');
  // Legs under her, her head is a pixel lower: the eye is on the next row down.
  assert.equal(cell(HERO_RUN[3].art, 10, 6), PALETTE.ink);
  assert.equal(cell(HERO_RUN[3].art, 10, 7), PALETTE.ink);
  assert.equal(cell(HERO_RUN[0].art, 10, 5), PALETTE.ink);
});

test('a vault is drawn low and long with the paws lowest, and every parkour drawing stands on the grid', () => {
  for (const [name, art] of Object.entries({ launch: HERO_LAUNCH, dive: HERO_DIVE, plant: HERO_KONG[0], tuck: HERO_KONG[1], through: HERO_THROUGH })) {
    for (const colour of colours(art)) assert.ok(palette.has(colour), name);
    assert.equal(floor(art), HERO_HEIGHT, name + ' is placed by the lowest of it');
  }
  for (const art of HERO_KONG) {
    assert.ok(art.height <= VAULT_HEIGHT + 2, 'flat out: ' + art.height);
    assert.ok(art.width > HERO_WIDTH + 2, 'and long');
  }
  // With her paws on the thing, they are the only thing on the lowest row.
  const lowest = [];
  for (let x = -12; x < 20; x++) if (cell(HERO_KONG[0], x, HERO_HEIGHT - 1) && cell(HERO_KONG[0], x, HERO_HEIGHT - 1) !== PALETTE.ink) lowest.push(cell(HERO_KONG[0], x, HERO_HEIGHT - 1));
  assert.ok(lowest.length >= 1 && lowest.every(colour => colour === PALETTE.cream), 'paws');
  assert.notDeepEqual(HERO_KONG[0].pixels, HERO_KONG[1].pixels);
  assert.ok(HERO_DIVE.height < HERO.stand.height && HERO_DIVE.height > HERO_KONG[0].height, 'the dive is between standing and flat out');
  assert.ok(HERO_THROUGH.height < HERO.stand.height && HERO_THROUGH.height > HERO_KONG[0].height);
});

test('up a ledge she hangs by her paws and each drawing is nearer the top, with a paw on the lip in all of them', () => {
  assert.equal(HERO_CLIMB.length, 4);
  assert.equal(HERO_CLIMB[0].drop, HANG, 'she hangs where the level says she does');
  for (const [index, hold] of HERO_CLIMB.entries()) {
    for (const colour of colours(hold.art)) assert.ok(palette.has(colour));
    if (index) assert.ok(hold.drop <= HERO_CLIMB[index - 1].drop && hold.dx <= HERO_CLIMB[index - 1].dx, 'drawing ' + index + ' is up and over from the one before');
    // The wall's face is `dx` right of her middle and its top `drop` above her
    // feet: the cell just over the lip there is her paw or her knee.
    const on = cell(hold.art, HERO_WIDTH / 2 + hold.dx, HERO_HEIGHT - hold.drop - 1);
    assert.ok(on && on !== PALETTE.ink, 'drawing ' + index + ' has hold of the lip');
    // And nothing of her below the lip is inside the wall: her outline is on
    // its face and on its top, as it is on the ground she stands on.
    for (let y = HERO_HEIGHT - hold.drop + 1; y < HERO_HEIGHT; y++) {
      for (let x = HERO_WIDTH / 2 + hold.dx + 1; x < HERO_WIDTH + 4; x++) assert.equal(cell(hold.art, x, y), null, 'drawing ' + index + ' at ' + x + ',' + y);
    }
  }
  assert.notDeepEqual(HERO_CLIMB[0].art.pixels, HERO_CLIMB[1].art.pixels, 'she swings as she hangs');
  assert.ok(HERO_CLIMB[3].drop > 0 && HERO_CLIMB[3].drop <= 4, 'the last is all but up');
});

test('furniture can be vaulted, and a creature, a snowman or a cactus cannot', () => {
  for (const [skin, drawing] of SKINS.low.entries()) assert.ok(thingGrip('low', skin), drawing.name);
  for (const [skin, drawing] of SKINS.tall.entries()) assert.equal(thingGrip('tall', skin), drawing.name !== 'cactus', drawing.name);
  for (const cls of ['critter', 'flyer', 'snowman']) for (const skin of SKINS[cls].keys()) assert.equal(thingGrip(cls, skin), false);
  assert.equal(thingGrip('tall', SKINS.tall.length + 1), thingGrip('tall', 1), 'any number picks a skin');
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

test('flyers beat their wings without moving their line, and a creature turns round to run at her', () => {
  assert.ok(SKINS.flyer.length >= 5);
  for (const [skin, drawing] of SKINS.flyer.entries()) {
    assert.equal(drawing.frames.length, 2, drawing.name);
    assert.notDeepEqual(thingSprite('flyer', skin, 0, 0).pixels, thingSprite('flyer', skin, 0, 1).pixels, drawing.name + ' flaps');
    assert.equal(thingSize('flyer', skin, 0).height, thingSize('flyer', skin, 1).height, drawing.name + ' keeps its line');
  }
  const hedgehog = SKINS.critter.findIndex(drawing => drawing.name === 'hedgehog');
  const ahead = thingSprite('critter', hedgehog, 0), back = thingSprite('critter', hedgehog, 0, 0, true);
  assert.equal(ahead.width, back.width);
  assert.notDeepEqual(ahead.pixels, back.pixels, 'turned round');
  assert.deepEqual(colours(ahead), colours(back));
});

test('her dash is low enough to pass under a flyer at its line, and leaves a flat ghost behind', () => {
  assert.equal(DASH_HEIGHT, SLIDE_HEIGHT);
  assert.ok(HERO_DASH.height <= DASH_HEIGHT + 2);
  assert.ok(DASH_HEIGHT + 1 < DUCK_CLEAR, 'clear of what she dashes under, outline and all');
  assert.ok(HERO_HEIGHT > DUCK_CLEAR, 'and standing, she would not be');
  assert.ok(HERO_DASH.width > HERO_WIDTH, 'stretched out');
  for (const colour of colours(HERO_DASH)) assert.ok(palette.has(colour));
  assert.deepEqual([...colours(DASH_GHOST)], [PALETTE.lilac.join(',')]);
});

test('creatures with eyes blink and furniture does not, and the blink keeps its size', () => {
  for (const cls of ['critter', 'flyer']) {
    for (const [skin, drawing] of SKINS[cls].entries()) {
      if (!drawing.frames[0].some(line => line.includes('e'))) continue;
      assert.notDeepEqual(thingSprite(cls, skin, 0, 'blink').pixels, thingSprite(cls, skin, 0, 0).pixels, drawing.name + ' shuts its eyes');
      assert.equal(thingSize(cls, skin, 'blink').height, thingSize(cls, skin, 0).height);
    }
  }
  assert.deepEqual(thingSprite('low', 0, 0, 'blink').pixels, thingSprite('low', 0, 0, 0).pixels, 'a crate has no eyes');
});

test('her jump has a take-off, a rise, a fall and a somersault, all from the palette', () => {
  assert.notDeepEqual(HERO.rise.pixels, HERO.fall.pixels);
  assert.notDeepEqual(HERO.rise.pixels, HERO.jump.pixels);
  assert.notDeepEqual(HERO.fall.pixels, HERO.drop.pixels, 'a long fall is not one still drawing');
  assert.notDeepEqual(HERO_LAUNCH.pixels, HERO.rise.pixels, 'leaving the ground is its own drawing');
  assert.ok(HERO_CROUCH.height < HERO.stand.height, 'crouched lower than she stands');
  assert.equal(HERO_BALL.length, 4);
  for (const art of HERO_BALL) {
    assert.ok(art.width <= BALL_SIZE + 2 && art.height <= BALL_SIZE + 2);
    for (const colour of colours(art)) assert.ok(palette.has(colour));
  }
  assert.equal(new Set(HERO_BALL.map(art => art.pixels.map(c => c ? c.join() : '').join('|'))).size, 4, 'four quarter turns');
  for (const colour of colours(HERO_CROUCH)) assert.ok(palette.has(colour));
});

test('she surfs a bus with her scarf flying, ducks under what comes, and every bus has a driver', () => {
  assert.notDeepEqual(HERO_SURF[0].pixels, HERO_SURF[1].pixels, 'the scarf moves');
  assert.equal(HERO_SURF[0].height, HERO.stand.height - 2, 'crouched two rows lower');
  assert.ok(HERO_DUCK.height <= DUCK_HEIGHT + 2 && DUCK_HEIGHT + 1 < DUCK_CLEAR, 'low enough to duck what she would dash');
  for (const colour of colours(HERO_DUCK)) assert.ok(palette.has(colour));
  assert.ok(DRIVERS.length >= 6);
  assert.ok(new Set(DRIVERS.map(driver => driver.kind)).size >= 3, 'not only people');
  for (const driver of DRIVERS) {
    assert.ok(driver.open.height <= DRIVER_HEIGHT + 2 && driver.open.width <= 12, 'fits the windscreen');
    assert.notDeepEqual(driver.open.pixels, driver.shut.pixels, driver.kind + ' blinks');
    for (const colour of [...colours(driver.open), ...colours(driver.shut)]) assert.ok(palette.has(colour));
  }
  // And whoever rides: a crowd, not all of them people, each small enough for a seat.
  assert.ok(PASSENGERS.length >= 12);
  assert.ok(new Set(PASSENGERS.map(rider => rider.kind)).size >= 6, 'not the same passenger over and over');
  for (const rider of PASSENGERS) {
    assert.ok(rider.art.height <= PASSENGER_HEIGHT + 2 && rider.art.width <= 13, rider.kind + ' fits a seat');
    for (const colour of colours(rider.art)) assert.ok(palette.has(colour));
  }
});
