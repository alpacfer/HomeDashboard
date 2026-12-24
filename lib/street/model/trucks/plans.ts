// The plan of every truck: its cab, how high what is behind that lies, and where on it
// the lamps are. ./cab, ./loads, ./recovery and ./lamps draw from these.

import { makes } from '@/lib/street/chassis';
import { lookOf } from '../cars/look';
import type { Special } from '../cars/bodies';
import { flat, nosed, type Cab } from './cab';

export type Plan = {
  cab: Cab;
  // The lamps: how far ahead those at the front are, and how high, and the same for
  // the back, where they are `half` from the middle on the outside.
  nose: number; ahead: number;
  tail: number; behind: number; half: number;
};
// Where the bed of a recovery truck lies, from its tail to the winch, and how high.
export const BED = { tail: -3.1, head: 1, height: 1 };
// The post of the crane and the joint on it, and how far its two arms reach.
export const CRANE = { x: 0.98, y: 2.72, first: 3.3, second: 3.4 };

const plans: Record<Special, Plan> = {
  lorry: {
    cab: { line: nosed(1.24, 3.05, 2.26, 1.22), glass: 2, half: 0.998, waist: 1.22, lean: 0.06, low: 0.42, door: [1.5, 2.5] },
    nose: 3.07, ahead: 0.66, tail: 3.08, behind: 0.56, half: 0.99,
  },
  tow: {
    cab: { line: nosed(1.28, 3.125, 2.15, 1.2), glass: 2, half: 1.13, waist: 1.2, lean: 0.07, low: 0.42, door: [1.52, 2.56] },
    nose: 3.145, ahead: 0.66, tail: 3.16, behind: 0.56, half: 1.12,
  },
  crane: {
    cab: { line: flat(1.36, 3.2, 2.3, 1.34), glass: 2, half: 1.14, waist: 1.34, lean: 0.05, low: 0.42, door: [1.62, 2.78] },
    nose: 3.22, ahead: 0.66, tail: 3.16, behind: 0.56, half: 1.12,
  },
  freight: {
    cab: { line: flat(2.14, 4.4, 2.72, 1.5), glass: 2, half: 1.14, waist: 1.5, lean: 0.03, low: 0.44, door: [2.5, 3.9] },
    nose: 4.42, ahead: 0.66, tail: 4.43, behind: 0.62, half: 1.14,
  },
  // Lower than its box, and with the nose of a van.
  ambulance: {
    cab: { line: nosed(0.98, 3.125, 2.2, 1.24), glass: 2, half: 1.1, waist: 1.24, lean: 0.12, low: 0.4, door: [1.24, 2.4] },
    nose: 3.145, ahead: 0.66, tail: 3.12, behind: 0.7, half: 1.13,
  },
};

// Whether this one is a cab with something behind it, and not a body of ../cars/bodies.
export const planOf = (paint: number): Plan | undefined => plans[lookOf(paint).body as Special];
export const truckOf = (paint: number) => ({ make: makes[paint], look: lookOf(paint), plan: planOf(paint)! });
export type Truck = ReturnType<typeof truckOf>;
