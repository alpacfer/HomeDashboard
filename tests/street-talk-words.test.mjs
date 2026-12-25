import test from 'node:test';
import assert from 'node:assert/strict';
import { Deck, dialogsOf, linesOf } from '../lib/street/talk/decks.ts';
import { WIDEST, layout } from '../lib/street/talk/letters.ts';
import { lasts, lineOf, spoken } from '../lib/street/talk/words.ts';

const plain = ({ words }) => words.map((word) => word.map(({ text }) => text).join('')).join(' ');

test('what is between two stars has a colour, and the stars are gone', () => {
  const line = lineOf('the *moon*. it does the *deep sea*.');
  assert.equal(plain(line), 'the moon. it does the deep sea.');
  assert.deepEqual(line.words.flat().filter(({ hot }) => hot).map(({ text }) => text), ['moon', 'deep', 'sea']);
  assert.equal(line.length, plain(line).length);
});

test('the words come one after the other, slower after a full stop, and stay to be read', () => {
  const line = lineOf('no. it was yesterday'), at = [];
  for (let age = 0, seen = 0; seen < 4; age += 0.01) while (spoken(line, age) > seen) { at.push(age); seen++; }
  assert.equal(at[0], 0);
  const gaps = at.slice(1).map((t, i) => t - at[i]);
  assert.ok(gaps[0] > 2 * gaps[1], gaps.join(' '));
  assert.ok(lasts(line) > at[3] + 1.5);
  assert.ok(lasts(line, true) < lasts(line));
});

test('a pile is gone through before anything comes again, and not soon after that', () => {
  let state = 1;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const cards = Array.from({ length: 20 }, (_, i) => i), deck = new Deck(cards, random), drawn = Array.from({ length: 60 }, () => deck.next());
  for (let i = 0; i < 60; i += 20) assert.deepEqual(drawn.slice(i, i + 20).sort((a, b) => a - b), cards);
  drawn.forEach((card, i) => { const again = drawn.indexOf(card, i + 1); assert.ok(again < 0 || again - i > 10, `${card} after ${again - i}`); });
  assert.notDeepEqual(drawn.slice(0, 20), drawn.slice(20, 40));
});

test('a file of lines is one on each row, and an empty row between two dialogs', () => {
  assert.deepEqual(linesOf('\n one.\n\n two.\n'), ['one.', 'two.']);
  assert.deepEqual(dialogsOf('\nhi.\nhi.\n\n  \nok.\nbye.\n'), [['hi.', 'hi.'], ['ok.', 'bye.']]);
});

test('a long line breaks into rows of about the same length', () => {
  const { words, width, rows } = layout(lineOf('there used to be a sea here. now there is a lidl and a place for bicycles.'));
  assert.ok(rows > 1 && width <= WIDEST);
  assert.equal(words.length, 17);
  const starts = Array.from({ length: rows }, (_, row) => words.find((word) => word.row === row).x);
  assert.ok(Math.max(...starts) < WIDEST / 4, 'a row that is nearly empty: ' + starts);
});
