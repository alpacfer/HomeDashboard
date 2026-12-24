// The forecast hours: a stretch of ground each, as high as the hour is warm,
// under that hour's weather, and made of something the weather allows. A new
// look for an hour is an entry of LOOKS, its name in HOURS, and the weather it
// is for in `lookFor`.

import { WET_KINDS, type HourFact } from '@/lib/level/facts';
import type { Light } from '@/lib/shared/light';
import { choose, pick } from './numbers';
import { clear, climb, CLIMB_RISE, coin, dash, DASH_AFTER, DASH_PACE, DUCK_CLEAR, flyer, GRAB, ground, jump, offEdge, run, thing } from './pieces';
import { BASE, SPEED } from './sizes';
import type { Level } from './state';

export type HourProp =
  // A forecast hour's sky: its light, and how high the sun and moon are in it.
  | { kind: 'weather'; x: number; w: number; wet: boolean; snow: boolean; fog: boolean; night: boolean; light: Light; sun: number | null; moon: number | null }
  // Where the rain stops and the sun comes out, an arc over the hours.
  | { kind: 'rainbow'; x: number; w: number }
  | { kind: 'gate'; x: number; top: number; hour: HourFact }
  | { kind: 'lamp'; x: number; y: number }
  | { kind: 'puddle'; x: number; y: number }
  // The forecast hours, by their weather. A frozen pond with penguins skating
  // on it, and icicles hung from a frosted arch at head height. A snowball
  // kicked off at `x` that rolls `roll` times her pace, growing, flattens the
  // snowman `reach` on and bursts. A sprinkler; an ice-cream cart whose
  // canopy she hops across. Clouds she hops from, on a grey hour. A street
  // flooded from `y` down, crossed in a paper boat. A snowy slope from `y0`
  // down to `y1`, skied, and warm air rising from `y0` to `y1`, ridden.
  | { kind: 'pond'; x: number; w: number; y: number }
  | { kind: 'icicles'; x: number; w: number; y: number }
  | { kind: 'snowball'; x: number; y: number; reach: number; roll: number }
  | { kind: 'sprinkler'; x: number; y: number }
  | { kind: 'cart'; x: number; w: number; y: number }
  | { kind: 'cloud'; x: number; w: number; y: number }
  | { kind: 'flood'; x: number; w: number; y: number }
  | { kind: 'boat'; x: number; x0: number; x1: number; y: number }
  | { kind: 'slope'; x: number; w: number; y0: number; y1: number }
  | { kind: 'thermal'; x: number; w: number; y0: number; y1: number };

const ZONE_WIDTH = 136;

// ---------- what an hour is made of ----------

// What a forecast hour is made of, by its weather, by name so a wish can ask
// for one: a wish for an hour the weather does not allow is not granted.
// Frost is slid or skated across or has icicles to dash under; snow has a
// snowman, jumped or flattened; rain has puddles, a float under the umbrella
// or, when it pours, a paper boat; a hot hour a sprinkler or an ice-cream
// cart; a grey one clouds to hop. Between hours, a much colder one is skied
// down to and a much warmer one ridden up to on the warm air.
export const HOURS = ['glide', 'pond', 'icicles', 'snowman', 'snowball', 'float', 'puddles', 'boat', 'sprinkler', 'cart', 'clouds', 'plain'] as const;
type HourLook = typeof HOURS[number];
export const HOT = 23;
export const CART_TALL = 18, CART_WIDTH = 30;
export const BOAT_WIDTH = 30;
export const SNOWBALL_KICK = 8;
// The clouds of a grey hour: where each starts along it and how far above it.
const CLOUDS = [[50, 12], [72, 22], [94, 12]] as const;
export const CLOUD_WIDTH = 16;

const isWet = (hour: HourFact) => WET_KINDS.includes(hour.kind);
const isFrozen = (hour: HourFact) => hour.temperature <= 0 && !isWet(hour) && hour.kind !== 'snow';

