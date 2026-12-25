import test from 'node:test';
import assert from 'node:assert/strict';
import { Crew } from '../lib/street/render/plates/crew.ts';
import { plateBytes } from '../lib/street/render/plates/plate.ts';

const FRAME = 1 / 30, what = { camera: {}, light: 'day', climate: {}, origin: 0, outages: '' };

// A crew whose hands take `slow(zoom)` seconds for a plate, played frame by frame.
function play({ slow, hands = 2, warm = 10 }) {
  const free = Array(hands).fill(0), post = [], asked = [], log = { shown: [], sizes: [], open: [] };
  let t = 0;
  const crew = new Crew(Array.from({ length: hands }, (_, hand) => ({
    warm: (light) => asked.push([hand, light]),
    make(order, buffer) {
      assert.equal(buffer.byteLength, plateBytes(order.zoom));
      const takes = slow(order.zoom, t);
      free[hand] = Math.max(free[hand], t) + takes;
      post.push({ at: free[hand], hand, id: order.id, buffer, takes });
    },
  })));
  const frame = (order = true) => {
    t += FRAME;
    for (const letter of post.splice(0)) {
      if (letter.at > t) post.push(letter);
      else crew.delivered(letter.hand, letter.id, letter.buffer, letter.takes * 1000);
    }
    const open = crew.open('day', t);
    log.open.push(open);
    if (open && order) crew.order(what, 1, t + crew.ahead, t + crew.ahead);
    const due = crew.due(t);
    log.shown.push(due && due.note - t);
    log.sizes.push(due?.plate.order.zoom);
    return due;
  };
  assert.equal(crew.open('day', t), false, 'nobody is ready yet');
  for (let i = 0; i < hands; i++) crew.ready(i, warm);
  return { crew, frame, log, asked, run: (seconds, order) => { for (let i = 0; i < seconds * 30; i++) frame(order); }, now: () => t };
}

test('plates are ordered ahead, and each is shown at its moment', () => {
  const { crew, run, log, asked } = play({ slow: () => 0.045 });
  assert.deepEqual(asked, [[0, 'day'], [1, 'day']]);
  run(10);
  const steady = log.shown.slice(10);
  assert.ok(steady.every((off) => Math.abs(off) < FRAME / 2), 'one was missing, or for another moment');
  assert.ok(Math.abs(crew.ahead - 5 * FRAME) < 0.01);
  assert.ok(log.sizes.slice(10).every((zoom) => zoom === 1));
  assert.deepEqual([crew.report.hands, Math.round(crew.report.takes)], [2, 45]);
  assert.equal(crew.report.late, 0);
});

test('a plate that comes late is left out, and what is shown never goes back in time', () => {
  // One in forty takes a sixth of a second longer.
  let n = 0;
  const { run, log, now } = play({ slow: () => (++n % 40 ? 0.03 : 0.2) });
  const times = [];
  run(20);
  log.shown.forEach((off, i) => off !== undefined && times.push(off + (i + 1) * FRAME));
  assert.ok(now() > 19);
  assert.ok(times.every((time, i) => !i || time > times[i - 1]));
  const missed = log.shown.slice(10).filter((off) => off === undefined).length;
  assert.ok(missed > 0 && missed < 60, missed + ' pictures missed');
});

test('everybody is where they are at the moment of the plate behind them, also after a slip', () => {
  const crew = new Crew([{ warm() {}, make: (order, buffer) => crew.delivered(0, order.id, buffer, 20) }]);
  crew.open('day', 0);
  crew.ready(0);
  let seconds = 0, last = -Infinity, shown = 0;
  const frame = (step, camera = {}) => {
    seconds += step;
    const moment = crew.moment(seconds, last);
    assert.ok(moment > last, 'time stood still or went back');
    last = moment;
    const time = seconds + crew.ahead;
    crew.order({ ...what, camera }, 1, time, time);
    const due = crew.due(seconds);
    if (due) shown++;
    return { moment, due };
  };
  for (let i = 0; i < 200; i++) {
    // Now and then a picture comes on one refresh of the screen late.
    const { moment, due } = frame(i % 17 === 16 ? 1.5 * FRAME : FRAME);
    if (due) assert.equal(due.note, moment);
  }
  assert.ok(shown > 180, shown + ' plates shown');
  // In front of a camera that stands still they go by the clock.
  const camera = {};
  for (let i = 0; i < 10; i++) frame(FRAME, camera);
  assert.equal(frame(1.5 * FRAME, camera).moment, seconds);
});

