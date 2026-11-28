import { test } from 'node:test';
import assert from 'node:assert/strict';
import { debugFlags, pinnedNow } from '../lib/debug-flags.ts';

test('weather is live unless the URL says off, so a typo cannot silence the display', () => {
  assert.equal(debugFlags('').weather, 'live');
  assert.equal(debugFlags('?scene=map').weather, 'live');
  assert.equal(debugFlags('?weather=of').weather, 'live');
  assert.equal(debugFlags('?weather=OFF').weather, 'live');
  assert.equal(debugFlags('?weather=off').weather, 'off');
  assert.equal(debugFlags('?scene=transport&weather=off').weather, 'off');
  // Each synthetic run is its own value: `demo` has rain in it, `dry` has
  // none, and `dry` is the only way to reach the forecast map the rotation
  // skips. A typo still falls back to live rather than to either.
  assert.equal(debugFlags('?weather=demo').weather, 'demo');
  assert.equal(debugFlags('?weather=dry').weather, 'dry');
  assert.equal(debugFlags('?weather=none').weather, 'none');
  assert.equal(debugFlags('?weather=drt').weather, 'live');
  assert.equal(debugFlags('?weather=DRY').weather, 'live');
});

test('the departure boards can be pinned to a synthetic state, and only to one that exists', () => {
  // A mistyped flag must leave the wall on the live provider: the three
  // unhealthy states exist to be photographed, never to be arrived at.
  assert.equal(debugFlags('').transit, 'live');
  assert.equal(debugFlags('?transit=demo').transit, 'demo');
  assert.equal(debugFlags('?transit=crowded').transit, 'crowded');
  assert.equal(debugFlags('?transit=stale').transit, 'stale');
  assert.equal(debugFlags('?transit=expired').transit, 'expired');
  assert.equal(debugFlags('?transit=down').transit, 'down');
  assert.equal(debugFlags('?scene=transport&transit=stale').transit, 'stale');
  assert.equal(debugFlags('?transit=DEMO').transit, 'live');
  assert.equal(debugFlags('?transit=old').transit, 'live');
  assert.equal(debugFlags('?transit=constructor').transit, 'live');
});

test('the clock can be pinned to a Copenhagen time, and only to one that exists', () => {
  assert.equal(debugFlags('').time, null);
  assert.deepEqual(debugFlags('?time=08:46').time, { hour: 8, minute: 46 });
  assert.deepEqual(debugFlags('?weather=off&time=00:00').time, { hour: 0, minute: 0 });
  assert.equal(debugFlags('?time=24:00').time, null);
  assert.equal(debugFlags('?time=08:60').time, null);
  assert.equal(debugFlags('?time=8:46').time, null);
  assert.equal(debugFlags('?time=now').time, null);
});

test('the credited source can be pinned, and only to a provider that exists', () => {
  assert.equal(debugFlags('').source, null);
  assert.equal(debugFlags('?weather=off&source=google').source, 'Google');
  assert.equal(debugFlags('?weather=off&source=dmi').source, 'DMI');
  assert.equal(debugFlags('?weather=off&source=open-meteo').source, 'Open-Meteo');
  assert.equal(debugFlags('?weather=off&source=met').source, 'MET Norway');
  // A typo must leave the card uncredited rather than name a provider that
  // did not answer, which is the one thing a credit may never do.
  assert.equal(debugFlags('?source=Google').source, null);
  assert.equal(debugFlags('?source=yr').source, null);
  assert.equal(debugFlags('?source=').source, null);
});

test('the pet can be pinned only to a known dashboard landmark', () => {
  assert.equal(debugFlags('').pet, null);
  assert.equal(debugFlags('').petTravel, null);
  for (const spot of ['weather', 'week', 'transport', 'fact', 'map']) {
    assert.equal(debugFlags('?pet=' + spot).pet, spot);
    assert.equal(debugFlags('?pet=' + spot).petTravel, null);
    assert.equal(debugFlags('?pet=travel-' + spot).pet, null);
    assert.equal(debugFlags('?pet=travel-' + spot).petTravel, spot);
  }
  assert.equal(debugFlags('?pet=clock').pet, null);
  assert.equal(debugFlags('?pet=travel-clock').petTravel, null);
  assert.equal(debugFlags('?pet=MAP').pet, null);
});

test('a pinned time shifts now by whole hours and minutes and keeps the seconds', () => {
  // 19:14:47 UTC is 21:14:47 in Copenhagen on this date.
const now = new Date(Date.UTC(2026, 8, 3, 19, 14, 47));
  assert.equal(pinnedNow({ hour: 8, minute: 46 }, now).getTime(), Date.UTC(2026, 8, 3, 6, 46, 47));
  assert.equal(pinnedNow({ hour: 23, minute: 30 }, now).getTime(), Date.UTC(2026, 8, 3, 21, 30, 47));
  assert.equal(pinnedNow(null, now), now);
});

test('motion previews accept only the three deliberate checks', () => {
  for (const motion of ['hop', 'balance', 'peek']) assert.equal(debugFlags('?pet-motion=' + motion).petMotion, motion);
  for (const search of ['', '?pet-motion=jump', '?pet-motion=PEEK']) assert.equal(debugFlags(search).petMotion, null);
});

test('the poster is the design unless classic is asked for by name', () => {
  assert.equal(debugFlags('').design, 'poster');
  assert.equal(debugFlags('?design=classic').design, 'classic');
  for (const search of ['?design=CLASSIC', '?design=old', '?design=']) assert.equal(debugFlags(search).design, 'poster');
});
