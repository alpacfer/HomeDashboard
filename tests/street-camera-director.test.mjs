import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetDirector } from '../lib/street/camera.ts';
import { Scout } from '../lib/street/camera/stories.ts';
import { viewpoints } from '../lib/street/camera/viewpoints.ts';
import { RUN } from '../lib/street/events.ts';
import { POSE } from '../lib/street/who.ts';
import { space, stages } from './helpers/street-stage.mjs';

const FRAME = 1 / 30;
const stage = (actors, t, more) => ({ t, ahead: 0, actors, space, trips: [], now: 0, light: 'day', ...more });

// Every take of a director on the real street: what, for how long, and of whom.
function watch(options, director = new StreetDirector(options.seed), rolling = true, meddle) {
  const takes = [];
  let was;
  for (const each of stages(options)) {
    const at = meddle ? meddle(each) : each, cue = director.frame(at, rolling);
    // The view takes a moment to make a still shot.
    const due = cue.next && (was ? (was.waits = (was.waits ?? 0) + 1) > 14 : true);
    if (cue.fresh || due) {
      if (due) director.cut(at.t);
      if (was) was.end = at.t;
      takes.push((was = { shot: due ? 'still' : cue.shot, began: at.t, end: at.t }));
    }
    was.end = at.t;
    // The camera as it was last, since it may have come from another shot.
    was.camera = (cue.moving ?? cue.next)?.camera ?? was.camera;
  }
  return takes;
}
const lasts = ({ began, end }) => end - began;

test('a session is many kinds of shot, never the same twice in a row, with a rest now and then', () => {
  for (const seed of [1, 7]) {
    const takes = watch({ seed, seconds: 420 }), shots = takes.map(({ shot }) => shot);
    assert.ok(new Set(shots).size >= 14, [...new Set(shots)].join(' '));
    shots.forEach((shot, i) => assert.ok(!i || shot !== shots[i - 1], shot + ' twice'));
    const rests = takes.slice(1, -1).filter(({ shot }) => shot === 'still');
    assert.ok(rests.length >= 5 && rests.length < takes.length * 0.45);
    for (const rest of rests) assert.ok(lasts(rest) < 17);
    const usual = takes.map(lasts).toSorted((a, b) => a - b)[takes.length >> 1];
    assert.ok(usual > 7 && usual < 17, 'a shot of ' + usual.toFixed(1) + ' s');
    // Somebody may go in at a door as soon as the camera has found them.
    assert.ok(takes.slice(0, -1).filter((take) => lasts(take) < 2.4).length < takes.length * 0.07, 'cut to pieces');
  }
});

test('the same session is filmed the same way twice, and another one in another way', () => {
  const list = (seed) => watch({ seed: 2, seconds: 100 }, new StreetDirector(seed)).map(({ shot, began }) => shot + began.toFixed(2)).join(' ');
  assert.equal(list(5), list(5));
  assert.notEqual(list(5), list(6));
});

test('a crash cuts in, is seen from close by, and is not told twice', () => {
  // Whatever else is on at that moment.
  for (const seed of [4, 5, 6, 8]) {
    const impact = { time: 24, speed: 7, x: 6, z: 9, angle: 0, a: 'car:1', b: 'car:2' };
    const takes = watch({ seed, seconds: 45 }, undefined, true, (at) => ({ ...at, impact: at.t >= 24 ? impact : undefined }));
    const crash = takes.filter(({ shot, began }) => shot === 'incident' && began > 23);
    assert.equal(crash.length, 1, 'seed ' + seed);
    assert.ok(crash[0].began - 24 < 4, 'after ' + (crash[0].began - 24));
    assert.ok(Math.hypot(crash[0].camera.x - 6, crash[0].camera.z - 9) < 24);
  }
});

test('without moving pictures the still shots stay for long, and move not at all', () => {
  const director = new StreetDirector(), seen = new Set();
  const car = { key: 'stream:solo', x: 0, z: -30, angle: Math.PI / 2, kind: 'car', y: 0.1 };
  let last, since = 0;
  for (let i = 0; i < 1800; i++) {
    const t = i / 2, impact = { time: t, speed: 5, x: 20, z: 20, angle: 0, a: 'other', b: 'pole' };
    car.z = -30 + (t % 60);
    const cue = director.frame(stage([car], t, { impact }), false);
    assert.equal(cue.moving, undefined);
    if (!cue.next) continue;
    if (last) assert.ok(t - since >= 36 && t - since <= 63, 'after ' + (t - since));
    assert.notDeepEqual(cue.next.camera, last);
    last = cue.next.camera;
    since = t;
    seen.add(JSON.stringify(last));
    director.cut(t);
  }
  assert.ok(seen.size >= 12 && seen.size <= viewpoints.length);
});