test('while the plates are late nobody goes past the first of them', () => {
  const orders = [], crew = new Crew([{ warm() {}, make: (order, buffer) => orders.push([order.id, buffer]) }]);
  crew.open('day', 0);
  crew.ready(0);
  for (const time of [1, 1 + FRAME, 1 + 2 * FRAME]) crew.order({ ...what, camera: {} }, 1, time, time);
  const moment = crew.moment(1 + FRAME, 1 - FRAME);
  assert.ok(moment > 1 - FRAME && moment < 1);
  crew.delivered(0, ...orders[0], 20);
  assert.equal(crew.moment(1 + FRAME, moment), 1);
  // Nor does it go back for one that is too late.
  assert.equal(crew.moment(1 + FRAME, 1.01), 1.01);
});

test('hands that cannot keep up make smaller plates, and larger ones again when a cut hides it', () => {
  let load = 1;
  const { crew, frame, run, log } = play({ slow: (zoom) => (zoom === 1 ? 0.09 : 0.025) * load });
  run(20);
  assert.equal(log.sizes.at(-1), 2);
  assert.equal(crew.report.zoom, 2);
  assert.ok(log.shown.slice(-200).every((off) => off !== undefined));
  // The device has more time now, but nobody sees the size change within a shot.
  load = 0.3;
  run(120);
  assert.equal(log.sizes.at(-1), 2);
  frame(false);
  crew.order(what, 1, 1e3, 0, true);
  assert.equal(crew.report.zoom, 1);
});

test('small plates are given up as soon as large ones would fit, and not before', () => {
  // Of 66 ms that two hands have for a plate they may be at work for 53. What a large one takes
  // is not guessed from the small ones: some are made on the side, and nobody sees those.
  for (const [large, fits] of [[0.051, true], [0.055, false]]) {
    const { crew, frame, run, log } = play({ slow: (zoom) => (zoom === 1 ? large : 0.021), warm: 120 });
    run(5);
    assert.ok(log.sizes.every((zoom) => zoom !== 1), 'one of those was shown');
    assert.ok(log.shown.slice(10).every((off) => Math.abs(off) < FRAME / 2), 'and another was late for it');
    frame(false);
    crew.order(what, 1, 1e3, 0, true);
    assert.equal(crew.report.zoom, fits ? 1 : 2, large * 1000 + ' ms');
  }
});

test('nobody makes a large plate on the side that is not wanted, or that could never fit', () => {
  for (const [small, wanted, some] of [[0.02, 1, true], [0.02, 2, false], [0.04, 1, false]]) {
    const made = [], crew = new Crew([0, 1].map((hand) => ({ warm() {}, make: (order, buffer) => made.push([hand, order, buffer]) })));
    crew.open('day', 0);
    for (const hand of [0, 1]) crew.ready(hand, 120);
    let large = 0;
    const memories = new Set();
    for (let i = 1; i < 300; i++) {
      crew.order(what, wanted, i / 30 + crew.ahead, i);
      for (const [hand, order, buffer] of made.splice(0)) {
        if (order.zoom === 1) {
          large++;
          memories.add(buffer);
        }
        crew.delivered(hand, order.id, buffer, order.zoom === 1 ? 90 : small * 1000);
      }
      crew.due(i / 30);
    }
    assert.equal(large > 5, some, `${small * 1000} ms, ${wanted} wanted: ${large}`);
    assert.ok(large < 12 && memories.size < 2, 'too often, or each in memory of its own');
  }
});

test('whoever has pictures in hand is told that the plate for the next one is still being made', () => {
  const made = [], crew = new Crew([{ warm() {}, make: (order, buffer) => made.push([order, buffer]) }], 1);
  crew.open('day', 0);
  crew.ready(0);
  assert.equal(crew.waits(1), false, 'nothing was ordered');
  crew.order(what, 2, 1, 'one');
  crew.order(what, 2, 1 + FRAME, 'two');
  assert.equal(crew.waits(1 - FRAME), false, 'that is for later');
  assert.equal(crew.waits(1), true);
  crew.delivered(0, made[0][0].id, made[0][1], 9);
  assert.equal(crew.waits(1), false);
  assert.equal(crew.waits(1 + FRAME), true);
  assert.equal(crew.due(1).note, 'one');
  // The one who makes it is no more, and nobody waits for that.
  crew.lost(0);
  assert.equal(crew.waits(1 + FRAME), false);
});

