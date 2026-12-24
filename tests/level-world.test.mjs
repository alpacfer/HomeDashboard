import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createLevel, CYCLE_SECONDS, levelHold, loopSeconds, stepLevel, GHOST_BUS, MAX_CYCLE_SECONDS, SLEIGH, WITCH, WISHES, levelWish, asleepAt, EVENTS,
  eventNow, onTheHour, rushHour,
} from '../lib/level-world.ts';
import { NO_FACTS } from '../lib/level-facts.ts';
import { week, hours, demo, play } from './helpers/level-world.mjs';

test('an hour of it never puts a foot wrong, on the demo data', () => {
  const { level, loops } = play(demo(), 7, 3600);
  assert.equal(level.faults, 0);
  assert.ok(loops.length >= Math.floor(3600 / CYCLE_SECONDS) - 2, 'about a loop every CYCLE_SECONDS: ' + loops.length);
  for (const seconds of loops) assert.ok(Math.abs(seconds - CYCLE_SECONDS) < 0.75, 'a loop of ' + seconds.toFixed(2) + ' s');
});

test('whatever the data makes of the sections, the loop is still CYCLE_SECONDS long and still clean', () => {
  const full = demo();
  const twelve = { clock: '18:46', minutes: 4, late: false, cancelled: false };
  const cases = {
    'no data': NO_FACTS,
    'triple deckers and a late train': {
      ...full, boards: full.boards.map(board => ({ ...board, times: Array(12).fill(twelve) })), train: { line: 'A', state: 'late', delay: 7 },
    },
    'a cancelled train and a heat wave': { ...full, train: { line: 'A', state: 'cancelled', delay: 0 }, hours: hours([31, 12, -8, 0, 25, 3]), days: week(4) },
    'a week of one temperature': { ...full, hours: hours([4, 4, 4, 4, 4, 4]), days: week(0) },
    'frost and rain': { ...full, hours: [-3, -1, 2, 4, 3, -2].map((temperature, index) => ({ clock: '0' + index + ':00', temperature, kind: index < 2 ? 'clear' : index < 4 ? 'rain' : 'snow', night: true })) },
    'two hours and two days only': { ...full, hours: hours([1, 9]), days: week().slice(0, 2) },
    'every bus late': { ...full, boards: full.boards.map(board => ({ ...board, times: board.times.map(time => ({ ...time, late: true, delay: 9, cancelled: false })) })) },
  };
  for (const [name, facts] of Object.entries(cases)) {
    for (const seed of [1, 2, 99]) {
      const { level, loops } = play(facts, seed, 7 * CYCLE_SECONDS);
      assert.equal(level.faults, 0, name + ', seed ' + seed);
      assert.ok(loops.length >= 4, name);
      // A minute, or longer when a late bus is waited for, and never two.
      const exact = name !== 'every bus late';
      for (const seconds of loops) {
        assert.ok(seconds > CYCLE_SECONDS - 0.75 && seconds < (exact ? CYCLE_SECONDS + 0.75 : MAX_CYCLE_SECONDS), name + ': a loop of ' + seconds.toFixed(2) + ' s');
      }
    }
  }
});

test('the bag is emptied before it is refilled, so the minutes differ', () => {
  // Fifty-seven seconds in, the screen is the last stretch: the bag's own.
  const a = play(demo(), 1, 57).level, b = play(demo(), 2, 57).level;
  assert.notEqual(a.seed, b.seed);
  assert.notDeepEqual(a.grounds.map(piece => piece.w), b.grounds.map(piece => piece.w));
  const same = play(demo(), 1, 57).level;
  assert.deepEqual(a.grounds, same.grounds, 'one seed, one level');
});

test('a level left running does not grow, and stays near the origin', () => {
  const { far, most, level } = play(demo(), 5, 1800);
  assert.ok(far < 12_000, 'coordinates are rebased every loop: ' + far);
  assert.ok(most < 400, 'what is behind her is dropped: ' + most);
  assert.ok(loopSeconds(level) >= 0 && loopSeconds(level) <= CYCLE_SECONDS);
});

