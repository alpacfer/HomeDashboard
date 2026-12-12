import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawCoat, drawLevel, HUD_TEXT_HEIGHT, LIVERY, TEXT_HEIGHT, TEXT_SCALE, upright, windDrift, wornBy } from '../lib/level-draw.ts';
import { BASE, BUS_WIDTH, busHeight, busRows, CAMERA_X, createLevel, CYCLE_SECONDS, DUCK_CLEAR, FOOTER_TOP, GHOST_BUS, GHOST_LOOKS, weekSink, WEEK_SINK, WISHES, HUD_HEIGHT, LEVEL_HEIGHT, LEVEL_WIDTH, STEP_SECONDS, stepLevel, WATER_TOP } from '../lib/level-world.ts';
import { levelFacts, NO_FACTS } from '../lib/level-facts.ts';
import { createFrame, getPixel } from '../lib/pixel.ts';
import { PALETTE } from '../lib/tv-art.ts';
import { COATS, DRIVERS, HERO, HERO_RUN, HOLIDAY_HATS, WARDROBE } from '../lib/level-art.ts';
import { drawSprite } from '../lib/pixel.ts';
import { demoTransitData } from '../lib/transit-demo.ts';
import { demoWeatherHours } from '../lib/weather-demo.ts';
import { forecastView, LIGHTS } from '../lib/tv-script.ts';
import { pinnedNow } from '../lib/debug-flags.ts';

const AT = pinnedNow({ hour: 18, minute: 42 }, new Date(Date.UTC(2026, 9, 4, 12)));
const T = AT.getTime();
const KINDS = ['clear', 'rain', 'snow', 'fog', 'heavy-rain', 'partly', 'cloudy'];
const days = Array.from({ length: 7 }, (_, index) => ({ label: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'][index], high: 4 + index, low: -3 + index, kind: KINDS[index] }));
const demo = { ...levelFacts({ transit: demoTransitData(T), ribbon: forecastView(demoWeatherHours(AT), AT).ribbon, days: null, now: T }), days };
// Every kind of hour the level has a look for: frost, snow, fog, rain, clear.
const wintry = {
  ...demo, kind: 'snow', temperature: -2,
  hours: [-4, -2, 0, 1, 3, 2].map((temperature, index) => ({ clock: '0' + index + ':00', temperature, kind: ['clear', 'snow', 'fog', 'rain', 'heavy-rain', 'cloudy'][index], night: index < 3 })),
  train: { line: 'A', state: 'late', delay: 6 },
};
const hud = light => ({ clock: '18:42', date: 'SUN 4 OCT', light });
const palette = new Set(Object.values(PALETTE).map(colour => colour.join(',')));
const key = colour => colour.join(',');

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

// Play a level and hand every `every`th second's frame to `look`.
function watch(facts, light, seconds, every, look, wish = {}) {
  const level = createLevel(11), frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  level.wish = wish;
  let next = 0;
  for (let t = 0; t < seconds; t += STEP_SECONDS) {
    stepLevel(level, STEP_SECONDS, facts);
    if (t < next) continue;
    next += every;
    drawLevel(frame, level, facts, hud(light));
    look(frame, level, t);
  }
}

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

test('the same level at the same moment is the same picture, under every light', () => {
  for (const light of LIGHTS) {
    const frames = [0, 1].map(() => { let last; watch(wintry, light, 30, 29.9, frame => { last = Uint8ClampedArray.from(frame.data); }); return last; });
    assert.deepEqual(frames[0], frames[1], light);
  }
  const lit = LIGHTS.map(light => { let last; watch(demo, light, 1, 0.5, frame => { last = key(getPixel(frame, 8, HUD_HEIGHT + 2)); }, { departure: 'harbour-lock' }); return last; });
  assert.equal(new Set(lit).size, LIGHTS.length, 'four skies');
});

test('every look in the wardrobe is drawn from the palette, in every pose she takes', () => {
  for (const outfit of Object.keys(WARDROBE)) {
    watch({ ...demo, outfit }, 'day', 61, 0.9, (frame, level, t) => {
      for (let i = 0; i < frame.data.length; i += 4) {
        if (!palette.has(frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2])) assert.fail(outfit + ' at ' + t.toFixed(1) + ' s, she ' + level.pose);
      }
    });
  }
});

test('a coat covers her body and nothing else, and every coat and hat is from the palette', () => {
  for (const art of [HERO.stand, HERO_RUN[1].art, HERO.jump]) {
    const bare = createFrame(40, 40), dressed = createFrame(40, 40);
    drawSprite(bare, art, 10, 10);
    for (const coat of Object.values(COATS)) {
      drawSprite(dressed, art, 10, 10);
      drawCoat(dressed, art, 10, 10, coat, upright(art, 0, 0));
      let changed = 0;
      for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
        const was = key(getPixel(bare, x, y)), now = key(getPixel(dressed, x, y));
        if (was === now) continue;
        changed++;
        assert.ok(palette.has(now), 'a coat from the palette');
        // Below her chin, in front of her tail, above her legs.
        assert.ok(y - 10 >= 11 && y - 10 <= 18 && x - 10 >= 4, 'only her body: ' + (x - 10) + ',' + (y - 10));
      }
      assert.ok(changed >= 20, 'a coat is seen: ' + changed);
    }
  }
  // Every look of every kind, drawn: its hat and its coat are from the palette.
  for (const [kind, looks] of Object.entries(WARDROBE)) {
    looks.forEach((look, index) => {
      const frame = createFrame(40, 40);
      drawSprite(frame, HERO.stand, 12, 14);
      if (look.coat) drawCoat(frame, HERO.stand, 12, 14, look.coat, upright(HERO.stand, 0, 0));
      for (const piece of look.pieces) drawSprite(frame, piece.art, 12 + piece.dx, 14 + piece.dy);
      for (let i = 0; i < frame.data.length; i += 4) {
        if (frame.data[i + 3] && !palette.has(frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2])) assert.fail(kind + ' look ' + index);
      }
    });
  }
  // The look moves on a wardrobe visit, not when a loop is generated.
  const level = createLevel(4), first = wornBy(level, 'rain');
  level.cycles += 1;
  assert.equal(wornBy(level, 'rain'), first);
  level.wardrobeChanges += 1;
  assert.notEqual(wornBy(level, 'rain'), first);
  assert.equal(wornBy(level, null), null);
});

