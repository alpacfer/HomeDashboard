import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easterSunday, solstice, specialDay, specialDays } from '../lib/level/calendar.ts';
import { FONT_TEXT, textWidth } from '../lib/shared/pixel.ts';

// Noon in Copenhagen in either half of the year: 11:00Z is 12:00 in winter and
// 13:00 in summer, well clear of midnight on both sides.
const noon = key => Date.parse(`${key}T11:00:00Z`);
const kindOn = key => specialDay(noon(key))?.kind ?? null;
const kindsOn = key => specialDays(noon(key)).map(day => day.kind);

test('Easter is computed, not looked up', () => {
  assert.deepEqual(easterSunday(2026), [4, 5]);
  assert.deepEqual(easterSunday(2027), [3, 28]);
  assert.deepEqual(easterSunday(2030), [4, 21]);
  assert.deepEqual(easterSunday(2024), [3, 31]);
  assert.deepEqual(easterSunday(2033), [4, 17]);
  // The two extremes of the Gregorian range.
  assert.deepEqual(easterSunday(2038), [4, 25]);
  assert.deepEqual(easterSunday(2285), [3, 22]);
});

test('the movable feasts follow Easter in 2026, 2027 and 2030', () => {
  const expected = {
    2026: { fastelavn: '02-15', 'easter-sunday': '04-05', 'easter-monday': '04-06', ascension: '05-14', whitsun: '05-24', 'whit-monday': '05-25' },
    2027: { fastelavn: '02-07', 'easter-sunday': '03-28', 'easter-monday': '03-29', ascension: '05-06', whitsun: '05-16', 'whit-monday': '05-17' },
    2030: { fastelavn: '03-03', 'easter-sunday': '04-21', 'easter-monday': '04-22', ascension: '05-30', whitsun: '06-09', 'whit-monday': '06-10' },
  };
  for (const [year, days] of Object.entries(expected)) {
    for (const [kind, date] of Object.entries(days)) assert.equal(kindOn(`${year}-${date}`), kind, `${kind} ${year}`);
  }
  // Fastelavn is a Sunday seven weeks before Easter, not the Monday after.
  assert.equal(kindOn('2026-02-16'), null);
  assert.equal(kindOn('2026-04-04'), null);
});

test('the fixed days land on their dates every year', () => {
  for (const year of [2025, 2026, 2027, 2030]) {
    assert.equal(kindOn(`${year}-12-24`), 'christmas-eve');
    assert.equal(kindOn(`${year}-12-25`), 'christmas-day');
    assert.equal(kindOn(`${year}-12-31`), 'new-years-eve');
    assert.equal(kindOn(`${year}-01-01`), 'new-years-day');
    assert.equal(kindOn(`${year}-06-23`), 'sankt-hans');
    assert.equal(kindOn(`${year}-10-31`), 'halloween');
    assert.equal(kindOn(`${year}-11-10`), 'mortensaften');
    assert.equal(kindOn(`${year}-12-13`), 'lucia');
  }
  assert.equal(kindOn('2026-06-05'), 'grundlovsdag');
});

test('the four Advent Sundays count back from the last Sunday before Christmas', () => {
  // 2026: Christmas on a Friday.
  assert.equal(kindOn('2026-11-29'), 'advent-1');
  assert.equal(kindOn('2026-12-06'), 'advent-2');
  assert.equal(kindOn('2026-12-20'), 'advent-4');
  // 2022: Christmas on a Sunday, so Advent starts as early as it can.
  assert.equal(kindOn('2022-11-27'), 'advent-1');
  assert.equal(kindOn('2022-12-18'), 'advent-4');
  // 2023: Christmas on a Monday, so Advent starts as late as it can.
  assert.equal(kindOn('2023-12-03'), 'advent-1');
  assert.equal(kindOn('2023-12-10'), 'advent-2');
  assert.equal(kindOn('2023-12-17'), 'advent-3');
  // The Sunday before is not Advent.
  assert.equal(kindOn('2026-11-22'), null);
});

test('December is nisser season from the 1st to the 23rd', () => {
  assert.equal(kindOn('2026-11-30'), null);
  assert.deepEqual(specialDay(noon('2026-12-01')), { kind: 'december', label: 'DECEMBER', season: true });
  assert.equal(kindOn('2026-12-07'), 'december');
  assert.equal(kindOn('2026-12-23'), 'december');
  assert.equal(kindOn('2026-12-26'), null);
  assert.equal(kindOn('2026-12-28'), null);
});

