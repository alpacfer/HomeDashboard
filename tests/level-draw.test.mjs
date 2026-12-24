import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawLevel, HUD_TEXT_HEIGHT, TEXT_HEIGHT, TEXT_SCALE } from '../lib/level/draw.ts';
import {
  BASE, CAMERA_X, createLevel, CYCLE_SECONDS, DUCK_CLEAR, FOOTER_TOP, HUD_HEIGHT, LEVEL_HEIGHT, LEVEL_WIDTH, STEP_SECONDS, stepLevel, WATER_TOP,
} from '../lib/level/world.ts';
import { NO_FACTS } from '../lib/level/facts.ts';
import { createFrame, getPixel } from '../lib/shared/pixel.ts';
import { PALETTE } from '../lib/shared/tv-art.ts';
import { LIGHTS } from '../lib/shared/light.ts';
import { demo, wintry, hud, palette, key, watch, plate, changed, passing } from './helpers/level-draw.mjs';

test('every pixel of every frame is painted, and painted from the palette', () => {
  // Every outfit, a real sky with its moon up, a late bus and a rainbow.
  const sky = { sun: -30, moon: 25, lit: 0.4, waxing: false };
  const dressed = {
    ...demo, outfit: 'rain', sky,
    boards: demo.boards.map((board, index) => index ? board : { ...board, times: board.times.map((time, k) => k ? time : { ...time, late: true, cancelled: false, delay: 4 }) }),
    hours: ['rain', 'clear', 'rain', 'partly', 'snow', 'fog'].map((kind, index) => ({ clock: '0' + index + ':00', temperature: 3, kind, night: index > 3, light: ['dawn', 'day', 'day', 'dusk', 'night', 'night'][index], sun: 4 - index * 4, moon: 20 })),
  };
  const cases = [
    [demo, 'day'], [demo, 'night'], [wintry, 'dusk'], [wintry, 'dawn'], [NO_FACTS, 'day'],
    [dressed, 'night'], [{ ...dressed, outfit: 'cold' }, 'day'], [{ ...dressed, outfit: 'sun', sky: { ...sky, sun: 50 } }, 'day'],
  ];
  for (const [facts, light] of cases) {
    watch(facts, light, 63, 1.3, (frame, level, t) => {
      for (let i = 0; i < frame.data.length; i += 4) {
        const colour = frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2];
        if (frame.data[i + 3] !== 255 || !palette.has(colour)) {
          const at = i / 4;
          assert.fail(light + ' at ' + t.toFixed(1) + ' s: pixel ' + (at % LEVEL_WIDTH) + ',' + Math.floor(at / LEVEL_WIDTH) + ' is ' + colour + ' alpha ' + frame.data[i + 3]);
        }
      }
    });
  }
});

test('the level is written the size of Home TV\'s words, the header and footer at half that', () => {
  assert.equal(TEXT_HEIGHT, 14);
  assert.equal(TEXT_HEIGHT * 4, 56, 'fourteen grid pixels at four screen pixels each');
  assert.equal(TEXT_SCALE, 2);
  assert.equal(HUD_TEXT_HEIGHT * 2, TEXT_HEIGHT);
  assert.ok(HUD_HEIGHT >= HUD_TEXT_HEIGHT + 3, 'a row in the header');
  assert.ok(LEVEL_HEIGHT - FOOTER_TOP >= 2 * HUD_TEXT_HEIGHT + 6, 'two rows in the footer');
  watch(demo, 'day', 70, 3, frame => {
    // The bars are ink edge to edge, with white writing in them.
    for (const y of [0, HUD_HEIGHT - 2, FOOTER_TOP + 1]) assert.deepEqual(getPixel(frame, LEVEL_WIDTH / 2 - 1, y), PALETTE.ink);
    const white = (y0, y1) => { let n = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < 80; x++) if (key(getPixel(frame, x, y)) === key(PALETTE.white)) n++; return n; };
    assert.ok(white(0, HUD_HEIGHT) > 40, 'the clock');
    assert.ok(white(FOOTER_TOP, LEVEL_HEIGHT) > 40, 'the footer line');
  });
});

