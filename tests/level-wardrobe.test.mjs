import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawClosingDoors, drawWardrobeStation, WARDROBE_STATIONS } from '../lib/level/wardrobe.ts';
import { createFrame } from '../lib/shared/pixel.ts';
import { PALETTE } from '../lib/shared/tv-art.ts';

test('five station silhouettes, doors, and flashes stay in the dashboard palette', () => {
  const palette = new Set(Object.values(PALETTE).map(colour => colour.join(',')));
  const shapes = new Set();
  for (const station of WARDROBE_STATIONS) {
    const make = (closed, flash) => {
      const frame = createFrame(64, 64);
      drawWardrobeStation(frame, 32, 58, station, 44, 2, closed, flash);
      for (let i = 0; i < frame.data.length; i += 4) {
        if (frame.data[i + 3]) assert.ok(palette.has(frame.data.slice(i, i + 3).join(',')), station);
      }
      return frame.data;
    };
    const open = make(false, false);
    shapes.add(Array.from(open).map((value, i) => i % 4 === 3 && value > 0 ? 1 : 0).join(''));
    assert.notDeepEqual(open, make(true, false), station + ' has a closed pose');
    assert.notDeepEqual(open, make(false, true), station + ' has a changing flash');
  }
  assert.equal(shapes.size, 5);
});

test('sliding doors cover progressively more of the fox between the station poses', () => {
  for (const station of ['phone-booth', 'oak-wardrobe', 'ufo-closet']) {
    const coverage = progress => {
      const frame = createFrame(64, 64);
      drawClosingDoors(frame, 32, 58, station, 2, progress);
      return frame.data.filter((value, i) => i % 4 === 3 && value).length;
    };
    assert.equal(coverage(0), 0);
    assert.ok(coverage(0.25) > 0);
    assert.ok(coverage(0.25) < coverage(0.5));
    assert.ok(coverage(0.5) < coverage(0.75));
    assert.equal(coverage(1), 0);
  }
});
