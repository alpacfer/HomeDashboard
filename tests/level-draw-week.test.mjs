import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMERA_X, CYCLE_SECONDS, weekSink, WEEK_SINK, LEVEL_WIDTH } from '../lib/level-world.ts';
import { demo, watch, paletteOnly } from './helpers/level-draw.mjs';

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
