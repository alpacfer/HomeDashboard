import test from 'node:test';
import assert from 'node:assert/strict';
import { streetCamera } from '../lib/street/camera.ts';
import { mounts } from '../lib/street/camera/moves.ts';
import { land } from '../lib/street/land.ts';
import { traffic } from '../lib/street/model.ts';
import { orbit } from '../lib/street/render.ts';
import { Street } from '../lib/street/street.ts';
import { stages } from './helpers/street-stage.mjs';

test('a session shuffles the shot sequence and the demo is repeatable', () => {
  // Use real travelling subjects so a missing actor cannot pass the test
  // by silently selecting the scheduled angle.
  const sequence = (seed) =>
    Array.from({ length: 960 }, (_, i) => {
      const t = i * 2;
      return streetCamera(t, traffic(t, [], false, seed), seed).shot;
    });
  assert.deepEqual(sequence(0), sequence(0));
  assert.notDeepEqual(sequence(0), sequence(123456));
  // In a street where somebody stops for a word there is one more.
  assert.equal(new Set(sequence(3)).size, 38);
});
test('street sequences alternate distances, vary cut timing and never flash a partial shot after an errand', () => {
  const wide = new Set(['median', 'vertical', 'reveal', 'parapet', 'skyline']);
  const close = new Set(['terrace', 'northBridge', 'island', 'shopfront', 'rail']);
  const durations = new Set();
  for (const seed of [0, 15, 8123]) {
    let start = 0,
      previous;
    for (let i = 0; i < 1800 * 4; i++) {
      const t = i / 4;
      const { shot } = streetCamera(t, [], seed);
      if (previous === shot) continue;
      if (previous) {
        assert.ok(t - start >= 4.5, previous + ' cut short at ' + t);
        assert.ok(!(wide.has(previous) && wide.has(shot)));
        assert.ok(!(close.has(previous) && close.has(shot)));
        durations.add(t - start);
      }
      previous = shot;
      start = t;
    }
  }
  assert.ok(durations.size > 20);
});

// Cars, riders and walkers go where they like, so a shot follows whoever has the name now.
const prefixes = { portrait: 'walker1:', pace: 'bike', lead: 'driver' };
const followedBy = (shot, actors) => {
  const [kind, , prefix = prefixes[shot]] = mounts[shot] ?? [];
  return prefix && [1, -1].map((side) => actors.find((a) => a.id === prefix + (kind === 'person' || shot === 'portrait' ? Number(side > 0) : side)));
};
const between = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test('each shot keeps its subject and moves continuously until the next cut', () => {
  const previous = new Map(), overlays = new Set(), followed = new Set();
  for (const { t, actors } of stages({ seconds: 120 })) {
    const fallback = orbit(t);
    for (let seed = 0; seed < 18; seed++) {
      const { shot, camera, hide, overlay } = streetCamera(t, actors, seed);
      const above = camera.height - land(camera.x, camera.z);
      assert.ok(Number.isFinite(above) && above > 1);
      const here = followedBy(shot, actors) ?? [];
      const lost = here.some((a) => !a);
      if (!['orbit', 'crane', 'flyover'].includes(shot) && !lost)
        assert.notDeepEqual(camera, fallback, shot + ' lost its subject at ' + t);
      if (overlay) overlays.add(overlay);
      if (hide) {
        assert.ok(['foot', 'driver', 'rider', 'handlebars', 'windscreen'].includes(shot) && actors.includes(hide));
        assert.ok(Math.hypot(camera.x - hide.x, camera.z - hide.z) < 0.5);
      }
      if (shot in mounts && !lost) followed.add(shot);
      const keys = here.map((a) => a?.key).join(), angles = here.map((a) => a?.angle ?? 0), last = previous.get(seed);
      if (last?.shot === shot && last.keys === keys) {
        // It turns with whoever it goes with, and no faster.
        const p = last.camera, turned = Math.max(0, ...angles.map((angle, i) => between(angle, last.angles[i])));
        assert.ok(Math.hypot(camera.x - p.x, camera.z - p.z) < 0.8 + 9 * turned, shot + ' jump ' + t);
        assert.ok(between(camera.angle, p.angle) < 0.08 + 1.2 * turned, shot + ' whip ' + t);
        assert.ok(Math.abs(camera.pitch - p.pitch) < 0.08);
      }
      previous.set(seed, { shot, camera, keys, angles });
    }
  }
  assert.deepEqual(overlays, new Set(['wheel', 'bars']));
  assert.ok(followed.size >= 8, [...followed].join());
});
test('reduced motion holds the street across scene changes, retaining the small credit after startup', () => {
  const street = new Street(177);
  const frame = (seconds) =>
    street.draw({ seconds, now: 0, time: 0, light: 'day', weather: null, transit: null }, true).data.slice();
  const start = frame(0),
    still = frame(6);
  assert.notDeepEqual(start, still);
  assert.deepEqual(frame(510), still);
  for (let y = 0; y < 360; y++)
    if (y < 250 || y > 263)
      assert.deepEqual(start.slice(y * 2560, (y + 1) * 2560), still.slice(y * 2560, (y + 1) * 2560));
});
