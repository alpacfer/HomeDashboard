import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawLevel, HUD_TEXT_HEIGHT, TEXT_HEIGHT, TEXT_SCALE } from '../lib/level-draw.ts';
import { createLevel, FOOTER_TOP, HUD_HEIGHT, LEVEL_HEIGHT, LEVEL_WIDTH, STEP_SECONDS, stepLevel } from '../lib/level-world.ts';
import { levelFacts, NO_FACTS } from '../lib/level-facts.ts';
import { createFrame, getPixel } from '../lib/pixel.ts';
import { PALETTE } from '../lib/tv-art.ts';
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

// Play a level and hand every `every`th second's frame to `look`.
function watch(facts, light, seconds, every, look) {
  const level = createLevel(11), frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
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
  const cases = [[demo, 'day'], [demo, 'night'], [wintry, 'dusk'], [wintry, 'dawn'], [NO_FACTS, 'day']];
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

test('the footer line fills as the minute passes and starts again', () => {
  const filled = [];
  watch(demo, 'day', 119, 1, (frame, level, t) => {
    let n = 0;
    for (let x = 0; x < LEVEL_WIDTH; x++) if (key(getPixel(frame, x, LEVEL_HEIGHT - 1)) === key(PALETTE.pink)) n++;
    filled[Math.round(t)] = n;
  });
  assert.ok(filled[10] < filled[30] && filled[30] < filled[55]);
  assert.ok(filled[58] > LEVEL_WIDTH * 0.9);
  assert.ok(filled[62] < LEVEL_WIDTH * 0.1, 'a new minute');
});

test('a bus carries its times: the deck of windows is on screen while she rides it', () => {
  // Three seconds in she is on the first bus; its windows are navy and its body yellow.
  const count = (frame, colour) => { let n = 0; for (let i = 0; i < frame.data.length; i += 4) if (frame.data[i] === colour[0] && frame.data[i + 1] === colour[1] && frame.data[i + 2] === colour[2]) n++; return n; };
  let navy = 0, yellow = 0, bare = 0;
  watch(demo, 'dusk', 4, 3, (frame, level, t) => { if (t >= 3) { navy = count(frame, PALETTE.navy); yellow = count(frame, PALETTE.yellow); } });
  watch(NO_FACTS, 'dusk', 4, 3, (frame, level, t) => { if (t >= 3) bare = count(frame, PALETTE.white); });
  assert.ok(navy > 2000, 'a deck of windows: ' + navy);
  assert.ok(yellow > 1500, 'a yellow bus: ' + yellow);
  let written = 0;
  watch(demo, 'dusk', 4, 3, (frame, level, t) => { if (t >= 3) written = count(frame, PALETTE.white); });
  assert.ok(written > bare + 150, 'times in the windows: ' + written + ' white pixels against ' + bare + ' with no data');
});

test('the same level at the same moment is the same picture, under every light', () => {
  for (const light of LIGHTS) {
    const frames = [0, 1].map(() => { let last; watch(wintry, light, 30, 29.9, frame => { last = Uint8ClampedArray.from(frame.data); }); return last; });
    assert.deepEqual(frames[0], frames[1], light);
  }
  const lit = LIGHTS.map(light => { let last; watch(demo, light, 1, 0.5, frame => { last = key(getPixel(frame, 8, HUD_HEIGHT + 2)); }); return last; });
  assert.equal(new Set(lit).size, LIGHTS.length, 'four skies');
});
