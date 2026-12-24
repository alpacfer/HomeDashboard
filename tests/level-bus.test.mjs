import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE, BUS_WIDTH, busHeight, busRows, createLevel, CYCLE_SECONDS, DUCK_CLEAR, LEVEL_WIDTH, NOTHING, riddenX, RIDE_AT, SPRING_HEIGHT, stepLevel,
  surfaceAt, busLag, busX, truckX, cubDistance, seesawHeight, CAMERA_X, LATE_WAIT, LATE_DRIVE_IN, WISHES, ENTRIES, EXITS, MOMENTS, RAMP_LENGTH, rampY,
  BEAM_CARRY,
} from '../lib/level/world.ts';
import { demo, body, hazards, overlap, play, BUS_WISHES } from './helpers/level-world.mjs';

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
