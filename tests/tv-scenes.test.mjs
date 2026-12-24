import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawTv, FRAME_MS, TV_HEIGHT, TV_WIDTH } from '../lib/tv/scenes.ts';
import { bubblePage, messages, tickerItems, tickerText } from '../lib/tv/script.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { PALETTE } from '../lib/shared/tv-art.ts';
import { createFrame, getPixel } from '../lib/shared/pixel.ts';
import { demoDailyPayload, demoWeatherHours } from '../lib/data/weather-demo.ts';
import { parseDailyForecast } from '../lib/data/daily-forecast.ts';
import { pinnedNow } from '../lib/shared/debug-flags.ts';

// Ten seconds into a minute, so two frames a moment apart share a clock.
const AT = pinnedNow({ hour: 18, minute: 42 }, new Date(Date.UTC(2026, 9, 4, 12)));
const T = Math.floor(AT.getTime() / 60_000) * 60_000 + 10_000;
const view = forecastView(demoWeatherHours(AT), AT);
const days = parseDailyForecast(demoDailyPayload(AT), AT);
const transit = { status: 'ready', generatedAt: T, source: 'rejseplanen', boards: {
  '184:north': [{ id: 'a', scheduled: T + 4 * 60_000, expected: T + 4 * 60_000, cancelled: false, realtime: true, delay: 0, track: null, scheduledTrack: null, alerts: [] }],
} };

function frameOf(scene, overrides = {}) {
  const now = overrides.now ?? T;
  const leave = scene === 'leave' ? { line: '184', destination: 'Lyngby', minutes: 4 } : null;
  const data = 'view' in overrides ? overrides.view : view;
  const said = messages(scene, { now, view: data, days, transit, leave });
  const frame = createFrame(TV_WIDTH, TV_HEIGHT);
  drawTv(frame, {
    now, scene, elapsed: 9_000, light: 'dusk', view: data, days, weatherOffline: false,
    ticker: tickerText(tickerItems(transit, now)), leave, bubble: bubblePage(said, 9_000, overrides.reducedMotion), reducedMotion: false,
    ...overrides,
  });
  return frame;
}
const same = (a, b) => Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;

test('every scene covers every pixel of the frame', () => {
  for (const scene of ['studio', 'weather', 'week', 'leave']) {
    const frame = frameOf(scene);
    for (let i = 3; i < frame.data.length; i += 4) assert.equal(frame.data[i], 255, scene + ' left pixel ' + (i >> 2) + ' unpainted');
  }
});

test('a moment always draws the same frame', () => {
  for (const scene of ['studio', 'weather', 'week', 'leave']) assert.ok(same(frameOf(scene), frameOf(scene)), scene);
});

test('every scene still draws with nothing known at all', () => {
  for (const scene of ['studio', 'weather', 'week', 'leave']) {
    const frame = createFrame(TV_WIDTH, TV_HEIGHT);
    assert.doesNotThrow(() => drawTv(frame, {
      now: T, scene, elapsed: 0, light: 'night', view: null, days: null, weatherOffline: true,
      ticker: tickerText(tickerItems(null, T)), leave: null, bubble: bubblePage(['The forecast is off the air.'], 0), reducedMotion: false,
    }), scene);
  }
});

test('the window follows the light: day sky at noon, dark at night', () => {
  const day = frameOf('studio', { light: 'day' });
  const night = frameOf('studio', { light: 'night' });
  assert.deepEqual(getPixel(day, 12, 9), PALETTE.azure);
  assert.deepEqual(getPixel(night, 12, 9), PALETTE.ink);
});

test('the ticker and the bubble are on every scene', () => {
  for (const scene of ['studio', 'weather', 'week', 'leave']) {
    const frame = frameOf(scene);
    assert.deepEqual(getPixel(frame, 100, 82), PALETTE.yellow, scene + ' ticker');
    assert.deepEqual(getPixel(frame, 1, 86), PALETTE.pink, scene + ' ticker label');
    assert.deepEqual(getPixel(frame, 155, 62), PALETTE.white, scene + ' bubble');
  }
});

test('LEAVE NOW flashes and the ticker crawls, but not for a viewer who asked for reduced motion', () => {
  const moving = [frameOf('leave', { now: T }), frameOf('leave', { now: T + 500 })];
  assert.ok(!same(moving[0], moving[1]), 'something moves in half a second');
  const still = [frameOf('leave', { now: T, reducedMotion: true }), frameOf('leave', { now: T + FRAME_MS * 4, reducedMotion: true })];
  assert.ok(same(still[0], still[1]), 'nothing moves');
  for (const scene of ['studio', 'weather', 'week']) {
    const a = frameOf(scene, { now: T, reducedMotion: true });
    const b = frameOf(scene, { now: T + 4_000, reducedMotion: true });
    assert.ok(same(a, b), scene + ' holds still');
  }
});

test('Ramona talks while her words are typing, and stops when the page is done', () => {
  const studio = (now, shown) => {
    const frame = createFrame(TV_WIDTH, TV_HEIGHT);
    drawTv(frame, {
      now, scene: 'studio', elapsed: 3_000, light: 'dusk', view, days, weatherOffline: false,
      ticker: '', leave: null, bubble: { lines: ['GOOD EVENING!'], shown, more: false }, reducedMotion: false,
    });
    return frame;
  };
  // Her mouth sits at the authored grid's (6..7, 12..13), placed at (73, 25).
  const mouth = frame => String(getPixel(frame, 80, 37));
  const base = Math.floor(T / 500) * 500 + 300;
  const typing = [mouth(studio(base, 4)), mouth(studio(base + 250, 4))];
  assert.notEqual(typing[0], typing[1], 'the mouth moves while typing');
  const done = [mouth(studio(base, 13)), mouth(studio(base + 250, 13))];
  assert.equal(done[0], done[1], 'and is still once the page is typed');
});

test('with no forecast the studio monitor shows no signal rather than a number', () => {
  const blind = frameOf('studio', { view: null });
  const seeing = frameOf('studio');
  let differs = 0;
  for (let y = 19; y < 45; y++) for (let x = 115; x < 155; x++) if (String(getPixel(blind, x, y)) !== String(getPixel(seeing, x, y))) differs += 1;
  assert.ok(differs > 100, String(differs));
});
