// Where her feet are along a move, by its pose. A pose with a path of its own
// is a line of `pathY`; any other is a plain jump.

import { BEAM_CARRY, BEAM_TRAVEL, rampY } from './boarding';
import { smoothStep } from './numbers';
import { GRAB, HANG, VAULT_PLANT, VAULT_PUSH } from './pieces';
import { BASE } from './sizes';
import type { Jump } from './types';
import { GLIDE_DROP, GLIDE_RISE } from './week';

// How far along a lift she is at the top of it.
const LIFT_TOP = 0.55;
// Where her feet are at `x` of a move: a jump is one arc, a vault rises to the
// top of the thing, holds there across it and comes down, and a climb is an
// arc to where she hangs from the lip and then straight up to it.
export function pathY(move: Jump, x: number) {
  const { x0, x1, y0, y1, h } = move;
  if (move.pose === 'vault') {
    const top = y0 - h, off = x1 - move.down, across = (x - x0 - move.up) / (off - x0 - move.up);
    if (x < x0 + move.up) return y0 - h * Math.sin(Math.PI / 2 * Math.max(0, x - x0) / move.up);
    if (x > off) return top + (y1 - top) * ((x - off) / move.down) ** 2;
    return across < VAULT_PLANT ? top : top - VAULT_PUSH * Math.sin(Math.PI * (across - VAULT_PLANT) / (1 - VAULT_PLANT));
  }
  if (move.ladder) return y0 + (y1 - y0) * smoothStep((x - x0) / (x1 - x0));
  if (move.pose === 'climb') {
    const grab = x1 - GRAB, hang = y1 + HANG;
    if (x >= grab) return hang - HANG * (x - grab) / GRAB;
    const progress = Math.max(0, (x - x0) / (grab - x0)), lift = Math.max(6, (y0 - hang) / 8);
    return y0 + (hang - y0) * progress - 4 * lift * progress * (1 - progress);
  }
  const progress = Math.max(0, (x - x0) / (x1 - x0));
  // Up on warm air: straight up, quickly and then slowly, to `h` over the
  // higher ground, and let down onto it.
  if (move.pose === 'lift') {
    const peak = Math.min(y0, y1) - h, up = Math.min(1, progress / LIFT_TOP);
    return progress < LIFT_TOP ? y0 + (peak - y0) * (1 - (1 - up) ** 3) : peak + (y1 - peak) * ((progress - LIFT_TOP) / (1 - LIFT_TOP)) ** 2;
  }
  // Under a hang-glider: up off the column, level over the week, and let go of
  // it short of the ground.
  if (move.pose === 'glide') {
    const cruise = y0 - h, along = x - x0, left = x1 - x;
    if (left < GLIDE_DROP) return cruise + (y1 - cruise) * smoothStep(1 - left / GLIDE_DROP);
    return along < GLIDE_RISE ? y0 + (cruise - y0) * smoothStep(along / GLIDE_RISE) : cruise;
  }
  // Down a slope on skis, down a rail, up on a chairlift: straight along it.
  if (move.pose === 'ski' || move.pose === 'grind' || move.pose === 'ride') return y0 + (y1 - y0) * Math.min(1, progress);
  // From a rope: the arc of a circle through both ends, `h` under them.
  if (move.pose === 'rope') {
    const half = (x1 - x0) / 2, r = (half * half + h * h) / (2 * h);
    return y0 + h - r + Math.sqrt(Math.max(0, r * r - (x - x0 - half) ** 2));
  }
  // Round a loop of radius `h`, all the way round while she goes a little way on.
  if (move.pose === 'loop') return y0 - h + h * Math.cos(2 * Math.PI * Math.min(1, progress));
  // Through a door and out of another: there at once.
  if (move.pose === 'warp') return progress > 0 ? y1 : y0;
  if (move.pose === 'slide') return rampY(BASE - y0, x - x0);
  if (move.pose === 'beam') return y0 + (y1 - y0) * smoothStep((x - x0 - BEAM_CARRY) / (BEAM_TRAVEL - BEAM_CARRY));
  return y0 + (y1 - y0) * progress - 4 * h * progress * (1 - progress);
}
// How far she has fallen by the end of a move, from the highest it took her.
export function fallOf(move: Jump) {
  if (move.pose === 'vault') return move.y1 - move.y0 + move.h;
  if (move.pose === 'climb') return 0;
  const drop = move.y1 - move.y0, at = move.h > 0 ? Math.max(0, Math.min(1, (4 * move.h - drop) / (8 * move.h))) : drop > 0 ? 0 : 1;
  return move.y1 - (move.y0 + drop * at - 4 * move.h * at * (1 - at));
}
