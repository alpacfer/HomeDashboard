import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetDirector } from '../lib/street/camera.ts';
import { land } from '../lib/street/land.ts';
import { CUT, NORTH, SKEW } from '../lib/street/traffic.ts';
import { Subject, vehicle } from '../lib/street/camera/stage.ts';
import * as rigs from '../lib/street/camera/rigs.ts';
import { overhead } from '../lib/street/camera/rigs/above.ts';
import { chase, portrait, stroll } from '../lib/street/camera/rigs/behind.ts';
import { flapping, gull, lowpass } from '../lib/street/camera/rigs/flight.ts';
import { dash, eyes, seat } from '../lib/street/camera/rigs/inside.ts';
import { PASSENGER } from '../lib/street/camera/cabin.ts';
import { roof } from '../lib/street/camera/rigs/low.ts';
import { incident, stop } from '../lib/street/camera/rigs/tripod.ts';
import { pace, space, stages } from './helpers/street-stage.mjs';

const FRAME = 1 / 30;
const families = {
  behind: ['chase', 'lead', 'stroll', 'portrait'], inside: ['dash', 'bars', 'eyes', 'seat'], above: ['overhead', 'helicopter', 'swoop', 'soar'],
  flight: ['gull', 'lowpass', 'flake'], low: ['fender', 'roof', 'trackside'], tripod: ['incident', 'stop', 'sweep', 'drift'],
};
const names = Object.values(families).flat();

// A minute and a half of the real street, by a camera that only knows one shot. Fine
// weather and snow, since some shots are only for the one or the other.
function reel(seed, weather) {
  const crew = names.map((name) => ({ name, director: new StreetDirector(seed, name), frames: 0, walls: 0, vehicles: 0, buried: 0, top: 0, spin: 0 }));
  for (const stage of stages({ seed, seconds: 90, weather })) for (const film of crew) {
    const cue = film.director.frame(stage), camera = cue.moving?.camera;
    if (cue.next) film.director.cut(stage.t);
    if (cue.next || !camera || cue.shot !== film.name) { film.last = undefined; continue; }
    const { x, z, height } = camera, inCut = Math.abs(x - CUT.middle) < 15;
    film.frames++;
    assert.ok([x, z, height, camera.c, camera.s, camera.pitch].every(Number.isFinite), film.name);
    film.walls += space.stands(x, z, height);
    // Of a car that it is right in there is nothing to see.
    film.vehicles += !cue.moving.hide && !families.inside.includes(film.name) && vehicle(stage.actors, x, z, 0) + land(x, z) > height;
    film.buried += height < land(x, z) + (inCut ? CUT.floor : 0) + 0.2;
    if (film.last && !cue.fresh) {
      const { speed, turn } = pace(film.last, camera);
      film.top = Math.max(film.top, speed);
      film.spin = Math.max(film.spin, turn);
    }
    film.last = { ...camera };
  }
  return crew;
}
const reels = [reel(3, 'clear'), reel(0, 'snow')];

test('every way of filming finds something to film on the real street', () => {
  for (const name of names)
    assert.ok(reels.some((reel) => reel.find((film) => film.name === name).frames > 90), name);
});

test('no camera is under the ground, and hardly ever one in a wall or a car', () => {
  for (const reel of reels) for (const { name, frames, walls, vehicles, buried } of reel) {
    assert.equal(buried, 0, name);
    // The one on the handlebars is, for a moment, when somebody leans their bicycle against a house.
    assert.ok(walls <= frames * 0.05, name + ' in a wall ' + walls + ' of ' + frames);
    assert.ok(vehicles <= frames * 0.03, name + ' in a car ' + vehicles + ' of ' + frames);
  }
});

test('no camera leaps or whips round within a shot', () => {
  for (const reel of reels) for (const { name, top, spin } of reel) {
    assert.ok(top < 75, name + ' went ' + top.toFixed(0) + ' m/s');
    assert.ok(spin < 6, name + ' turned ' + spin.toFixed(1) + ' rad/s');
  }
});

const car = () => ({ key: 'car:1', kind: 'car', mesh: [], x: 0, z: 12, angle: 0, y: 0, length: 4.4, width: 1.8 });
const stage = (actors, t = 0) => ({ t, ahead: 0, actors, space, trips: [], now: 0, light: 'day' });

