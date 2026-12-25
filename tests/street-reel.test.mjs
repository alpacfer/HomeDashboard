import test from 'node:test';
import assert from 'node:assert/strict';
import { AHEAD, Projector, Reel } from '../lib/street/reel.ts';

const TICK = 1000 / 60;

test('each picture stays as long as it says, and one after a late one keeps its full distance', () => {
  const screen = new Projector(), on = [];
  const turns = (from, to) => { for (let i = from; i < to; i++) { const picture = screen.turn(i * TICK); if (picture) on.push([picture, i]); } };
  for (const [picture, every] of [['a', 2], ['b', 3], ['c', 2]]) screen.add(picture, every);
  turns(0, 12);
  screen.add('d', 2);
  screen.add('e', 2);
  turns(12, 20);
  assert.deepEqual(on, [['a', 0], ['b', 2], ['c', 5], ['d', 12], ['e', 14]]);
});

test('the screen says once for every picture that is missing that there is none', () => {
  const screen = new Projector(), dry = [];
  screen.add('a', 2);
  for (let i = 0; i < 10; i++) {
    if (i === 6) screen.add('b', 2);
    screen.turn(i * TICK);
    if (screen.dry) dry.push(i);
  }
  assert.deepEqual(dry, [2, 8]);
});

test('the screen finds out how often it is refreshed, and a long gap now and then does not fool it', () => {
  for (const hertz of [50, 60]) {
    const screen = new Projector();
    let at = 0;
    for (let i = 0; i < 100; i++) screen.turn((at += (i % 9 ? 1 : 2) * (1000 / hertz)));
    assert.ok(Math.abs(screen.refresh - 1000 / hertz) < 0.01, screen.refresh + ' ms at ' + hertz);
  }
});

test('pictures are made for evenly spaced moments, so many ahead and no more', () => {
  const reel = new Reel(), moments = [];
  for (let moment; (moment = reel.next(5, 2, TICK)) !== undefined;) {
    reel.add(moment);
    moments.push(moment);
  }
  assert.equal(moments.length, AHEAD);
  assert.ok(moments.slice(1).every((moment, i) => Math.abs(moment - moments[i] - 2 * TICK) < 1e-6));
  // One goes on, a hair late, and there is room for one more: as far from the last as ever.
  reel.on(moments[0] + 1.5);
  const next = reel.next(moments[0] + 3, 2, TICK);
  assert.ok(Math.abs(next - moments.at(-1) - 2 * TICK) < 1e-6);
  // Whoever wants fewer has them.
  assert.equal(reel.next(moments[0] + 3, 2, TICK, 1), undefined);
});

test('after a pause the street goes on from now, and never goes back', () => {
  const reel = new Reel();
  reel.add(reel.next(0, 2, TICK));
  reel.on(20);
  // Hidden for a minute.
  const later = reel.next(60_000, 2, TICK);
  assert.ok(later >= 60_000 && later < 60_100, later + '');
  reel.add(later);
  // The screen was changed for another, and what was on its way is gone.
  reel.lose();
  assert.equal(reel.waiting, 0);
  assert.ok(reel.next(60_010, 2, TICK) > later);
});
