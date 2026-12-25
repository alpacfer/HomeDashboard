import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetCadence, StreetClock } from '../lib/street/pace.ts';
import { Projector, Reel } from '../lib/street/reel.ts';

const noise = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;

// A page that makes pictures ahead on one busy thread, and a screen that somebody else looks
// after, as in components/street-dashboard.tsx. `other` is what each picture costs outside the
// script. The street goes over to the small picture in half a second, and to the full one at
// a cut, of which there is one every `cut` seconds.
function play(pace, { seconds, work, other = 3, hertz = 60, from = 0, random = noise(7), cut = 0, sharp = pace.full }) {
  const refresh = 1000 / hertz, stamps = [], rates = [], sizes = [], reel = new Reel(), screen = new Projector(), sent = [];
  let asked = from, scene = 0, stamp = Math.ceil(from / refresh) * refresh, free = stamp;
  const make = () => {
    const moment = reel.next(free, pace.stays, pace.beat);
    if (moment === undefined) return (free = Infinity);
    const turn = cut ? Math.floor(moment / 1000 / cut) : 0;
    if (pace.full === sharp) asked = moment;
    else if (!cut || (pace.full ? turn > scene : moment - asked > 500)) sharp = pace.full;
    scene = turn;
    if (sizes.at(-1)?.sharp !== sharp) sizes.push({ stamp: moment, sharp });
    const cost = typeof work === 'function' ? work(moment, random, sharp) : work;
    pace.record(cost, sharp);
    free += cost + other;
    reel.add(moment);
    sent.push({ at: free, every: pace.stays });
  };
  for (; stamp < from + seconds * 1000; stamp += refresh) {
    while (free < stamp) make();
    while (sent.length && sent[0].at <= stamp) screen.add('picture', sent.shift().every);
    if (!screen.turn(stamp)) continue;
    reel.on(stamp);
    pace.heard(screen.refresh);
    pace.shown(stamp, false, reel.waiting);
    if (free === Infinity) free = stamp;
    stamps.push(stamp);
    if (rates.at(-1) !== Math.round(pace.rate)) rates.push(Math.round(pace.rate));
  }
  const gaps = stamps.slice(1).map((s, i) => Math.round((s - stamps[i]) / refresh));
  return { gaps, rates, sizes, sharp, changes: rates.length - 1, end: stamp };
}
const settled = (gaps, share = 0.5) => new Set(gaps.slice(Math.floor(gaps.length * share)));

test('the cadence settles on a rate every frame keeps, at 60 Hz and at 50', () => {
  for (const [work, refreshes, hertz] of [[12, 2, 60], [26, 2, 60], [31, 3, 60], [40, 3, 60], [55, 4, 60], [12, 2, 50], [31, 2, 50], [40, 3, 50]]) {
    const { gaps, rates } = play(new StreetCadence(), { seconds: 120, work, hertz });
    assert.deepEqual(settled(gaps), new Set([refreshes]), work + ' ms at ' + hertz + ' Hz');
    // At 50 Hz it may overshoot once, until a spare callback shows the refresh.
    assert.ok(rates.length <= (hertz === 60 ? 3 : 5), rates.join());
  }
});

test('a device that needs about 31 ms gets a steady 20 and never tries 30 again', () => {
  const work = (_, random) => 29.5 + 3 * random();
  const { gaps, rates } = play(new StreetCadence(), { seconds: 3600, work, other: 4 });
  assert.deepEqual(rates, [30, 20]);
  assert.deepEqual(settled(gaps, 0.01), new Set([3]));
});

test('on the edge of two rates the tries grow rare instead of hunting', () => {
  // The script alone fits in 30, but not with what the browser adds to it.
  const { gaps, changes } = play(new StreetCadence(), { seconds: 3600, work: 27, other: 9 });
  assert.ok(changes >= 3 && changes < 30, changes + ' changes in an hour');
  const last = gaps.slice(gaps.length >> 1);
  // A try lasts for as long as the pictures in hand do.
  assert.ok(last.filter((gap) => gap !== 3).length < last.length / 50);
});

