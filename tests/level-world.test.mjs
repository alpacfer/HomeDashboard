import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE, BUS_WIDTH, busHeight, busRows, createLevel, CYCLE_SECONDS, DUCK_CLEAR, FEATURES, HUD_HEIGHT, LEVEL_WIDTH, levelHold, loopSeconds, NOTHING, riddenX, RIDE_AT, SPRING_HEIGHT,
  COIN_FADE, GRAB, HANG, HANG_SECONDS, PUFF_SECONDS, ROLL_DROP, ROLL_SECONDS, stepLevel, surfaceAt, THEMES, thingLift, thingX, VAULT_PACE,
  busLag, busX, CAMERA_X, GHOST_BUS, LATE_WAIT, LATE_DRIVE_IN, MAX_CYCLE_SECONDS, SLEIGH, WITCH,
} from '../lib/level-world.ts';
import { levelFacts, NO_FACTS } from '../lib/level-facts.ts';
import { DASH_HEIGHT, HERO_HEIGHT, thingGrip, thingSize, VAULT_HEIGHT } from '../lib/level-art.ts';
import { demoTransitData } from '../lib/transit-demo.ts';
import { demoWeatherHours } from '../lib/weather-demo.ts';
import { forecastView } from '../lib/tv-script.ts';
import { pinnedNow } from '../lib/debug-flags.ts';

const AT = pinnedNow({ hour: 18, minute: 42 }, new Date(Date.UTC(2026, 9, 4, 12)));
const T = AT.getTime();
const KINDS = ['clear', 'rain', 'snow', 'fog', 'heavy-rain', 'partly', 'cloudy'];
const week = (spread = 1) => Array.from({ length: 7 }, (_, index) => ({
  label: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'][index], high: Math.round(6 + Math.sin(index) * 5 * spread), low: Math.round(-1 - Math.cos(index) * 4 * spread), kind: KINDS[index],
}));
const hours = temperatures => temperatures.map((temperature, index) => ({
  clock: String(index * 3).padStart(2, '0') + ':00', temperature, kind: KINDS[index % KINDS.length], night: index > 3,
}));
const demo = () => {
  const facts = levelFacts({ transit: demoTransitData(T), ribbon: forecastView(demoWeatherHours(AT), AT).ribbon, days: null, now: T });
  return { ...facts, days: week() };
};

// What of her can be hit, in world pixels: the body, not the outline. Low when
// she dashes or slides, which is the whole point of doing it, and when she is
// flat out over a thing she vaults or curled up rolling out of a drop.
function body(level) {
  const low = ['dash', 'slide', 'duck', 'roll'].includes(level.pose);
  const reach = level.pose === 'dash' ? [-14, 8] : level.pose === 'slide' ? [-12, 10] : level.pose === 'vault' ? [-5, 8] : [-6, 6];
  const tall = level.pose === 'vault' ? VAULT_HEIGHT : low ? DASH_HEIGHT : HERO_HEIGHT;
  return { x0: level.x + reach[0], x1: level.x + reach[1], y0: level.y - tall + 1, y1: level.y };
}
// What of everything in her way can hit her, as boxes.
function hazards(level) {
  const boxes = [];
  for (const prop of level.props) {
    if (prop.kind === 'thing' && prop.squashAt === null) {
      const size = thingSize(prop.cls, prop.skin), left = thingX(level, prop) - Math.floor(size.width / 2), bottom = prop.y - thingLift(level, prop);
      boxes.push({ what: prop.cls, x0: left, x1: left + size.width, y0: bottom - size.height, y1: bottom });
    }
    if (prop.kind === 'beam') boxes.push({ what: 'beam', x0: prop.x, x1: prop.x + prop.w, y0: prop.y - 9, y1: prop.y });
    if (prop.kind === 'tunnel') boxes.push({ what: 'tunnel', x0: prop.x, x1: prop.x + prop.w, y0: BASE - 34, y1: BASE - DUCK_CLEAR });
  }
  return boxes;
}
const overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