test('a device that knows it is slow begins with small plates', () => {
  const { run, log } = play({ slow: (zoom) => (zoom === 1 ? 0.12 : 0.03), warm: 120 });
  run(5);
  assert.ok(!log.sizes.includes(1) && log.sizes.includes(2));
});

test('a device that cannot do it at all rests from moving shots, longer each time', () => {
  const { run, log } = play({ slow: () => 0.2 });
  run(600);
  const rests = [];
  let since;
  log.open.forEach((open, i) => {
    if (!open) since ??= i;
    else if (since !== undefined) {
      rests.push(Math.round((i - since) / 30));
      since = undefined;
    }
  });
  assert.ok(rests.length >= 2, rests.join(' '));
  assert.ok(rests[0] >= 60 && rests[1] > rests[0] * 1.5, rests.join(' '));
});

test('a hiccup now and then over a long time never adds up to a long rest', () => {
  // Three seconds in every five minutes nothing gets done in time.
  const { run, log } = play({ slow: (zoom, t) => (t % 300 > 290 && t % 300 < 293 ? 0.4 : zoom === 1 ? 0.1 : 0.02), warm: 100 });
  run(3000);
  const shut = log.open.filter((open) => !open).length / 30;
  assert.ok(shut > 0 && shut < 3000 * 0.25, shut + ' s of rest');
});

test('a hand that is lost leaves its work to the other, and nobody left means no moving shots', () => {
  const { crew, run, log } = play({ slow: () => 0.02 });
  run(3);
  crew.lost(0);
  run(3);
  assert.ok(log.shown.slice(-60).every((off) => off !== undefined));
  assert.equal(crew.report.hands, 1);
  crew.lost(1);
  assert.equal(crew.open('day', 99), false);
});

test('a plate nobody waits for any more is not shown, and its memory is used again', () => {
  const made = [], seen = new Set();
  let done;
  const crew = new Crew([{ warm() {}, make: (order, buffer) => { made.push([order, buffer]); seen.add(buffer); } }], 0);
  crew.open('day', 0);
  crew.ready(0);
  for (let i = 0; i < 200; i++) {
    const t = i / 30;
    crew.order(what, 2, t, i);
    done = made.shift();
    if (i % 3 === 0) crew.clear();
    crew.delivered(0, done[0].id, done[1], 1);
    const due = crew.due(t);
    if (i % 3 === 0) assert.equal(due, undefined);
    else assert.equal(due.note, i);
  }
  assert.ok(seen.size < 6, seen.size + ' memories');
  // Night: everybody has to get ready again.
  assert.equal(crew.open('night', 9), false);
});

test('the hands get ready for a place that will be cut to, one piece after the other', () => {
  const asked = [], crew = new Crew([0, 1].map((hand) => ({ warm() {}, make() {}, soon: (place, number) => asked.push({ hand, place, number }) })));
  const place = (x, more) => ({ camera: { x, z: 0, angle: 0, height: 2 }, light: 'day', climate: { kind: 'clear' }, ...more });
  crew.open('day', 1);
  // One that is not warm yet has nothing to do with it.
  crew.ready(0, 10);
  crew.soon(place(-500));
  assert.deepEqual(asked.map(({ hand }) => hand), [0]);
  crew.ready(1, 10);
  assert.equal(crew.soon(place(-500)), false);
  assert.deepEqual(asked.splice(0).map(({ hand }) => hand), [0, 1], 'asked again before there was an answer');
  crew.prepared(0, 1, false);
  crew.prepared(1, 1, true);
  assert.equal(crew.soon(place(-500)), false);
  assert.deepEqual(asked.splice(0).map(({ hand }) => hand), [0]);
  crew.prepared(0, 1, true);
  assert.equal(crew.soon(place(-500)), true);
  assert.equal(asked.length, 0);
  // Another place, and an answer about the last one that comes too late.
  assert.equal(crew.soon(place(-600)), false);
  crew.prepared(0, 1, true);
  crew.prepared(1, 2, true);
  assert.equal(crew.soon(place(-600)), false);
  crew.prepared(0, 2, true);
  assert.equal(crew.soon(place(-600)), true);
  // Rain takes maps that nobody has made yet, and a hand that is gone is not waited for.
  assert.equal(crew.soon(place(-600, { climate: { kind: 'rain', wet: 0.2 } })), false);
  crew.prepared(0, 3, true);
  crew.lost(1);
  assert.equal(crew.soon(place(-600, { climate: { kind: 'rain', wet: 0.3 } })), true);
});
