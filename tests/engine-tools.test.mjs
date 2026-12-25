// The parts under `npm run same`, `npm run bench` and `npm test` that measure nothing
// themselves. A tool that says "no difference" when there is one is worse than none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { best, compare, summary, WARM_UP } from '../scripts/lib/bench.mjs';
import { HERE } from '../scripts/lib/checkout.mjs';
import { difference } from '../scripts/lib/difference.mjs';
import { pool, run } from '../scripts/lib/jobs.mjs';
import { diary, tally, variety } from '../scripts/lib/trips.mjs';
import { blobs } from '../scripts/lib/versions.mjs';
import { PALETTE } from '../lib/shared/tv-art.ts';
import { createFrame, fillRect } from '../lib/shared/pixel.ts';
import { offPalette, paletteOnly } from './helpers/palette.mjs';

test('so many jobs at a time and no more, answered in the order they were given', async () => {
  let busy = 0, most = 0;
  const job = (n) => async () => {
    most = Math.max(most, ++busy);
    await new Promise((done) => setTimeout(done, 5 * (6 - n)));
    busy--;
    return n;
  };
  assert.deepEqual(await pool([1, 2, 3, 4, 5].map(job), 2), [1, 2, 3, 4, 5]);
  assert.equal(most, 2);
  assert.deepEqual(await pool([], 3), []);
});

test('a job that fails is thrown once those beside it are done, and no other is begun', async () => {
  const done = [];
  const jobs = [async () => { throw new Error('no'); }, async () => { await new Promise((end) => setTimeout(end, 10)); done.push('beside'); }, async () => { done.push('after'); }];
  await assert.rejects(pool(jobs, 2), /^Error: no$/);
  assert.deepEqual(done, ['beside']);
});

test('a command says how it ended and all that it wrote', async () => {
  const good = await run(process.execPath, ['-e', 'console.log("a"); console.error("b")']), bad = await run(process.execPath, ['-e', 'process.exit(3)']);
  assert.deepEqual([good.ok, good.code, good.out.trim(), good.err.trim()], [true, 0, 'a', 'b']);
  assert.deepEqual([bad.ok, bad.code], [false, 3]);
  assert.equal((await run('/nonexistent/command', [])).ok, false);
});

test('the files git hands over are cut apart by their length, whatever is in them', () => {
  const contents = ['one\n', '', 'line\nabc blob 3\n\n', 'ø'].map((text) => Buffer.from(text));
  const answer = Buffer.concat(contents.flatMap((body) => [Buffer.from('abc blob ' + body.length + '\n'), body, Buffer.from('\n')]));
  assert.deepEqual([...blobs(answer)].map(String), contents.map(String));
  assert.throws(() => [...blobs(Buffer.from('abc missing\n'))], /left out abc missing/);
});

const played = (ms, prints = ['a', 'b']) => {
  const list = (value) => Array.from({ length: WARM_UP + 100 }, (_, i) => (i < WARM_UP ? 50 : value + (i % 10) / 100));
  return { simulation: list(ms), camera: list(0.1), drawing: list(1), plate: list(4), prints, garbageKb: 100 };
};
test('a frame counts with the best of its plays, and the cold ones at the start not at all', () => {
  const { simulation } = best([{ simulation: [3, 9] }, { simulation: [5, 2] }]);
  assert.deepEqual(simulation, [3, 2]);
  const { usual, worst } = summary(played(1));
  assert.ok(usual > 2 && worst < 3, usual + ' and ' + worst);
});

test('half the time is said to be half, no change is none, and another picture is named', () => {
  const same = compare(played(1), played(1));
  assert.deepEqual([same.usual, same.simulation, same.changed], [0, 0, -1]);
  assert.ok(Math.abs(compare(played(2), { ...played(2), simulation: played(2).simulation.map((ms) => ms / 2) }).simulation + 0.5) < 1e-9);
  assert.equal(compare(played(1), played(1, ['a', 'c'])).changed, 1);
});