// Run a level for `seconds` at the display's frame rate and report what a
// viewer would have to see for it to be broken.
function play(facts, seed, seconds, dt = 1 / 30) {
  const level = createLevel(seed);
  const loops = [];
  let started = 0, last = level.cycleStart, far = 0, most = 0, sunk = '', hit = '';
  for (let t = 0; t < seconds; t += dt) {
    stepLevel(level, dt, facts);
    if (level.cycleStart !== last) {
      if (started++) loops.push(level.cycleStart - last);
      last = level.cycleStart;
    }
    far = Math.max(far, Math.abs(level.x), Math.abs(level.genX));
    most = Math.max(most, level.grounds.length + level.props.length + level.coins.length + level.jumps.length + level.zones.length + level.holds.length);
    assert.ok(level.y < NOTHING || level.holdLeft > 0 || level.faults > 0, 'she is always somewhere');
    // Never inside what she is crossing: an arc that clips a corner is seen.
    const under = surfaceAt(level, level.x);
    if (level.y > under + 2 && !sunk) sunk = 'at ' + (level.time - level.cycleStart).toFixed(1) + ' s into a loop, ' + (level.y - under).toFixed(1) + ' px into the ground';
    assert.ok(level.y - HERO_HEIGHT >= HUD_HEIGHT - 2, 'her head stays under the header: ' + level.y.toFixed(0));
    // Nothing she passes touches her: over it, under it, or it under her.
    if (!hit && !level.hidden) {
      const her = body(level), box = hazards(level).find(candidate => overlap(her, candidate));
      if (box) hit = 'a ' + box.what + ' at ' + (level.time - level.cycleStart).toFixed(1) + ' s into a loop, she ' + level.pose + (level.airborne ? ' in the air' : '');
    }
  }
  assert.equal(sunk, '');
  assert.equal(hit, '');
  return { level, loops, far, most };
}

test('an hour of it never puts a foot wrong, on the demo data', () => {
  const { level, loops } = play(demo(), 7, 3600);
  assert.equal(level.faults, 0);
  assert.ok(loops.length >= 58, 'about a loop a minute: ' + loops.length);
  for (const seconds of loops) assert.ok(Math.abs(seconds - CYCLE_SECONDS) < 0.75, 'a loop of ' + seconds.toFixed(2) + ' s');
});

test('whatever the data makes of the sections, the loop is still a minute and still clean', () => {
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
      const { level, loops } = play(facts, seed, 420);
      assert.equal(level.faults, 0, name + ', seed ' + seed);
      assert.ok(loops.length >= 5, name);
      // A minute, or longer when a late bus is waited for, and never two.
      const exact = name !== 'every bus late';
      for (const seconds of loops) {
        assert.ok(seconds > CYCLE_SECONDS - 0.75 && seconds < (exact ? CYCLE_SECONDS + 0.75 : MAX_CYCLE_SECONDS), name + ': a loop of ' + seconds.toFixed(2) + ' s');
      }
    }
  }
});

