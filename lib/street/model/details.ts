// The small things of the street: what stands in the gardens, in the drives, on the
// pavements and in front of the shops, as docs/DETAILS.md describes them. Each comes in two
// forms, one for close by and a plain one, and has a chance of its own, so that the same
// place always has the same thing and no two places have quite the same.
//
//   details/kit        what they are put together with, and what a thing is
//   details/planting   what grows
//   details/garden     furniture, what one plays on, greenhouses
//   details/fond       the washing, a house for the birds, a cat
//   details/drives     bins, letter boxes, trailers, bicycles
//   details/pavement   cabinets, covers, signs, litter bins
//   details/shops      in front of the Lidl
//   details/doors      what is at a front door and on the front of a house
//   details/closer     what a hedge, a tree and a house look like from close by
//   details/cell       a square of 32 m with everything in it, in one of three levels
//
// How large each is, and what stands where, is in lib/street/town/details.ts.
import type { Model } from '@/lib/street/render';
import type { Kind } from '@/lib/street/town/details/sizes';
import { chanceOf, type Draw } from './details/kit';
import { drives } from './details/drives';
import { garden } from './details/garden';
import { pavement } from './details/pavement';
import { fond } from './details/fond';
import { planting, trellis } from './details/planting';
import { shops } from './details/shops';

const things: Record<Kind, Draw> = { ...planting, trellis, ...garden, ...fond, ...drives, ...pavement, ...shops };
export const draw = (m: Model, kind: Kind, seed: number, rich: boolean, night: boolean) => things[kind](m, chanceOf(seed), rich, night);