test('the footer line fills as the loop passes and starts again', () => {
  const filled = [];
  const C = CYCLE_SECONDS;
  watch(demo, 'day', 2 * C - 1, 1, (frame, level, t) => {
    let n = 0;
    for (let x = 0; x < LEVEL_WIDTH; x++) if (key(getPixel(frame, x, LEVEL_HEIGHT - 1)) === key(PALETTE.pink)) n++;
    filled[Math.round(t)] = n;
  });
  assert.ok(filled[10] < filled[Math.round(C / 2)] && filled[Math.round(C / 2)] < filled[C - 5]);
  assert.ok(filled[C - 2] > LEVEL_WIDTH * 0.9);
  assert.ok(filled[C + 2] < LEVEL_WIDTH * 0.1, 'a new loop');
});

test('the same level at the same moment is the same picture, under every light', () => {
  for (const light of LIGHTS) {
    const frames = [0, 1].map(() => { let last; watch(wintry, light, 30, 29.9, frame => { last = Uint8ClampedArray.from(frame.data); }); return last; });
    assert.deepEqual(frames[0], frames[1], light);
  }
  const lit = LIGHTS.map(light => { let last; watch(demo, light, 1, 0.5, frame => { last = key(getPixel(frame, 8, HUD_HEIGHT + 2)); }, { departure: 'harbour-lock' }); return last; });
  assert.equal(new Set(lit).size, LIGHTS.length, 'four skies');
});

test('on a named day the header takes turns with its name; a season keeps the date', () => {
  const header = (special, t) => {
    let yellow = 0;
    const level = createLevel(11), frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT), facts = { ...demo, special };
    for (let s = 0; s < t; s += STEP_SECONDS) stepLevel(level, STEP_SECONDS, facts);
    drawLevel(frame, level, facts, hud('day'));
    // The middle of the header, between the clock and the temperature.
    for (let y = 0; y < HUD_HEIGHT; y++) for (let x = 80; x < LEVEL_WIDTH - 80; x++) if (key(getPixel(frame, x, y)) === key(PALETTE.yellow)) yellow++;
    return yellow;
  };
  const eve = { kind: 'christmas-eve', label: 'JULEAFTEN', season: false };
  assert.equal(header(eve, 1), 0, 'the date first');
  assert.ok(header(eve, 5) > 30, 'then the name of the day, in yellow');
  assert.equal(header({ kind: 'december', label: 'DECEMBER', season: true }, 5), 0, 'a season is not named');
});

test('fireworks on New Year\'s Eve, in the night sky only, from the palette', () => {
  const nye = { ...wintry, special: { kind: 'new-years-eve', label: 'NYTÅRSAFTEN', season: false } };
  const plain = [], lit = [];
  watch(wintry, 'night', 6, 0.5, frame => plain.push(Uint8ClampedArray.from(frame.data)));
  watch(nye, 'night', 6, 0.5, frame => {
    lit.push(Uint8ClampedArray.from(frame.data));
    for (let i = 0; i < frame.data.length; i += 4) {
      if (!palette.has(frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2])) assert.fail('a spark off the palette');
    }
  });
  let differ = 0;
  lit.forEach((frame, index) => { for (let i = 0; i < frame.length; i += 4) if (frame[i] !== plain[index][i] || frame[i + 1] !== plain[index][i + 1]) differ++; });
  assert.ok(differ > 100, 'sparks are seen: ' + differ);
});

test('whatever is hung across her way stands on the ground: nothing hangs from the sky', () => {
  const empty = plate([]);
  for (let skin = 0; skin < 5; skin++) {
    const y = BASE - DUCK_CLEAR, drawn = changed(plate([{ kind: 'beam', x: 150, w: 24, y, skin }]), empty);
    assert.ok(drawn.length > 100, 'skin ' + skin + ' is drawn');
    assert.ok(drawn.every(([, py]) => py > y - 56), 'skin ' + skin + ' reaches no higher than a tree: ' + Math.min(...drawn.map(([, py]) => py)));
    assert.ok(drawn.some(([, py]) => py === BASE - 1), 'skin ' + skin + ' has a foot on the ground');
    // And it leaves her the room she is promised under it.
    assert.ok(!drawn.some(([px, py]) => px >= 150 && px < 174 && py > y && py < BASE - 1), 'skin ' + skin + ' is clear underneath');
  }
});

