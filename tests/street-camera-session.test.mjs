// By itself, because it films two streets for seven minutes each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lasts, watch } from './helpers/street-takes.mjs';

test('a session is many kinds of shot, never the same twice in a row, with a rest now and then', () => {
  for (const seed of [1, 7]) {
    const takes = watch({ seed, seconds: 420 }), shots = takes.map(({ shot }) => shot);
    assert.ok(new Set(shots).size >= 10, [...new Set(shots)].join(' '));
    shots.forEach((shot, i) => assert.ok(!i || shot !== shots[i - 1], shot + ' twice'));
    const rests = takes.slice(1, -1).filter(({ shot }) => shot === 'still');
    assert.ok(rests.length >= 3 && rests.length < takes.length * 0.3, rests.length + ' of ' + takes.length);
    for (const rest of rests) assert.ok(lasts(rest) < 17);
    const usual = takes.map(lasts).toSorted((a, b) => a - b)[takes.length >> 1];
    assert.ok(usual > 10 && usual < 24, 'a shot of ' + usual.toFixed(1) + ' s');
    // Some of them stay with somebody for long.
    assert.ok(takes.filter((take) => lasts(take) > 20).length >= 4 && takes.every((take) => lasts(take) < 52));
    // Somebody may go in at a door as soon as the camera has found them.
    assert.ok(takes.slice(0, -1).filter((take) => lasts(take) < 2.4).length < takes.length * 0.07, 'cut to pieces');
  }
});