// Which of them this hour is, rolled among the ones its weather allows.
function lookFor(l: Level, hour: HourFact): HourLook {
  const wet = isWet(hour), snow = hour.kind === 'snow';
  const hot = hour.temperature >= HOT && !wet && !snow && hour.kind !== 'fog', grey = hour.kind === 'cloudy' || hour.kind === 'overcast';
  if (isFrozen(hour)) return choose(l, 'hour', ['glide', 'pond', 'icicles'], [1, 1.5, 1.5]);
  if (snow) return choose(l, 'hour', ['snowman', 'snowball'], [1, 1.5]);
  if (wet && hour.kind === 'heavy-rain') return choose(l, 'hour', ['boat', 'float', 'puddles'], [2, 1, 1]);
  if (wet) return choose(l, 'hour', ['float', 'puddles']);
  if (hot) return choose(l, 'hour', ['sprinkler', 'cart', 'plain'], [1.5, 1.5, 1]);
  if (grey) return choose(l, 'hour', ['clouds', 'plain'], [1.5, 1]);
  return 'plain';
}

// The stretch an hour is laid on, from `x` with its ground at `top`, the
// `index`th of them; `lay` puts down its ground from one distance along it to
// another, so that a look can leave a gap.
type Stretch = { x: number; top: number; index: number; lay: (from: number, to: number) => void };

