// Obstacles that belong to one backdrop only, by the number of their `theme`
// (see THEMES in sections.ts): the town's chimneys, the forest's toadstools,
// the city's cranes, the harbour's swans, the mountains' snow.

import { between, pick } from './numbers';
import { across, climb, coin, coinsAlong, coinsOn, ground, jump, offEdge, paint, timed, tint, ROOF_TINTS } from './pieces';
import { BASE, HERO_TALL, SPEED } from './sizes';
import type { Level } from './state';
import type { Feature, Of } from './types';

export type PlaceProp =
  | { kind: 'chimney'; x: number; y: number; tint: number }
  | { kind: 'toadstool'; x: number; y: number; paint: number }
  // A tree at `x` felled across the water, `w` long.
  | { kind: 'timber'; x: number; w: number; paint: number }
  // A girder on a crane, from `x` to `x + w` with her on it, at `y`.
  | { kind: 'girder'; x: number; w: number; y: number; paint: number }
  | { kind: 'neon'; x: number; y: number; letter: string; skin: number }
  // A swan, white or black (`paint` 0 or 1).
  | { kind: 'swan'; x: number; y: number; paint: number }
  | { kind: 'hook'; x: number; w: number; y: number; paint: number }
  // A wall of snow, waited out on a rock at `x` for `seconds`.
  | { kind: 'avalanche'; x: number; seconds: number }
  | { kind: 'skijump'; x: number; w: number; y0: number; y1: number; paint: number }
  | { kind: 'chairlift'; x: number; w: number; y0: number; y1: number; paint: number };

// A felled tree is in leaf, turned or in blossom.
export const TREE_LOOKS = 3;
// What a neon sign can say, a letter a box: three to five letters.
export const NEON_WORDS = [
  'BUS', 'EAT', 'JOY', 'POP', 'ZAP', 'FOX', 'YUM', 'HOT', 'SKY', 'WOW', 'INN', 'BAR', 'HEY', 'YES', 'RUN', 'HOP', 'FUN', 'TEA',
  'OPEN', 'JUMP', 'COOL', 'NEON', 'CAFE', 'TAXI', 'STAR', 'MOON', 'CAKE', 'TACO', 'ZOOM', 'TOYS', 'BIKE', 'SOUP', 'MILK', 'LOVE', 'SWIM', 'HUGS',
  'HOTEL', 'PIZZA', 'DISCO', 'RADIO', 'LUCKY', 'RAMEN', 'SUSHI', 'KIOSK', 'METRO', 'HELLO', 'BOOKS', 'DONUT', 'GAMES', 'PARTY', 'BAKER', 'CANDY',
];
// How long an avalanche takes to go by.
const AVALANCHE_SECONDS = 0.6;