test('two versions of a picture: how many pixels differ, and where', () => {
  const before = createFrame(320, 180), now = createFrame(320, 180);
  assert.deepEqual([difference(before, now).count, difference(before, now).box], [0, null]);
  fillRect(now, 10, 20, 13, 22, PALETTE.red);
  const { count, box, frame } = difference(before, now);
  assert.deepEqual([count, box, frame.width, frame.height], [6, { x: 10, y: 20, width: 3, height: 2 }, 3 * 640 + 8, 360]);
});

test('one pixel off the palette is found, and an empty one only where none may be', () => {
  const frame = createFrame(8, 4);
  fillRect(frame, 0, 0, 8, 4, PALETTE.navy);
  assert.equal(offPalette(frame), '');
  frame.data.set([1, 2, 3, 255], (2 * 8 + 5) * 4);
  assert.equal(offPalette(frame), 'pixel 5,2 is 1,2,3');
  assert.throws(() => paletteOnly(frame, 'here'), /here: pixel 5,2/);
  frame.data.set([0, 0, 0, 0], (2 * 8 + 5) * 4);
  assert.match(offPalette(frame), /alpha 0/);
  assert.equal(offPalette(frame, true), '');
});

test('npm run check does all that CI does', () => {
  const check = readFileSync(path.join(HERE, 'scripts/check.mjs'), 'utf8'), ci = readFileSync(path.join(HERE, '.github/workflows/ci.yml'), 'utf8');
  for (const [step, part] of [['run lint', "'lint'"], ['run typecheck', "'typecheck'"], ['test', "'test'"], ['run docs:check', "'docs'"], ['run check:rules', "'rules'"], ['run build', "'build'"]]) {
    assert.ok(ci.includes('npm ' + step), 'CI: ' + step);
    assert.ok(check.includes('[' + part), 'check: ' + part);
  }
});

test('the diary of a trip has its parts, where the car stood, and whether it came to its end', () => {
  const book = diary(), out = { key: 'person:1', by: 'car', to: 'lidl', leg: 'riding', ride: 'car:1', own: 'car:1' }, other = { key: 'person:2', by: 'bus', to: 'lidl', leg: 'waiting', ride: undefined, own: undefined };
  const at = (x) => new Map([['car:1', { x, z: 0, angle: 0 }]]);
  book.look(0, [out, other], at(0));
  Object.assign(out, { leg: 'inside', ride: undefined });
  book.look(60, [out, other], at(50));
  book.look(120, [out, other], at(50));
  Object.assign(other, { by: 'foot', leg: 'walking there' });
  book.look(180, [other], at(50));
  const { trips, odd } = book.done();
  assert.deepEqual(odd, []);
  assert.deepEqual(trips.map(({ over, legs }) => [over, legs.map((l) => l.leg)]), [[true, ['riding', 'inside']], [false, ['waiting', 'walking there']]]);
  assert.deepEqual(trips[0].stood, [{ x: 50, z: 0, angle: 0, from: 60, until: 120 }]);
  assert.deepEqual(tally(trips), [{ name: 'car to lidl', begun: 1, over: 1, minutes: [2, 2, 2] }, { name: 'bus, then foot to lidl', begun: 1, over: 0, minutes: [] }]);
  // Somebody who sits in nothing is found.
  const lost = diary();
  const alone = { ...out, ride: 'car:9' };
  lost.look(5, [alone], at(0));
  assert.equal(lost.done().odd.length, 0, 'at the end of the map that is so for a frame');
  lost.look(6, [alone], at(0));
  assert.equal(lost.done().odd.length, 1);
});

test('two cars that stand in the same place in the same way are told from two that do not', () => {
  assert.deepEqual(variety([{ x: 1, z: 1, angle: 0 }, { x: 1, z: 1, angle: 0 }, { x: 1, z: 1, angle: 0.1 }, { x: 4, z: 1, angle: 0 }]), { spots: 4, apart: 2 });
});
