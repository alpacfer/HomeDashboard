import test from 'node:test';
import assert from 'node:assert/strict';
import { DO } from '../lib/street/people/person.ts';
import { Talks } from '../lib/street/talk.ts';
import { lasts } from '../lib/street/talk/words.ts';
import { FPS, openStreet } from '../scripts/lib/street-play.mjs';

const person = (index, more) => ({ index, who: 0, circle: 1, x: index, z: 0, state: DO.walk, leader: -1, follower: -1, friend: -1, since: 0, until: 0, body: { key: 'person:' + index }, ...more });

test('nobody is looked for while there is nothing to be heard', () => {
  const talks = new Talks(0), chat = { state: DO.chat, since: 1, until: 200 };
  const people = [person(0, { ...chat, friend: 1 }), person(1, { ...chat, friend: 0 }), person(2, { follower: 3 }), person(3, { leader: 2 })];
  const step = (t) => talks.step({ t, actors: [], night: false }, undefined, { list: people, scene: {} });
  step(0);
  step(1);
  assert.deepEqual([talks.chats(people).length, talks.company(people).size], [0, 0]);
  for (let t = 1; t < 40; t += 0.5) step(t);
  assert.deepEqual(talks.chats(people), [{ a: 'person:0', b: 'person:1', since: 1, until: 200 }]);
  assert.deepEqual([...talks.company(people)], ['person:2', 'person:3']);
});

// The film as it is on the page, without the pictures.
test('on the real street whatever is said is said to a camera that has come for it, and to the end', async () => {
  const play = await openStreet({ seed: 4, light: 'day', weather: 'clear' }), { street: { talks } } = play, lines = [];
  let was;
  talks.voices.often = true;
  for (let i = 0; i < 240 * FPS; i++) {
    play.advance(i / FPS);
    const { speech } = talks.voices;
    if (speech && speech.line !== was?.line) lines.push({ line: speech.line, age: 0 });
    if (speech) lines.at(-1).age = speech.age;
    was = speech;
  }
  assert.ok(lines.length > 6, 'only ' + lines.length);
  // All but the one that is on when we stop looking.
  for (const { line, age } of lines.slice(0, -1)) assert.ok(age > lasts(line, true) - 0.2, `${age.toFixed(1)} of ${lasts(line, true).toFixed(1)}`);
});
