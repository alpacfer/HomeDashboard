// Two streets in one process have nothing to do with each other. A counter or a cache
// that belongs to a module and not to a street makes the second one play otherwise than
// it would alone: then a fault cannot be played again, and a tool that sets old against
// new finds differences that nobody made.
import test from 'node:test';
import assert from 'node:assert/strict';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { Street, streetDemo } from '../lib/street/street.ts';

const NOON = Date.parse('2026-12-19T14:30:25Z'), transit = streetDemo(demoTransitData(NOON));
// Everybody in it, ten times a second for a little over a minute: long enough for a
// crash, and for those who are sent for.
function play(seed, kind) {
  const weather = forecastView(demoWeatherHours(new Date(NOON), kind), new Date(NOON)), street = new Street(seed, true, true), seen = [];
  let sent = 0;
  for (let i = 0; i < 660; i++) {
    const now = NOON + i * 100, { actors } = street.advance({ seconds: i / 10, now, time: now, weather, transit, light: 'day' });
    seen.push(new Map(actors.map((a, n) => [a.key ?? '#' + n, [a.x, a.z, a.angle, a.step].join()])));
    sent = Math.max(sent, street.physics.fleet.drivers.filter((d) => d.duty).length);
  }
  return { seen, sent };
}

test('a street plays the same after others as by itself', () => {
  const alone = play(0, 'snow');
  assert.ok(alone.sent, 'somebody is sent for, or there is nothing to see here');
  play(177, 'clear');
  const { seen } = play(0, 'snow');
  alone.seen.forEach((was, i) => {
    for (const key of new Set([...was.keys(), ...seen[i].keys()])) if (was.get(key) !== seen[i].get(key)) assert.fail(`${key} at ${i / 10} s: ${was.get(key)}, and then ${seen[i].get(key)}`);
  });
});
