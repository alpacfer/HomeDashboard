import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawLevel } from '../lib/level/draw.ts';
import { auroraWeather, cuckooOut, gardenHeight, raceHeight, streetAt, towerFloors, trafficCount } from '../lib/level/events.ts';
import { createLevel, EVENTS, eventNow, LEVEL_HEIGHT, LEVEL_WIDTH, STEP_SECONDS, stepLevel } from '../lib/level/world.ts';
import { levelFacts } from '../lib/level/facts.ts';
import { createFrame } from '../lib/shared/pixel.ts';
import { PALETTE } from '../lib/shared/tv-art.ts';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { pinnedNow } from '../lib/shared/debug-flags.ts';

const palette = new Set(Object.values(PALETTE).map(colour => colour.join(',')));

test('the raccoon jumps between island tops and ignores hidden platforms', () => {
  const l = createLevel(7);
  l.grounds.push({ x: 0, w: 30, top: 130 }, { x: 30, w: 30, top: 100, hidden: true }, { x: 60, w: 30, top: 125 });
  assert.equal(raceHeight(l, 26), 130);
  assert.ok(raceHeight(l, 45) < 125);
  assert.ok(raceHeight(l, 45) > 100);
  assert.equal(raceHeight(l, 64), 125);
});
const factsAt = (hour, minute, extra = {}) => {
  const at = pinnedNow({ hour, minute }, new Date(Date.UTC(2026, 11, 7, 12))).getTime();
  return { ...levelFacts({ transit: demoTransitData(at), ribbon: null, days: null, now: at }), ...extra };
};
const hud = light => ({ clock: '23:00', date: 'MON 7 DEC', light });
function offPalette(frame) {
  for (let i = 0; i < frame.data.length; i += 4) {
    const colour = frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2];
    if (!palette.has(colour)) return colour + ' at ' + ((i / 4) % LEVEL_WIDTH) + ',' + Math.floor(i / 4 / LEVEL_WIDTH);
  }
  return '';
}
// A level played to `seconds` with a wish, drawn every so often.
function run(facts, wish, seconds, look) {
  const level = createLevel(5);
  level.wish = wish;
  for (let t = 0; t < seconds; t += STEP_SECONDS) {
    stepLevel(level, STEP_SECONDS, facts);
    look?.(level);
  }
  return level;
}

test('every rare thing is drawn from the palette, by day and by night', () => {
  const frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  for (const kind of EVENTS) {
    for (const [facts, light] of [[factsAt(23, 10, { temperature: -3, kind: 'clear' }), 'night'], [factsAt(8, 0), 'day']]) {
      let drawn = 0;
      run(facts, { event: kind }, 14, level => {
        if (eventNow(level) !== kind || Math.round(level.time * 30) % 20) return;
        drawLevel(frame, level, facts, hud(light));
        assert.equal(offPalette(frame), '', kind + ' by ' + light);
        drawn++;
      });
      assert.ok(drawn > 0, kind);
    }
  }
});

test('the rare things change the picture', () => {
  const facts = factsAt(12, 20), plain = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT), with_ = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  const a = run(facts, {}, 6), b = run(facts, { event: 'giant' }, 6);
  a.event = null;
  drawLevel(plain, a, facts, hud('day'));
  drawLevel(with_, b, facts, hud('day'));
  assert.notDeepEqual(plain.data, with_.data);
});

test('on the hour a cuckoo clock comes out, and the creatures bow', () => {
  const on = factsAt(8, 0), off = factsAt(8, 1), frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT), other = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  assert.equal(on.clock, 8 * 60);
  const level = run(off, {}, 3);
  drawLevel(frame, level, on, hud('day'));
  drawLevel(other, level, off, hud('day'));
  assert.notDeepEqual(frame.data, other.data);
  assert.equal(offPalette(frame), '');
  assert.ok(cuckooOut(0.1) && !cuckooOut(1));
});

test('rush hour traffic stays clear of the bus lane and its edges', () => {
  const l = createLevel(7);
  l.grounds.push({ x: 0, w: 60, top: 142, skin: 'stone' }, { x: 60, w: 500, top: 142, skin: 'road' });
  assert.ok(streetAt(l, 25));
  assert.ok(!streetAt(l, 53));
  assert.ok(!streetAt(l, 270));
});

test('the times of day: a tower a floor an hour, a garden that grows and more with rain, traffic at rush hour', () => {
  assert.equal(towerFloors(0), 1);
  assert.equal(towerFloors(23 * 60 + 59), 24);
  assert.ok(gardenHeight(18 * 60, false) > gardenHeight(9 * 60, false));
  assert.ok(gardenHeight(15 * 60, true) > gardenHeight(15 * 60, false));
  assert.equal(gardenHeight(3 * 60, false), gardenHeight(5 * 60, false));
  assert.ok(trafficCount(8 * 60) > trafficCount(12 * 60));
  assert.ok(trafficCount(12 * 60) > trafficCount(2 * 60));
});

test('the northern lights come on clear cold nights only', () => {
  assert.ok(auroraWeather({ temperature: -4, kind: 'clear' }));
  assert.ok(!auroraWeather({ temperature: 6, kind: 'clear' }));
  assert.ok(!auroraWeather({ temperature: -4, kind: 'snow' }));
  assert.ok(!auroraWeather({ temperature: null, kind: 'clear' }));
  const frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT), dark = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  const cold = factsAt(23, 10, { temperature: -4, kind: 'clear' }), level = run(cold, {}, 2);
  level.event = null;
  drawLevel(frame, level, cold, hud('night'));
  drawLevel(dark, level, { ...cold, temperature: 8 }, hud('night'));
  assert.notDeepEqual(frame.data, dark.data);
  assert.equal(offPalette(frame), '');
});
