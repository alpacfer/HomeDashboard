import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawLevel, ROOFS } from '../lib/level/draw.ts';
import { FRONT_KINDS, MATERIALS, OBSTACLE_KINDS, PAINT, TREES } from '../lib/level/obstacles.ts';
import { BASE, createLevel, FEATURES, LEVEL_HEIGHT, LEVEL_WIDTH, PAINTS, ROOF_TINTS, STEP_SECONDS, stepLevel, TINTS, TREE_LOOKS } from '../lib/level/world.ts';
import { NO_FACTS } from '../lib/level/facts.ts';
import { createFrame } from '../lib/shared/pixel.ts';
import { PALETTE } from '../lib/shared/tv-art.ts';

const palette = new Set(Object.values(PALETTE).map(colour => colour.join(',')));
const NEWER = ['shaft', 'swings', 'minecart', 'pipe', 'swim', 'boulder', 'wrecking', 'seesaw', 'barrels', 'grind', 'vents', 'drawbridge', 'loop', 'shrink', 'huge', 'portals',
  'crab', 'pogo', 'chimneys', 'toadstools', 'timber', 'girder', 'neon', 'swans', 'hook', 'avalanche', 'skijump', 'chairlift'];

// One obstacle on its own between flat ground, under its own backdrop.
function alone(name) {
  const level = createLevel(3);
  level.theme = FEATURES[name].theme ?? 0;
  const flat = (x, w) => level.grounds.push({ x, w, top: BASE, skin: 'grass', night: false, hidden: false, thin: false, crumble: false, fall: 0 });
  const [length] = FEATURES[name].build(level, 30, NO_FACTS);
  flat(0, 30);
  flat(30 + length, 4000);
  level.props.push({ kind: 'scenery', x: -400, w: 4800, theme: level.theme });
  level.genX = 4030 + length;
  return { level, length };
}

test('every kind of prop the newer obstacles lay down has a drawing', () => {
  for (const name of NEWER) {
    const { level } = alone(name);
    for (const prop of level.props) {
      if (['scenery', 'thing', 'spikes'].includes(prop.kind)) continue;
      assert.ok(OBSTACLE_KINDS.includes(prop.kind), name + ': ' + prop.kind);
    }
  }
  for (const kind of FRONT_KINDS) assert.ok(OBSTACLE_KINDS.includes(kind), kind);
});

test('every newer obstacle, and her on it, is drawn from the palette, by day and by night', () => {
  const frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  for (const name of NEWER) {
    for (const light of ['day', 'night']) {
      const { level, length } = alone(name);
      for (let t = 0, step = 0; level.x < 30 + length && t < 20; t += STEP_SECONDS, step++) {
        stepLevel(level, STEP_SECONDS, NO_FACTS);
        if (step % 4) continue;
        drawLevel(frame, level, NO_FACTS, { clock: '18:42', date: 'SUN 4 OCT', light });
        for (let i = 0; i < frame.data.length; i += 4) {
          const colour = frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2];
          if (frame.data[i + 3] !== 255 || !palette.has(colour)) assert.fail(name + ' by ' + light + ', ' + level.pose + ': ' + colour + ' at pixel ' + i / 4);
        }
      }
    }
  }
});

test('in a pipe and between two doors she is not drawn', () => {
  const frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT), empty = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  for (const name of ['pipe', 'portals']) {
    const { level, length } = alone(name);
    let unseen = 0;
    for (let t = 0; level.x < 30 + length && t < 20; t += STEP_SECONDS) {
      stepLevel(level, STEP_SECONDS, NO_FACTS);
      if (level.pose !== 'pipe' && level.pose !== 'warp') continue;
      // The same picture as with her hidden.
      drawLevel(frame, level, NO_FACTS, { clock: '18:42', date: 'SUN 4 OCT', light: 'day' });
      level.hidden = true;
      drawLevel(empty, level, NO_FACTS, { clock: '18:42', date: 'SUN 4 OCT', light: 'day' });
      level.hidden = false;
      assert.deepEqual(frame.data, empty.data, name);
      unseen++;
    }
    assert.ok(unseen > 3, name + ': ' + unseen + ' frames out of sight');
  }
});

test('there is a paint, a material, a roof and a tree for every one the world can roll, all from the palette', () => {
  assert.equal(PAINT.length, PAINTS);
  assert.equal(MATERIALS.length, TINTS);
  assert.equal(ROOFS.length, ROOF_TINTS);
  assert.equal(TREES.length, TREE_LOOKS);
  for (const ramp of [...PAINT, ...MATERIALS, ...ROOFS, ...TREES]) for (const colour of ramp) assert.ok(palette.has(colour.join(',')), colour.join(','));
});