test('?at= holds the level at a second of the minute, and only for a number', () => {
  assert.equal(levelHold('?at=13'), 13);
  assert.equal(levelHold('?weather=off&at=47.5'), 47.5);
  assert.equal(levelHold(''), null);
  assert.equal(levelHold('?at='), null);
  assert.equal(levelHold('?at=soon'), null);
  assert.equal(levelHold('?at=-3'), null);
  assert.equal(levelHold('?at=123456'), null);
});

test('rain that gives way to a dry day hour leaves a rainbow; a cancelled departure crosses the sky as a ghost bus', () => {
  const facts = { ...demo(), hours: ['rain', 'partly', 'rain', 'rain', 'clear', 'snow'].map((kind, index) => ({ clock: '0' + index + ':00', temperature: 5, kind, night: index === 4 })) };
  const level = createLevel(3), seen = new Set();
  for (let t = 0; t < 45; t += 1 / 30) {
    stepLevel(level, 1 / 30, facts);
    for (const prop of level.props) if (prop.kind === 'weather' || prop.kind === 'rainbow') seen.add(prop);
  }
  // Hours 0 to 1 qualify; 3 to 4 is dry but at night, and 4 to 5 is not rain.
  const weather = [...seen].filter(prop => prop.kind === 'weather'), bows = [...seen].filter(prop => prop.kind === 'rainbow');
  assert.equal(weather.length, 6);
  assert.equal(bows.length, 1);
  assert.ok(bows[0].x > weather[0].x && bows[0].x < weather[1].x);
  assert.ok(weather.every(prop => prop.light === (prop.night ? 'night' : 'day')), 'hours with no sky of their own are day or night');
  // The demo has a cancelled 184; every other thing in the sky is its ghost.
  const ghosts = new Set(), kinds = [];
  const haunted = createLevel(8);
  for (let t = 0; t < 300; t += 1 / 30) {
    stepLevel(haunted, 1 / 30, demo());
    if (haunted.visitor && kinds.at(-1) !== haunted.visitor) { kinds.push(haunted.visitor); if (haunted.visitor.kind === GHOST_BUS) ghosts.add(haunted.visitor.text); }
  }
  assert.deepEqual([...ghosts], ['184 ' + demo().boards[1].times.find(time => time.cancelled).clock]);
  for (let i = 1; i < kinds.length; i++) assert.ok(kinds[i].kind !== GHOST_BUS || kinds[i - 1].kind !== GHOST_BUS, 'never two ghosts in a row');
  // Each says where it was going, and leaves a different way from the one before.
  const gone = kinds.filter(visitor => visitor.kind === GHOST_BUS);
  assert.ok(gone.length >= 3, 'ghosts: ' + gone.length);
  for (const ghost of gone) assert.deepEqual([ghost.line, ghost.destination], ['184', demo().boards[1].destination]);
  for (let i = 1; i < gone.length; i++) assert.notEqual(gone[i].look, gone[i - 1].look, 'two ghosts in a row leave the same way');
  const calm = createLevel(8), clear = { ...demo(), boards: demo().boards.map(board => ({ ...board, times: board.times.filter(time => !time.cancelled) })) };
  for (let t = 0; t < 300; t += 1 / 30) { stepLevel(calm, 1 / 30, clear); assert.notEqual(calm.visitor?.kind, GHOST_BUS); }
});

test('the nisse drives over in December and a witch flies at Halloween, and neither comes on an ordinary day', () => {
  const clear = () => ({ ...demo(), boards: demo().boards.map(board => ({ ...board, times: board.times.filter(time => !time.cancelled) })) });
  const crossings = special => {
    const level = createLevel(5), facts = { ...clear(), special }, kinds = [];
    for (let t = 0; t < 300; t += 1 / 30) {
      stepLevel(level, 1 / 30, facts);
      if (level.visitor && kinds.at(-1) !== level.visitor) kinds.push(level.visitor);
    }
    return kinds.map(visitor => visitor.kind);
  };
  const december = crossings({ kind: 'december', label: 'DECEMBER', season: true });
  assert.ok(december.filter(kind => kind === SLEIGH).length >= 3, 'the sleigh every other crossing: ' + december);
  for (let i = 1; i < december.length; i++) assert.ok(december[i] !== SLEIGH || december[i - 1] !== SLEIGH, 'never two sleighs in a row');
  assert.ok(!december.includes(WITCH));
  const halloween = crossings({ kind: 'halloween', label: 'HALLOWEEN', season: false });
  assert.ok(halloween.includes(WITCH) && !halloween.includes(SLEIGH));
  const ordinary = crossings(null);
  assert.ok(!ordinary.includes(SLEIGH) && !ordinary.includes(WITCH) && !ordinary.includes(GHOST_BUS), String(ordinary));
});

