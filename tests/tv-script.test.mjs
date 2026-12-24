import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUBBLE_WIDTH, bubblePage, CHAR_MS, hourCells, LEAVE_NOW, leaveNow, messages, onAir, PAGE_MS, pages, SCENE_MS, spokenSummary, tickerItems, tickerText, transitOnAir } from '../lib/tv/script.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { lightAt } from '../lib/shared/light.ts';
import { shiftTransit } from '../lib/data/transit-shift.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { pinnedNow } from '../lib/shared/debug-flags.ts';
import { FONT_TEXT, textWidth } from '../lib/shared/pixel.ts';

// 18:42 Copenhagen on an ordinary evening: the evening greeting, after dusk.
const AT = pinnedNow({ hour: 18, minute: 42 }, new Date(Date.UTC(2026, 9, 4, 12)));
const T = AT.getTime();
const departure = (id, minutes, extra = {}) => ({
  id, scheduled: T + minutes * 60_000, expected: T + minutes * 60_000, cancelled: false, realtime: true, delay: 0,
  track: null, scheduledTrack: null, alerts: [], ...extra,
});
const board = (boards, generatedAt = T) => ({ status: 'ready', generatedAt, source: 'rejseplanen', boards });

test('the forecast view is the next eighteen hours, or nothing', () => {
  assert.equal(forecastView(null, AT), null);
  assert.equal(forecastView([], AT), null);
  const view = forecastView(demoWeatherHours(AT), AT);
  assert.equal(view.ribbon.length, 18);
  assert.ok(view.high >= view.temperature && view.temperature >= view.low);
  assert.ok(view.headline.length > 0);
  const cells = hourCells(view.ribbon);
  assert.equal(cells.length, 6);
  assert.equal(cells[1].timestamp - cells[0].timestamp, 3 * 3_600_000, 'three hours apart');
});

test('the window shows the light the sun gives, dawn and dusk by the half of the day', () => {
  const at = (month, day, hour, minute) => pinnedNow({ hour, minute }, new Date(Date.UTC(2026, month - 1, day, 12))).getTime();
  assert.equal(lightAt(at(6, 21, 13, 0)), 'day');
  assert.equal(lightAt(at(12, 21, 0, 30)), 'night');
  // Copenhagen's winter solstice: sunrise about 08:37, sunset about 15:38.
  assert.equal(lightAt(at(12, 21, 8, 20)), 'dawn');
  assert.equal(lightAt(at(12, 21, 16, 0)), 'dusk');
});

test('the ticker lists every board in order, with minutes, a clock time an hour out, or a dash', () => {
  const data = board({
    '184:north': [departure('a', 4)],
    '184:south': [departure('b', 75)],
    '150S:north': [departure('c', 12, { cancelled: true }), departure('d', 32)],
  });
  const items = tickerItems(data, T);
  assert.deepEqual(items.map(item => item.line), ['184', '184', '150S', '150S', '164', 'A']);
  assert.equal(items[0].minutes, 4);
  assert.equal(items[2].minutes, 32, 'a cancelled bus is not the next bus');
  assert.equal(items[3].minutes, null);
  const text = tickerText(items);
  assert.match(text, /^184 LYNGBY 4 MIN {2}\* {2}184 NØRREPORT AT 19:57/);
  assert.match(text, /150S NØRREPORT --/);
  assert.equal(tickerText(tickerItems(null, T)), 'BUS TIMES ARE OFF THE AIR');
});

test('an expired board shows dashes rather than times that may be wrong', () => {
  const stale = board({ '184:north': [departure('a', 4)] }, T - 6 * 60_000);
  assert.equal(transitOnAir(stale, T), false);
  assert.equal(tickerItems(stale, T)[0].minutes, null);
  assert.equal(transitOnAir(board({}), T), true);
});

