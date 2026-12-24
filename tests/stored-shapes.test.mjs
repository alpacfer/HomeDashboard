import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeHour, reviveWeatherHours, validWeatherHours } from '../lib/data/weather.ts';
import {
  restorableWeek, validStoredForecast, validStoredWeek, WEEK_RESTORE_MS,
} from '../lib/data/stored-shapes.ts';

// Device storage is an input like a provider: an older build may have left a
// different shape behind, and a reload must fetch afresh rather than crash.

const hour = { timestamp: 1, temperature: 10, cloud: 0.5, visibility: null, rain: 0, snow: 0, precipitation: 0 };

test('stored hours must be a non-empty list of finite fields; Infinity is allowed to have become null', () => {
  assert.equal(validWeatherHours([hour]), true);
  assert.equal(validWeatherHours([{ ...hour, visibility: 2000 }]), true);
  assert.equal(validWeatherHours([]), false);
  assert.equal(validWeatherHours(null), false);
  assert.equal(validWeatherHours([{ ...hour, temperature: 'warm' }]), false);
  assert.equal(validWeatherHours([{ ...hour, precipitation: undefined }]), false);
  assert.equal(validWeatherHours([hour, 7]), false);
});

test('a stored forecast needs valid hours, a known provider and a time, or the reload fetches afresh', () => {
  const stored = { hours: [hour], source: 'DMI', updatedAt: 1_700_000_000_000 };
  assert.equal(validStoredForecast(stored), true);
  assert.equal(validStoredForecast({ ...stored, source: 'Yr' }), false);
  assert.equal(validStoredForecast({ ...stored, updatedAt: undefined }), false);
  assert.equal(validStoredForecast({ ...stored, hours: [] }), false);
  assert.equal(validStoredForecast('{}'), false);
  assert.equal(validStoredForecast(null), false);
});

test('a stored week names its provider and its time, and is not restored after a day', () => {
  const stored = { source: 'Open-Meteo', payload: { daily: {} }, updatedAt: 1_000 };
  assert.equal(validStoredWeek(stored), true);
  // The shape an earlier build wrote, without the time: fetch afresh.
  assert.equal(validStoredWeek({ source: 'Open-Meteo', payload: {} }), false);
  assert.equal(validStoredWeek({ ...stored, source: 'DMI' }), false);
  assert.equal(validStoredWeek({ ...stored, payload: undefined }), false);
  assert.equal(restorableWeek(stored, 1_000 + WEEK_RESTORE_MS), stored);
  assert.equal(restorableWeek(stored, 1_000 + WEEK_RESTORE_MS + 1), null);
  assert.equal(restorableWeek(null, 0), null);
});

test('a stored hour with no visibility limit is revived as clear, not read as fog', () => {
  // JSON turns Infinity into null, and null < 1000 is true in JavaScript.
  const [revived] = reviveWeatherHours(JSON.parse(JSON.stringify([{ ...hour, visibility: Infinity, cloud: 0.1 }])));
  assert.equal(revived.visibility, Infinity);
  assert.equal(describeHour(revived).kind, 'clear');
  assert.equal(reviveWeatherHours([{ ...hour, visibility: 400 }])[0].visibility, 400);
});

test('an hour stored before wind existed still validates, and its wind reads as unknown, not calm', () => {
  // Exactly what a build from before wind wrote: no wind keys at all.
  const stored = JSON.parse(JSON.stringify([{ timestamp: 1, temperature: 10, cloud: 0.5, visibility: 20000, rain: 0, snow: 0, precipitation: 0 }]));
  assert.equal(validWeatherHours(stored), true);
  const [revived] = reviveWeatherHours(stored);
  assert.equal('windSpeed' in revived, false, 'a missing speed must stay missing, never become 0');
  assert.equal('windGust' in revived, false);
  assert.equal('windFrom' in revived, false);
});

test('a stored hour with wind round-trips, and null wind is dropped rather than kept as a number', () => {
  const windy = { ...hour, windSpeed: 8.5, windGust: 14, windFrom: 270 };
  const stored = JSON.parse(JSON.stringify([windy]));
  assert.equal(validWeatherHours(stored), true);
  const [revived] = reviveWeatherHours(stored);
  assert.equal(revived.windSpeed, 8.5);
  assert.equal(revived.windGust, 14);
  assert.equal(revived.windFrom, 270);
  // NaN is written to JSON as null. null < 1 is true, so keeping it would
  // read an unknown wind as calm.
  const nulled = JSON.parse(JSON.stringify([{ ...hour, windSpeed: NaN, windGust: null, windFrom: 90 }]));
  assert.equal(validWeatherHours(nulled), true);
  const [cleaned] = reviveWeatherHours(nulled);
  assert.equal('windSpeed' in cleaned, false);
  assert.equal('windGust' in cleaned, false);
  assert.equal(cleaned.windFrom, 90);
});

test('a stored hour with a wind no build wrote is refused, so the reload fetches afresh', () => {
  assert.equal(validWeatherHours([{ ...hour, windSpeed: 'breezy' }]), false);
  assert.equal(validWeatherHours([{ ...hour, windGust: -3 }]), false);
  assert.equal(validWeatherHours([{ ...hour, windFrom: 400 }]), false);
  assert.equal(validWeatherHours([{ ...hour, windSpeed: Infinity }]), false);
});
