import test from 'node:test';
import assert from 'node:assert/strict';
import { dialogsOf, linesOf } from '../lib/street/talk/decks.ts';
import { ROWS, WIDEST, knows, layout } from '../lib/street/talk/letters.ts';
import { afterwards, children, strangers } from '../lib/street/talk/lines/company.ts';
import { dialogs } from '../lib/street/talk/lines/dialogs.ts';
import { life } from '../lib/street/talk/lines/life.ts';
import { moments } from '../lib/street/talk/lines/moments.ts';
import { things } from '../lib/street/talk/lines/things.ts';
import { world } from '../lib/street/talk/lines/world.ts';
import { lasts, lineOf } from '../lib/street/talk/words.ts';

const thoughts = [world, life, things, afterwards, ...Object.values(moments)].flatMap(linesOf);
const talks = [dialogs, strangers, children].flatMap(dialogsOf);

test('there are very many of them, and no two are the same', () => {
  assert.ok(thoughts.length >= 400, thoughts.length + ' thoughts');
  assert.ok(talks.length >= 120, talks.length + ' dialogs');
  const twice = (all) => all.filter((line, i) => all.indexOf(line) !== i);
  assert.deepEqual(twice(thoughts.map((line) => line.replaceAll('*', ''))), []);
  assert.deepEqual(twice(talks.map((turns) => turns.join('|').replaceAll('*', ''))), []);
});

test('every line can be written, fits in its bubble and is gone again in time', () => {
  for (const text of [...thoughts, ...talks.flat()]) {
    const line = lineOf(text), { rows, width } = layout(line);
    assert.ok(knows(text.replaceAll('*', '')), 'a letter that there is not, in: ' + text);
    assert.ok(rows <= ROWS && width <= WIDEST, `${rows} rows of ${width}: ${text}`);
    assert.ok(lasts(line) < 11, `${lasts(line).toFixed(1)} s: ${text}`);
    assert.equal((text.match(/\*/g) ?? []).length % 2, 0, 'a star without another: ' + text);
  }
});

test('a dialog is two who take turns, and over before a camera has to go on', () => {
  for (const turns of talks) {
    assert.ok(turns.length > 1 && turns.length < 9, turns.join(' / '));
    const all = turns.reduce((sum, turn, i) => sum + lasts(lineOf(turn), i < turns.length - 1), 0);
    assert.ok(all < 24, `${all.toFixed(1)} s: ${turns.join(' / ')}`);
  }
});