test('every obstacle in the bag clears itself and takes no longer than it says, whatever it rolls', () => {
  for (const [name, feature] of Object.entries(FEATURES)) {
    for (let seed = 1; seed <= 60; seed++) {
      const level = createLevel(seed);
      const [length, seconds] = feature.build(level, 0, demo());
      assert.ok(length > 0 && seconds > 0, name);
      assert.ok(seconds <= feature.seconds + 0.01, name + ' takes ' + seconds.toFixed(2) + ' s, not the ' + feature.seconds + ' it says');
      // What it lays down is in the order she meets it: the runner takes the first of each.
      for (const list of [level.jumps.map(move => move.x0), level.holds.map(hold => hold.x)]) {
        for (let i = 1; i < list.length; i++) assert.ok(list[i] >= list[i - 1], name + ', seed ' + seed + ': laid down out of order');
      }
    }
  }
  assert.ok(Object.keys(FEATURES).length >= 21);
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

test('a bus grows a deck for every four times, and a ridden thing stays under her', () => {
  const times = count => ({ line: '184', destination: 'LYNGBY', times: Array(count).fill({ clock: '18:46', minutes: 4, late: false, cancelled: false }) });
  assert.deepEqual([0, 1, 4, 5, 8, 9, 12].map(count => busRows(times(count))), [1, 1, 1, 2, 2, 3, 3]);
  assert.ok(busHeight(3) > busHeight(1));
  const level = createLevel(1);
  level.x = 500;
  assert.equal(riddenX(level, { x0: 300, x1: 600 }, RIDE_AT.bus), 500 - RIDE_AT.bus);
  assert.equal(riddenX(level, { x0: 450, x1: 600 }, RIDE_AT.bus), 450, 'it waits at its stop');
  level.x = 900;
  assert.equal(riddenX(level, { x0: 300, x1: 600 }, RIDE_AT.bus), 600, 'and stops at the end of its run');
  assert.equal(surfaceAt(level, -10), BASE);
  assert.equal(surfaceAt(level, LEVEL_WIDTH * 9), NOTHING);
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

test('a spring is hopped onto and the road ahead of a bus is clear', () => {
  const level = createLevel(4);
  for (let t = 0; t < 2; t += 1 / 30) stepLevel(level, 1 / 30, demo());
  const bus = level.props.find(prop => prop.kind === 'bus');
  const springs = level.props.filter(prop => prop.kind === 'spring');
  assert.ok(bus && springs.length > 0);
  // Nothing stands anywhere the bus will be.
  for (const prop of level.props) {
    if (prop.kind === 'thing' && prop.y === BASE && !prop.carried) assert.ok(prop.x < bus.x0 || prop.x > bus.x1 + BUS_WIDTH, 'a ' + prop.cls + ' in the road');
  }
  // Each spring's pad is a step up, and she is in the air when she reaches it.
  const fresh = createLevel(4);
  let landed = false;
  for (let t = 0; t < 3 && !landed; t += 1 / 30) {
    const before = fresh.airborne;
    stepLevel(fresh, 1 / 30, demo());
    const first = fresh.props.find(prop => prop.kind === 'spring');
    if (first && Math.abs(fresh.x - first.x) < 3) { assert.ok(before, 'she arrives at the spring from a hop'); landed = true; }
  }
  assert.ok(landed);
  assert.equal(surfaceAt(level, springs[0].x), springs[0].y - SPRING_HEIGHT);
});

test('she dashes, and a bus roof always has something on it, and no two sections look alike', () => {
  const level = createLevel(21), facts = demo();
  const poses = new Set(), classes = new Set(), roofs = [], seen = new Set(), themes = [];
  for (let t = 0; t < 600; t += 1 / 30) {
    stepLevel(level, 1 / 30, facts);
    poses.add(level.pose);
    for (const prop of level.props) {
      if (prop.kind === 'thing') classes.add(prop.cls + (prop.carried ? ' on a bus' : '') + (prop.rush ? ' coming' : ''));
      if (prop.kind === 'bus' && !roofs.some(entry => entry.bus === prop)) roofs.push({ bus: prop });
      // Sections are laid down in order, so their backdrops are first seen in order.
      if (prop.kind === 'scenery' && !seen.has(prop)) { seen.add(prop); themes.push(prop.theme); }
    }
  }
  assert.ok(poses.has('dash'), 'a dash');
  for (const kind of ['flyer', 'flyer coming', 'critter coming']) assert.ok(classes.has(kind), 'a ' + kind + ': ' + [...classes].join(', '));
  assert.ok([...classes].some(kind => kind.endsWith('on a bus')), 'something rides a bus');
  assert.ok(roofs.length >= 25);
  // Section after section, the backdrop is never the one before it, and over
  // ten minutes every one has come round.
  assert.ok(themes.length >= 70, themes.length + ' sections');
  for (let i = 1; i < themes.length; i++) assert.notEqual(themes[i], themes[i - 1], 'section ' + i);
  assert.equal(new Set(themes).size, THEMES);
});

test('every bus roof has something to jump or dash, whatever the seed', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const level = createLevel(seed);
    stepLevel(level, 1 / 30, demo());
    const bus = level.props.find(prop => prop.kind === 'bus');
    const top = BASE - bus.height;
    const onRoof = level.props.filter(prop => (prop.kind === 'thing' && (prop.carried === bus || prop.y <= top)) || (prop.kind === 'beam' && prop.y === top - DUCK_CLEAR));
    assert.ok(onRoof.length >= 1, 'seed ' + seed);
  }
});

test('a run of jumps is counted, dust is left and cleared, and a coin taken lingers only a moment', () => {
  const level = createLevel(9), facts = demo();
  let chained = 0, puffed = 0, most = 0, taken = 0, lingering = 0;
  for (let t = 0; t < 180; t += 1 / 30) {
    stepLevel(level, 1 / 30, facts);
    if (level.airborne && level.chain > 0) chained++;
    puffed += level.puffs.length > 0 ? 1 : 0;
    most = Math.max(most, level.puffs.length);
    for (const puff of level.puffs) assert.ok(level.time - puff.at < PUFF_SECONDS);
    for (const piece of level.coins) if (piece.taken) {
      taken++;
      assert.ok(level.time - piece.takenAt < COIN_FADE, 'gone once its sparkle is done');
      lingering = Math.max(lingering, level.time - piece.takenAt);
    }
  }
  assert.ok(chained > 30, 'somersaults: ' + chained + ' frames');
  assert.ok(puffed > 100 && most <= 4, 'dust: ' + puffed + ' frames, at most ' + most + ' at once');
  assert.ok(taken > 0 && lingering > COIN_FADE / 2, 'coins fly up before they go');
});

test('on a moving bus she surfs and ducks, and runs on only once it has stopped', () => {
  const level = createLevel(13), facts = demo();
  const onBus = new Set(), afterStop = new Set();
  for (let t = 0; t < 300; t += 1 / 30) {
    stepLevel(level, 1 / 30, facts);
    if (level.airborne) continue;
    for (const prop of level.props) {
      if (prop.kind !== 'bus' || level.x < prop.x0 + RIDE_AT.bus || level.x >= prop.x1 + BUS_WIDTH - 8) continue;
      const driven = riddenX(level, prop, RIDE_AT.bus);
      if (driven > prop.x0) (driven < prop.x1 ? onBus : afterStop).add(level.pose);
    }
  }
  assert.deepEqual([...onBus].sort(), ['duck', 'surf'], 'while it drives');
  assert.ok(afterStop.has('run') && !afterStop.has('surf'), 'once it stops: ' + [...afterStop]);
});

test('she vaults what she can hold, at the height of the thing and no higher, and quicker than she runs', () => {
  const level = createLevel(17), facts = demo();
  const vaulted = new Set();
  let frames = 0, flat = 0;
  for (let t = 0; t < 600; t += 1 / 30) {
    const before = level.x;
    stepLevel(level, 1 / 30, facts);
    if (level.pose !== 'vault' || !level.jump) continue;
    frames++;
    const move = level.jump;
    // The thing under the middle of the vault is the one it was laid down for.
    const over = level.props.filter(prop => prop.kind === 'thing' && Math.abs(thingX(level, prop) - (move.x0 + move.x1) / 2) < 6)[0];
    assert.ok(over, 'a vault is over something');
    assert.ok(thingGrip(over.cls, over.skin), 'and something she can put a paw on: a ' + over.cls);
    vaulted.add(over.cls + (over.carried ? ' on a bus' : ''));
    const height = thingSize(over.cls, over.skin).height;
    assert.equal(move.h, height + 1, 'her paws come down on its top');
    assert.ok(move.y0 - level.y <= height + 5, 'no higher than the push off it: ' + (move.y0 - level.y).toFixed(1));
    if (level.x > move.x0 + move.up && level.x < move.x1 - move.down) { flat++; assert.ok(move.y0 - level.y >= height + 1 - 0.01, 'and never into it'); }
    if (before >= move.x0) assert.ok(level.x - before > 2.2, 'quicker than a run: ' + (level.x - before).toFixed(2) + ' px a frame');
  }
  assert.ok(VAULT_PACE > 1);
  assert.ok(frames > 150 && flat > 60, frames + ' frames of vaulting, ' + flat + ' over the top');
  for (const kind of ['low', 'tall', 'low on a bus']) assert.ok(vaulted.has(kind), 'a ' + kind + ': ' + [...vaulted].join(', '));
});

test('a ledge is leapt at, hung from for a beat and climbed, and she ends up on top of it', () => {
  const level = createLevel(23), facts = demo();
  const heights = [], kinds = new Set();
  let climbing = null, hung = 0, longest = 0;
  for (let t = 0; t < 600; t += 1 / 30) {
    const was = level.x;
    stepLevel(level, 1 / 30, facts);
    const move = level.jump;
    if (level.pose === 'climb' && move) {
      // Measured from the ground she took off from, not from her first frame in the air.
      if (!climbing) climbing = { from: move.y0, top: move.y1, wall: move.x1, since: level.time, low: level.y };
      const grab = move.x1 - GRAB;
      if (level.x >= grab) {
        // Hanging and pulling up: between where she hangs and the top, and only ever upward.
        assert.ok(level.y <= move.y1 + HANG + 0.01 && level.y >= move.y1 - 0.01, 'on the wall: ' + (level.y - move.y1).toFixed(1) + ' below its top');
        assert.ok(level.y <= climbing.low + 0.01, 'up, not down');
        climbing.low = level.y;
        if (level.holdLeft > 0) { hung++; assert.equal(level.x, grab, 'held where she caught it'); }
        else assert.ok(level.x - was < 1.2, 'at a crawl');
      }
    } else if (climbing) {
      assert.ok(!level.airborne, 'she is on it');
      assert.equal(level.y, climbing.top);
      assert.equal(surfaceAt(level, level.x), climbing.top);
      heights.push(climbing.from - climbing.top);
      longest = Math.max(longest, level.time - climbing.since);
      const bus = level.props.find(prop => prop.kind === 'bus' && Math.abs(prop.x0 - climbing.wall) < 1);
      kinds.add(bus ? 'bus' : climbing.top === BASE - 42 ? 'tower' : 'ledge');
      climbing = null;
    }
  }
  assert.ok(heights.length >= 40, heights.length + ' climbs in ten minutes');
  for (const rise of heights) assert.ok(rise >= 16, 'only what is too high to jump onto: ' + rise);
  assert.ok(hung >= heights.length * 2 && HANG_SECONDS >= 2 / 30, 'a beat hanging from each');
  assert.ok(longest < 1.6, 'and no climb is slow: ' + longest.toFixed(2) + ' s from take-off');
  for (const kind of ['bus', 'ledge']) assert.ok(kinds.has(kind), kind + ': ' + [...kinds].join(', '));
});

test('a long drop is rolled out of along the ground, and a short one is not', () => {
  const level = createLevel(31), facts = demo();
  let rolls = 0, squashes = 0, falling = null, started = 0;
  for (let t = 0; t < 600; t += 1 / 30) {
    const jump = level.jump, wasRolling = level.pose === 'roll';
    stepLevel(level, 1 / 30, facts);
    if (jump && jump.pose === 'run') falling = { top: Math.min(falling?.top ?? Infinity, level.y, jump.y0), to: jump.y1 };
    if (level.pose === 'roll') {
      if (!wasRolling) {
        rolls++;
        started = level.time;
        if (falling) assert.ok(falling.to - falling.top >= ROLL_DROP - 0.5, 'a roll is out of a long drop: ' + (falling.to - falling.top).toFixed(1));
      }
      assert.ok(!level.airborne && level.y === surfaceAt(level, level.x), 'on the ground');
      assert.ok(level.time - started < ROLL_SECONDS + 0.01, 'once over and up');
    } else if (!level.jump && falling && level.landing === 'squash') squashes++;
    if (!level.jump) falling = null;
  }
  assert.ok(rolls >= 20, rolls + ' rolls in ten minutes');
  assert.ok(squashes > rolls, 'most landings are not rolled');
});

test('she is eased ahead for a dash and behind for a climb, and is back in her place for a run', () => {
  const level = createLevel(5), facts = demo();
  const by = {};
  let home = 0, running = 0, jolt = 0;
  for (let t = 0; t < 300; t += 1 / 30) {
    const was = level.lead;
    stepLevel(level, 1 / 30, facts);
    (by[level.pose] ??= []).push(level.lead);
    jolt = Math.max(jolt, Math.abs(level.lead - was));
    if (level.pose === 'run' && !level.airborne) { running++; if (level.lead === 0) home++; }
    assert.ok(Math.abs(level.lead) <= 12);
  }
  assert.ok(Math.max(...by.dash) > 8, 'ahead in a dash');
  assert.ok(Math.min(...by.climb) < -2, 'behind in a climb');
  assert.ok(home / running > 0.75, 'in her place for ' + Math.round(100 * home / running) + '% of the running');
  assert.ok(jolt < 3.5, 'and eased, not jumped: ' + jolt.toFixed(1) + ' px in a frame');
});

const lateFirst = facts => ({ ...facts, boards: facts.boards.map((board, index) => index ? board : { ...board, times: board.times.map((time, k) => k ? time : { ...time, late: true, cancelled: false, delay: 7 }) }) });

test('a late bus is waited for at the stop, tapping, while it drives in from off the screen', () => {
  const facts = lateFirst(demo()), level = createLevel(5);
  let waited = 0, seen = null, offscreen = true, arrived = false;
  for (let t = 0; t < 12; t += 1 / 30) {
    stepLevel(level, 1 / 30, facts);
    const bus = level.props.find(prop => prop.kind === 'bus' && prop.waitX !== null);
    if (!bus) continue;
    seen = bus;
    if (level.pose === 'wait') {
      waited += 1 / 30;
      assert.equal(level.x, bus.waitX, 'still, at the stop');
      assert.equal(level.y, BASE);
      // Its front is off the left of the screen when she gets there.
      if (waited < 0.05) offscreen = busX(level, bus) + BUS_WIDTH < level.x - CAMERA_X;
      if (busLag(level, bus) === 0) arrived = true;
    }
  }
  assert.ok(seen, 'the first bus is the late one');
  assert.equal(seen.late, 7);
  assert.ok(Math.abs(waited - LATE_WAIT) < 0.1, 'waited ' + waited.toFixed(2) + ' s');
  assert.ok(offscreen && LATE_DRIVE_IN > 0, 'it drives in from off the screen');
  assert.ok(arrived, 'and is at its stop before she springs at it');
  // A bus that is on time is never waited for.
  const prompt = play(demo(), 5, 12).level;
  assert.ok(prompt.props.filter(prop => prop.kind === 'bus').every(prop => prop.waitX === null));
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
