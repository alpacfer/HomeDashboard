// How a house of the map is laid out on its plot: what it looks like, which part of its
// rectangle is under the roof, what is built on beside and behind it, and where its door is.
// The model draws it so, and whatever stands in the garden keeps clear of it.
//
// The map has the smallest rectangle round everything that is built together. A house is no
// deeper under its roof than the people of the time could span, some ten metres: what is
// left of the rectangle is a lower wing beside it or a flat one behind.
import { land } from '../land';
import { guess, type Pick } from './guess';
import { portraitOf, type Portrait } from './portraits';
import type { House } from './tiles';

// A part of the rectangle, from its corner at the back on the left. The front is at z + d.
export type Part = { x: number; z: number; w: number; d: number };
export type Plot = {
  seed: number; like: Portrait; seen: boolean;
  body: Part; wing?: Part & { garage: boolean }; back?: Part;
  // How high its floor is above the ground, and how many windows it has beside each other.
  foot: number; bays: number;
  // In which of them the door is, and where that is from the middle of the house to the
  // right as seen from inside. A house without: the door is at the side, or it is a shop.
  door?: { bay: number; x: number };
  across: boolean; mirrored: boolean;
};
export const seedOf = ({ x, z }: { x: number; z: number }) => (Math.round(x * 20) * 73856093) ^ (Math.round(z * 20) * 19349663);
export function chances(seed: number) {
  let n = seed;
  const rng = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
  // The first ones it gives for seeds that are near each other are near each other as well.
  for (let i = 0; i < 4; i++) rng();
  const pick: Pick = (list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
  return { rng, pick };
}

const cache = new WeakMap<House, Plot>();
export function plotOf(o: House): Plot {
  let plot = cache.get(o);
  if (!plot) cache.set(o, (plot = lay(o)));
  return plot;
}
function lay(o: House): Plot {
  const seed = seedOf(o), { rng, pick } = chances(seed ^ 0x2545f491), found = portraitOf(o.x, o.z), like = found ?? guess(o, rng, pick), { shape, storeys, has } = like, { w, d } = o;
  const across = shape === 'gable' || shape === 'halfgable', flat = shape === 'flat', limit = storeys >= 2 ? 10.6 : 9.6;
  let bw = w, bd = d;
  if (across && w > limit + 1.8) bw = limit;
  else if (!flat && !across && d > limit + 1.6) bd = limit;
  if ((has.wing || has.garage) && bw === w && w > 9.5) bw = w - 3.3;
  if (across && d > 15) bd = 14;
  const rest = w - bw, mirrored = rng() < 0.5, x = mirrored ? rest : 0, deep = Math.min(bd - 1.2, 7.5);
  const bays = Math.max(2, Math.round(bw / (has.french ? 2.6 : 3)));
  const where = has.left ? 0 : has.right ? bays - 1 : has.mid ? bays >> 1 : pick([0, bays >> 1, bays - 1]);
  // Many that turn their gable to the street have the door at the side.
  const aside = across && !has.steps && !has.arch && !has.porch && !has.left && !has.right && rng() < 0.35;
  return {
    seed, like, seen: !!found, across, mirrored, bays, foot: has.cellar ? 0.85 : has.steps ? 0.5 : 0.14,
    body: { x, z: d - bd, w: bw, d: bd },
    wing: rest > 1 ? { x: mirrored ? 0 : bw, z: d - deep - 1.2, w: rest, d: deep, garage: !!has.garage } : undefined,
    back: d - bd > 1.2 ? { x: x + (mirrored ? bw * 0.35 : 0), z: 0, w: bw * 0.65, d: d - bd } : undefined,
    door: has.shops || aside ? undefined : { bay: where, x: x - w / 2 + 0.4 + ((where + 0.5) * (bw - 0.8)) / bays },
  };
}

// How far the ground in front of a door lies below the floor of its house, which is level all
// over at the height of the land in its middle. `x` is where the door is along the front.
export function dropAt(o: House, x: number) {
  const c = Math.cos(o.angle), s = Math.sin(o.angle), v = o.d / 2 + 1.1;
  return land(o.x, o.z) - land(o.x + c * x - s * v, o.z + s * x + c * v);
}