test('a pinned clock moves the board with it, so its countdowns stay true', () => {
  const real = board({ '184:north': [departure('a', 4)] });
  const hours = 9 * 3_600_000;
  const moved = shiftTransit(real, hours);
  assert.equal(moved.generatedAt, real.generatedAt + hours);
  assert.equal(tickerItems(moved, T + hours)[0].minutes, 4);
  assert.equal(tickerItems(real, T + hours)[0].minutes, null, 'unmoved, the board has long expired');
  assert.equal(shiftTransit(real, 0), real);
  assert.equal(shiftTransit(null, hours), null);
});

test('LEAVE NOW is on air only inside the walk window, and never at night', () => {
  const data = minutes => board({ '184:north': [departure('a', minutes)] });
  assert.equal(leaveNow(data(LEAVE_NOW.fromMinutes), T)?.minutes, LEAVE_NOW.fromMinutes);
  assert.deepEqual(leaveNow(data(LEAVE_NOW.toMinutes), T), { line: '184', destination: 'Lyngby', minutes: LEAVE_NOW.toMinutes });
  assert.equal(leaveNow(data(LEAVE_NOW.fromMinutes - 1), T), null, 'too late to make it');
  assert.equal(leaveNow(data(LEAVE_NOW.toMinutes + 1), T), null, 'too early to go');
  assert.equal(leaveNow(board({ '184:south': [departure('a', 4)] }), T), null, 'not a watched board');
  const night = pinnedNow({ hour: 23, minute: 30 }, AT).getTime();
  assert.equal(leaveNow(board({ '184:north': [departure('a', 4)] }), night), null);
  assert.equal(leaveNow(null, T), null);
});

test('the running order cycles through what there is to show, read off the clock', () => {
  const all = { weather: true, week: true, leave: false };
  const cycle = SCENE_MS.studio + SCENE_MS.weather + SCENE_MS.week;
  const base = Math.ceil(T / cycle) * cycle;
  assert.deepEqual(onAir(base, all), { scene: 'studio', elapsed: 0 });
  assert.deepEqual(onAir(base + SCENE_MS.studio + 5, all), { scene: 'weather', elapsed: 5 });
  assert.equal(onAir(base + SCENE_MS.studio + SCENE_MS.weather, all).scene, 'week');
  assert.equal(onAir(base + cycle, all).scene, 'studio');
  // Nothing to show on a wall: it is skipped, not shown empty.
  const studioOnly = { weather: false, week: false, leave: false };
  for (let at = base; at < base + cycle; at += 5_000) assert.equal(onAir(at, studioOnly).scene, 'studio');
  assert.equal(onAir(base, { ...all, leave: true }, 'week').scene, 'week', 'a pin beats everything');
});

test('LEAVE NOW joins the cycle twice while a bus is due, and every other scene still comes round', () => {
  const has = { weather: true, week: true, leave: true };
  const cycle = SCENE_MS.studio + 2 * SCENE_MS.leave + SCENE_MS.weather + SCENE_MS.week;
  const base = Math.ceil(T / cycle) * cycle;
  const seen = [];
  for (let at = base; at < base + cycle; at += 1_000) {
    const { scene } = onAir(at, has);
    if (seen.at(-1) !== scene) seen.push(scene);
  }
  assert.deepEqual(seen, ['studio', 'leave', 'weather', 'week', 'leave']);
  const leaveShare = 2 * SCENE_MS.leave / cycle;
  assert.ok(leaveShare < 0.3, 'LEAVE NOW is on less than a third of the time: ' + leaveShare.toFixed(2));
});