// Each lays its ground, what stands on it and the move across, counts the time
// that takes, and returns where the move is over and she is free for the next.
const LOOKS: Record<HourLook, (l: Level, stretch: Stretch) => number> = {
  glide: (l, { x, lay }) => {
    lay(0, ZONE_WIDTH);
    l.zones.push({ x0: x + 56, x1: x + 118, speed: 1.5, pose: 'slide' });
    run(l, ZONE_WIDTH - 62);
    run(l, 62, 1.5);
    return x + 118;
  },
  // Skated across, with a twirl in the middle, while the penguins go round.
  pond: (l, { x, top, lay }) => {
    lay(0, ZONE_WIDTH);
    l.props.push({ kind: 'pond', x: x + 30, w: 100, y: top });
    l.zones.push({ x0: x + 44, x1: x + 120, speed: 1.4, pose: 'slide' });
    l.jumps.push(jump(x + 70, x + 96, 10, 'spin'));
    run(l, ZONE_WIDTH - 76);
    run(l, 76, 1.4);
    return x + 120;
  },
  icicles: (l, { x, top, lay }) => {
    lay(0, ZONE_WIDTH);
    l.props.push({ kind: 'icicles', x: x + 66, w: 36, y: top - DUCK_CLEAR });
    return dashUnder(l, x);
  },
  // Under an umbrella a jump is a long slow float.
  float: (l, { x, top, lay }) => {
    lay(0, 66);
    lay(120, ZONE_WIDTH);
    l.props.push({ kind: 'puddle', x: x + 40, y: top });
    l.jumps.push(jump(x + 60, x + 126, 16, 'float'));
    l.zones.push({ x0: x + 60, x1: x + 126, speed: 0.7, pose: 'float' });
    run(l, ZONE_WIDTH - 66);
    run(l, 66, 0.7);
    return x + 126;
  },
  puddles: (l, { x, top, lay }) => {
    lay(0, ZONE_WIDTH);
    l.props.push({ kind: 'puddle', x: x + 46, y: top }, thing(l, x + 84, top, 'critter'), { kind: 'puddle', x: x + 114, y: top });
    l.jumps.push(jump(x + 58, x + 110, 30));
    run(l, ZONE_WIDTH);
    return x + 110;
  },
  // The street is a river: she steps into a paper boat and it carries her over.
  boat: (l, { x, top, lay }) => {
    lay(0, 40);
    lay(112, ZONE_WIDTH);
    ground(l, x + 40, 72, top, 'wood', { hidden: true });
    l.props.push({ kind: 'flood', x: x + 40, w: 72, y: top + 3 }, { kind: 'boat', x: x + 40, x0: x + 40, x1: x + 112 - BOAT_WIDTH, y: top });
    l.zones.push({ x0: x + 40, x1: x + 112, speed: 0.8, pose: 'run' });
    run(l, ZONE_WIDTH - 72);
    run(l, 72, 0.8);
    return x + 112;
  },
  snowman: (l, { x, top, lay }) => {
    lay(0, ZONE_WIDTH);
    l.props.push(thing(l, x + 84, top, 'snowman'));
    l.jumps.push(jump(x + 54, x + 114, 40));
    run(l, ZONE_WIDTH);
    return x + 114;
  },
  // She nudges a snowball off; it rolls away from her, growing, and flattens
  // the snowman, which she then only has to hop.
  snowball: (l, { x, top, lay }) => {
    lay(0, ZONE_WIDTH);
    const man = thing(l, x + 84, top, 'snowman'), ball = { kind: 'snowball' as const, x: x + 34, y: top, reach: 50, roll: 2 };
    man.squashAt = ball.x - SNOWBALL_KICK + ball.reach / ball.roll;
    l.props.push(man, ball);
    l.jumps.push(jump(x + 72, x + 98, 12));
    run(l, ZONE_WIDTH);
    return x + 98;
  },
  // Through the spray, and the coins in it.
  sprinkler: (l, { x, top, lay }) => {
    lay(0, ZONE_WIDTH);
    l.props.push({ kind: 'sprinkler', x: x + 84, y: top });
    l.jumps.push(jump(x + 62, x + 106, 24));
    l.coins.push(coin(x + 76, top - 32), coin(x + 84, top - 36), coin(x + 92, top - 32));
    run(l, ZONE_WIDTH);
    return x + 106;
  },
  // Up onto the cart's canopy and down off the far end of it.
  cart: (l, { x, top, lay }) => {
    lay(0, ZONE_WIDTH);
    l.props.push({ kind: 'cart', x: x + 70, w: CART_WIDTH, y: top });
    ground(l, x + 70, CART_WIDTH, top - CART_TALL, 'wood', { hidden: true });
    l.jumps.push(jump(x + 50, x + 76, 10), jump(x + 96, x + 122, 12));
    l.coins.push(coin(x + 86, top - CART_TALL - 14));
    run(l, ZONE_WIDTH);
    return x + 122;
  },
  // The ground gives out and the clouds are low enough to hop.
  clouds: (l, { x, top, lay }) => {
    lay(0, 44);
    lay(114, ZONE_WIDTH);
    for (const [at, up] of CLOUDS) {
      ground(l, x + at, CLOUD_WIDTH, top - up, 'grass', { hidden: true });
      l.props.push({ kind: 'cloud', x: x + at, w: CLOUD_WIDTH, y: top - up });
    }
    l.jumps.push(jump(x + 40, x + 56, 10), jump(x + 62, x + 78, 8), jump(x + 84, x + 100, 6), jump(x + 106, x + 124, 8));
    run(l, ZONE_WIDTH);
    return x + 124;
  },
  // Nothing of the weather's: a gap, a flyer to dash under now and then, or
  // something in the way, by turns.
  plain: (l, { x, top, index, lay }) => {
    if (index % 3 === 0) {
      lay(0, 70);
      lay(106, ZONE_WIDTH);
      l.jumps.push(jump(x + 64, x + 112, 18));
      l.coins.push(coin(x + 88, top - 30));
      run(l, ZONE_WIDTH);
      return x + 112;
    }
    if (index % 3 === 1 && pick(l, 0, 2) === 0) {
      lay(0, ZONE_WIDTH);
      l.props.push(flyer(l, x + 84, top));
      return dashUnder(l, x);
    }
    // Furniture is vaulted, a creature or a cactus jumped.
    const tall = index % 3 !== 1, standing = thing(l, x + 84, top, tall ? 'tall' : pick(l, 0, 1) ? 'low' : 'critter');
    lay(0, ZONE_WIDTH);
    l.props.push(standing);
    l.genT += tall ? clear(l, standing, x + 54, x + 114, 44) : clear(l, standing, x + 58, x + 110, 30);
    run(l, ZONE_WIDTH);
    return l.jumps[l.jumps.length - 1].x1;
  },
};
// A dash under what is met 84 along the stretch.
function dashUnder(l: Level, x: number) {
  const dashed = dash(l, x + 84);
  run(l, ZONE_WIDTH - dashed);
  run(l, dashed, DASH_PACE);
  return x + 84 + DASH_AFTER;
}

// ---------- from one hour to the next ----------

const SKI_COLD = 2, SKI_PACE = 1.5;
const THERMAL_RUN = 20, THERMAL_PACE = 0.5;
// How far over the ledge the warm air carries her before it lets her down.
const THERMAL_OVER = 8;

