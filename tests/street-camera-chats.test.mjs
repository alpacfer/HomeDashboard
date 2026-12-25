import test from 'node:test';
import assert from 'node:assert/strict';
import { chatOffers } from '../lib/street/camera/chats.ts';
import { confidant, gossip } from '../lib/street/camera/rigs.ts';
import { Subject } from '../lib/street/camera/stage.ts';
import { headOf } from '../lib/street/talk/place.ts';
import { pace, space } from './helpers/street-stage.mjs';

const FRAME = 1 / 30;
// Two on the pavement in front of the shops, an arm's length from each other.
const two = (gap = 0.95) => [0, 1].map((i) => ({ key: 'person:' + i, kind: 'walker', mesh: [], x: -12 + i * gap, z: -21, y: 0.15, angle: i * Math.PI, step: 0, look: i, length: 0.44, width: 0.5 }));
const stage = (actors, more) => ({ t: 10, ahead: 0, actors, space, trips: [], now: 0, light: 'day', ...more });
const chat = { a: 'person:0', b: 'person:1', since: 8, until: 20 };
const offered = (more) => {
  const offers = [];
  chatOffers(stage(two(), { chats: [chat], ...more }), offers, () => undefined);
  return offers;
};

test('two who talk are worth going to at once: from the side, or as either of them', () => {
  const offers = offered();
  assert.deepEqual(offers.map(({ rig }) => rig), ['gossip', 'confidant', 'confidant']);
  assert.ok(offers.every(({ hot, about }) => hot && about === offers[0].about));
  const whose = offers.slice(1).map(({ make }) => make(1).subject.actor.key);
  assert.deepEqual(whose, ['person:0', 'person:1']);
});

test('not when they are about to part, or one of them is gone already', () => {
  assert.equal(offered({ t: 18 }).length, 0);
  assert.equal(offered({ actors: two().slice(1) }).length, 0);
  assert.equal(offered({ chats: undefined }).length, 0);
});

// Runs a shot for as long as it goes on, and gives every picture of it.
function film(make, salt, seconds, meddle) {
  const actors = two(), rig = make(new Subject(actors[0]), new Subject(actors[1]), salt), pictures = [];
  for (let i = 0; i < seconds / FRAME; i++) {
    const age = i * FRAME;
    meddle?.(actors, age);
    const picture = rig.at(stage(actors, { t: 10 + age }), age, i ? FRAME : 0);
    if (!picture) break;
    pictures.push(picture);
  }
  return { actors, pictures };
}

test('both of them are in the picture from the side, with room above their heads', () => {
  let some = 0;
  for (let salt = 0; salt < 8; salt++) {
    const { actors, pictures } = film(gossip, salt, 12);
    some += pictures.length > 300;
    for (const { camera } of pictures) for (const actor of actors) {
      const { x, y, far } = headOf(actor, camera);
      assert.ok(far > 2 && x > 60 && x < 260 && y > 45 && y < 110, `${x.toFixed(0)}, ${y.toFixed(0)} at ${far.toFixed(1)} m`);
    }
  }
  assert.ok(some > 5, some + ' of 8');
});

test('through the eyes of the other one a face is far enough away to be whole', () => {
  let some = 0;
  for (let salt = 0; salt < 8; salt++) {
    const { actors, pictures } = film(confidant, salt, 8);
    some += pictures.length > 200;
    for (const { camera, hide } of pictures) {
      const { x, y, far } = headOf(actors[1], camera);
      assert.equal(hide, actors[0]);
      assert.ok(far > 1.6, far + ' m');
      assert.ok(Math.abs(x - 160) < 8 && y > 8 && y < 70, `${x}, ${y}`);
    }
  }
  assert.ok(some > 5, some + ' of 8');
});

test('when they part it is over, but not for one step back', () => {
  for (const make of [gossip, confidant]) {
    const apart = (from) => (actors, age) => { actors[1].x = -11.05 + Math.max(0, age - 2) * from; };
    assert.ok(film(make, 1, 12, apart(1.4)).pictures.length < 6 / FRAME);
    assert.ok(film(make, 1, 8, apart(0.1)).pictures.length > 7.9 / FRAME);
  }
});

test('when they pass each other or go on side by side the camera does not whip round', () => {
  for (const make of [gossip, confidant]) {
    // One goes round the other in a second, and later both walk off the same way.
    const { pictures } = film(make, 2, 12, (actors, age) => {
      const turn = Math.PI * Math.min(1, Math.max(0, age - 1)), off = 1.3 * Math.max(0, age - 4);
      Object.assign(actors[0], { x: -11.5 - 0.5 * Math.cos(turn) - off, z: -21 + 0.5 * Math.sin(turn) });
      Object.assign(actors[1], { x: -11.5 + 0.5 * Math.cos(turn) - off, z: -21 - 0.5 * Math.sin(turn) });
    });
    assert.ok(pictures.length > 1 / FRAME && pictures.length < 7 / FRAME, pictures.length + '');
    pictures.slice(1).forEach(({ camera }, i) => assert.ok(pace(pictures[i].camera, camera).turn < 4, pace(pictures[i].camera, camera).turn.toFixed(1)));
  }
});