test('the wind leans the rain and snow its way, and no further than a slant', () => {
  assert.equal(windDrift(NO_FACTS), -0.3, 'with no wind known, the old gentle lean');
  assert.equal(windDrift({ ...NO_FACTS, wind: { speed: 30, gust: 40, across: 30 } }), 1.2);
  assert.equal(windDrift({ ...NO_FACTS, wind: { speed: 30, gust: 40, across: -30 } }), -1.2);
  assert.equal(windDrift({ ...NO_FACTS, wind: { speed: 5, gust: 5, across: 0 } }), 0);
  // A gale draws on the palette, with every frame painted.
  const gale = { ...wintry, wind: { speed: 16, gust: 24, across: -14 }, outfit: 'wind' };
  watch(gale, 'day', 8, 0.7, (frame, level, t) => {
    for (let i = 0; i < frame.data.length; i += 4) {
      if (!palette.has(frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2])) assert.fail('a gale at ' + t.toFixed(1) + ' s');
    }
  });
});

test('on a holiday she wears its hat, every look on the day and every other look of a season', () => {
  const eve = { kind: 'christmas-eve', label: 'JULEAFTEN', season: false }, december = { kind: 'december', label: 'DECEMBER', season: true };
  const level = createLevel(4);
  for (let cycle = 0; cycle < 4; cycle++) {
    level.wardrobeChanges = cycle;
    assert.ok(wornBy(level, 'rain', eve).pieces.includes(HOLIDAY_HATS['christmas-eve']), 'the named day, loop ' + cycle);
    assert.equal(wornBy(level, 'rain', december).pieces.includes(HOLIDAY_HATS.december), cycle % 2 === 0, 'the season, loop ' + cycle);
    assert.equal(wornBy(level, 'rain', eve), wornBy(level, 'rain', eve), 'made once and kept');
  }
  // The hat replaces her hat and keeps her coat, her scarf, her glasses and her lamp.
  for (const [kind, looks] of Object.entries(WARDROBE)) {
    looks.forEach((look, index) => {
      level.wardrobeChanges = index - level.wardrobe;
      const worn = wornBy(level, kind, eve);
      assert.equal(worn.coat, look.coat, kind);
      assert.deepEqual(worn.pieces.filter(piece => !piece.hat), look.pieces.filter(piece => !piece.hat), kind + ' ' + index);
      assert.deepEqual(worn.pieces.filter(piece => piece.hat), [HOLIDAY_HATS['christmas-eve']]);
    });
  }
  assert.deepEqual(wornBy(level, null, eve).pieces, [HOLIDAY_HATS['christmas-eve']], 'with no weather, the hat alone');
  assert.equal(wornBy(level, 'rain', { kind: 'mortensaften', label: 'MORTENSAFTEN', season: false }), wornBy(level, 'rain'), 'a day with no hat');
  // Every holiday hat, drawn on her, is from the palette.
  for (const [kind, hat] of Object.entries(HOLIDAY_HATS)) {
    if (!hat) continue;
    const frame = createFrame(40, 40);
    drawSprite(frame, HERO.stand, 12, 16);
    drawSprite(frame, hat.art, 12 + hat.dx, 16 + hat.dy);
    for (let i = 0; i < frame.data.length; i += 4) {
      if (frame.data[i + 3] && !palette.has(frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2])) assert.fail(kind);
    }
  }
});