test('the solstices fall on the Copenhagen day they happen', () => {
  // Published times: 2026-06-21 08:24Z, 2026-12-21 20:50Z, 2027-12-22 02:42Z, 2028-06-20 20:01Z.
  for (const [year, which, iso] of [
    [2026, 'june', '2026-06-21T08:24Z'], [2026, 'december', '2026-12-21T20:50Z'],
    [2027, 'december', '2027-12-22T02:42Z'], [2028, 'june', '2028-06-20T20:01Z'],
  ]) {
    assert.ok(Math.abs(solstice(year, which) - Date.parse(iso)) < 3 * 60_000, `${which} ${year}`);
  }
  assert.equal(kindOn('2026-06-21'), 'summer-solstice');
  assert.equal(kindOn('2026-06-20'), null);
  assert.equal(kindOn('2028-06-20'), 'summer-solstice');
  assert.equal(kindOn('2026-12-21'), 'winter-solstice');
  assert.equal(kindOn('2027-12-21'), 'december');
  assert.equal(kindOn('2027-12-22'), 'winter-solstice');
});

test('a day beats a season, and the order decides between two days', () => {
  // 2026: the third Sunday in Advent is Lucia.
  assert.deepEqual(kindsOn('2026-12-13'), ['lucia', 'advent-3', 'december']);
  // 2023: the fourth Sunday in Advent is Christmas Eve, which is past the season.
  assert.deepEqual(kindsOn('2023-12-24'), ['christmas-eve', 'advent-4']);
  // 2025: the fourth Sunday in Advent is the winter solstice.
  assert.deepEqual(kindsOn('2025-12-21'), ['advent-4', 'winter-solstice', 'december']);
  // 2033: Whitsun is Grundlovsdag.
  assert.deepEqual(kindsOn('2033-06-05'), ['whitsun', 'grundlovsdag']);
});

test('the day is the one on the wall in Copenhagen, not UTC', () => {
  // 23:30Z is already 00:30 the next day in Copenhagen, winter and summer.
  assert.equal(specialDay(Date.parse('2026-12-23T23:30:00Z'))?.kind, 'christmas-eve');
  assert.equal(specialDay(Date.parse('2026-12-31T23:30:00Z'))?.kind, 'new-years-day');
  assert.equal(specialDay(Date.parse('2026-06-22T22:30:00Z'))?.kind, 'sankt-hans');
  // And 22:59Z on Christmas Eve is still 23:59 on Christmas Eve.
  assert.equal(specialDay(Date.parse('2026-12-24T22:59:00Z'))?.kind, 'christmas-eve');
  assert.equal(specialDay(Date.parse('2026-12-24T23:00:00Z'))?.kind, 'christmas-day');
});

test('an ordinary day is null', () => {
  assert.equal(specialDay(noon('2026-03-10')), null);
  assert.deepEqual(specialDays(noon('2026-09-15')), []);
});

test('every kind turns up, and every label can be set in the 5 x 7 font', () => {
  const seen = new Map();
  const start = Date.parse('2022-01-01T11:00:00Z');
  for (let at = start; at < Date.parse('2034-01-01T00:00:00Z'); at += 86_400_000) {
    for (const day of specialDays(at)) seen.set(day.kind, day);
  }
  assert.deepEqual([...seen.keys()].sort(), [
    'advent-1', 'advent-2', 'advent-3', 'advent-4', 'ascension', 'christmas-day', 'christmas-eve',
    'december', 'easter-monday', 'easter-sunday', 'fastelavn', 'grundlovsdag', 'halloween',
    'lucia', 'mortensaften', 'new-years-day', 'new-years-eve', 'sankt-hans',
    'summer-solstice', 'whit-monday', 'whitsun', 'winter-solstice',
  ]);
  for (const { kind, label, season } of seen.values()) {
    assert.equal(season, kind === 'december', kind);
    assert.equal(label, label.toUpperCase(), kind);
    for (const ch of label) assert.ok(ch in FONT_TEXT.glyphs, `${kind}: no glyph for ${JSON.stringify(ch)}`);
    assert.ok(label.length <= 18 && textWidth(FONT_TEXT, label) <= 120, `${kind} is too wide`);
  }
});
