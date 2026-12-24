import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createFrame, drawLine, drawSprite, drawText, fillEllipse, fillPolygon, fillRect, FONT_SMALL, FONT_TEXT, getPixel, hexToRgb, insidePolygon,
  setPixel, sprite, textWidth, wrapText,
} from '../lib/shared/pixel.ts';

const RED = [255, 0, 0];
const INK = [0, 0, 0];

test('expanded glyph cells match the full stack of shifted street label outlines', () => {
  for (const scale of [1, 2, 3]) {
    const radius = scale === 3 ? 2 : 1;
    const reference = createFrame(120, 26);
    const actual = createFrame(120, 26);
    for (let y = -radius; y <= radius + 1; y++)
      for (let x = -radius; x <= radius; x++)
        drawText(reference, FONT_TEXT, '14:29°', 1 + x, 1 + y, INK, { scale });
    drawText(reference, FONT_TEXT, '14:29°', 1, 1, RED, { scale });
    drawText(actual, FONT_TEXT, '14:29°', 1, 1, RED, { scale, outline: { colour: INK, radius } });
    assert.deepEqual(actual.data, reference.data);
  }
});
const painted = frame => {
  const cells = [];
  for (let y = 0; y < frame.height; y++) for (let x = 0; x < frame.width; x++) if (frame.data[(y * frame.width + x) * 4 + 3]) cells.push([x, y]);
  return cells;
};

test('colours are read from #rrggbb and nothing else', () => {
  assert.deepEqual(hexToRgb('#ff5fae'), [255, 95, 174]);
  assert.deepEqual(hexToRgb('#1A1C2C'), [26, 28, 44]);
  for (const bad of ['ff5fae', '#fff', '#ff5fae00', 'pink']) assert.throws(() => hexToRgb(bad), bad);
});

test('pixels outside the frame are ignored rather than wrapped onto the next row', () => {
  const frame = createFrame(4, 3);
  setPixel(frame, 4, 0, RED);
  setPixel(frame, -1, 1, RED);
  setPixel(frame, 0, 3, RED);
  assert.equal(painted(frame).length, 0);
  assert.equal(getPixel(frame, 9, 9), null);
});

test('a rectangle is half-open and clipped to the frame', () => {
  const frame = createFrame(10, 10);
  fillRect(frame, 2, 3, 5, 4, RED);
  assert.deepEqual(painted(frame), [[2, 3], [3, 3], [4, 3]]);
  const clipped = createFrame(4, 4);
  fillRect(clipped, -3, -3, 99, 99, RED);
  assert.equal(painted(clipped).length, 16);
});

test('an ellipse centred on .5 is symmetric about its middle pixel', () => {
  const frame = createFrame(11, 11);
  fillEllipse(frame, 5.5, 5.5, 3, 3, RED);
  const cells = painted(frame);
  for (const [x, y] of cells) {
    assert.ok(cells.some(([a, b]) => a === 10 - x && b === y), 'mirror of ' + x + ',' + y);
    assert.ok(cells.some(([a, b]) => a === x && b === 10 - y), 'flip of ' + x + ',' + y);
  }
  assert.ok(cells.some(([x, y]) => x === 5 && y === 5));
});

test('a line steps one pixel per column on a diagonal, with no doubled pixels', () => {
  const frame = createFrame(20, 20);
  drawLine(frame, 2, 3, 12, 8, RED);
  const cells = painted(frame);
  assert.equal(cells.length, 11, 'one pixel per step of the longer axis');
  assert.ok(cells.some(([x, y]) => x === 2 && y === 3));
  assert.ok(cells.some(([x, y]) => x === 12 && y === 8));
});

test('a polygon fills by pixel centres, and agrees with its own inside test', () => {
  const frame = createFrame(10, 10);
  const square = [[1, 1], [5, 1], [5, 5], [1, 5]];
  fillPolygon(frame, square, RED);
  assert.equal(painted(frame).length, 16);
  for (const [x, y] of painted(frame)) assert.ok(insidePolygon(square, x, y), x + ',' + y);
  assert.equal(insidePolygon(square, 0, 0), false);
  assert.equal(insidePolygon(square, 5, 2), false);
});

test('the text font carries every letter, digit and mark Ramona says', () => {
  for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅ0123456789.,!?:-'/°+ ") assert.ok(FONT_TEXT.glyphs[ch], ch);
  const g = FONT_TEXT.glyphs;
  for (const [a, b] of [['S', '5'], ['0', 'O'], ['0', 'Ø'], ['8', 'B'], ['N', 'M']]) assert.notDeepEqual(g[a], g[b], a + ' and ' + b);
});