test('a shot asked for by name is the only one that moves', () => {
  const shots = new Set(watch({ seed: 1, seconds: 60 }, new StreetDirector(1, 'chase')).map(({ shot }) => shot));
  assert.deepEqual([...shots].filter((shot) => shot !== 'still'), ['chase']);
});

test('a clock that jumps begins a new session', () => {
  const director = new StreetDirector(3);
  let first;
  for (const at of stages({ seed: 3, seconds: 12 })) first = director.frame(at).moving ?? first;
  const cue = director.frame(stage([], 9000), true);
  assert.ok(first);
  assert.ok(cue.fresh || cue.next, 'the old shot goes on');
});

// A scout who has watched `actor` move for a second.
function scouted(actor, more) {
  const scout = new Scout(), { vx = 0, vz = 0 } = actor;
  let at;
  for (let i = 0; i <= 30; i++) scout.look((at = stage([{ ...actor, x: actor.x + vx * i * FRAME, z: actor.z + vz * i * FRAME }, ...(more ?? [])], i * FRAME)));
  return [scout, at];
}

test('the ramp is worth a shot when somebody will fly, and not when they roll or are stuck', () => {
  const ramp = { key: 'ramp', x: 0, z: 0, angle: 0 }, car = { key: 'car:1', kind: 'car', x: -30, z: 0, angle: 0, vx: 9, y: 0, length: 4 };
  const called = (actor, ...more) => {
    const [scout, at] = scouted(actor, [ramp, ...more]);
    return scout.urgent(at).some(({ rig, hot }) => rig === 'jump' && hot);
  };
  assert.equal(called(car), true);
  assert.equal(called({ ...car, vx: 4 }), false);
  // In the other direction, or in another lane.
  assert.equal(called({ ...car, x: 10, vx: -9 }), false);
  assert.equal(called({ ...car, z: 5 }), false);
  assert.equal(called(car, { ...car, key: 'car:2', x: RUN - 2 }), false, 'somebody stands on it');
});

test('a siren is worth more than a car, and the sky is left alone when it hides', () => {
  const car = { key: 'car:1', kind: 'car', x: 0, z: 10, angle: 0, vx: 9, y: 0, length: 4, width: 1.8 };
  const heat = (actor) => {
    const [scout, at] = scouted(actor);
    return Math.max(...scout.offers(at).filter(({ about }) => about === actor.key).map((offer) => offer.heat));
  };
  assert.ok(heat({ ...car, service: 'police', urgent: true }) > heat(car) + 30);
  const [scout, at] = scouted(car), rigs = (weather) => scout.offers({ ...at, weather }).map(({ rig }) => rig);
  assert.ok(rigs('clear').includes('gull') && !rigs('fog').includes('gull'));
  assert.ok(rigs('snow').includes('flake') && !rigs('clear').includes('flake'));
});

test('those who talk, eat or help are worth a look, and those in a door are left alone', () => {
  const somebody = { key: 'person:1', kind: 'walker', x: 2, z: 2, angle: 0, vx: 0, y: 0, look: 3, step: POSE.stand };
  const about = (more) => {
    const [scout, at] = scouted({ ...somebody, ...more });
    return Object.fromEntries(scout.offers(at).filter(({ about }) => /person|officer/.test(about)).map(({ rig, heat }) => [rig, heat]));
  };
  assert.deepEqual(about({}), {});
  for (const step of [POSE.listen, POSE.tell, POSE.wave, POSE.eat, POSE.sit]) assert.deepEqual(Object.keys(about({ step })), ['portrait'], String(step));
  assert.ok(about({ key: 'officer:9', step: 9, look: undefined }).portrait > about({ step: POSE.tell }).portrait);
  const walks = about({ vx: 1.3, step: 2 });
  assert.deepEqual(Object.keys(walks).sort(), ['eyes', 'portrait', 'stroll']);
  assert.ok(about({ vx: 1.3, step: POSE.box + 2 }).stroll > walks.stroll);
  assert.deepEqual(about({ vx: 1.3, step: 2, guided: true }), {});
});

test('nobody is filmed who has gone, though their body is used again', () => {
  const actor = { key: 'walker:1', kind: 'walker', x: 2, z: 2, angle: 0, y: 0 }, [scout, at] = scouted({ ...actor, vx: 1.2 });
  assert.ok(scout.offers(at).some(({ about }) => about === 'walker:1'));
  Object.assign(at.actors[0], { key: 'walker:2' });
  assert.ok(!scout.offers(at).some(({ about }) => about === 'walker:1'));
});
