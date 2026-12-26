import test from 'node:test';
import assert from 'node:assert/strict';
import { DO } from '../lib/street/people/person.ts';
import { places } from '../lib/street/people/places.ts';
import { Voices } from '../lib/street/talk/voices.ts';

const STEP = 0.1;
// Where they are going, and that is a long way off.
const goal = places.findIndex(({ x, z }) => Math.hypot(x, z) > 60);
const person = (index, more) => ({ goal, leg: 0, count: 0, index, who: 0, circle: 1, x: index, z: 0, state: DO.walk, leader: -1, follower: -1, friend: -1, since: 0, until: 0, body: { key: 'person:' + index }, ...more });
const actor = ({ body, x, z }) => ({ key: body.key, kind: 'walker', look: 0, step: 0, x, z });

// Plays so many seconds, and says what was heard: when, by whom, and what.
function hear(voices, seconds, people, { from = 0, about = () => 'person:0', far, ready, floor, each } = {}) {
  const heard = [];
  for (let i = 0; i <= seconds / STEP; i++) {
    const t = from + i * STEP;
    each?.(t);
    voices.step({ t, about: about(t), far: far?.(t), ready: ready?.(t), actors: people.map(actor), people, night: false, weather: 'clear', floor });
    const { speech } = voices;
    if (speech && speech.line !== heard.at(-1)?.line) heard.push({ t, ...speech });
  }
  return heard;
}

test('one thought about every two minutes, and never two that are the same', () => {
  const heard = hear(new Voices(3), 3600, [person(0)]);
  assert.ok(heard.length > 24 && heard.length < 38, heard.length + ' in an hour');
  assert.equal(new Set(heard.map(({ line }) => line)).size, heard.length);
  heard.slice(1).forEach(({ t }, i) => assert.ok(t - heard[i].t > 90, `${t - heard[i].t} s after the last one`));
  assert.ok(heard[0].t > 30 && heard[0].t < 70);
  assert.ok(heard.some(({ kind }) => kind === 'think'));
});

test('whoever is far off or not in the shot says nothing', () => {
  assert.equal(hear(new Voices(1), 300, [person(0)], { far: () => true }).length, 0);
  assert.equal(hear(new Voices(1), 300, [person(0)], { about: () => undefined }).length, 0);
});

test('a thought that a cut has ended is not made up for by the next one', () => {
  const voices = new Voices(2), people = [person(0), person(1, { x: 50 })];
  let cut = Infinity;
  const heard = hear(voices, 240, people, { about: (t) => { if (voices.speech && cut === Infinity) cut = t + 1; return t > cut ? 'person:1' : 'person:0'; } });
  assert.ok(heard[1].t - heard[0].t > 90);
});

test('two who are out together have a dialog, by turns, and it comes before any thought', () => {
  const people = [person(0, { follower: 1 }), person(1, { leader: 0 })], heard = hear(new Voices(5), 60, people);
  assert.ok(heard.length > 1);
  assert.ok(heard.every(({ kind, who }, i) => kind === 'say' && who === heard[i % 2].who));
  assert.notEqual(heard[0].who, heard[1].who);
  assert.ok(heard[0].t < 37, 'from ' + heard[0].t);
});

test('two who have stopped are held until all has been said, and then wave', () => {
  const pair = { state: DO.chat, since: 30, until: 60 }, people = [person(0, { ...pair, friend: 1 }), person(1, { ...pair, friend: 0 })], floor = {}, held = [];
  const voices = new Voices(4), heard = hear(voices, 60, people, { floor, each: () => { if (floor.talk) held.push({ ...floor.talk }); } });
  assert.ok(voices.speech === undefined && heard.length > 1);
  assert.ok(held.some(({ last }) => !last) && held.at(-1).last);
  assert.equal(floor.talk, undefined);
  for (const { speaker, listener } of held) assert.equal(speaker + listener, 1);
  // Of the same chat there is nothing more to come.
  assert.equal(voices.listens, false);
});

test('a dialog ends when one of them is knocked over, or goes away: then what has been begun is read to the end', () => {
  for (const [gone, more] of [[{ state: DO.hurt }, 0.7], [{ x: 40 }, 9]]) {
    const people = [person(0, { follower: 1 }), person(1, { leader: 0 })], floor = {}, voices = new Voices(5);
    let since, line, until;
    hear(voices, 60, people, { floor, each: (t) => {
      const { speech } = voices;
      if (speech && !since) [since, line] = [t, speech.line];
      if (since && t > since + 0.5) Object.assign(people[1], gone);
      if (speech) until = t;
      if (speech) assert.equal(speech.line, line, 'they went on');
    } });
    assert.ok(since && until - since < more + 0.2 && (more < 1 || until - since > 1.5), `${since} to ${until}`);
    assert.equal(floor.talk, undefined);
    assert.equal(voices.speech, undefined);
  }
});

test('the camera is asked to look for a chat only when one is due, and to stay for the end of it', () => {
  const voices = new Voices(5), people = [person(0, { follower: 1 }), person(1, { leader: 0 })], seen = [];
  hear(voices, 60, people, { each: (t) => seen.push([t, voices.listens, voices.talking]) });
  assert.ok(seen.filter(([t]) => t < 14).every(([, listens]) => !listens));
  assert.ok(seen.some(([, , talking]) => talking));
  assert.ok(seen.every(([, listens, talking]) => !(listens && talking)));
});

test('nobody begins to speak on their doorstep, and whoever goes in at the door has finished', () => {
  const near = person(0, { leg: 0, count: 1 });
  Object.assign(near, { goal: 0, x: places[0].x + 2, z: places[0].z });
  assert.equal(hear(new Voices(3), 200, [near]).length, 0);
  const voices = new Voices(3), p = person(0, { x: 900 });
  let since;
  hear(voices, 90, [p], { each: (t) => { if (voices.speech && !since) since = t; if (since && t > since + 0.5) p.state = DO.enter; } });
  assert.ok(since);
  assert.equal(voices.speech, undefined);
});
