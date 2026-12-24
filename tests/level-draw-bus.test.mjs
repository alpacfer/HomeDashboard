import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawLevel, LIVERY } from '../lib/level/draw.ts';
import {
  BASE, BUS_WIDTH, busHeight, busRows, CAMERA_X, createLevel, FOOTER_TOP, GHOST_BUS, GHOST_LOOKS, WISHES, LEVEL_HEIGHT, LEVEL_WIDTH, STEP_SECONDS,
  stepLevel, WATER_TOP,
} from '../lib/level/world.ts';
import { NO_FACTS } from '../lib/level/facts.ts';
import { createFrame, getPixel } from '../lib/shared/pixel.ts';
import { PALETTE } from '../lib/shared/tv-art.ts';
import { DRIVERS } from '../lib/level/art.ts';
import { demo, hud, key, watch, paletteOnly, plate, changed, passing } from './helpers/level-draw.mjs';

test('late arrivals pass behind the entire boarding staircase', () => {
  const l = createLevel(3), frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  const facts = { ...demo, boards: demo.boards.map(b => ({ ...b, times: [{ clock: '18:46', minutes: 4, late: true, delay: 5 }] })) };
  l.wish = { entry: 'stairs' };
  let baseline;
  for (let tick = 0; tick < 60; tick++) {
    stepLevel(l, STEP_SECONDS, facts);
    drawLevel(frame, l, facts, hud('day'));
    const crates = l.grounds.filter(p => p.skin === 'crate' && p.x < 130);
    assert.ok(crates.length >= 3);
    const pixels = crates.flatMap(p => Array.from({ length: 10 }, (_, i) =>
      key(getPixel(frame, CAMERA_X + p.x - l.x + i + 2, BASE - 6))));
    baseline ??= pixels;
    assert.deepEqual(pixels, baseline, 'crate fronts stay visible on frame ' + tick);
  }
});

test('a bus carries its times: the deck of windows is on screen while she rides it', () => {
  // Three seconds in she is on the first bus; its windows are navy and its body yellow.
  const count = (frame, colour) => { let n = 0; for (let i = 0; i < frame.data.length; i += 4) if (frame.data[i] === colour[0] && frame.data[i + 1] === colour[1] && frame.data[i + 2] === colour[2]) n++; return n; };
  let navy = 0, yellow = 0, bare = 0;
  // An ordinary bus, not one in a tunnel.
  const plain = { entry: 'spring', moment: 'land' };
  watch(demo, 'dusk', 4, 3, (frame, level, t) => { if (t >= 3) { navy = count(frame, PALETTE.navy); yellow = count(frame, PALETTE.yellow); } }, plain);
  watch(NO_FACTS, 'dusk', 4, 3, (frame, level, t) => { if (t >= 3) bare = count(frame, PALETTE.white); }, plain);
  assert.ok(navy > 2000, 'a deck of windows: ' + navy);
  assert.ok(yellow > 1500, 'a yellow bus: ' + yellow);
  let written = 0;
  watch(demo, 'dusk', 4, 3, (frame, level, t) => { if (t >= 3) written = count(frame, PALETTE.white); }, plain);
  assert.ok(written > bare + 150, 'times in the windows: ' + written + ' white pixels against ' + bare + ' with no data');
});

test('every way on and off a bus and everything on its roof is drawn from the palette', () => {
  for (const [key, names] of Object.entries(WISHES).filter(([key]) => ['entry', 'exit', 'moment', 'rider'].includes(key))) {
    for (const name of names) {
      watch(demo, name === 'tunnel' ? 'night' : 'day', 12, 0.2, (frame, level, t) => paletteOnly(frame, name + ' at ' + t.toFixed(1) + ' s'), { [key]: name });
    }
  }
});

test('every sign names a bus the same way: its number in its line\'s colour, and never a colour a time is written in', () => {
  const tones = [PALETTE.amber, PALETTE.lilac, PALETTE.lime, PALETTE.orange, PALETTE.red, PALETTE.grey, PALETTE.white].map(key);
  for (const colour of LIVERY) assert.ok(!tones.includes(key(colour)), key(colour) + ' is a departure\'s colour');
  assert.equal(new Set(LIVERY.slice(0, demo.boards.length).map(key)).size, demo.boards.length, 'one colour a board');
  const count = (frame, colour, x0, y0, x1, y1) => { let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (key(getPixel(frame, x, y)) === key(colour)) n++; return n; };
  demo.boards.forEach((board, livery) => {
    const others = LIVERY.filter((_, index) => index !== livery && index < demo.boards.length);
    // The shelter's board, the sign over the coins, and the bus's own blind.
    const shelter = plate([{ kind: 'gantry', x: 70, w: 182, line: board.line, destination: board.destination, clock: '18:46', livery, paint: 0 }]);
    const sign = plate([{ kind: 'tag', x: 160, y: 40, text: board.destination, line: board.line, livery }]);
    const bus = plate([{ kind: 'bus', x: 24, x0: 24, x1: 24, board, rows: 1, height: 47, livery, driver: 0, seed: 1, waitX: null, late: 0 }]);
    // Read inside each sign only: the sky round it is blue too.
    for (const [name, frame, x0, x1, y0, y1] of [['shelter', shelter, 106, 216, BASE - 60, BASE - 44], ['sign', sign, 105, 215, 40, 56], ['bus', bus, 30, 258, BASE - 44, BASE - 28]]) {
      assert.ok(count(frame, LIVERY[livery], x0, y0, x1, y1) > 100, name + ' of ' + board.line + ': a box of its colour');
      for (const other of others) assert.equal(count(frame, other, x0, y0, x1, y1), 0, name + ' of ' + board.line + ': nobody else\'s colour');
      assert.ok(count(frame, PALETTE.amber, x0, y0, x1, y1) > 100, name + ' of ' + board.line + ': where it is going, in amber');
    }
    // The shelter's roof leaves her the room to slide: nothing of it below its eaves but its posts and glass.
    assert.equal(count(shelter, PALETTE.amber, 0, BASE - 20, LEVEL_WIDTH, BASE), 0);
  });
  // The footer marks each bus with the same colour.
  const footer = plate([]);
  demo.boards.forEach((_, index) => {
    const x = 1 + (index % 2) * (LEVEL_WIDTH / 2), y = FOOTER_TOP + 2 + Math.floor(index / 2) * 9;
    assert.deepEqual(getPixel(footer, x, y + 3), LIVERY[index]);
  });
});

