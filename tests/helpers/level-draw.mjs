// What the suites that read the level's picture share: the facts it is drawn
// from, `watch`, which plays it and hands over frames, and ways to draw one
// thing alone. Not a suite: `npm test` runs nothing in this folder.
import assert from 'node:assert/strict';
import { drawLevel } from '../../lib/level/draw.ts';
import { BASE, CAMERA_X, createLevel, FOOTER_TOP, HUD_HEIGHT, LEVEL_HEIGHT, LEVEL_WIDTH, STEP_SECONDS, stepLevel } from '../../lib/level/world.ts';
import { levelFacts } from '../../lib/level/facts.ts';
import { createFrame, getPixel } from '../../lib/shared/pixel.ts';
import { PALETTE } from '../../lib/shared/tv-art.ts';
import { demoTransitData } from '../../lib/data/transit-demo.ts';
import { demoWeatherHours } from '../../lib/data/weather-demo.ts';
import { forecastView } from '../../lib/data/forecast-view.ts';
import { pinnedNow } from '../../lib/shared/debug-flags.ts';

const AT = pinnedNow({ hour: 18, minute: 42 }, new Date(Date.UTC(2026, 9, 4, 12)));
const T = AT.getTime();
const KINDS = ['clear', 'rain', 'snow', 'fog', 'heavy-rain', 'partly', 'cloudy'];
const days = Array.from({ length: 7 }, (_, index) => ({ label: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'][index], high: 4 + index, low: -3 + index, kind: KINDS[index] }));
export const demo = { ...levelFacts({ transit: demoTransitData(T), ribbon: forecastView(demoWeatherHours(AT), AT).ribbon, days: null, now: T }), days };
// Every kind of hour the level has a look for: frost, snow, fog, rain, clear.
export const wintry = {
  ...demo, kind: 'snow', temperature: -2,
  hours: [-4, -2, 0, 1, 3, 2].map((temperature, index) => ({ clock: '0' + index + ':00', temperature, kind: ['clear', 'snow', 'fog', 'rain', 'heavy-rain', 'cloudy'][index], night: index < 3 })),
  train: { line: 'A', state: 'late', delay: 6 },
};
export const hud = light => ({ clock: '18:42', date: 'SUN 4 OCT', light });
export const palette = new Set(Object.values(PALETTE).map(colour => colour.join(',')));
export const key = colour => colour.join(',');

// Play a level and hand every `every`th second's frame to `look`.
export function watch(facts, light, seconds, every, look, wish = {}) {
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

// Every pixel of a frame is from the palette. As one number a colour, not as
// text: a frame is 57,600 pixels and the suites read thousands of frames.
const packed = new Set(Object.values(PALETTE).map(([r, g, b]) => r << 16 | g << 8 | b));
export function paletteOnly(frame, what) {
  const { data } = frame;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 255 && packed.has(data[i] << 16 | data[i + 1] << 8 | data[i + 2])) continue;
    assert.fail(what + ': pixel ' + ((i / 4) % LEVEL_WIDTH) + ',' + Math.floor(i / 4 / LEVEL_WIDTH) + ' is ' + data[i] + ',' + data[i + 1] + ',' + data[i + 2]);
  }
}

// One asset on flat grass with nobody about, drawn by the level's own drawing:
// what `npm run strip -- --gallery` shows, for a test to read back.
export function plate(props, light = 'day') {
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
export function changed(a, b) {
  const out = [];
  for (let y = HUD_HEIGHT; y < FOOTER_TOP; y++) for (let x = 0; x < LEVEL_WIDTH; x++) if (key(getPixel(a, x, y)) !== key(getPixel(b, x, y))) out.push([x, y]);
  return out;
}

// A plate with the level moved on by `shift`, and whatever `setup` does to it.
export function passing(shift, setup, light = 'day') {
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
