import test from 'node:test';
import assert from 'node:assert/strict';
import { DO } from '../lib/street/people/person.ts';
import { moments } from '../lib/street/talk/lines/moments.ts';
import { moodOf } from '../lib/street/talk/moments.ts';
import { POSE } from '../lib/street/who.ts';

const day = { night: false, weather: 'clear' };
const walker = (more) => ({ kind: 'walker', look: 0, step: 0, ...more });

test('somebody who drives thinks about that, and a siren about nothing else', () => {
  assert.deepEqual(moodOf({ kind: 'bus' }, undefined, day).of, ['bus']);
  assert.deepEqual(moodOf({ kind: 'car' }, undefined, day).of, ['drive']);
  assert.deepEqual(moodOf({ kind: 'car', service: 'police', urgent: true }, undefined, day), { of: ['siren'], often: 1 });
  assert.ok(moodOf({ kind: 'bike' }, undefined, { night: true, weather: 'rain' }).of.includes('rain'));
});

test('what happens to them comes first, then what they do, then the weather', () => {
  assert.deepEqual(moodOf(walker(), { state: DO.hurt }, day), { of: ['hurt'], often: 1 });
  assert.deepEqual(moodOf(walker({ step: POSE.phone }), { state: DO.walk }, day).of, ['phone']);
  assert.ok(moodOf(walker(), { state: DO.kerb }, day).of.includes('kerb'));
  assert.deepEqual(moodOf(walker(), { state: DO.walk }, { night: true, weather: 'snow' }).of, ['snow', 'night']);
  assert.equal(moodOf(walker(), { state: DO.walk }, day).often, 0);
});

test('every moment has lines enough not to be heard twice in an evening', () => {
  for (const [name, text] of Object.entries(moments)) assert.ok(text.trim().split('\n').length >= 5, name);
});