export const PLACES = {
  // ---------- the town ----------

  // Over the roofs, from chimney to chimney: a roof as high and as long as it
  // rolls, with one to three chimneys on it.
  chimneys: { theme: 0, seconds: 3.9, build: (l, x) => {
    const rise = pick(l, 24, 36), roof = pick(l, 110, 150), top = BASE - rise, end = x + 30 + roof;
    const room = Math.floor((roof - 54) / 40) + 1, count = Math.min(pick(l, 1, 3), room), material = tint(l);
    ground(l, x, 30, BASE, l.turf);
    ground(l, x + 30, roof, top, 'roof', { tint: pick(l, 0, ROOF_TINTS - 1) });
    ground(l, end, 36, BASE, l.turf);
    const climbed = climb(l, x + 10, x + 30);
    const first = x + 50 + pick(l, 0, 10), spread = count > 1 ? (end - 24 - first) / (count - 1) : 0;
    for (let i = 0; i < count; i++) {
      const at = Math.round(first + spread * i);
      l.props.push({ kind: 'chimney', x: at, y: top, tint: pick(l, 0, 2) ? material : tint(l) });
      const move = jump(at - 16, at + 16, 26);
      l.jumps.push(move);
      if (pick(l, 0, 2)) l.coins.push(coin(at, top - 36));
    }
    l.jumps.push(offEdge(end - 4, end, end + 26, rise, 8));
    return [roof + 66, (roof + 66) / SPEED + climbed];
  } },

  // ---------- the forest ----------

  // Bounced from toadstool to toadstool over a stream: two or three, each as
  // high as it rolls and each its own colour.
  toadstools: { theme: 1, seconds: 3.9, build: (l, x) => {
    const count = pick(l, 2, 3);
    ground(l, x, 30, BASE, l.turf);
    let at = x + 22, top = BASE;
    for (let i = 0; i <= count; i++) {
      const last = i === count, next = last ? at + 50 : i ? at + pick(l, 44, 52) : x + 50, high = last ? BASE : BASE - pick(l, 18, 40);
      if (!last) {
        ground(l, next - 8, 16, high, 'wood', { hidden: true });
        l.props.push({ kind: 'toadstool', x: next, y: high, paint: paint(l) });
      }
      const move = across(at, i ? at + 8 : x + 30, last ? next - 10 : next - 8, next, top, high, 14);
      l.jumps.push(move);
      if (pick(l, 0, 1)) coinsOn(l, move, top, high, 1);
      if (last) {
        ground(l, next - 10, 40, BASE, l.turf);
        return [next + 30 - x, (next + 30 - x) / SPEED];
      }
      at = next;
      top = high;
    }
    return [0, 0];
  } },
  // A beaver fells a tree across a stream as wide as it rolls, just as she gets there.
  timber: { theme: 1, seconds: 3.3, build: (l, x) => {
    const w = pick(l, 70, 110);
    ground(l, x, 46, BASE, l.turf);
    ground(l, x + 46, w, BASE, 'wood', { hidden: true });
    ground(l, x + 46 + w, 40, BASE, l.turf);
    l.props.push({ kind: 'timber', x: x + 40, w: w + 8, paint: pick(l, 0, TREE_LOOKS - 1) });
    coinsAlong(l, x + 56, x + 36 + w, BASE - 12, 3);
    return [86 + w, (86 + w) / SPEED];
  } },

  // ---------- the city ----------

  // Carried over a building site on a girder hung from a crane, as high and as
  // far as it rolls.
  girder: { theme: 2, seconds: 3.95, build: (l, x) => {
    const rise = pick(l, 24, 38), w = pick(l, 96, 120), deck = BASE - rise, end = x + 34 + w + 40;
    ground(l, x, 40, BASE, l.turf);
    ground(l, x + 34, w + 40, deck, 'wood', { hidden: true });
    ground(l, end, 40, BASE, l.turf);
    l.props.push({ kind: 'girder', x: x + 34, w, y: deck, paint: paint(l) });
    l.jumps.push(across(x + 14, x + 20, x + 34, x + 40, BASE, deck, 14), offEdge(end - 14, end, end + 20, rise, 8));
    timed(l, x + 54, end - 14, 1, 'surf');
    return [end + 40 - x, (end + 40 - x) / SPEED];
  } },
  // Over the gap on the letters of a neon sign, each lit as she lands on it:
  // a word of three to five letters, each box as high as it rolls.
  neon: { theme: 2, seconds: 3.95, build: (l, x) => {
    const word = NEON_WORDS[pick(l, 0, NEON_WORDS.length - 1)], step = word.length === 5 ? 34 : pick(l, 34, 38);
    ground(l, x, 30, BASE, l.turf);
    let at = x + 20, top = BASE;
    for (let i = 0; i <= word.length; i++) {
      const last = i === word.length, next = last ? at + 32 : x + 46 + step * i, high = last ? BASE : BASE - pick(l, 18, 36);
      if (!last) {
        ground(l, next - 7, 14, high, 'wood', { hidden: true });
        l.props.push({ kind: 'neon', x: next, y: high, letter: word[i], skin: pick(l, 0, 2) });
      }
      l.jumps.push(across(at, i ? at + 7 : x + 30, last ? next - 14 : next - 7, next, top, high, 14));
      if (last) {
        ground(l, next - 14, 34, BASE, l.turf);
        return [next + 20 - x, (next + 20 - x) / SPEED];
      }
      at = next;
      top = high;
    }
    return [0, 0];
  } },

  // ---------- the harbour ----------

  // Across the harbour on the backs of two to four swans, white and black.
  swans: { theme: 3, seconds: 3.75, build: (l, x) => {
    const count = pick(l, 2, 4), step = count === 4 ? pick(l, 32, 36) : pick(l, 32, 40);
    const last = x + 44 + step * (count - 1);
    ground(l, x, 30, BASE, l.turf);
    ground(l, last + 24, 36, BASE, l.turf);
    for (let i = 0; i < count; i++) {
      const at = x + 44 + step * i;
      ground(l, at - 7, 14, BASE + 2, 'wood', { hidden: true });
      l.props.push({ kind: 'swan', x: at, y: BASE + 2, paint: pick(l, 0, 3) ? 0 : 1 });
      l.jumps.push(jump(i ? at - step : x + 20, at, pick(l, 16, 22)));
    }
    l.jumps.push(jump(last, last + 34, 16));
    return [last + 60 - x, (last + 60 - x) / SPEED];
  } },
  // Over the water hung from a crane's hook, as high and as far as it rolls.
  hook: { theme: 3, seconds: 3.7, build: (l, x) => {
    const y = BASE - pick(l, 20, 30), span = pick(l, 100, 130), end = x + 44 + span;
    ground(l, x, 34, BASE, l.turf);
    ground(l, end + 12, 34, BASE, l.turf);
    l.props.push({ kind: 'hook', x: x + 44, w: span, y: y - HERO_TALL - 4, paint: paint(l) });
    l.jumps.push({ ...jump(x + 24, x + 44, 8), to: y }, { ...jump(x + 44, end, -8, 'hang'), from: y, to: y }, { ...jump(end, end + 22, 4), from: y });
    const n = pick(l, 0, 3);
    for (let i = 0; i < n; i++) l.coins.push(coin(x + 74 + Math.round((span - 60) * (n === 1 ? 0.5 : i / (n - 1))), y + 2));
    return [end + 46 - x, (end + 46 - x) / SPEED];
  } },

  // ---------- the mountains ----------

  // Running from an avalanche, onto a rock as high and as wide as it rolls,
  // and it goes by underneath.
  avalanche: { theme: 4, seconds: 3.35, build: (l, x) => {
    const rise = pick(l, 22, 32), width = pick(l, 26, 36), end = x + 120 + width;
    ground(l, x, 190, BASE, l.turf);
    ground(l, x + 120, width, BASE - rise, 'stone');
    l.props.push({ kind: 'avalanche', x: x + 128, seconds: AVALANCHE_SECONDS });
    const ran = timed(l, x + 10, x + 104, 1.4, 'run');
    l.jumps.push(across(x + 104, x + 110, x + 120, x + 128, BASE, BASE - rise, 12));
    l.holds.push({ x: x + 128, seconds: AVALANCHE_SECONDS, hidden: false, pose: 'brace' });
    l.jumps.push(offEdge(end - 4, end, end + 26, rise, 8));
    coinsAlong(l, x + 30, x + 96, BASE - 12, 4);
    return [190, 190 / SPEED + ran + AVALANCHE_SECONDS];
  } },
  // Up the tower, down the in-run, and off the end of it over the lake: the
  // tower as high and the in-run as long as they roll.
  skijump: { theme: 4, seconds: 3.6, build: (l, x) => {
    const rise = pick(l, 34, 48), w = pick(l, 50, 62), low = BASE - 12, end = x + 46 + w;
    ground(l, x, 30, BASE, l.turf);
    ground(l, x + 30, 18, BASE - rise, 'block', { tint: tint(l) });
    ground(l, x + 48, w, BASE, l.turf);
    ground(l, end + 70, 60, BASE, l.turf);
    l.props.push({ kind: 'skijump', x: x + 46, w, y0: BASE - rise, y1: low, paint: paint(l) });
    const climbed = climb(l, x + 10, x + 30);
    const soar = { ...jump(end, end + 90, pick(l, 20, 28), 'soar'), from: low };
    l.jumps.push({ ...jump(x + 46, end, 0, 'ski'), to: low }, soar);
    const flown = timed(l, x + 46, end, 1.5, 'ski') + timed(l, end, end + 90, 1.3, 'soar');
    coinsOn(l, soar, low, BASE, 3);
    return [end + 130 - x, (end + 130 - x) / SPEED + climbed + flown];
  } },
  // Up the valley on a chairlift, as far and as high as it rolls.
  chairlift: { theme: 4, seconds: 3.9, build: (l, x) => {
    const rise = pick(l, 30, 48), span = pick(l, 140, 160), width = pick(l, 36, 44), top = BASE - rise, end = x + 30 + span + width;
    ground(l, x, 40, BASE, l.turf);
    ground(l, x + 30 + span, width, top, 'block', { tint: tint(l) });
    ground(l, end, 36, BASE, l.turf);
    l.props.push({ kind: 'chairlift', x: x + 30, w: span, y0: BASE, y1: top, paint: paint(l) });
    l.jumps.push({ ...jump(x + 30, x + 30 + span, 0, 'ride'), to: top }, offEdge(end - 4, end, end + 26, rise, 8));
    const rode = timed(l, x + 30, x + 30 + span, 1.3, 'ride');
    return [end + 36 - x, (end + 36 - x) / SPEED + rode];
  } },
} satisfies Record<string, Feature>;

// ---------- where they are now ----------

// The front of an avalanche: on her heels, past her while she waits on her
// rock, and away ahead of her.
export const AVALANCHE_TALL = 20;
export function avalancheFront(l: Level, prop: Of<'avalanche'>) {
  if (l.x < prop.x) return l.x - 28;
  if (l.x === prop.x && l.holdLeft > 0) return prop.x - 28 + (1 - l.holdLeft / prop.seconds) * 220;
  return prop.x + 192 + (l.x - prop.x) * 2;
}
// The left end of the girder she rides along on.
export function girderX(l: Level, prop: Of<'girder'>) {
  return between(l.x - 20, prop.x, prop.x + prop.w);
}
// Where a crane's hook is along its jib.
export function hookX(l: Level, prop: Of<'hook'>) {
  return between(l.x, prop.x, prop.x + prop.w);
}
