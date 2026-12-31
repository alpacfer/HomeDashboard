// The parts under `npm run street:profile` and `npm run street:look`: what they make of the
// samples of a profiler, of a stack and of a picture. And the one street that they, the
// bench and the scans all play.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apart, endOf, linesOf, listing, partOf, shares, slowest, treeOf, within } from '../scripts/lib/profile.mjs';
import { onDevice, verdict } from '../scripts/lib/device.mjs';
import { busyNote } from '../scripts/lib/quiet.mjs';
import { brief, callers, extents, makersOf, Probe, rememberMakers, traces } from '../scripts/lib/street-pick.mjs';
import { FPS, openStreet } from '../scripts/lib/street-play.mjs';
import { nearestOn, pierces } from '../scripts/lib/street-walls.mjs';
import { StreetCadence } from '../lib/street/pace.ts';
import { Projector, Reel } from '../lib/street/reel.ts';
import * as actors from '../lib/street/render/actors.ts';
import { Lens } from '../lib/street/render/lens.ts';
import { Model } from '../lib/street/render/mesh.ts';
import { packOf } from '../lib/street/render/pack.ts';
import * as rasters from '../lib/street/render/raster.ts';
import { atmosphere } from '../lib/street/weather.ts';

// A profile as V8 gives it: `main` calls `paint`, which sorts and is collected after.
const node = (id, functionName, url, lineNumber, children = [], positionTicks) =>
  ({ id, callFrame: { functionName, url, lineNumber, columnNumber: 0 }, children, positionTicks });
const profile = {
  startTime: 1000,
  nodes: [
    node(1, '(root)', '', -1, [2]), node(2, 'main', 'file:///a.ts', 0, [3, 5]),
    node(3, 'paint', 'file:///lib/street/render/sky.ts', 9, [4, 6], [{ line: 11, ticks: 2 }, { line: 40, ticks: 1 }]), node(4, 'sort', '', -1), node(5, '(idle)', '', -1),
    node(6, '(garbage collector)', '', -1),
  ],
  samples: [2, 3, 3, 4, 5, 6, 3], timeDeltas: [10, 100, 100, 50, 500, 30, 100],
};
const place = (url, line) => ({ file: url.replace('file:///', ''), line });

test('time counts for the function it was spent in, and what is built in for whoever called it', () => {
  const { total, parts, functions } = shares(treeOf(profile), place), paint = functions.find(({ name }) => name === 'paint');
  assert.equal(total, 390);
  assert.deepEqual([paint.self, paint.total, paint.line], [350, 380, 10]);
  assert.equal(functions.find(({ name }) => name === 'main').total, 390);
  assert.deepEqual(parts, [['render/sky', 350], ['garbage collector', 30], ['outside', 10]]);
});

test('only the chosen moments count, by the clock of the profiler', () => {
  // The first 210 microseconds: `main` and two of `paint`.
  assert.equal(shares(treeOf(profile, (at) => at <= 1210), place).total, 210);
  assert.equal(apart(profile, 'paint', 1050), 60);
  assert.throws(() => apart(profile, 'nobody', 0), /never saw nobody/);
  const frames = [[0, 10], [10, 40], [40, 45], [45, 70]], chosen = slowest(frames, 0.5);
  assert.deepEqual(chosen, [[10, 40], [45, 70]]);
  const inside = within(chosen);
  assert.deepEqual([5, 12, 41, 50, 90].map(inside), [false, true, false, true, false]);
});

test('a line of a function that V8 has built in is not taken for one of its own', () => {
  const lines = linesOf(treeOf(profile), 'paint', place), source = ['', 'x', 'class A {', '  one() {', '    if (a) {', '    }', '    b();', '  }', '  two() {}', '}'];
  assert.deepEqual(lines.map(({ start, line, self }) => [start, line, Math.round(self)]), [[10, 11, 200], [10, 40, 100]]);
  assert.deepEqual([4, 5, 3].map((start) => endOf(source, start)), [8, 6, 10]);
  assert.equal(endOf(['one', '  two', 'three'], 1), 2);
  const shown = listing(source, (line) => ({ 2: 7, 9: 3 })[line] ?? 0, 5, 0);
  assert.deepEqual(shown.map((text) => text.trim()), ['7 *    2  x', '...', '3      9    two() {}']);
});

