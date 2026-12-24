import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawCoat, drawLevel, upright, wornBy } from '../lib/level/draw.ts';
import { createLevel, CYCLE_SECONDS, LEVEL_HEIGHT, LEVEL_WIDTH, STEP_SECONDS, stepLevel } from '../lib/level/world.ts';
import { createFrame, getPixel, drawSprite } from '../lib/shared/pixel.ts';
import { COATS, HERO, HERO_RUN, HOLIDAY_HATS, WARDROBE } from '../lib/level/art.ts';
import { demo, palette, key, watch, paletteOnly } from './helpers/level-draw.mjs';

test('every look in the wardrobe is drawn from the palette, in every pose she takes', () => {
  for (const outfit of Object.keys(WARDROBE)) {
    watch({ ...demo, outfit }, 'day', 61, 0.9, (frame, level, t) => {
      for (let i = 0; i < frame.data.length; i += 4) {
        if (!palette.has(frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2])) assert.fail(outfit + ' at ' + t.toFixed(1) + ' s, she ' + level.pose);
      }
    });
  }
});

test('a coat covers her body and nothing else, and every coat and hat is from the palette', () => {
  for (const art of [HERO.stand, HERO_RUN[1].art, HERO.jump]) {
    const bare = createFrame(40, 40), dressed = createFrame(40, 40);
    drawSprite(bare, art, 10, 10);
    for (const coat of Object.values(COATS)) {
      drawSprite(dressed, art, 10, 10);
      drawCoat(dressed, art, 10, 10, coat, upright(art, 0, 0));
      let changed = 0;
      for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
        const was = key(getPixel(bare, x, y)), now = key(getPixel(dressed, x, y));
        if (was === now) continue;
        changed++;
        assert.ok(palette.has(now), 'a coat from the palette');
        // Below her chin, in front of her tail, above her legs.
        assert.ok(y - 10 >= 11 && y - 10 <= 18 && x - 10 >= 4, 'only her body: ' + (x - 10) + ',' + (y - 10));
      }
      assert.ok(changed >= 20, 'a coat is seen: ' + changed);
    }
  }
  // Every look of every kind, drawn: its hat and its coat are from the palette.
  for (const [kind, looks] of Object.entries(WARDROBE)) {
    looks.forEach((look, index) => {
      const frame = createFrame(40, 40);
      drawSprite(frame, HERO.stand, 12, 14);
      if (look.coat) drawCoat(frame, HERO.stand, 12, 14, look.coat, upright(HERO.stand, 0, 0));
      for (const piece of look.pieces) drawSprite(frame, piece.art, 12 + piece.dx, 14 + piece.dy);
      for (let i = 0; i < frame.data.length; i += 4) {
        if (frame.data[i + 3] && !palette.has(frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2])) assert.fail(kind + ' look ' + index);
      }
    });
  }
  // The look moves on a wardrobe visit, not when a loop is generated.
  const level = createLevel(4), first = wornBy(level, 'rain');
  level.cycles += 1;
  assert.equal(wornBy(level, 'rain'), first);
  level.wardrobeChanges += 1;
  assert.notEqual(wornBy(level, 'rain'), first);
  assert.equal(wornBy(level, null), null);
});

test('on a holiday she wears its hat, every look on the day and every other look of a season', () => {
  const eve = { kind: 'christmas-eve', label: 'JULEAFTEN', season: false }, december = { kind: 'december', label: 'DECEMBER', season: true };
  const level = createLevel(4);
  for (let cycle = 0; cycle < 4; cycle++) {
    level.wardrobeChanges = cycle;
    assert.ok(wornBy(level, 'rain', eve).pieces.includes(HOLIDAY_HATS['christmas-eve']), 'the named day, loop ' + cycle);
    assert.equal(wornBy(level, 'rain', december).pieces.includes(HOLIDAY_HATS.december), cycle % 2 === 0, 'the season, loop ' + cycle);
    assert.equal(wornBy(level, 'rain', eve), wornBy(level, 'rain', eve), 'made once and kept');
  }
  // The hat replaces her hat and keeps her coat, her scarf, her glasses and her lamp.
  for (const [kind, looks] of Object.entries(WARDROBE)) {
    looks.forEach((look, index) => {
      level.wardrobeChanges = index - level.wardrobe;
      const worn = wornBy(level, kind, eve);
      assert.equal(worn.coat, look.coat, kind);
      assert.deepEqual(worn.pieces.filter(piece => !piece.hat), look.pieces.filter(piece => !piece.hat), kind + ' ' + index);
      assert.deepEqual(worn.pieces.filter(piece => piece.hat), [HOLIDAY_HATS['christmas-eve']]);
    });
  }
  assert.deepEqual(wornBy(level, null, eve).pieces, [HOLIDAY_HATS['christmas-eve']], 'with no weather, the hat alone');
  assert.equal(wornBy(level, 'rain', { kind: 'mortensaften', label: 'MORTENSAFTEN', season: false }), wornBy(level, 'rain'), 'a day with no hat');
  // Every holiday hat, drawn on her, is from the palette.
  for (const [kind, hat] of Object.entries(HOLIDAY_HATS)) {
    if (!hat) continue;
    const frame = createFrame(40, 40);
    drawSprite(frame, HERO.stand, 12, 16);
    drawSprite(frame, hat.art, 12 + hat.dx, 16 + hat.dy);
    for (let i = 0; i < frame.data.length; i += 4) {
      if (frame.data[i + 3] && !palette.has(frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2])) assert.fail(kind);
    }
  }
});

test('her habits and her gear are drawn from the palette, and change the picture', () => {
  const frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
  const wishes = [{ habit: 'yawn' }, { habit: 'sneeze' }, { habit: 'shake' }, { habit: 'wave' }, { gear: 'skateboard' }, { gear: 'skates' }, { gear: 'umbrella' }, { gear: 'jetpack' }];
  for (const wish of wishes) {
    const name = wish.habit ?? wish.gear, level = createLevel(2);
    level.wish = wish;
    let seen = 0;
    for (let t = 0; t < 2 * CYCLE_SECONDS; t += STEP_SECONDS) {
      stepLevel(level, STEP_SECONDS, demo);
      const using = wish.habit ? level.pose === wish.habit : level.props.some(prop => prop.kind === 'gear' && level.x > prop.x + 4 && level.x < prop.x + prop.w - 4) && level.pose === 'run';
      if (!using || Math.round(t * 30) % 7) continue;
      seen++;
      for (const light of ['day', 'night']) {
        drawLevel(frame, level, demo, { clock: '05:30', date: 'MON 7 DEC', light });
        paletteOnly(frame, name + ' by ' + light + ', she ' + level.pose);
      }
    }
    assert.ok(seen > 0, name);
  }
});