test('a sprite is outlined all round and placed by the corner it was authored from', () => {
  const art = sprite(['ab', 'a.'], { a: RED, b: [0, 255, 0] }, INK);
  // Fill of three, and the outline around it: the ring adds the cells that
  // touch the fill on a side, not on a corner, and the notch is filled once.
  assert.equal(art.pixels.filter(cell => cell === INK).length, 7);
  assert.equal(art.originX, 1);
  assert.equal(art.originY, 1);
  const frame = createFrame(10, 10);
  drawSprite(frame, art, 4, 4);
  assert.deepEqual(getPixel(frame, 4, 4), RED);
  assert.deepEqual(getPixel(frame, 5, 4), [0, 255, 0]);
  assert.deepEqual(getPixel(frame, 3, 4), INK);
  // Editing a pose to the left of the grid keeps the grid where it was.
  const reaching = sprite(['a'], { a: RED }, undefined, [[-2, 0, 'a']]);
  const placed = createFrame(10, 10);
  drawSprite(placed, reaching, 5, 5);
  assert.deepEqual(getPixel(placed, 5, 5), RED);
  assert.deepEqual(getPixel(placed, 3, 5), RED);
  assert.throws(() => sprite(['z'], { a: RED }), /legend/);
});

test('every glyph in a font is as tall as the font and rectangular', () => {
  for (const font of [FONT_SMALL, FONT_TEXT]) {
    for (const [ch, rows] of Object.entries(font.glyphs)) {
      assert.equal(rows.length, font.height, ch);
      assert.ok(rows.every(row => row.length === rows[0].length), ch);
    }
  }
});

test('the letters people confuse on a ticker are drawn differently', () => {
  const g = FONT_SMALL.glyphs;
  for (const [a, b] of [['S', '5'], ['0', 'O'], ['8', 'B'], ['N', 'M'], ['V', 'W']]) {
    assert.notDeepEqual(g[a], g[b], a + ' and ' + b);
  }
  // The destinations the display names need the Danish letters.
  for (const ch of ['Æ', 'Ø', 'Å']) assert.ok(g[ch], ch);
});

test('text width is the sum of its glyphs with one pixel between them', () => {
  assert.equal(textWidth(FONT_SMALL, ''), 0);
  assert.equal(textWidth(FONT_SMALL, 'A'), 3);
  assert.equal(textWidth(FONT_SMALL, 'AA'), 7);
  assert.equal(textWidth(FONT_SMALL, 'AA', 2), 14);
  assert.equal(textWidth(FONT_SMALL, 'a'), textWidth(FONT_SMALL, 'A'), 'lower case is drawn upper case');
  const frame = createFrame(40, 10);
  assert.equal(drawText(frame, FONT_SMALL, 'HI', 1, 1, RED), textWidth(FONT_SMALL, 'HI'));
  const cells = painted(frame);
  assert.ok(cells.every(([x, y]) => x >= 1 && x < 1 + textWidth(FONT_SMALL, 'HI') && y >= 1 && y < 6));
});

test('a shadow is the same text one pixel down and right, drawn under it', () => {
  const frame = createFrame(20, 10);
  drawText(frame, FONT_SMALL, 'I', 2, 2, RED, { shadow: INK });
  assert.deepEqual(getPixel(frame, 2, 2), RED);
  assert.deepEqual(getPixel(frame, 5, 3), INK);
});

test('wrapping keeps every line inside the width and every word in order', () => {
  const text = 'THE 184 TO LYNGBY LEAVES IN 4 MIN. GRAB YOUR KEYS - GO GO GO!';
  const lines = wrapText(FONT_SMALL, text, 60);
  assert.ok(lines.length > 1);
  for (const line of lines) assert.ok(textWidth(FONT_SMALL, line) <= 60, line);
  assert.equal(lines.join(' '), text);
  // A word wider than the line is broken rather than left to run off it.
  const broken = wrapText(FONT_SMALL, 'NØRREPORTNØRREPORT', 30);
  for (const line of broken) assert.ok(textWidth(FONT_SMALL, line) <= 30, line);
  assert.equal(broken.join(''), 'NØRREPORTNØRREPORT');
  assert.deepEqual(wrapText(FONT_SMALL, '   ', 30), []);
});