test('a file belongs to a part of the engine, also in an older version of it', () => {
  const parts = { 'lib/street/physics/cars/pilot.ts': 'physics/cars', 'lib/street/render/plates/light.ts': 'render/plates', '.cache/versions/0123456789ab/lib/street/render/view.ts': 'render/view',
    'lib/street/people.ts': 'people', 'lib/shared/pixel.ts': 'shared', 'scripts/a.mjs': 'outside' };
  for (const [file, part] of Object.entries(parts)) assert.equal(partOf(file), part, file);
});

test('a computer with other things to do is said to be busy', () => {
  assert.match(busyNote(9, 10), /busy/);
  assert.ok(!busyNote(2, 10));
});

test('a stack says who of ours asked for a face, and leaves out how a wall is made of faces', () => {
  const stack = ['Error', '    at Model.face (/home/x/lib/street/render/mesh.ts:150:3)', '    at Module.roof (file:///home/x/lib/street/model/building.ts:88:5)',
    '    at /home/x/lib/street/model/town.ts:12:7', '    at node:internal/process:3:1', '    at run (/home/x/scripts/a.mjs:4:1)', '    at other (/usr/lib/thing.js:1:1)'].join('\n');
  assert.deepEqual(callers(stack, '/home/x'), [
    { name: 'roof', file: 'lib/street/model/building.ts', line: 88 }, { name: '(the file itself)', file: 'lib/street/model/town.ts', line: 12 },
  ]);
});

test('the face at a pixel is found again among all of them, and knows who made it', async () => {
  await rememberMakers();
  const mesh = [], m = new Model(mesh);
  for (let i = 0; i < 40; i++) m.wall(-20, 0, -10 - i, 40, 1 + i * 0.4, 0x336699);
  const lens = new Lens(1), probe = new Probe({ ...actors, packOf }, rasters, lens, new rasters.Shades(atmosphere('clear', 'day')), 1000);
  lens.aim({ x: 0, z: 0, height: 1.5, c: 1, s: 0, angle: 0, pitch: 0 });
  // Below the first wall, over so many of them, and over all: by the height of the walls.
  assert.deepEqual([359, 170, 120, 100, 0].map((row) => probe.face(mesh, row * 640 + 320)), [-1, 2, 9, 14, -1]);
  const symbols = Object.getOwnPropertySymbols(mesh[0]);
  assert.equal(symbols.length, 1);
  // A copy of a face says the same as the face.
  assert.equal({ ...mesh[0] }[symbols[0]], mesh[0][symbols[0]]);
  assert.deepEqual(makersOf({}), []);
});

test('everybody in a picture of numbers has a box, and nought is nobody', () => {
  const found = extents([0, 2, 0, 0, 0, 2, 2, 5, 0, 0, 0, 0], 4);
  assert.deepEqual([...found], [[2, { pixels: 3, west: 1, east: 2, top: 0, bottom: 1 }], [5, { pixels: 1, west: 3, east: 3, top: 1, bottom: 1 }]]);
});

test('whoever thinks for somebody is found, with the way there, however things point at each other', () => {
  const driver = { key: 'car:1', speed: 3 }, body = { key: 'car:1', driver };
  driver.state = body;
  const known = { fleet: { drivers: [{ key: 'car:0' }, driver] }, states: new Map([['car:1', body]]) };
  // The shortest way first.
  assert.deepEqual(traces(known, 'car:1').map(({ path }) => path), ['states.get("car:1")', 'fleet.drivers[1]']);
  assert.deepEqual(traces(known, 'car:9'), []);
});