test('the driver, the passenger and the roof go with the car, and the chase comes after it', () => {
  const actor = car(), all = { dash, roof, chase, overhead };
  for (const [name, make] of Object.entries(all)) {
    actor.x = 0;
    const rig = make(new Subject(actor, 10, 0), 5);
    let picture;
    for (let i = 0; i < 60; i++) {
      actor.x = i / 3;
      picture = rig.at(stage([actor], i * FRAME), i * FRAME, i ? FRAME : 0);
      assert.ok(picture, name);
    }
    const { x, z, s } = picture.camera, away = Math.hypot(x - actor.x, z - actor.z);
    assert.ok(away < 14, name + ' ' + away);
    // Looking the way it goes: a camera looks along (-s, -c).
    assert.ok(name === 'chase' ? s < 0.3 : s < -0.8, name + ' looks back');
    assert.equal(picture.hide, name === 'dash' ? actor : undefined);
    // It is gone.
    assert.equal(rig.at(stage([], 2.1), 2.1, FRAME), undefined, name);
  }
});

test('straight down is straight down, from higher over whoever goes faster', () => {
  const heights = [3, 15].map((speed) => {
    const actor = car(), rig = overhead(new Subject(actor, speed, 0), 1);
    let picture;
    for (let i = 0; i < 150; i++) {
      actor.x = -60 + i * speed * FRAME;
      picture = rig.at(stage([actor], i * FRAME), i * FRAME, i ? FRAME : 0);
    }
    assert.ok(picture.camera.pitch > 1.35);
    return picture.camera.height;
  });
  assert.ok(heights[1] > heights[0] + 4, heights.join(' '));
});

test('a passenger sits still in the bus, by the windows of either side, and looks out and ahead', () => {
  const sides = new Set();
  for (const salt of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const bus = { ...car(), key: 'bus:1', kind: 'bus', length: 12, width: 2.7 }, rig = seat(new Subject(bus, 9, 0), salt);
    for (let i = 0; i < 90; i++) {
      bus.x = i * 9 * FRAME;
      const { camera, hide, overlay } = rig.at(stage([bus], i * FRAME), i * FRAME, i ? FRAME : 0), hand = overlay === 'seatRight' ? 1 : -1;
      sides.add(overlay);
      assert.equal(hide, bus);
      // The inside of the bus is drawn once, so nothing of this may change on the way.
      assert.ok(Math.abs(camera.x - bus.x - PASSENGER.x) < 0.05 && Math.abs(camera.z - bus.z - hand * PASSENGER.z) < 1e-6);
      assert.ok(-camera.s > 0.7 && -camera.c * hand > 0.5, 'looks ahead and out');
      assert.equal(camera.pitch, PASSENGER.pitch);
      assert.equal(camera.tele, PASSENGER.tele);
    }
  }
  assert.deepEqual([...sides].sort(), ['seatLeft', 'seatRight']);
});

// Where on the screen something is, from its middle.
const onScreen = ({ x, z, height, c, s, pitch }, actor) => {
  const dx = actor.x - x, dz = actor.z - z, dy = actor.y + land(actor.x, actor.z) - height, forward = -s * dx - c * dz;
  const depth = Math.cos(pitch) * forward - Math.sin(pitch) * dy;
  return { depth, x: (386 * (c * dx - s * dz)) / depth, y: (-386 * (Math.sin(pitch) * forward + Math.cos(pitch) * dy)) / depth };
};
test('the camera flies above every roof behind a gull that stays in the picture, and that flaps now and then', () => {
  let others = 0;
  for (const salt of [1, 7, 22, 91]) {
    const rig = gull(space, salt);
    let before;
    for (let age = 0; age < rig.length; age += FRAME) {
      const { camera, cast, overlay } = rig.at(stage([], age), age, age ? FRAME : 0), [bird, other] = cast;
      assert.ok(camera.height > space.roof(camera.x, camera.z) + 1, 'through a roof');
      assert.equal(overlay, undefined);
      for (const { x, y, z } of cast) assert.ok(y + land(x, z) > space.roof(x, z) + 0.4, 'a gull through a roof');
      others += !!other;
      // Clear of the board with the buses, which begins 88 rows below the middle.
      const at = onScreen(camera, bird);
      assert.ok(at.depth > 1.8 && at.depth < 3.4 && Math.abs(at.x) < 110 && at.y > 0 && at.y < 60, JSON.stringify(at));
      if (before) assert.ok(Math.hypot(at.x - before.x, at.y - before.y) < 6, 'it leaps');
      before = at;
    }
  }
  assert.ok(others);
  const beats = Array.from({ length: 46 }, (_, i) => flapping(i / 10));
  assert.ok(Math.max(...beats) > 0.6 && beats.filter((beat) => !beat).length > 20);
});

