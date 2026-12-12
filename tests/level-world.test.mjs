import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE, BUS_WIDTH, busHeight, busRows, createLevel, CYCLE_SECONDS, DUCK_CLEAR, FEATURES, HUD_HEIGHT, LEVEL_WIDTH, levelHold, loopSeconds, NOTHING, riddenX, RIDE_AT, SPRING_HEIGHT,
  COIN_FADE, GRAB, HANG, HANG_SECONDS, PUFF_SECONDS, ROLL_DROP, ROLL_SECONDS, stepLevel, surfaceAt, THEMES, thingLift, thingX, VAULT_PACE,
  busLag, busX, truckX, cubDistance, seesawHeight, CAMERA_X, GHOST_BUS, LATE_WAIT, LATE_DRIVE_IN, MAX_CYCLE_SECONDS, SLEIGH, WITCH, HATCH_AT, hatchPop, WISHES, levelWish, ENTRIES, EXITS, MOMENTS,
  HOURS, HOT, CART_TALL, BOAT_WIDTH, COLUMN_WIDTH, weekSink, CROSSINGS, TALLER,
  RAMP_LENGTH, rampY, BEAM_CARRY, doorProgress,
  wreckAngle, WRECK_BALL, crabX, CRAB_TALL, boulderX, boulderY, BOULDER_RADIUS, avalancheFront, AVALANCHE_TALL,
  asleepAt, EVENTS, eventNow, onTheHour, rushHour, HABITS, HABIT_SECONDS, habitsFor, GEAR, lookOf, REMEMBER,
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
// Swimming, only her head and back are out of the water; small, she is half
// her height.
function body(level) {
  const low = ['dash', 'slide', 'duck', 'roll', 'swim'].includes(level.pose);
  const reach = level.pose === 'dash' ? [-14, 8] : level.pose === 'slide' ? [-12, 10] : level.pose === 'vault' ? [-5, 8] : level.pose === 'tiny' ? [-3, 3] : [-6, 6];
  const tall = level.pose === 'vault' ? VAULT_HEIGHT : low ? DASH_HEIGHT : level.pose === 'tiny' ? HERO_HEIGHT / 2 : HERO_HEIGHT;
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
    if (prop.kind === 'beam' || prop.kind === 'overpass' || prop.kind === 'wash' || prop.kind === 'icicles') boxes.push({ what: prop.kind, x0: prop.x, x1: prop.x + prop.w, y0: prop.y - 9, y1: prop.y });
    // A passenger's head out of the hatch, as high as it pops.
    if (prop.kind === 'hatch') {
      const pop = hatchPop(level, prop), cx = busX(level, prop.bus) + HATCH_AT;
      if (pop > 0) boxes.push({ what: 'passenger', x0: cx - 5, x1: cx + 5, y0: BASE - prop.bus.height - pop, y1: BASE - prop.bus.height });
    }
    if (prop.kind === 'sprinkler') boxes.push({ what: 'sprinkler', x0: prop.x - 5, x1: prop.x + 6, y0: prop.y - 7, y1: prop.y });
    if (prop.kind === 'cart') boxes.push({ what: 'cart', x0: prop.x, x1: prop.x + prop.w, y0: prop.y - CART_TALL, y1: prop.y });
    if (prop.kind === 'tunnel') boxes.push({ what: 'tunnel', x0: prop.x, x1: prop.x + prop.w, y0: BASE - 34, y1: BASE - DUCK_CLEAR });
    // The bag's newer obstacles: what swings, rolls, snaps or stands in her way.
    if (prop.kind === 'wrecking') {
      const angle = wreckAngle(level, prop), cx = prop.x + prop.length * Math.sin(angle), cy = prop.y + prop.length * Math.cos(angle);
      boxes.push({ what: 'wrecking ball', x0: cx - WRECK_BALL, x1: cx + WRECK_BALL, y0: cy - WRECK_BALL, y1: cy + WRECK_BALL });
    }
    if (prop.kind === 'crab') boxes.push({ what: 'crab', x0: crabX(level, prop) - 15, x1: crabX(level, prop) + 15, y0: BASE - CRAB_TALL + 1, y1: BASE });
    if (prop.kind === 'boulder') {
      const cx = boulderX(level, prop), cy = boulderY(level, prop);
      boxes.push({ what: 'boulder', x0: cx - BOULDER_RADIUS, x1: cx + BOULDER_RADIUS, y0: cy - BOULDER_RADIUS, y1: cy + BOULDER_RADIUS });
    }
    if (prop.kind === 'avalanche') boxes.push({ what: 'avalanche', x0: avalancheFront(level, prop) - 60, x1: avalancheFront(level, prop), y0: BASE - AVALANCHE_TALL, y1: BASE });
    if (prop.kind === 'chimney') boxes.push({ what: 'chimney', x0: prop.x - 3, x1: prop.x + 3, y0: prop.y - 14, y1: prop.y });
    if (prop.kind === 'mousehole') boxes.push({ what: 'wall', x0: prop.x, x1: prop.x + prop.w, y0: prop.top, y1: BASE - 14 });
    if (prop.kind === 'spikes') boxes.push({ what: 'spikes', x0: prop.x, x1: prop.x + prop.w, y0: BASE - 7, y1: BASE });
  }
  return boxes;
}
const overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