test('a lamp\'s light is the picture a shade lighter, never a pattern laid over it', () => {
  // At 164 it is not guttering at the moment the plate is drawn.
  const dark = plate([], 'night'), lit = plate([{ kind: 'lamp', x: 164, y: BASE }], 'night');
  const glow = changed(lit, dark);
  assert.ok(glow.length > 200, 'a glow: ' + glow.length);
  assert.ok(glow.every(([px, py]) => Math.abs(px - 164) <= 16 && py >= BASE - 46 && py <= BASE + 2), 'and only round the lamp');
  // No checkerboard: across the glow, a lit pixel's neighbour is lit too.
  const row = BASE - 34 - 8, on = glow.filter(([, py]) => py === row).map(([px]) => px).sort((a, b) => a - b);
  assert.ok(on.length > 8, 'lit across: ' + on.length);
  assert.equal(on[on.length - 1] - on[0] + 1, on.length, 'one unbroken run');
  // The only yellow is its glass.
  let yellow = 0;
  for (const [px, py] of glow) if (key(getPixel(lit, px, py)) === key(PALETTE.yellow)) yellow++;
  assert.ok(yellow > 0 && yellow <= 16, 'yellow pixels: ' + yellow);
});

test('grass has no row of teeth: the turf\'s lower edge never drops for a single column', () => {
  const frame = plate([]);
  const depth = x => { let d = 0; while (['lime', 'leaf', 'green'].some(name => key(getPixel(frame, x, BASE + d)) === key(PALETTE[name]))) d++; return d; };
  let teeth = 0;
  for (let x = 20; x < 300; x++) if (depth(x) > depth(x - 1) && depth(x) > depth(x + 1)) teeth++;
  assert.equal(teeth, 0);
});

test('a wall is brick from top to bottom', () => {
  const level = createLevel(7), frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  level.grounds = [{ x: -40, w: 400, top: BASE - 60, skin: 'block', night: false, hidden: false, thin: false, crumble: false, fall: 0 }];
  level.x = CAMERA_X;
  level.time = 1.2;
  level.hidden = true;
  drawLevel(frame, level, demo, hud('day'));
  // A mortar line every six rows all the way down to the footer.
  for (let y = BASE - 60 + 6; y < FOOTER_TOP; y += 6) assert.deepEqual(getPixel(frame, 100, y), PALETTE.bark, 'row ' + y);
  const joints = y => { let n = 0; for (let x = 60; x < 180; x++) if (key(getPixel(frame, x, y)) === key(PALETTE.bark)) n++; return n; };
  assert.ok(joints(FOOTER_TOP - 9) >= 8, 'upright joints in the lowest course');
});

test('where two skies meet, the edge goes by in one piece with the ground: no pixel of it flickers', () => {
  const dusk = level => level.props.push({ kind: 'weather', x: CAMERA_X + 70, w: 900, light: 'dusk', night: false, sun: 2, moon: -10, wet: false, snow: false, fog: false });
  const before = passing(0, dusk), after = passing(3, dusk);
  for (let y = HUD_HEIGHT + 1; y < HUD_HEIGHT + 5; y++) {
    const row = Array.from({ length: LEVEL_WIDTH }, (_, x) => key(getPixel(before, x, y)));
    assert.equal(new Set(row).size, 2, 'both skies are in the row');
    // Three pixels on, the same row is the same row three pixels to the left.
    for (let x = 3; x < LEVEL_WIDTH; x++) assert.equal(key(getPixel(after, x - 3, y)), row[x], 'the edge moved as one at ' + x + ',' + y);
    // And it is drawn in the size everything is: no pixel of one sky alone in the other.
    for (let x = 1; x < LEVEL_WIDTH - 1; x++) assert.ok(row[x] === row[x - 1] || row[x] === row[x + 1], 'a lone pixel at ' + x + ',' + y);
  }
});

test('nothing in a backdrop changes while it goes by: a town gives way to a city at a place, not at a time', () => {
  const change = level => level.props.push({ kind: 'scenery', x: -400, w: 500, theme: 0 }, { kind: 'scenery', x: CAMERA_X + 60, w: 900, theme: 2 });
  // Five pixels of ground is two of the middle distance.
  const before = passing(0, change), after = passing(5, change);
  const walls = [key(PALETTE.lilac), key(PALETTE.violet)];
  let seen = 0, tall = 0;
  for (let y = HUD_HEIGHT; y < WATER_TOP - 25; y++) for (let x = 2; x < LEVEL_WIDTH; x++) {
    const here = walls.includes(key(getPixel(before, x, y)));
    assert.equal(walls.includes(key(getPixel(after, x - 2, y))), here, 'a building changed at ' + x + ',' + y);
    if (here) { seen++; if (y < WATER_TOP - 50) tall++; }
  }
  assert.ok(seen > 300, 'there is a town to see: ' + seen);
  assert.ok(tall > 20, 'and a city rising behind it: ' + tall);
});