test('a hitch is ignored, a slow spell is not, and the rate comes back after it', () => {
  const pace = new StreetCadence();
  const hitch = play(pace, { seconds: 120, work: (stamp) => (stamp % 5000 < 17 ? 90 : 14) });
  assert.equal(hitch.changes, 0);
  assert.deepEqual(settled(hitch.gaps, 0.1), new Set([2]), 'the pictures in hand did not cover it');
  const slow = play(pace, { seconds: 30, work: 38, from: hitch.end });
  assert.equal(Math.round(pace.rate), 20);
  assert.ok(slow.gaps.findIndex((gap, i) => i > 20 && gap === 3) < 150);
  play(pace, { seconds: 60, work: 14, from: slow.end });
  assert.equal(Math.round(pace.rate), 30);
});

test('a slow start costs seconds, not minutes, of the full rate', () => {
  const pace = new StreetCadence();
  play(pace, { seconds: 30, work: (stamp) => Math.max(18, 70 - stamp / 200) });
  assert.equal(Math.round(pace.rate), 30);
  // Nor any of the full picture, which would only come back at the next cut.
  const cold = play(new StreetCadence(), { seconds: 60, work: (stamp) => Math.max(18, 200 - stamp / 40), cut: 45 });
  assert.deepEqual(cold.sizes.map(({ sharp }) => sharp), [true]);
  assert.deepEqual(cold.rates, [30]);
});

test('a device that cannot draw the full picture keeps its 30 frames a second and gives up the size', () => {
  // Heavy rain at night: twice the pixels each way is twice the work.
  const work = (_, random, sharp) => (sharp ? 31 : 16) + 2 * random();
  const { gaps, rates, sizes } = play(new StreetCadence(), { seconds: 3600, work, cut: 45 });
  assert.deepEqual(rates, [30]);
  assert.ok(sizes[1].stamp > 10_000 && sizes[1].stamp < 14_000 && !sizes[1].sharp, 'small after ' + sizes[1].stamp + ' ms');
  // It looks in on the full one now and then, never for long and ever more rarely.
  const tries = sizes.filter(({ sharp }) => sharp).length;
  assert.ok(tries > 2 && tries < 14, tries + ' tries in an hour');
  assert.ok(gaps.filter((gap) => gap !== 2).length < gaps.length / 100);
});

test('the size is given up before a picture is late, and not for a hitch or for want of a plate', () => {
  // The usual full picture takes a little too long from the twentieth second on.
  const dear = (stamp, random, sharp) => (stamp < 20_000 ? 18 : sharp ? 34 : 17) + 2 * random();
  const { gaps, rates, sizes } = play(new StreetCadence(), { seconds: 40, work: dear, cut: 15 });
  assert.deepEqual(rates, [30]);
  assert.ok(sizes[1].stamp > 21_000 && sizes[1].stamp < 25_000 && !sizes[1].sharp, 'small after ' + sizes[1]?.stamp + ' ms');
  assert.deepEqual(settled(gaps, 0.1), new Set([2]), 'some were late all the same');
  // Few in hand, but each is made in no time: a smaller one would not help.
  const pace = new StreetCadence();
  for (let i = 0; i < 900; i++) {
    pace.record(i % 100 ? 15 : 90);
    pace.shown((i * 1000) / 30, false, 1);
  }
  assert.equal(pace.full, true);
});

test('the full picture comes back at a cut once the rain has stopped, and stays', () => {
  const pace = new StreetCadence();
  const wet = play(pace, { seconds: 300, work: (_, random, sharp) => (sharp ? 31 : 16) + 2 * random(), cut: 45 });
  assert.equal(wet.sharp, false);
  const dry = play(pace, { seconds: 900, work: 12, from: wet.end, cut: 45, sharp: false });
  assert.deepEqual(dry.rates, [30]);
  assert.deepEqual(dry.sizes.map(({ sharp }) => sharp), [false, true]);
  assert.ok(dry.sizes[1].stamp % 45_000 < 50, 'not at a cut');
});

test('a device that turns slow while it waits for a cut does not wait to be helped', () => {
  const pace = new StreetCadence();
  const start = play(pace, { seconds: 30, work: (_, random, sharp) => (sharp ? 31 : 14) + 2 * random(), cut: 1000 });
  assert.ok(pace.full && !start.sharp, 'should be waiting for a cut');
  const slow = play(pace, { seconds: 8, work: 40, from: start.end, cut: 1000, sharp: false });
  assert.equal(Math.round(pace.rate), 20);
  assert.equal(slow.sharp, false);
  // Nor is that held against the full picture.
  const after = play(pace, { seconds: 45, work: 12, from: slow.end, cut: 5, sharp: false });
  assert.ok(after.sharp);
});