// Every pixel of a frame is from the palette.
function paletteOnly(frame, what) {
  for (let i = 0; i < frame.data.length; i += 4) {
    const colour = frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2];
    if (frame.data[i + 3] !== 255 || !palette.has(colour)) assert.fail(what + ': pixel ' + ((i / 4) % LEVEL_WIDTH) + ',' + Math.floor(i / 4 / LEVEL_WIDTH) + ' is ' + colour);
  }
}

test('every way on and off a bus and everything on its roof is drawn from the palette', () => {
  for (const [key, names] of Object.entries(WISHES).filter(([key]) => ['entry', 'exit', 'moment', 'rider'].includes(key))) {
    for (const name of names) {
      watch(demo, name === 'tunnel' ? 'night' : 'day', 12, 0.2, (frame, level, t) => paletteOnly(frame, name + ' at ' + t.toFixed(1) + ' s'), { [key]: name });
    }
  }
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

// One asset on flat grass with nobody about, drawn by the level's own drawing:
// what `npm run strip -- --gallery` shows, for a test to read back.
function plate(props, light = 'day') {
  const level = createLevel(7), frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  level.grounds = [{ x: -40, w: 400, top: BASE, skin: 'grass', night: false, hidden: false, thin: false, crumble: false, fall: 0 }];
  level.x = CAMERA_X;
  level.time = 1.2;
  level.cycleStart = level.time;
  level.hidden = true;
  level.props.push(...props);
  drawLevel(frame, level, demo, hud(light));
  return frame;
}
// The pixels of one plate that another does not have, as [x, y] pairs.
function changed(a, b) {
  const out = [];
  for (let y = HUD_HEIGHT; y < FOOTER_TOP; y++) for (let x = 0; x < LEVEL_WIDTH; x++) if (key(getPixel(a, x, y)) !== key(getPixel(b, x, y))) out.push([x, y]);
  return out;
}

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

// A plate with the level moved on by `shift`, and whatever `setup` does to it.
function passing(shift, setup, light = 'day') {
  const level = createLevel(7), frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  level.grounds = [{ x: -400, w: 1200, top: BASE, skin: 'grass', night: false, hidden: false, thin: false, crumble: false, fall: 0 }];
  level.x = CAMERA_X + shift;
  level.travel = 200 + shift;
  level.time = 1.2;
  level.cycleStart = level.time;
  level.hidden = true;
  setup(level);
  drawLevel(frame, level, { ...demo, kind: 'clear', wind: null }, hud(light));
  return frame;
}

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

test('every kind of forecast hour is drawn from the palette, by day and by night', () => {
  const sets = [
    [[-6, 'clear'], [-2, 'clear'], [30, 'clear'], [26, 'partly'], [8, 'cloudy'], [4, 'overcast']],
    [[3, 'heavy-rain'], [1, 'snow'], [-1, 'snow'], [10, 'rain'], [30, 'clear'], [-5, 'clear']],
  ].map(list => list.map(([temperature, kind], index) => ({ clock: '0' + index + ':00', temperature, kind, night: index > 3 })));
  const kinds = new Set();
  for (const hours of sets) {
    for (const wish of [{ hour: 'pond', drop: 'ski' }, { hour: 'icicles', rise: 'thermal' }, { hour: 'cart' }, { hour: 'sprinkler' }, { hour: 'clouds' }, { hour: 'boat' }, { hour: 'snowball' }]) {
      watch({ ...demo, hours }, 'day', CYCLE_SECONDS, 0.25, (frame, level, t) => {
        // Only while the hours are on screen.
        if (!level.props.some(prop => prop.kind === 'gate' && Math.abs(prop.x - level.x) < LEVEL_WIDTH)) return;
        for (const prop of level.props) kinds.add(prop.kind);
        paletteOnly(frame, JSON.stringify(wish) + ' at ' + t.toFixed(1) + ' s');
      }, wish);
    }
  }
  for (const kind of ['pond', 'icicles', 'snowball', 'sprinkler', 'cart', 'cloud', 'flood', 'boat', 'slope', 'thermal']) assert.ok(kinds.has(kind), kind);
});

test('every way across the week is drawn from the palette, its columns rising out of the water', () => {
  const labels = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  const weeks = [
    [[2, 'snow'], [12, 'clear'], [12, 'clear'], [4, 'snow'], [20, 'clear'], [8, 'rain'], [8, 'partly']],
    [[10, 'rain'], [10, 'rain'], [25, 'clear'], [9, 'clear'], [9, 'clear'], [15, 'snow'], [1, 'clear']],
  ].map(list => list.map(([high, kind], index) => ({ label: labels[index], high, low: high - 6, kind })));
  const kinds = new Set();
  let rising = 0;
  for (const days of weeks) {
    for (const wish of [{ crossing: 'rope', taller: 'whale' }, { crossing: 'serpent', glider: 'glider' }, { crossing: 'hop', taller: 'ledge', glider: 'grounded' }]) {
      watch({ ...demo, days }, 'day', CYCLE_SECONDS, 0.25, (frame, level, t) => {
        if (!level.props.some(prop => prop.kind === 'day' && Math.abs(prop.x - level.x) < LEVEL_WIDTH)) return;
        for (const prop of level.props) kinds.add(prop.kind);
        if (level.props.some(prop => prop.kind === 'day' && weekSink(level, prop.x) > 0 && weekSink(level, prop.x) < WEEK_SINK && prop.x - level.x < LEVEL_WIDTH - CAMERA_X)) rising++;
        paletteOnly(frame, JSON.stringify(wish) + ' at ' + t.toFixed(1) + ' s');
      }, wish);
    }
  }
  for (const kind of ['summit', 'rope', 'serpent', 'whale', 'bunting', 'glider']) assert.ok(kinds.has(kind), kind);
  assert.ok(rising > 0, 'a column is seen coming up out of the water');
});

test('her habits and her gear are drawn from the palette, and change the picture', () => {
  const frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  const wishes = [{ habit: 'yawn' }, { habit: 'sneeze' }, { habit: 'shake' }, { habit: 'wave' }, { gear: 'skateboard' }, { gear: 'skates' }, { gear: 'umbrella' }, { gear: 'jetpack' }];
  for (const wish of wishes) {
    const name = wish.habit ?? wish.gear, level = createLevel(2);
    level.wish = wish;
    let seen = 0;
    for (let t = 0; t < 2 * CYCLE_SECONDS; t += STEP_SECONDS) {
      stepLevel(level, STEP_SECONDS, demo);
      const using = wish.habit ? level.pose === wish.habit : level.props.some(prop => prop.kind === 'gear' && level.x > prop.x + 4 && level.x < prop.x + prop.w - 4) && level.pose === 'run';
      if (!using || Math.round(t * 30) % 7) continue;
      seen++;
      for (const light of ['day', 'night']) {
        drawLevel(frame, level, demo, { clock: '05:30', date: 'MON 7 DEC', light });
        for (let i = 0; i < frame.data.length; i += 4) {
          if (!palette.has(frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2])) assert.fail(name + ' by ' + light + ', she ' + level.pose);
        }
      }
    }
    assert.ok(seen > 0, name);
  }
});