test('a wish asks the generator for things by name, and only for names it knows', () => {
  assert.deepEqual(levelWish('?wish=zip,tunnel,truck'), { entry: 'zip', moment: 'tunnel', exit: 'truck' });
  assert.deepEqual(levelWish('?wish=hatch,nonsense'), { rider: 'hatch' });
  assert.deepEqual(levelWish(''), {});
  for (const [key, names] of Object.entries(WISHES)) assert.ok(names.length > 0 && new Set(names).size === names.length, key);
});

test('late at night the creatures she meets are asleep, she goes past on her toes, and it is still clean', () => {
  const night = { ...demo(), clock: 23 * 60 + 10 };
  const asleep = new Set();
  let tiptoe = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    const { level } = play(night, seed, 3 * CYCLE_SECONDS, 1 / 30, {}, level => {
      if (level.pose === 'tiptoe') tiptoe++;
      for (const prop of level.props) if (prop.kind === 'thing' && prop.asleep) asleep.add(prop);
    });
    assert.equal(level.faults, 0, 'seed ' + seed);
  }
  assert.ok(asleep.size > 0, 'some creature asleep');
  assert.ok(tiptoe > 0, 'some of it on her toes');
  // By day nobody sleeps.
  const { level } = play(demo(), 1, 2 * CYCLE_SECONDS);
  assert.ok(!level.props.some(prop => prop.asleep));
});

test('the loop is CYCLE_SECONDS long late at night too', () => {
  const { loops } = play({ ...demo(), clock: 2 * 60 }, 7, 6 * CYCLE_SECONDS);
  for (const seconds of loops) assert.ok(Math.abs(seconds - CYCLE_SECONDS) < 0.75, 'a loop of ' + seconds.toFixed(2) + ' s');
});

test('a rare thing comes about one loop in three, each from a hash and not the generator, and a wished one at once', () => {
  const seen = new Map();
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    play(demo(), seed, 9 * CYCLE_SECONDS, 1 / 10, {}, level => {
      const now = eventNow(level);
      if (now) seen.set(now, (seen.get(now) ?? 0) + 1);
    });
  }
  assert.ok(seen.size >= 3, 'several kinds: ' + [...seen.keys()]);
  assert.ok(!seen.has('meteors'), 'no shooting stars at 18:42: a golden minute instead');
  for (const kind of EVENTS) {
    play({ ...demo(), clock: 23 * 60 }, 3, 6, 1 / 30, { event: kind }, level => {
      if (level.time > 2.1 && level.time < 5) assert.equal(eventNow(level), kind);
    });
  }
  // Events take no rolls: the same seed lays the same level with and without one.
  const a = play(demo(), 4, 40).level, b = play(demo(), 4, 40, 1 / 30, { event: 'giant' }).level;
  assert.deepEqual(a.grounds.map(piece => piece.x), b.grounds.map(piece => piece.x));
});

test('the times of day', () => {
  assert.ok(onTheHour(8 * 60) && !onTheHour(8 * 60 + 1) && !onTheHour(null));
  assert.ok(rushHour(8 * 60) && rushHour(17 * 60) && !rushHour(12 * 60) && !rushHour(null));
  assert.ok(asleepAt(23 * 60) && asleepAt(3 * 60) && !asleepAt(6 * 60) && !asleepAt(null));
});

test('a tower goes up in the city and a garden grows in the town and the forest', () => {
  const kinds = new Set();
  play(demo(), 7, 1800, 1 / 10, {}, level => {
    for (const prop of level.props) if (prop.kind === 'tower' || prop.kind === 'garden') kinds.add(prop.kind);
  });
  assert.deepEqual([...kinds].sort(), ['garden', 'tower']);
});
