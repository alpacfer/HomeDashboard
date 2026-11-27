import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heroSpec, lollipops, posterDate, stations, STATION_HOURS, tagLines, teardropPath } from '../lib/poster-weather.ts';

// 2026-11-27T11:00Z is 12:00 in Copenhagen; sunset that day is about 15:40.
const NOON = Date.UTC(2026, 10, 27, 11, 0, 0);

function ribbon(temperatures, kinds = []) {
  return temperatures.map((temperature, index) => ({
    timestamp: NOON + index * 3600000, hour: 12 + index, label: null, temperature,
    millimetres: 0, height: 0, band: 'dry', kind: kinds[index] ?? 'cloudy', midnight: false,
  }));
}

test('every condition has a composition by day and by night', () => {
  const kinds = ['clear', 'partly', 'cloudy', 'overcast', 'fog', 'drizzle', 'rain', 'heavy-rain', 'sleet', 'snow'];
  for (const kind of kinds) {
    for (const night of [false, true]) {
      const spec = heroSpec(kind, night);
      assert.ok(spec.disc, kind + (night ? ' at night' : '') + ' has no disc');
      assert.ok(['ink', 'cream'].includes(spec.ink));
    }
  }
});

test('the sun only shows by day and the moon only by night', () => {
  // The day's clear sky is the disc itself painted as the sun; at night the
  // same disc turns blue and the moon is laid on it.
  assert.equal(heroSpec('clear', false).disc, 'sun');
  assert.ok(!heroSpec('clear', false).layers.includes('moon'));
  assert.ok(heroSpec('clear', true).layers.includes('moon'));
  assert.notEqual(heroSpec('clear', true).disc, 'sun');
  for (const kind of ['cloudy', 'overcast', 'rain', 'snow']) {
    assert.ok(!heroSpec(kind, true).layers.includes('moon'), 'a moon shows through ' + kind);
  }
});

test('night text is cream and day text is ink', () => {
  // The clock is printed on the disc; at night the disc is dark.
  for (const kind of ['clear', 'rain', 'snow']) {
    assert.equal(heroSpec(kind, true).ink, 'cream');
    assert.equal(heroSpec(kind, false).ink, 'ink');
  }
});

test('no forecast is a plain disc that claims nothing', () => {
  assert.deepEqual(heroSpec(null, false).layers, []);
  assert.notEqual(heroSpec(null, false).disc, 'sun');
});

test('the drop tip sits a radius times root two above its centre', () => {
  const path = teardropPath(100, 100, 10);
  assert.match(path, /^M100 85\.86 /);
  // The large-arc flag: the curve is the three-quarter circle round the
  // bottom, not the quarter between the tangent points.
  assert.match(path, / A10 10 0 1 1 /);
});

test('the tag breaks at words into at most two lines', () => {
  assert.deepEqual(tagLines('Dry until 14:00, then rain'), ['DRY UNTIL 14:00,', 'THEN RAIN']);
  assert.deepEqual(tagLines('Rain until 16:00'), ['RAIN UNTIL 16:00']);
  assert.deepEqual(tagLines('Rain until 16:00, heaviest 15:00'), ['RAIN UNTIL 16:00,', 'HEAVIEST 15:00']);
  // Whatever does not fit on the first line is kept, never clipped.
  assert.deepEqual(tagLines('Dry through tomorrow morning and beyond'), ['DRY THROUGH', 'TOMORROW MORNING AND BEYOND']);
  assert.deepEqual(tagLines(''), []);
});

test('stations take eight hours, the first one now', () => {
  const view = stations(ribbon([13, 14, 13, 12, 11, 11, 10, 10, 9, 9]));
  assert.equal(view.length, STATION_HOURS);
  assert.equal(view[0].label, 'NOW');
  assert.equal(view[1].label, '13:00');
});

test('the line rises with the temperature across the hours shown', () => {
  const view = stations(ribbon([13, 14, 13, 12, 11, 11, 10, 10]));
  assert.equal(view[1].rise, 1, 'the warmest hour is the top');
  assert.equal(view[6].rise, 0, 'the coldest hour is the floor');
  assert.equal(stations(ribbon([8, 8, 8]))[0].rise, 0.5, 'a flat day sits mid-height');
});

test('an icon is drawn only where the weather changes', () => {
  const view = stations(ribbon([10, 10, 10, 10], ['partly', 'partly', 'rain', 'rain']));
  assert.deepEqual(view.map(station => station.icon), [true, false, true, false]);
});

test('hours after sunset are night, and night changes the icon too', () => {
  // 12:00 to 19:00 on 27 November: day until about 15:40.
  const view = stations(ribbon([10, 10, 10, 10, 10, 10, 10, 10], Array(8).fill('cloudy')));
  assert.equal(view[0].night, false);
  assert.equal(view[6].night, true);
  const turn = view.findIndex(station => station.night);
  assert.equal(view[turn].icon, true, 'the cloud changes to its night colours where it gets dark');
});

test('lollipops share one scale across the week', () => {
  const days = [
    { date: '2026-11-28', label: 'Sat', high: 19, low: 11, kind: 'clear' },
    { date: '2026-11-29', label: 'Sun', high: 15, low: 6, kind: 'rain' },
    { date: '2026-11-30', label: 'Mon', high: 20, low: 12, kind: 'partly' },
  ];
  const view = lollipops(days);
  assert.equal(view[2].top, 1, 'the warmest high is the top of the scale');
  assert.equal(view[1].bottom, 0, 'the coldest low is its floor');
  assert.ok(view[0].top > view[1].top, 'a warmer day floats higher');
  assert.equal(view[0].label, 'SAT');
  assert.deepEqual(lollipops([]), []);
});

test('the date under the clock is the Copenhagen one, in capitals', () => {
  assert.equal(posterDate(NOON), 'FRIDAY 27 NOVEMBER');
  // 23:30 UTC on the 27th is already Saturday on the wall.
  assert.equal(posterDate(Date.UTC(2026, 10, 27, 23, 30)), 'SATURDAY 28 NOVEMBER');
});
