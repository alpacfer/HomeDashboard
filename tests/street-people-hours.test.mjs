// By itself, because it plays two streets for three hours each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { outdoors } from '../lib/street/people/person.ts';
import { alone } from './helpers/street-people.mjs';

test('hours later there are as many about as at first, and nobody has got stuck', () => {
  for (const seed of [0, 11]) {
    const since = new Map();
    let sum = 0, frames = 0;
    for (const { t, list } of alone(3 * 3600, { seed, rate: 10 })) {
      if (t > 3 * 3600 - 900) {
        frames++;
        sum += list.filter(outdoors).length;
      }
      for (const p of list) {
        const last = since.get(p.index);
        if (!last || last.state !== p.state || Math.hypot(last.x - p.x, last.z - p.z) > 1) since.set(p.index, { state: p.state, x: p.x, z: p.z, t });
        else if (outdoors(p) && !(t - last.t < 100)) assert.fail(`${seed}@${t.toFixed(0)} person ${p.index} stands at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} for ever in state ${p.state}`);
      }
    }
    assert.ok(sum / frames > 20, `${sum / frames} about`);
  }
});
