// By itself, because it films two streets for seven minutes each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetDirector } from '../lib/street/camera.ts';
import { lasts, watch } from './helpers/street-takes.mjs';

const roams = new Set(['hover', 'travel']);

test('a session is one take of many kinds of shot, that never cuts and stays in one place for a while', () => {
  for (const seed of [1, 7]) {
    const director = new StreetDirector(seed), stays = [];
    const takes = watch({ seed, seconds: 420 }, director, (stage) => {
      const place = director.journey.place?.name;
      if (place && stays.at(-1)?.place !== place) stays.push({ place, began: stage.t, end: stage.t });
      if (place) stays.at(-1).end = stage.t;
      return stage;
    });
    const { speed, turn } = takes.most, shots = takes.map(({ shot }) => shot), told = shots.filter((shot) => !roams.has(shot));
    // Faster than that, and it would have been somewhere else all at once.
    assert.ok(speed < 34 && turn < 3, `${speed.toFixed(1)} m/s ${turn.toFixed(1)} rad/s`);
    assert.ok(!shots.slice(1).includes('still'));
    assert.ok(new Set(told).size >= 7, [...new Set(told)].join(' '));
    // Hardly ever the same thing twice in a row, but for views of a place: each of those is another one.
    const again = shots.filter((shot, i) => i && shot === shots[i - 1] && shot !== 'vista' && shot !== 'track');
    assert.ok(again.length <= shots.length / 6, shots.join(' '));
    // With somebody, and not only in the air.
    const free = takes.filter(({ shot }) => roams.has(shot)).reduce((sum, take) => sum + lasts(take), 0);
    assert.ok(free < 420 * 0.55, free.toFixed(0) + ' s with nobody');
    const usual = takes.map(lasts).toSorted((a, b) => a - b)[takes.length >> 1];
    assert.ok(usual > 5 && usual < 30, 'a shot of ' + usual.toFixed(1) + ' s');
    // Nearly all of the time is spent where it stays: the rest is what it only comes past.
    const past = stays.slice(0, -1).map(lasts).filter((seconds) => seconds < 25).reduce((sum, seconds) => sum + seconds, 0);
    assert.ok(stays.length < 14 && past < 420 * 0.2, stays.map((stay) => stay.place + ' ' + lasts(stay).toFixed(0)).join(', '));
  }
});
