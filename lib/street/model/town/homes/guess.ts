// What a house looks like that nobody has written down: by chance, in the shares there are
// along the way. See "The houses" in docs/DETAILS.md.
import type { House } from '@/lib/street/town/tiles';
import type { Cover, Feature, Portrait, Shape, Stuff } from '@/lib/street/town/portraits';
import type { Pick } from './openings';

const some = <T>(...shares: readonly (readonly [T, number])[]) => shares.flatMap(([one, n]) => Array<T>(n).fill(one));
const walls = some<Stuff>(['red', 9], ['yellow', 6], ['white', 5], ['deep', 2], ['cream', 1], ['ash', 1], ['rose', 1], ['gold', 1], ['blackboards', 1], ['timber', 1]);
const roofs = some<Cover>(['red', 8], ['black', 6], ['brown', 3], ['grey', 1]);
const small = some<Shape>(['long', 5], ['halflong', 2], ['gable', 3], ['halfgable', 3], ['hip', 1]);

export function guess({ x, z, w, d, style }: House, rng: () => number, pick: Pick): Portrait {
  const has: Partial<Record<Feature, number>> = {}, wall = pick(walls), roof = pick(roofs);
  if (style === 'cube') return { x, z, wall: pick(['white', 'white', 'yellow', 'ash', 'blackboards'] as const), roof: 'flat', shape: 'flat', storeys: pick([1, 2, 2]), has };
  let shape: Shape = pick(small), storeys = 1.5;
  if (style === 'villa') {
    shape = pick(['hip', 'hip', 'hip', 'long', 'halflong', 'halfgable']);
    storeys = pick([2, 2, 1.5]);
  } else if (style === 'bungalow') {
    shape = pick(['long', 'long', 'hip', 'gable', 'flat']);
    storeys = 1;
  }
  // One that is much wider than deep does not turn its gable to the street.
  if (w > d * 1.4 && (shape === 'gable' || shape === 'halfgable')) shape = 'long';
  if (storeys > 1 && rng() < 0.22) has.cellar = 1;
  else if (rng() < 0.2) has.steps = 1;
  const along = shape === 'long' || shape === 'halflong' || shape === 'hip', on = rng();
  if (storeys === 1.5 && along && on < 0.55) has[on < 0.42 ? 'dormer' : on < 0.5 ? 'widedormer' : 'gabledormer'] = w > 10 && on < 0.2 ? 2 : 1;
  else if (on < 0.8) has.sky = pick([1, 2, 2, 3]);
  if (rng() < 0.08) has.panels = 1;
  if (rng() < 0.12) has.bay = 1;
  if (rng() < 0.12) has.porch = 1;
  if (rng() < 0.06) has.climbers = 1;
  if (!along && rng() < 0.2) has[pick(['round', 'oval', 'whitetop', 'timbertop'] as const)] = 1;
  if (rng() < 0.3) has.garage = 1;
  return { x, z, wall, roof: shape === 'flat' ? 'flat' : roof, shape, storeys, has };
}