// Run a level for `seconds` at the display's frame rate and report what a
// viewer would have to see for it to be broken.
function play(facts, seed, seconds, dt = 1 / 30, wish = {}, look = () => {}) {
  const level = createLevel(seed);
  level.wish = wish;
  const loops = [];
  let started = 0, last = level.cycleStart, far = 0, most = 0, sunk = '', hit = '';
  for (let t = 0; t < seconds; t += dt) {
    stepLevel(level, dt, facts);
    look(level);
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
    if (!hit && !level.hidden && level.pose !== 'pipe' && level.pose !== 'warp') {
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
  level.wish = { entry: 'spring' };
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
  fresh.wish = level.wish;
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
  assert.ok(roofs.length >= 3, roofs.length + ' buses in the departure rotation');
  // Section after section, the backdrop is never the one before it, and over
  // ten minutes every one has come round.
  assert.ok(themes.length >= 50, themes.length + ' sections');
  for (let i = 1; i < themes.length; i++) assert.notEqual(themes[i], themes[i - 1], 'section ' + i);
  assert.equal(new Set(themes).size, THEMES);
});

test('every bus roof has something to jump or dash, whatever the seed', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const level = createLevel(seed);
    level.wish = { entry: 'random' };
    stepLevel(level, 1 / 30, demo());
    const bus = level.props.find(prop => prop.kind === 'bus');
    const top = BASE - bus.height;
    const onRoof = level.props.filter(prop => (prop.kind === 'thing' && (prop.carried === bus || prop.y <= top)) || (['beam', 'overpass', 'wash'].includes(prop.kind) && prop.y === top - DUCK_CLEAR)
      || prop.kind === 'bump' || (prop.kind === 'hatch' && prop.bus === bus));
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
  for (let t = 0; t < 720; t += 1 / 30) {
    // Include a guaranteed roof vault after the ten minutes of random obstacles.
    if (t >= 600 && !level.wish.moment) level.wish = { moment: 'luggage' };
    const before = level.x;
    stepLevel(level, 1 / 30, facts);
    if (level.pose !== 'vault' || !level.jump) continue;
    frames++;
    const move = level.jump;
    // The thing under the middle of the vault is the one it was laid down for.
    // A case sliding down a bus roof at her is where it is met, not where it is now.
    const over = level.props.filter(prop => prop.kind === 'thing' && Math.abs((prop.carried ? prop.x : thingX(level, prop)) - (move.x0 + move.x1) / 2) < 6)[0];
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
  level.wish = { entry: 'spring' };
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
  assert.ok(heights.length >= 15, heights.length + ' climbs in ten minutes');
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
    // Out of a barrel or off a crab she is thrown, and rolls whatever the drop.
    else if (jump) falling = null;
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
  level.wish = { entry: 'spring' };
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
  const prompt = play(demo(), 5, 12, 1 / 30, level.wish).level;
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

test('a wish asks the generator for things by name, and only for names it knows', () => {
  assert.deepEqual(levelWish('?wish=zip,tunnel,truck'), { entry: 'zip', moment: 'tunnel', exit: 'truck' });
  assert.deepEqual(levelWish('?wish=hatch,nonsense'), { rider: 'hatch' });
  assert.deepEqual(levelWish(''), {});
  for (const [key, names] of Object.entries(WISHES)) assert.ok(names.length > 0 && new Set(names).size === names.length, key);
});

const BUS_WISHES = ['entry', 'exit', 'moment', 'rider'];
test('every way onto a bus, every way off it and everything on its roof is clean, and each comes up by itself', () => {
  for (const [key, names] of Object.entries(WISHES).filter(([key]) => BUS_WISHES.includes(key))) {
    for (const name of names) {
      for (const seed of [1, 2, 3]) {
        // Wished for, every bus has it: three loops of nothing but it.
        const level = createLevel(seed);
        level.wish = { [key]: name };
        let hit = '', sunk = '';
        for (let t = 0; t < 3 * CYCLE_SECONDS; t += 1 / 30) {
          stepLevel(level, 1 / 30, demo());
          if (!sunk && level.y > surfaceAt(level, level.x) + 2) sunk = (level.y - surfaceAt(level, level.x)).toFixed(1) + ' px into the ground, ' + level.pose;
          if (!hit && !level.hidden) {
            const box = hazards(level).find(candidate => overlap(body(level), candidate));
            if (box) hit = 'a ' + box.what + ', she ' + level.pose;
          }
        }
        assert.equal(level.faults, 0, key + ' ' + name + ', seed ' + seed);
        assert.equal(sunk, '', key + ' ' + name);
        assert.equal(hit, '', key + ' ' + name);
      }
    }
  }
  // Left to roll, each comes round in an hour of buses.
  const level = createLevel(3), seen = new Set();
  level.wish = { entry: 'random' };
  for (let t = 0; t < 3600; t += 1 / 30) {
    stepLevel(level, 1 / 30, demo());
    for (const prop of level.props) seen.add(prop.kind + (prop.kind === 'thing' && prop.carried && prop.rush ? (prop.drone ? ' drone' : ' luggage') : ''));
    seen.add('pose ' + level.pose);
  }
  for (const kind of ['pylon', 'wire', 'awning', 'saucer', 'truck', 'overpass', 'wash', 'bump', 'signal', 'hatch', 'thing luggage', 'thing drone', 'pose swing', 'pose slide', 'pose hang']) {
    assert.ok(seen.has(kind), kind + ': ' + [...seen].filter(entry => !entry.startsWith('pose')).join(', '));
  }
  assert.ok(ENTRIES.length >= 5 && EXITS.length >= 4 && MOMENTS.length >= 10);
});

test('a lorry is under her when she lands on its tarp, and a red light holds the bus and her still', () => {
  const level = createLevel(4);
  level.wish = { exit: 'truck', moment: 'light' };
  let landed = 0, stood = 0, wasX = 0, bounce = null;
  for (let t = 0; t < 14; t += 1 / 30) {
    stepLevel(level, 1 / 30, demo());
    const truck = level.props.find(prop => prop.kind === 'truck');
    const coach = level.props.find(prop => prop.kind === 'bus');
    if (truck && coach && truck.x > coach.x1 && truck.x < coach.x1 + BUS_WIDTH + 118) {
      assert.ok(truckX(truck, level.x) - 49 > busX(level, coach) + BUS_WIDTH + 5, 'clear of the mirror');
    }
    // The first frame of the bounce off the tarp: the lorry is right under her.
    if (truck && level.jump && level.jump.x0 === truck.x && level.jump !== bounce) {
      bounce = level.jump;
      landed++;
      assert.equal(level.jump.y0, truck.y);
      assert.ok(Math.abs(truckX(truck, level.x) - level.x) < 6, 'the tarp is where she lands');
    }
    const light = level.props.find(prop => prop.kind === 'signal');
    if (light && level.x === light.x && level.holdLeft > 0) {
      stood++;
      const bus = level.props.find(prop => prop.kind === 'bus');
      assert.equal(busX(level, bus), level.x - RIDE_AT.bus, 'the bus stands with her');
      if (stood > 1) assert.equal(level.x, wasX);
      wasX = level.x;
    }
  }
  assert.ok(landed >= 1, 'she lands on the tarp');
  assert.ok(stood > 30, 'and stands at the light: ' + stood + ' frames');
});

test('the mirror catch takes several steps and the cub follows actual travel through pace changes', () => {
  const l = createLevel(7), facts = demo(), history = [];
  l.wish = { entry: 'zip', exit: 'mirror' };
  let caught = 0, previous = BASE;
  for (let i = 0; i < 420; i++) {
    stepLevel(l, 1 / 30, facts);
    if (l.pose === 'hang' && l.jump.x1 - l.jump.x0 === 5) {
      caught++;
      assert.ok(Math.abs(l.y - previous) < 5);
    }
    previous = l.y;
    if (history.length >= 13) assert.ok(Math.abs(cubDistance(l, 13) - (l.travel - history.at(-13))) < 0.001);
    history.push(l.travel);
    if (l.pose === 'swing') break;
  }
  assert.ok(caught >= 10);
});

test('the seesaw raises the fox progressively before release', () => {
  const samples = Array.from({ length: 6 }, (_, i) => seesawHeight((5 - i) / 30));
  assert.equal(samples[0], BASE - 4);
  assert.equal(samples.at(-1), BASE - 19);
  for (let i = 1; i < samples.length; i++) {
    const lift = samples[i - 1] - samples[i];
    assert.ok(lift > 0 && lift < 5);
  }
});

test('the saucer carries the dressed fox to the roof and the ramp supports every slide frame', () => {
  for (const count of [1, 5, 12]) {
    const level = createLevel(7), facts = demo();
    facts.boards[0].times = Array(count).fill({ clock: '18:46', minutes: 4, late: false, cancelled: false });
    level.wish = { entry: 'saucer', exit: 'slide', moment: 'none' };
    let lifted = 0, carried = 0, sliding = 0, previous = BASE;
    for (let tick = 0; tick < 480; tick++) {
      stepLevel(level, 1 / 30, facts);
      if (level.pose === 'beam') {
        assert.ok(!level.hidden);
        assert.ok(Math.abs(level.y - previous) < 7);
        if (level.holdLeft > 0) lifted++;
        else if (level.x - level.jump.x0 < BEAM_CARRY) {
          assert.equal(level.y, level.jump.y0);
          carried++;
        }
      }
      if (level.pose === 'slide') {
        const bus = level.props.find(p => p.kind === 'bus');
        assert.ok(bus.ramp);
        const along = level.x - bus.x1 - BUS_WIDTH;
        assert.ok(along >= 0 && along <= RAMP_LENGTH);
        assert.ok(Math.abs(level.y - rampY(bus.height, along)) < 0.001);
        assert.ok(level.y >= previous && level.y - previous < 6);
        sliding++;
      } else if (sliding) {
        assert.equal(level.y, BASE);
        break;
      }
      previous = level.y;
    }
    assert.ok(lifted >= 47 && carried >= 14 && sliding >= 23);
  }
});

// Hours that between them have every weather an hour has a look for, and
// steps between them long enough to ski down and ride up.
const HOUR_SETS = [
  [[-6, 'clear'], [-2, 'clear'], [30, 'clear'], [26, 'partly'], [8, 'cloudy'], [4, 'overcast']],
  [[3, 'heavy-rain'], [1, 'snow'], [-1, 'snow'], [10, 'rain'], [30, 'clear'], [-5, 'clear']],
  [[24, 'clear'], [-8, 'clear'], [12, 'overcast'], [-3, 'snow'], [28, 'clear'], [5, 'heavy-rain']],
].map(list => list.map(([temperature, kind], index) => ({ clock: '0' + index + ':00', temperature, kind, night: index > 3 })));

test('every kind of forecast hour is clean, and each comes up by itself in its own weather', () => {
  const seen = new Set();
  const look = level => {
    for (const prop of level.props) seen.add(prop.kind);
    seen.add('pose ' + level.pose);
    // In the paper boat, the boat is under her.
    const boat = level.props.find(prop => prop.kind === 'boat' && level.x >= prop.x0 && level.x < prop.x1 + BOAT_WIDTH);
    if (boat) {
      const under = riddenX(level, boat, RIDE_AT.boat);
      assert.ok(level.x >= under && level.x <= under + BOAT_WIDTH, 'the boat is under her');
    }
  };
  for (const [key, names] of Object.entries(WISHES).filter(([key]) => !BUS_WISHES.includes(key))) {
    for (const name of names) {
      for (const [set, hours] of HOUR_SETS.entries()) {
        for (const seed of [1, 2]) {
          const { level } = play({ ...demo(), hours }, seed, CYCLE_SECONDS + 5, 1 / 30, { [key]: name }, look);
          assert.equal(level.faults, 0, key + ' ' + name + ', hours ' + set + ', seed ' + seed);
        }
      }
    }
  }
  for (const kind of ['pond', 'icicles', 'snowball', 'sprinkler', 'cart', 'cloud', 'flood', 'boat', 'slope', 'thermal', 'pose ski', 'pose lift']) assert.ok(seen.has(kind), kind);
  // Left to roll, each comes up on hours with its weather.
  const rolled = new Set();
  for (const hours of HOUR_SETS) {
    for (let seed = 1; seed <= 12; seed++) {
      const level = createLevel(seed);
      for (let t = 0; t < CYCLE_SECONDS; t += 1 / 30) {
        stepLevel(level, 1 / 30, { ...NO_FACTS, hours });
        for (const prop of level.props) rolled.add(prop.kind);
      }
    }
  }
  for (const kind of ['pond', 'icicles', 'snowball', 'sprinkler', 'cart', 'cloud', 'boat', 'slope', 'thermal']) assert.ok(rolled.has(kind), kind + ' by itself');
  assert.ok(HOURS.length >= 12 && HOT === 23);
});

test('a wish for an hour its weather does not allow is not granted', () => {
  const hours = [[30, 'clear'], [28, 'clear'], [26, 'clear'], [27, 'clear'], [25, 'clear'], [24, 'clear']].map(([temperature, kind], index) => ({ clock: '0' + index + ':00', temperature, kind, night: false }));
  const level = createLevel(5);
  level.wish = { hour: 'pond' };
  for (let t = 0; t < CYCLE_SECONDS; t += 1 / 30) stepLevel(level, 1 / 30, { ...NO_FACTS, hours });
  assert.ok(!level.props.some(prop => prop.kind === 'pond'), 'no pond on a hot day');
});

// Weeks that between them have every weather a column's top has a look for,
// days alike side by side, and much warmer days to get up to.
const WEEK_LABELS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const WEEKS = [
  [[6, 'clear'], [6, 'clear'], [7, 'snow'], [14, 'rain'], [3, 'clear'], [3, 'clear'], [9, 'cloudy']],
  [[2, 'snow'], [12, 'clear'], [12, 'clear'], [4, 'snow'], [20, 'clear'], [8, 'rain'], [8, 'partly']],
  [[10, 'rain'], [10, 'rain'], [25, 'clear'], [9, 'clear'], [9, 'clear'], [15, 'snow'], [1, 'clear']],
].map(list => list.map(([high, kind], index) => ({ label: WEEK_LABELS[index], high, low: high - 6, kind })));

test('every way across the week is clean, each column is up before she is on it, and each comes up by itself', () => {
  const seen = new Set();
  const look = level => {
    for (const prop of level.props) seen.add(prop.kind + (prop.kind === 'summit' ? ' ' + prop.what : ''));
    seen.add('pose ' + level.pose);
    // The column she is on, or coming down onto, has risen out of the water.
    for (const piece of level.grounds) {
      if (piece.skin !== 'column') continue;
      const target = level.jump ? level.jump.x1 : level.x;
      if ((level.x >= piece.x && level.x < piece.x + piece.w) || (target >= piece.x && target < piece.x + piece.w)) {
        assert.equal(weekSink(level, piece.x + COLUMN_WIDTH / 2), 0, 'a column still in the water under her');
      }
    }
  };
  for (const [key, names] of Object.entries(WISHES).filter(([key]) => ['crossing', 'taller', 'glider'].includes(key))) {
    for (const name of names) {
      for (const [set, days] of WEEKS.entries()) {
        for (const seed of [1, 2]) {
          const { level } = play({ ...demo(), days }, seed, CYCLE_SECONDS + 5, 1 / 30, { [key]: name }, look);
          assert.equal(level.faults, 0, key + ' ' + name + ', week ' + set + ', seed ' + seed);
        }
      }
    }
  }
  for (const kind of ['summit parasol', 'summit snowcap', 'summit waterfall', 'summit picnic', 'summit lighthouse', 'rope', 'serpent', 'whale', 'bunting', 'glider', 'pose arch', 'pose glide', 'pose lift']) {
    assert.ok(seen.has(kind), kind);
  }
  const rolled = new Set();
  for (const days of WEEKS) {
    for (let seed = 1; seed <= 12; seed++) {
      const level = createLevel(seed);
      for (let t = 0; t < CYCLE_SECONDS; t += 1 / 30) {
        stepLevel(level, 1 / 30, { ...NO_FACTS, days });
        for (const prop of level.props) rolled.add(prop.kind);
      }
    }
  }
  for (const kind of ['rope', 'serpent', 'whale', 'glider']) assert.ok(rolled.has(kind), kind + ' by itself');
  assert.ok(CROSSINGS.length === 3 && TALLER.length === 2);
});

// The obstacles of the bag that came with the shaft and the swings, each laid
// down on its own between two stretches of flat ground, as the strip does.
const NEWER = ['wardrobe', 'shaft', 'swings', 'minecart', 'pipe', 'swim', 'boulder', 'wrecking', 'seesaw', 'barrels', 'grind', 'vents', 'drawbridge', 'loop', 'shrink', 'huge', 'portals',
  'crab', 'pogo', 'chimneys', 'toadstools', 'timber', 'girder', 'neon', 'swans', 'hook', 'avalanche', 'skijump', 'chairlift'];
function alone(name, seed) {
  const level = createLevel(seed);
  level.theme = FEATURES[name].theme ?? 0;
  const flat = (x, w) => level.grounds.push({ x, w, top: BASE, skin: 'grass', night: false, hidden: false, thin: false, crumble: false, fall: 0 });
  const [length, seconds] = FEATURES[name].build(level, 30, NO_FACTS);
  flat(0, 30);
  flat(30 + length, 4000);
  level.genX = 4030 + length;
  return { level, length, seconds };
}

test('the fox jumps into every station, changes only while hidden, and jumps back out', () => {
  for (const kind of ['phone-booth', 'oak-wardrobe', 'laundromat', 'ufo-closet', 'mimic-chest']) {
    const level = createLevel(7);
    level.wish = levelWish('?wish=' + kind);
    const [length] = FEATURES.wardrobe.build(level, 30, NO_FACTS);
    const station = level.props.find(prop => prop.kind === 'wardrobe');
    assert.equal(station.station, kind);
    const flat = (x, w) => level.grounds.push({ x, w, top: BASE, skin: 'grass', night: false, hidden: false, thin: false, crumble: false, fall: 0 });
    flat(0, 30);
    flat(30 + length, 2500);
    level.genX = 2530 + length;
    let entered = false, exited = false, hid = false;
    for (let frame = 0; frame < 110; frame++) {
      const was = level.wardrobeChanges;
      stepLevel(level, 1 / 30, { ...NO_FACTS, outfit: frame < 18 ? 'rain' : 'snow' });
      if (level.wardrobeChanges !== was) {
        assert.ok(level.hidden, kind + ': changed out of sight');
        assert.equal(doorProgress(level.holdLeft), 1, 'fully shut');
      }
      if (level.pose === 'change') assert.equal(level.hidden, doorProgress(level.holdLeft) === 1);
      if (!level.hidden && level.airborne && level.x < station.x) entered = true;
      if (level.hidden) hid = true;
      if (!level.hidden && level.airborne && level.x > station.x) exited = true;
      assert.equal(level.dressed.outfit, level.wardrobeChanges === 0 ? 'rain' : 'snow');
    }
    assert.ok(entered && hid && exited, kind + ': completed all three phases');
    assert.equal(level.wardrobeChanges, 1);
    assert.equal(level.faults, 0);
  }
});

test('every newer obstacle is cleared on its own, whatever it rolls, in the time it says it takes', () => {
  for (const name of NEWER) {
    assert.ok(FEATURES[name], name);
    for (let seed = 1; seed <= 30; seed++) {
      const { level, length, seconds } = alone(name, seed);
      let t = 0, sunk = '', hit = '';
      for (; level.x < 30 + length && t < 20; t += 1 / 30) {
        stepLevel(level, 1 / 30, NO_FACTS);
        if (!sunk && level.y > surfaceAt(level, level.x) + 2) sunk = (level.y - surfaceAt(level, level.x)).toFixed(1) + ' px in, ' + level.pose;
        if (!hit && !level.hidden && level.pose !== 'pipe' && level.pose !== 'warp') {
          const box = hazards(level).find(candidate => overlap(body(level), candidate));
          if (box) hit = 'a ' + box.what + ', she ' + level.pose + ' at ' + (level.x - 30).toFixed(0);
        }
        assert.ok(level.y - HERO_HEIGHT >= HUD_HEIGHT - 2, name + ': under the header');
      }
      assert.equal(level.faults, 0, name + ', seed ' + seed);
      assert.equal(sunk, '', name + ', seed ' + seed);
      assert.equal(hit, '', name + ', seed ' + seed);
      // From her first step onto it to her last, as long as it said, to a couple of frames.
      assert.ok(Math.abs(t - 0.5 - seconds) < 0.07, name + ': ' + (t - 0.5).toFixed(2) + ' s, not ' + seconds.toFixed(2));
    }
  }
});

test('an obstacle that belongs to a backdrop only comes up under it, and every newer one comes up in a few hours', () => {
  const home = { chimney: 0, toadstool: 1, timber: 1, girder: 2, neon: 2, swan: 3, hook: 3, avalanche: 4, skijump: 4, chairlift: 4 };
  const seen = new Set(), checked = new Set();
  for (const seed of [5, 6, 7]) {
    const level = createLevel(seed);
    for (let t = 0; t < 3600; t += 1 / 30) {
      stepLevel(level, 1 / 30, demo());
      for (const prop of level.props) {
        seen.add('prop ' + prop.kind);
        if (!(prop.kind in home) || checked.has(prop)) continue;
        checked.add(prop);
        const under = level.props.find(other => other.kind === 'scenery' && prop.x >= other.x && prop.x < other.x + other.w);
        assert.ok(under, prop.kind + ' under a backdrop');
        assert.equal(under.theme, home[prop.kind], prop.kind + ' under backdrop ' + under.theme);
      }
      seen.add('pose ' + level.pose);
    }
  }
  for (const kind of ['shaft', 'swing', 'minecart', 'pipe', 'pool', 'boulder', 'wrecking', 'seesaw', 'blaster', 'rail', 'vent', 'drawbridge', 'loop', 'mushroom', 'mousehole', 'portal', 'crab', 'pogo', ...Object.keys(home)]) {
    assert.ok(seen.has('prop ' + kind), kind);
  }
  for (const pose of ['kick', 'rope', 'pipe', 'swim', 'grind', 'loop', 'tiny', 'giant', 'pogo', 'soar', 'ride', 'warp', 'brace']) assert.ok(seen.has('pose ' + pose), pose);
});

test('an obstacle wished for comes up wherever it fits, and stays clean', () => {
  for (const name of ['loop', 'wrecking', 'chimneys']) {
    const { level } = play(demo(), 4, 2 * CYCLE_SECONDS, 1 / 30, { obstacle: name });
    assert.equal(level.faults, 0, name);
  }
  const level = createLevel(4);
  level.wish = levelWish('?wish=loop');
  let loops = 0;
  const met = new Set();
  for (let t = 0; t < CYCLE_SECONDS; t += 1 / 30) {
    stepLevel(level, 1 / 30, demo());
    for (const prop of level.props) if (prop.kind === 'loop' && !met.has(prop)) { met.add(prop); loops++; }
  }
  assert.ok(loops >= 4, loops + ' loops in a loop of the level');
  assert.ok(WISHES.obstacle.includes('chairlift') && !WISHES.obstacle.includes('hop'), 'a name already wished for elsewhere is not an obstacle wish');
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

test('each of her habits, wished for, is a stop on the flat that keeps the loop its length and clean', () => {
  for (const habit of HABITS) {
    let frames = 0;
    const { level, loops } = play(demo(), 2, 4 * CYCLE_SECONDS, 1 / 30, { habit }, level => {
      if (level.pose === habit) {
        frames++;
        assert.ok(!level.airborne, habit + ' on her feet');
        assert.equal(surfaceAt(level, level.x), BASE, habit + ' on the flat');
      }
    });
    assert.equal(level.faults, 0, habit);
    assert.ok(frames > HABIT_SECONDS[habit] * 30 * 0.8, habit + ': ' + frames + ' frames');
    for (const seconds of loops) assert.ok(Math.abs(seconds - CYCLE_SECONDS) < 0.75, habit + ': a loop of ' + seconds.toFixed(2) + ' s');
  }
});

test('her habits go with the hour and the weather, and come up on their own', () => {
  assert.deepEqual(habitsFor({ ...NO_FACTS, clock: 6 * 60, temperature: -2, kind: 'rain' }), ['yawn', 'sneeze', 'shake']);
  assert.deepEqual(habitsFor({ ...NO_FACTS, clock: 14 * 60, temperature: 15, kind: 'clear' }), []);
  assert.deepEqual(habitsFor({ ...NO_FACTS, clock: 23 * 60, temperature: null, kind: null }), ['yawn']);
  const seen = new Set();
  play({ ...demo(), clock: 6 * 60, temperature: -2, kind: 'rain' }, 3, 1200, 1 / 10, {}, level => { if (HABITS.includes(level.pose)) seen.add(level.pose); });
  assert.ok(seen.size >= 3, [...seen].join());
});

test('gear is found on the flat at the start of a long stretch and kept to its end, and only drawn', () => {
  for (const item of GEAR) {
    const found = new Set();
    play(demo(), 5, 2 * CYCLE_SECONDS, 1 / 30, { gear: item }, level => {
      for (const prop of level.props) {
        if (prop.kind !== 'gear' || found.has(prop)) continue;
        found.add(prop);
        assert.equal(prop.item, item);
        assert.ok(prop.w >= 6 * 60 * 0.5, item + ': kept for ' + prop.w + ' px');
        assert.equal(surfaceAt(level, prop.x), BASE, item + ' lies on the ground');
      }
    });
    assert.ok(found.size > 0, item);
  }
  // Without a wish: an umbrella only in the rain.
  const items = new Set();
  play(demo(), 8, 1200, 1 / 10, {}, level => { for (const prop of level.props) if (prop.kind === 'gear') items.add(prop.item); });
  assert.ok(items.size >= 2, [...items].join());
  assert.ok(!items.has('umbrella') || ['rain', 'heavy-rain', 'snow'].includes(demo().kind));
});

test('no obstacle is laid looking like one laid in the last ten minutes, and each rolls many looks', () => {
  for (const seed of [1, 5, 9]) {
    const level = createLevel(seed), seen = new Set(), laid = [];
    for (let t = 0; t < 2 * REMEMBER; t += 0.25) {
      stepLevel(level, 0.25, NO_FACTS);
      for (const entry of level.recent) if (!seen.has(entry)) { seen.add(entry); if (!entry.key.startsWith('gear:')) laid.push(entry); }
    }
    assert.ok(laid.length > 200, seed + ': ' + laid.length + ' laid');
    laid.forEach((entry, i) => {
      const again = laid.slice(0, i).find(before => before.key === entry.key && entry.at - before.at < REMEMBER);
      assert.ok(!again, seed + ': ' + entry.key.split(':')[0] + ' at ' + Math.round(entry.at) + ' s looks as it did at ' + Math.round(again?.at) + ' s');
    });
  }
  // Alone, from forty seeds: a different layout, colour or skin most times.
  for (const [name, feature] of Object.entries(FEATURES)) {
    const looks = new Set();
    for (let seed = 1; seed <= 40; seed++) {
      const level = createLevel(seed);
      level.theme = feature.theme ?? 0;
      feature.build(level, 30, NO_FACTS);
      looks.add(lookOf(level, 30, [0, 0, 0, 0, 0, 0]));
    }
    assert.ok(looks.size >= 12, name + ': ' + looks.size + ' looks in forty');
  }
});