test('no gull flies to where there is nowhere to come from, and the camera takes another shot', () => {
  const far = { x: 19, z: -260 };
  for (const salt of [1, 7, 22, 91]) assert.equal(gull(space, salt, far).at(stage([], 0), 0, 0), undefined);
});

test('the way along the motorway goes under both bridges', () => {
  for (const salt of [2, 5, 9, 16]) {
    const rig = lowpass(salt), under = [NORTH, CUT.middle * SKEW], met = new Set();
    for (let age = 0; age < rig.length; age += FRAME) {
      const { x, z, height } = rig.at(stage([], age), age, age ? FRAME : 0).camera;
      under.forEach((bridge, i) => {
        if (Math.abs(z - bridge) > 6) return;
        met.add(i);
        assert.ok(height < land(x, z) - 2 && height > land(x, z) + CUT.floor + 1, 'bridge ' + i);
      });
    }
    assert.equal(met.size, 2);
  }
});

test('a crash is seen from close by, and the camera looks at it', () => {
  const at = { x: 6, z: 9 };
  const rig = incident(at, 4), wreck = { ...car(), ...at };
  for (let i = 0; i < 240; i++) {
    const { camera: { x, z, s, c } } = rig.at(stage([wreck], i * FRAME), i * FRAME, i ? FRAME : 0), far = Math.hypot(at.x - x, at.z - z);
    assert.ok(far < 18 && (-s * (at.x - x) - c * (at.z - z)) / far > 0.98);
  }
  // Nobody looks at an empty road for long.
  let more = 0;
  while (rig.at(stage([], 8 + more * FRAME), 8 + more * FRAME, FRAME)) assert.ok(++more < 60);
});

// Somebody on foot in the open, who walks east for two seconds and then goes in at a door.
const person = (look = 3) => ({ key: 'person:1', kind: 'walker', mesh: [], look, step: 0, x: 0, z: 12, angle: 0, y: 0.15, length: 0.44, width: 0.5 });
function goesIn(make) {
  const actor = person(), rig = make(new Subject(actor, 1.3, 0), 3), pictures = [];
  for (let i = 0; i < 240; i++) {
    actor.x = i * 1.3 * FRAME;
    actor.guided = i > 60;
    const picture = rig.at(stage(i < 90 ? [actor] : [], i * FRAME), i * FRAME, i ? FRAME : 0);
    if (!picture) break;
    pictures.push(picture.camera);
  }
  return pictures;
}
test('no camera goes in at a door: their own eyes close, and the others see them off', () => {
  const own = goesIn(eyes).length;
  assert.ok(own > 60 && own < 75, 'their own eyes ' + own);
  for (const make of [stroll, portrait]) {
    const pictures = goesIn(make), { x, z } = pictures[61], last = pictures.at(-1);
    // A moment longer than they are there, from where it was, and looking after them.
    assert.ok(pictures.length > 95 && pictures.length < 130, make.name + ' ' + pictures.length);
    assert.ok(Math.hypot(last.x - x, last.z - z) < 0.1, make.name + ' came along');
    const dx = 89 * 1.3 * FRAME - last.x, dz = 12 - last.z;
    assert.ok((-last.s * dx - last.c * dz) / Math.hypot(dx, dz) > 0.95, make.name + ' looks elsewhere');
  }
});

test('a child sees the street from lower down, and nobody looks at the back of a head', () => {
  const height = (look) => eyes(new Subject(person(look), 1.3, 0), 3).at(stage([person(look)]), 0, 0).camera.height;
  assert.ok(height(3) - height(57) > 0.35 && height(57) > height(56), [3, 57, 56].map(height).join(' '));
  const other = { ...person(4), key: 'person:2', x: 1 };
  assert.equal(eyes(new Subject(person(), 1.3, 0), 3).at(stage([person(), other]), 0, 0), undefined);
});

test('a bus is met at its stop', () => {
  for (const stageOf of stages({ seconds: 40 })) {
    const trip = stageOf.trips.find((trip) => (trip.departure ?? trip.due) - stageOf.now < 15000);
    if (!trip) continue;
    const { camera } = stop(trip, 1).at(stageOf, 0, 0);
    assert.ok(camera.height > land(camera.x, camera.z) + 2);
    return;
  }
  assert.fail('no bus came');
});

test('the way in names every shot', () => {
  for (const name of names) assert.equal(typeof rigs[name], 'function', name);
});
