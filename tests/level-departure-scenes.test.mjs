import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEPARTURE_SCENES, DEPARTURE_STAGES, drawDepartureSet, lockWater } from '../lib/level/departure-scenes.ts';
import { crossingView, drawLevel } from '../lib/level/draw.ts';
import { NO_FACTS } from '../lib/level/facts.ts';
import { createFrame } from '../lib/shared/pixel.ts';
import { PALETTE } from '../lib/shared/tv-art.ts';
import { createLevel, levelWish, STEP_SECONDS, stepLevel, surfaceAt } from '../lib/level/world.ts';

const hud = { clock: '18:42', date: 'TUE 8 DEC', light: 'dusk' };
const time = { clock: '18:46', minutes: 4, late: false, cancelled: false };
const facts = {
  ...NO_FACTS,
  boards: NO_FACTS.boards.map(board => ({
    ...board,
    times: Array.from({ length: 12 }, (_, i) => ({ ...time, late: i === 1, delay: i === 1 ? 7 : 0, cancelled: i === 0 })),
  })),
};

test('a shuffled rotation shows each set once before repeating, without repeating across a bag boundary', () => {
  const level = createLevel(10), known = new Set(), order = [];
  while (order.length < 20) {
    stepLevel(level, STEP_SECONDS, facts);
    for (const prop of level.props) {
      if ((prop.kind !== 'departure-set' && prop.kind !== 'bus') || known.has(prop)) continue;
      known.add(prop);
      order.push(prop.kind === 'bus' ? 'night-bus' : prop.scene);
      assert.equal(prop.board, facts.boards[(order.length - 1) % 3]);
    }
    assert.ok(level.time < 700);
  }
  for (let i = 0; i + 5 <= order.length; i += 5) assert.deepEqual(order.slice(i, i + 5).sort(), [...DEPARTURE_SCENES].sort());
  assert.ok(order.slice(1).every((scene, i) => scene !== order[i]));
  assert.equal(level.faults, 0);
});

for (const scene of DEPARTURE_SCENES) test(scene + ' plays cleanly and draws on the existing palette', () => {
  const level = createLevel(7), frame = createFrame(320, 180);
  level.wish = levelWish('?wish=' + scene);
  const poses = new Set(), colours = new Set(Object.values(PALETTE).map(rgb => rgb.join(',')));
  for (let tick = 0; tick < 360; tick++) {
    stepLevel(level, STEP_SECONDS, facts);
    assert.ok(level.y <= surfaceAt(level, level.x) + 2, 'clear of the ground, frame ' + tick);
    poses.add(level.pose);
    if (tick % 35) continue;
    drawLevel(frame, level, facts, hud);
    for (let i = 0; i < frame.data.length; i += 4) {
      assert.equal(frame.data[i + 3], 255);
      assert.ok(colours.has(frame.data.slice(i, i + 3).join(',')));
    }
  }
  const expected = {
    'harbour-lock': ['wait', 'brace', 'surf'],
    'fox-subway': ['wait', 'brace', 'duck', 'climb'],
    'clockwork-station': ['wait', 'brace'],
    'rooftop-post': ['wait', 'climb', 'grind', 'brace'],
    'night-bus': ['wait', 'hang', 'surf', 'swing'],
  };
  for (const pose of expected[scene]) assert.ok(poses.has(pose), pose);
  assert.equal(level.faults, 0);
});

test('the lock fills only during the slow lift and holds its level for the tender', () => {
  const { moves } = DEPARTURE_STAGES['harbour-lock'];
  const lift = moves.find(move => move.pace === 0.22);
  assert.equal(lockWater(lift.start - 10), lift.from + 6);
  assert.equal(lockWater(lift.start), lift.from + 6);
  assert.ok(lockWater((lift.start + lift.end) / 2) < lockWater(lift.start));
  assert.equal(lockWater(lift.end + 30), lift.to + 6);
});

test('station walls stay within the building and leave sky above the roof', () => {
  for (const scene of ['fox-subway', 'clockwork-station', 'rooftop-post']) {
    const { width } = DEPARTURE_STAGES[scene];
    for (const local of [-50, 42, 155, width - 10]) {
      const frame = createFrame(520, 180);
      drawDepartureSet(frame, scene, 80, local, 0, 0);
      for (let y = 0; y < 158; y++) {
        const opaque = x => frame.data[4 * (y * frame.width + x) + 3];
        assert.equal(opaque(79), 0, scene);
        assert.equal(opaque(80 + width), 0, scene);
        if (y < 25) assert.equal(opaque(200), 0, scene);
      }
    }
  }
});

test('the camera leads into the crossing and holds through consecutive lights', () => {
  const level = createLevel(7);
  level.wish = levelWish('?wish=spring,light');
  let previous = 0, stops = 0;
  for (let i = 0; i < 390; i++) {
    stepLevel(level, STEP_SECONDS, facts);
    const view = crossingView(level);
    assert.ok(Math.abs(view - previous) <= 2);
    if (level.pose === 'surf' && level.holdLeft > 0) {
      assert.equal(view, 44);
      stops++;
    }
    previous = view;
  }
  assert.ok(stops > 80);
});