test('whoever is on a moving bus stays behind its glass, whatever the road does', () => {
  const board = { ...demo.boards[0], times: [] }, rows = busRows(board), height = busHeight(rows);
  const top = BASE - height, screen = Math.min(top + 29, BASE - 16), left = 36, cab = left + 254, right = left + BUS_WIDTH;
  for (let driver = 0; driver < DRIVERS.length; driver++) {
    for (let tick = 0; tick < 24; tick++) {
      const frame = passing(0, level => {
        level.time = 1 + tick / 12;
        level.props.push({ kind: 'bus', x: left, x0: -100, x1: 300, board, rows, height, livery: 0, driver, seed: driver * 7 + 3, waitX: null, late: 0 });
      });
      for (let x = cab; x < right - 4; x++) {
        assert.equal(key(getPixel(frame, x, screen)), key(PALETTE.ink), 'the sill under driver ' + driver + ' at ' + x);
        assert.equal(key(getPixel(frame, x, screen + 1)), key(PALETTE.yellow), 'the body under driver ' + driver + ' at ' + x);
      }
      // And the passengers: the body under their windows is the body.
      const sill = top + 20 + 16;
      for (let x = left + 4; x < left + 234; x++) {
        if (Math.abs(x - (left + 42)) < 10 || Math.abs(x - (right - 40)) < 10) continue;
        assert.equal(key(getPixel(frame, x, sill)), key(PALETTE.yellow), 'under the windows at ' + x);
      }
    }
  }
});

test('a ghost bus says which bus it was, where it was going and when, however it leaves', () => {
  const empty = passing(0, () => {});
  const sizes = new Set();
  for (let look = 0; look < GHOST_LOOKS; look++) {
    const ghost = passing(0, level => { level.visitor = { kind: GHOST_BUS, at: level.time - 10, y: 44, text: '184 19:09', line: '184', destination: 'LYNGBY', clock: '19:09', livery: 1, look }; });
    const drawn = changed(ghost, empty);
    sizes.add(drawn.length);
    const count = colour => drawn.filter(([x, y]) => key(getPixel(ghost, x, y)) === key(colour)).length;
    assert.ok(count(LIVERY[1]) > 40, 'look ' + look + ': its number is in its line\'s colour');
    assert.ok(count(PALETTE.amber) > 40, 'look ' + look + ': its destination is written');
    assert.ok(count(PALETTE.red) >= 20, 'look ' + look + ': its time is struck out');
    assert.ok(drawn.every(([, y]) => y < WATER_TOP - 40), 'look ' + look + ' is in the sky');
  }
  assert.equal(sizes.size, GHOST_LOOKS, 'every look is a different drawing');
});

test('in a tunnel it is dark but for the lit windows with the times, the lamps and her eye', () => {
  let looked = 0;
  watch(demo, 'day', 10, 1 / 30, (frame, level) => {
    const dark = level.props.find(prop => prop.kind === 'dark');
    const bus = level.props.find(prop => prop.kind === 'bus');
    if (!dark || level.pose !== 'surf' || level.x < dark.x + 40 || level.x > dark.x + dark.w - 40) return;
    looked++;
    // Round her: no bus body, no fox, only black and the white of her eye.
    let yellow = 0, orange = 0, white = 0, navy = 0;
    for (let y = dark.y + 1; y < BASE; y++) for (let x = 60; x < 130; x++) {
      const colour = key(getPixel(frame, x, y));
      if (colour === key(PALETTE.yellow)) yellow++;
      if (colour === key(PALETTE.white)) white++;
      // Her fur, round where she is.
      if (colour === key(PALETTE.orange) && x >= 84 && x < 110 && y > level.y - 26 && y <= level.y) orange++;
    }
    for (let y = BASE - bus.height; y < BASE; y++) for (let x = 0; x < LEVEL_WIDTH; x++) if (key(getPixel(frame, x, y)) === key(PALETTE.navy)) navy++;
    assert.equal(yellow, 0, 'no bus but its windows');
    assert.ok(orange <= 2, 'no fox but her eye: ' + orange);
    assert.ok(white > 3, 'the times and her eye are white: ' + white);
    assert.ok(navy > 1000, 'the windows are lit: ' + navy);
  }, { moment: 'tunnel' });
  assert.ok(looked > 20, looked + ' frames in the tunnel');
});
