import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conditionIcon, ICONS, PALETTE, POINT_HAND, RAMONA_HEIGHT, RAMONA_POSES, RAMONA_TALKING, RAMONA_WIDTH } from '../lib/shared/tv-art.ts';
import { createFrame, drawSprite, getPixel } from '../lib/shared/pixel.ts';

const draw = (art, size = 40) => {
  const frame = createFrame(size, size);
  drawSprite(frame, art, 10, 8);
  return frame;
};
const differences = (a, b) => {
  const cells = [];
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    if (String(getPixel(a, x, y)) !== String(getPixel(b, x, y))) cells.push([x, y]);
  }
  return cells;
};

test('the palette is small, and every colour in it is a real colour', () => {
  const colours = Object.values(PALETTE);
  assert.ok(colours.length <= 40, 'a few ramps, not a free-for-all');
  for (const colour of colours) {
    assert.equal(colour.length, 3);
    for (const channel of colour) assert.ok(Number.isInteger(channel) && channel >= 0 && channel <= 255);
  }
  assert.equal(new Set(colours.map(String)).size, colours.length, 'no colour twice under two names');
});

test('every pose of Ramona is the same girl on the same grid, outlined in ink', () => {
  const idle = RAMONA_POSES.idle;
  // The authored grid plus a one-pixel outline on every side.
  assert.equal(idle.width, RAMONA_WIDTH + 2);
  assert.equal(idle.height, RAMONA_HEIGHT + 2);
  for (const [name, pose] of Object.entries(RAMONA_POSES)) {
    const ink = pose.pixels.filter(cell => cell && String(cell) === String(PALETTE.ink)).length;
    assert.ok(ink > 40, name + ' has its outline');
    // Placed by the same corner, so swapping poses never makes her jump.
    const head = getPixel(draw(pose), 10 + 7, 8 + 5);
    assert.deepEqual(head, PALETTE.pink, name);
  }
});

test('a blink touches her eyes and nothing else', () => {
  const changed = differences(draw(RAMONA_POSES.idle), draw(RAMONA_POSES.blink));
  assert.ok(changed.length > 0 && changed.length <= 4, String(changed.length));
  for (const [x, y] of changed) {
    assert.ok([4, 9].includes(x - 10) && [9, 10].includes(y - 8), x + ',' + y);
  }
});

test('talking opens her mouth and changes nothing else, in every pose', () => {
  for (const name of Object.keys(RAMONA_POSES)) {
    const changed = differences(draw(RAMONA_POSES[name]), draw(RAMONA_TALKING[name]));
    assert.deepEqual(changed, [[10 + 7, 8 + 12]], name);
  }
});

test('the pointing hand is where the pointer is drawn from', () => {
  const frame = draw(RAMONA_POSES.point);
  const [dx, dy] = POINT_HAND;
  assert.deepEqual(getPixel(frame, 10 + dx, 8 + dy + 1), PALETTE.skin);
});

test('the running poses lift a different boot each', () => {
  const a = draw(RAMONA_POSES.runA), b = draw(RAMONA_POSES.runB);
  assert.ok(differences(a, b).length > 6);
  assert.equal(String(getPixel(a, 10 + 3, 8 + 22)), String(PALETTE.ink), 'left boot up: its old place is outline');
  assert.deepEqual(getPixel(b, 10 + 3, 8 + 22), PALETTE.slate);
});

test('every condition has an icon, and clear skies after dark are the moon', () => {
  const kinds = ['clear', 'partly', 'cloudy', 'overcast', 'fog', 'drizzle', 'rain', 'heavy-rain', 'sleet', 'snow'];
  for (const kind of kinds) assert.ok(ICONS[conditionIcon(kind)], kind);
  assert.equal(conditionIcon('clear'), 'sun');
  assert.equal(conditionIcon('clear', true), 'moon');
  assert.equal(conditionIcon('heavy-rain'), 'rain');
  assert.equal(conditionIcon('sleet'), 'snow');
  assert.equal(conditionIcon(null), 'cloud');
  for (const icon of Object.values(ICONS)) {
    assert.ok(icon.width <= 7 && icon.height <= 6, 'fits an hour cell');
  }
});