test('what is printed of a thing is short, whatever is in it', () => {
  assert.equal(brief({ x: 1.23456, name: 'a', none: undefined, act() {}, far: { key: 'k', deep: {} }, list: [1, 2] }), "{ x: 1.235, name: 'a', far: { 'k' }, list: [1, 2] }");
  assert.equal(brief([{ points: [] }, { points: [] }]), 'mesh of 2 faces');
  assert.equal(brief(new Float32Array(9)), 'Float32Array(9)');
  assert.match(brief(Array.from({ length: 30 }, (_, i) => i)), /11, \.\.\. 30 in all\]$/);
  assert.equal(brief(null), 'null');
});

test('the same options are the same street, and the seed is another one', async () => {
  const where = async (options) => {
    const play = await openStreet(options);
    let world;
    for (let i = 0; i < 2 * FPS; i++) world = play.advance(i / FPS);
    return world.actors.filter(({ key }) => key).map(({ key, x, z }) => [key, x, z]);
  };
  const [one, same, other] = [await where({ weather: 'snow' }), await where({ weather: 'snow' }), await where({ weather: 'snow', seed: 5 })];
  assert.ok(one.length > 20);
  assert.deepEqual(one, same);
  assert.notDeepEqual(one, other);
});

// A street that costs what it is told to, at the full size and at the small one.
async function device(slower, cost, seconds = 40) {
  let full = true, spent = 0;
  const street = { resize: (sharp) => (full = sharp), waits: () => false };
  const open = async () => ({ street, paint: (t) => { spent = cost(t, full); return { world: { width: full ? 640 : 320 } }; } });
  const time = (work) => { const result = work(); return { result, ms: spent }; };
  return verdict(await onDevice({ Crew: class {}, StreetCadence, Projector, Reel }, { slower, seconds, makers: [], open, time }), seconds, 10);
}

test('a slower device shows what it has the time for, and one slow picture does not show', async () => {
  const cost = (t, full) => (t % 5 < 0.03 ? 6 : full ? 1 : 0.6), fast = await device(10, cost), slow = await device(40, cost), hopeless = await device(100, cost);
  assert.deepEqual([Math.round(fast.rate), fast.full, Math.round(fast.longest)], [30, 1, 33]);
  assert.equal(Math.round(fast.usual), 10);
  assert.ok(slow.rate > 29 && slow.full < 0.1, JSON.stringify(slow));
  assert.ok(hopeless.rate < 20, JSON.stringify(hopeless));
});

test('a camera that goes through a wall is found, and one that passes beside it is not', () => {
  const wall = [[0, 0, 0], [4, 0, 0], [0, 4, 0]];
  assert.ok(pierces([1, 1, -1], [1, 1, 1], ...wall));
  assert.ok(!pierces([1, 1, -1], [1, 1, -0.1], ...wall) && !pierces([3, 3, -1], [3, 3, 1], ...wall) && !pierces([1, 1, 1], [2, 1, 1], ...wall));
  assert.deepEqual(nearestOn([1, 1, 5], ...wall), [1, 1, 0]);
  assert.deepEqual(nearestOn([-3, -3, 0], ...wall), [0, 0, 0]);
  assert.deepEqual(nearestOn([2, -6, 1], ...wall), [2, 0, 0]);
});

test('a camera wavers if it goes one way and back at once, not if it ends a move', async () => {
  const { Wavers } = await import('../scripts/lib/street-seen.mjs');
  const counted = (value) => {
    const wavers = new Wavers(0.12);
    for (let i = 0; i < 30 * 30; i++) wavers.step(i / 30, value(i / 30));
    return wavers.count;
  };
  assert.equal(counted((t) => t / 10), 0);
  assert.equal(counted((t) => Math.sin(t / 5)), 0);
  assert.equal(counted((t) => 0.05 * Math.sin(3 * t)), 0);
  assert.ok(counted((t) => 0.3 * Math.sin(3 * t)) > 20);
});
