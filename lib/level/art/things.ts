// The sprites of what stands in her way. Each drawing is ASCII in three
// letters of shading -- a shade, b base, c light -- and is recoloured through
// every ramp of the palette, which is how eighteen drawings become a level
// where the same crate seldom comes round twice. The drawings themselves are
// in creatures.ts and furniture.ts; here they are joined, measured and made.

import { sprite, type Rgb, type Sprite } from '@/lib/shared/pixel';
import { PALETTE } from '@/lib/shared/tv-art';
import type { ThingClass } from '@/lib/level/world';
import { CRITTERS, FLYERS, SNOWMEN } from './creatures';
import { LOW, TALL } from './furniture';

const P = PALETTE;

// Shade, base, light. A sprite's a, b and c are whichever of these it is given.
export const RAMPS: ReadonlyArray<readonly [Rgb, Rgb, Rgb]> = [
  [P.wine, P.red, P.orange],
  [P.forest, P.green, P.leaf],
  [P.navy, P.blue, P.azure],
  [P.bark, P.wood, P.oak],
  [P.plum, P.purple, P.violet],
  [P.wine, P.magenta, P.pink],
  [P.orange, P.amber, P.yellow],
  [P.slate, P.grey, P.silver],
  [P.green, P.leaf, P.lime],
  [P.blue, P.azure, P.sky],
];

// The letters that are the same whatever the ramp: k ink, w white, v silver,
// g grey, s slate, y yellow, m cream, r red, o orange, t tan, f bark, d wood,
// O oak, l leaf, u azure, e an eye.
const FIXED = {
  k: P.ink, w: P.white, v: P.silver, g: P.grey, s: P.slate, y: P.yellow, m: P.cream, r: P.red, o: P.orange,
  t: P.tan, f: P.bark, d: P.wood, O: P.oak, l: P.leaf, u: P.azure, e: P.ink,
};

export type Drawing = { name: string; frames: readonly (readonly string[])[] };

/** Every skin of every class, in the order a thing's `skin` number picks them. */
export const SKINS: Record<ThingClass, readonly Drawing[]> = { critter: CRITTERS, low: LOW, tall: TALL, snowman: SNOWMEN, flyer: FLYERS };

// What a jump has to clear, outline included. The generator's arcs are sized
// for these (lib/level/world.ts), and the test holds every drawing to them.
export const THING_LIMITS: Record<ThingClass, { width: number; height: number }> = {
  critter: { width: 17, height: 12 },
  low: { width: 16, height: 15 },
  tall: { width: 14, height: 28 },
  snowman: { width: 16, height: 19 },
  // Its lowest pixel is its line: DUCK_CLEAR over her ground when she dashes under it.
  flyer: { width: 16, height: 10 },
};

// Flattened: three rows of the standing drawing, the eyes among them.
function squashed(rows: readonly string[]): string[] {
  return [rows[1], rows[Math.floor(rows.length / 2)], rows[rows.length - 2]];
}

// The other way round: a creature running at her faces her.
function mirrored(rows: readonly string[]): string[] {
  const width = Math.max(...rows.map(line => line.length));
  return rows.map(line => [...line.padEnd(width, '.')].reverse().join(''));
}

// Eyes shut: the eye, and the glint beside it, painted over in whatever the
// face is nearest it. Furniture has no eyes and is unchanged.
function blinking(rows: readonly string[]): string[] {
  const face = (line: string, from: number, step: number) => {
    for (let x = from, n = 0; n < 2 && x >= 0 && x < line.length; x += step, n++) if (!'.ew'.includes(line[x])) return line[x];
    return null;
  };
  return rows.map(line => {
    const cells = [...line];
    cells.forEach((ch, x) => {
      if (ch !== 'e') return;
      const skin = face(line, x - 1, -1) ?? face(line, x + 1, 1) ?? (line[x - 1] === 'w' || line[x + 1] === 'w' ? 'w' : 'b');
      cells[x] = skin;
      if (cells[x - 1] === 'w') cells[x - 1] = skin;
    });
    return cells.join('');
  });
}

const cache = new Map<string, Sprite>();
export type ThingFrame = 0 | 1 | 'flat' | 'blink';

/**
 * The sprite of one thing: its class, which of the class's skins, which ramp,
 * and which frame -- 0 and 1 to shuffle, 'flat' once it has been landed on --
 * and whether it is turned round. Skin and ramp wrap, so any number the
 * generator rolled picks something.
 */
export function thingSprite(cls: ThingClass, skin: number, ramp: number, frame: ThingFrame = 0, flip = false): Sprite {
  const drawings = SKINS[cls];
  const drawing = drawings[skin % drawings.length];
  const colours = RAMPS[ramp % RAMPS.length];
  const key = cls + ':' + drawing.name + ':' + (ramp % RAMPS.length) + ':' + frame + ':' + flip;
  let made = cache.get(key);
  if (!made) {
    const authored = frame === 'flat' ? squashed(drawing.frames[0]) : frame === 'blink' ? blinking(drawing.frames[0]) : drawing.frames[frame % drawing.frames.length];
    const rows = flip ? mirrored(authored) : authored;
    made = sprite(rows, { ...FIXED, a: colours[0], b: colours[1], c: colours[2] }, P.ink);
    cache.set(key, made);
  }
  return made;
}

/** Whether she can put her paws on a thing and go over it: furniture, but not a creature, a snowman or a cactus. */
export function thingGrip(cls: ThingClass, skin: number) {
  return (cls === 'low' || cls === 'tall') && SKINS[cls][skin % SKINS[cls].length].name !== 'cactus';
}

/** The authored size of a drawing, which is what places it: its feet are its last row. */
export function thingSize(cls: ThingClass, skin: number, frame: ThingFrame = 0) {
  const drawings = SKINS[cls];
  const drawing = drawings[skin % drawings.length];
  const rows = frame === 'flat' ? squashed(drawing.frames[0]) : drawing.frames[frame === 'blink' ? 0 : frame % drawing.frames.length];
  return { width: Math.max(...rows.map(row => row.length)), height: rows.length };
}