// Up or down from the ground at `previous` to the ground at `top`, which
// starts at `x`. She is done with what came before at `free`.
function stepTo(l: Level, free: number, x: number, previous: number, top: number, cold: boolean) {
  if (top === previous) return;
  const from = Math.max(free + 2, x - 26), rise = previous - top, drop = top - previous;
  // A long way up is ridden up on the warm air, if there is the room, or
  // caught and climbed, if there is the run-up for it.
  if (rise >= CLIMB_RISE && x - THERMAL_RUN >= free + 2 && choose(l, 'rise', ['climb', 'thermal']) === 'thermal') {
    const x0 = x - THERMAL_RUN, x1 = x + 24;
    l.jumps.push(jump(x0, x1, THERMAL_OVER, 'lift'));
    l.zones.push({ x0, x1, speed: THERMAL_PACE, pose: 'lift' });
    l.props.push({ kind: 'thermal', x: x0, w: x1 - x0, y0: previous, y1: top });
    l.genT += (x1 - x0) / (SPEED * THERMAL_PACE) - (x1 - x0) / SPEED;
  } else if (rise >= CLIMB_RISE && x - GRAB - from >= 12) l.genT += climb(l, from, x);
  // A long way down into the cold is a ski run, or stepped off.
  else if (drop >= 14 && cold && choose(l, 'drop', ['step', 'ski'], [1, 2]) === 'ski') {
    const w = Math.min(40, Math.max(24, Math.round(drop * 1.6)));
    l.jumps.push(jump(x, x + w, 0, 'ski'));
    l.zones.push({ x0: x, x1: x + w, speed: SKI_PACE, pose: 'ski' });
    l.props.push({ kind: 'slope', x, w, y0: previous, y1: top });
    l.genT += w / (SPEED * SKI_PACE) - w / SPEED;
  } else if (drop >= 12) l.jumps.push(offEdge(x - 2, x, x + 20, drop));
  // Up or down, the arc has a corner to clear: the one ahead or the one behind.
  else l.jumps.push(jump(x - 12, x + 12, Math.max(14, Math.round(Math.abs(rise) * 0.6) + 10)));
}

// ---------- the hours ----------

// The sky over an hour, and what stands in it whatever the hour is made of.
function skyOver(l: Level, x: number, hour: HourFact, after: HourFact | undefined) {
  const wet = isWet(hour);
  l.props.push({
    kind: 'weather', x, w: ZONE_WIDTH, wet, snow: hour.kind === 'snow', fog: hour.kind === 'fog', night: hour.night,
    light: hour.light ?? (hour.night ? 'night' : 'day'), sun: hour.sun ?? null, moon: hour.moon ?? null,
  });
  // Rain that gives way to a dry hour in daylight leaves a rainbow over the two.
  if (wet && after && !isWet(after) && after.kind !== 'snow' && after.kind !== 'fog' && !after.night) {
    l.props.push({ kind: 'rainbow', x: x + 40, w: ZONE_WIDTH + 30 });
  }
}

// Six stretches of ground, one per forecast hour, each as high as it is warm
// and each with that hour's weather falling on it.
export function genHours(l: Level, hours: HourFact[]) {
  const temperatures = hours.map(hour => hour.temperature);
  const coldest = Math.min(...temperatures);
  const scale = Math.min(5, 30 / Math.max(1, Math.max(...temperatures) - coldest));
  // `free` is where the hour before is done with her: where its own move ends.
  let previous = BASE, free = l.genX - 40;
  hours.forEach((hour, index) => {
    const x = l.genX, top = Math.round(BASE - 4 - (hour.temperature - coldest) * scale);
    skyOver(l, x, hour, hours[index + 1]);
    stepTo(l, free, x, previous, top, hour.temperature <= SKI_COLD);
    l.props.push({ kind: 'gate', x: x + 8, top, hour });
    if (hour.night) l.props.push({ kind: 'lamp', x: x + 124, y: top });
    const skin = isFrozen(hour) || hour.kind === 'snow' ? 'ice' : l.turf;
    const lay = (from: number, to: number) => ground(l, x + from, to - from, top, skin, { night: hour.night });
    free = LOOKS[lookFor(l, hour)](l, { x, top, index, lay });
    previous = top;
    l.genX += ZONE_WIDTH;
  });
  stepTo(l, free, l.genX, previous, BASE, false);
  ground(l, l.genX, 30, BASE, l.turf);
  l.genX += 30;
  run(l, 30);
}