test('a picture held at one size gives way in its rate alone', () => {
  for (const quality of ['full', 'half']) {
    const pace = new StreetCadence(quality);
    const { rates, sizes } = play(pace, { seconds: 120, work: 40, cut: 45 });
    assert.deepEqual(rates, [30, 20]);
    assert.deepEqual(sizes.map(({ sharp }) => sharp), [quality === 'full']);
  }
});

test('a try that held for a while is made again soon, one that failed at once is not', () => {
  // The full picture fits, but for five seconds in every fifty.
  const spells = (stamp, random, sharp) => (stamp % 50_000 < 5000 ? (sharp ? 45 : 20) : sharp ? 24 : 15) + 2 * random();
  const { rates, sizes, end } = play(new StreetCadence(), { seconds: 1800, work: spells, cut: 5 });
  assert.deepEqual(rates, [30]);
  const full = sizes.reduce((sum, { stamp, sharp }, i) => sum + (sharp ? (sizes[i + 1]?.stamp ?? end) - stamp : 0), 0) / end;
  assert.ok(full > 0.6, Math.round(full * 100) + '% of the time at full size');
});

test('pictures that are only wanted once a second are not taken for late ones', () => {
  const pace = new StreetCadence();
  for (let i = 0; i < 300; i++) pace.shown((i * 1000) / 30);
  for (let i = 0; i < 120; i++) pace.shown(10_000 + i * 1000, true);
  for (let i = 0; i < 300; i++) pace.shown(130_000 + (i * 1000) / 30);
  assert.equal(Math.round(pace.rate), 30);
  assert.equal(pace.full, true);
});

test('motion follows the frame timestamps however late the callback runs', () => {
  const clock = new StreetClock(), random = noise(3), wall = Date.parse('2026-12-24T10:00:00Z');
  let previous = 0;
  for (let i = 0; i < 900; i++) {
    const stamp = 5000 + (i * 1000) / 30, running = stamp + 25 * random();
    clock.tick(stamp, Math.floor(wall + running), running);
    if (i) assert.ok(Math.abs(clock.now - previous - 1000 / 30) < 0.01);
    assert.ok(Math.abs(clock.seconds - i / 30) < 1e-3);
    assert.ok(Math.abs(clock.now - wall - stamp) <= 1);
    previous = clock.now;
  }
});

test('a small correction is caught up without a jump and without going back', () => {
  for (const error of [700, -700]) {
    const clock = new StreetClock();
    let previous = -Infinity, wall = 1e12;
    for (let i = 0; i < 1800; i++) {
      const stamp = (i * 1000) / 30;
      if (i === 30) wall += error;
      clock.tick(stamp, wall + stamp, stamp);
      if (i) assert.ok(clock.now - previous > 31 && clock.now - previous < 36);
      previous = clock.now;
    }
    assert.ok(Math.abs(clock.now - wall - (1799 * 1000) / 30) <= 21);
    // The buses and the rest of the street stay on one timeline.
    assert.ok(Math.abs(clock.seconds - (clock.now - 1e12) / 1000) < 1e-6);
  }
});

test('a clock that is set, or a stick that slept, is a cut and never runs the street backwards', () => {
  const clock = new StreetClock();
  let wall = 1e12;
  const tick = (stamp) => ({ ...clock.tick(stamp, wall + stamp, stamp) });
  tick(0);
  const before = tick(1000);
  assert.equal(before.seconds, 1);
  // Asleep: the wall clock went on, the monotonic one did not.
  wall += 3_600_000;
  const woken = tick(1033);
  assert.equal(woken.now, wall + 1033);
  assert.ok(Math.abs(woken.seconds - 3601.033) < 1e-6);
  // Set back an hour. Over a second forwards, so everything starts afresh.
  wall -= 3_600_000;
  const back = tick(1066);
  assert.equal(back.now, wall + 1066);
  assert.ok(Math.abs(back.seconds - woken.seconds - 2.033) < 1e-6);
  assert.ok(Math.abs(tick(1100).seconds - back.seconds - 0.034) < 1e-6);
  // Hidden for a minute: both clocks went on.
  assert.ok(Math.abs(tick(61100).seconds - back.seconds - 60.034) < 1e-6);
});