test('Ramona greets, names the next bus and the weather, and says when she cannot', () => {
  const view = forecastView(demoWeatherHours(AT), AT);
  const data = board({ '184:north': [departure('a', 9)], '164:west': [departure('b', 2)] });
  const studio = messages('studio', { now: T, view, days: null, transit: data, leave: null });
  assert.match(studio[0], /^Good evening! The 184 to Lyngby leaves in 9 min\.$/, 'the watched board before a nearer one');
  assert.match(studio[1], /^It's \d+° and /);
  const blind = messages('studio', { now: T, view: null, days: null, transit: null, leave: null });
  assert.match(blind.join(' '), /No bus times right now/);
  assert.match(blind.join(' '), /off the air/);
  assert.deepEqual(messages('weather', { now: T, view: null, days: null, transit: null, leave: null }), ['The forecast is off the air.']);
  const leave = messages('leave', { now: T, view, days: null, transit: data, leave: { line: '184', destination: 'Lyngby', minutes: 4 } });
  assert.deepEqual(leave, ['The 184 to Lyngby leaves in 4 min!', 'Grab your keys - go go go!'], 'two pages, each one whole sentence');
  const week = [
    { date: '2026-10-05', label: 'Mon', high: 14, low: 8, precipitation: 0, snow: 0, cloud: 0.5, kind: 'partly' },
    { date: '2026-10-06', label: 'Tue', high: 17, low: 9, precipitation: 6, snow: 0, cloud: 0.9, kind: 'rain' },
  ];
  assert.deepEqual(messages('week', { now: T, view, days: week, transit: null, leave: null }), ['Warmest on Tue, 17°. Wettest on Tue.']);
});

test('a disruption is announced in the studio, with the bus it happens to', () => {
  const diverted = board({ '150S:north': [departure('a', 6, { alerts: [{ severity: 'severe', text: 'Diverted via Ring 3.' }] })] });
  const said = messages('studio', { now: T, view: null, days: null, transit: diverted, leave: null });
  assert.equal(said.at(-1), 'Heads up on the 150S: Diverted via Ring 3.');
  // A cancellation outranks a service message, and names the time it was due.
  const cancelled = board({
    '150S:north': [departure('a', 6, { alerts: [{ severity: 'severe', text: 'Diverted' }] })],
    '164:west': [departure('b', 12, { cancelled: true })],
  });
  const due = messages('studio', { now: T, view: null, days: null, transit: cancelled, leave: null }).at(-1);
  assert.match(due, /^Heads up: the 164 at \d\d:\d\d is cancelled\.$/);
  assert.equal(pages([due]).length, 1, 'one page');
  assert.equal(messages('studio', { now: T, view: null, days: null, transit: board({}), leave: null }).length, 2, 'nothing wrong, nothing said');
});

test('the bubble pages two lines at a time, each inside the bubble, and types itself out', () => {
  const said = ['Good evening! The 184 to Lyngby leaves in 9 min.', "It's 13° and cloudy. Dry until 14:00, then rain."];
  const all = pages(said);
  for (const page of all) {
    assert.ok(page.length >= 1 && page.length <= 2);
    for (const line of page) assert.ok(textWidth(FONT_TEXT, line) <= BUBBLE_WIDTH, line);
    for (const line of page) assert.equal(line, line.toUpperCase());
  }
  const first = bubblePage(said, 0);
  assert.equal(first.shown, 0);
  assert.equal(first.more, true);
  assert.equal(bubblePage(said, CHAR_MS * 10).shown, 10);
  const length = first.lines.join('').length;
  assert.equal(bubblePage(said, PAGE_MS - 1).shown, length, 'finished before the page turns');
  assert.equal(bubblePage(said, 0, true).shown, length, 'reduced motion shows it at once');
  assert.deepEqual(bubblePage(said, PAGE_MS).lines, all[1]);
  assert.deepEqual(bubblePage(said, PAGE_MS * all.length).lines, all[0], 'and round again');
  assert.deepEqual(bubblePage([], 0), { lines: [], shown: 0, more: false });
});

test('the screen reader hears the time, the weather and the buses', () => {
  const view = forecastView(demoWeatherHours(AT), AT);
  const summary = spokenSummary(T, view, board({ '184:north': [departure('a', 4)] }));
  assert.match(summary, /^Home TV\. 18:42\. \d+ degrees, /);
  assert.match(summary, /184 to Lyngby in 4 minutes\.$/);
  assert.match(spokenSummary(T, null, null), /Forecast unavailable\. Departures unavailable\.$/);
});
