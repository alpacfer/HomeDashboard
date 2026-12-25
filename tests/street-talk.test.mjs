import test from 'node:test';
import assert from 'node:assert/strict';
import { DO } from '../lib/street/people/person.ts';
import { Talks } from '../lib/street/talk.ts';
import { StreetDirector } from '../lib/street/camera.ts';
import { populationOf } from '../lib/street/model.ts';
import { Street, streetDemo } from '../lib/street/street.ts';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { POSE } from '../lib/street/who.ts';
import { space } from './helpers/street-stage.mjs';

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

// A session in which two of them stop to talk while the camera is free: not every one has that.
test('on the real street a camera goes to two who talk, and stays until they have finished', () => {
  const START = Date.parse('2026-12-19T14:30:25Z'), street = new Street(4, true, true), director = new StreetDirector(4), talks = new Talks(4), shots = new Set();
  talks.voices.often = true;
  let transit, whole = 0, cut = 0, was;
  for (let i = 0; i < 170 * 30; i++) {
    const t = i / 30, now = START + t * 1000;
    if (!transit || now - transit.generatedAt > 110000) transit = streetDemo(demoTransitData(now));
    const { actors } = street.advance({ seconds: t, now, time: now, weather: null, transit, light: 'day' }), population = populationOf(street.physics), { list, scene } = population;
    const cue = director.frame({ t, ahead: 1 / 6, actors, space, impact: street.physics.impact, trips: street.trips, now, light: 'day', weather: 'clear', chats: talks.chats(list), company: talks.company(list), talking: talks.talking }, true);
    if (cue.next) director.cut(t);
    const { about, camera } = cue.moving ?? cue.next ?? {};
    talks.step({ t, actors, about, night: false, weather: 'clear' }, camera, population);
    const { talk } = scene;
    if (talk) {
      shots.add(cue.shot);
      // Whoever has the word is with the other one, and moves their hands.
      const [a, b] = [list[talk.speaker], list[talk.listener]];
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 6.5);
      // They hear of it a moment later.
      if (was?.speaker === talk.speaker && a.state === DO.chat && b.state === DO.chat && t < talk.until - 1.5 && t - a.since > 0.2) assert.ok(a.pose === POSE.tell && b.pose === POSE.listen, `${a.pose} and ${b.pose} at ${t}`);
    }
    if (was && !talk) {
      if (was.last) whole++;
      else cut++;
    }
    was = talk && { ...talk };
  }
  assert.ok(whole >= 1 && !cut, `${whole} whole and ${cut} cut short`);
  assert.ok(shots.has('gossip') || shots.has('confidant'), [...shots].join(' '));
});
