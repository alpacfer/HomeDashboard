// How big people are, and how they hold themselves in each pose of
// lib/street/who.ts. Everything faces +x, and s is -1 or 1 for the two sides.

import { CREW, POSE, loadOf } from '@/lib/street/who';
import { PI } from '../materials';
import type { Point } from '@/lib/street/render';
import type { Move } from './shape';

// `hip` and `chest` are how high the legs and the trunk end, `half` and `deep`
// half the width and depth of the chest. `limb` is how thick arms and legs are and
// `head` how big the head is, next to those of an adult. The old lean by `stoop`
// for each metre above the hips.
export const builds = {
  small: { hip: 0.79, chest: 1.32, half: 0.185, deep: 0.13, limb: 0.92, head: 0.97, stride: 0.33, stoop: 0 },
  slim: { hip: 0.88, chest: 1.46, half: 0.19, deep: 0.135, limb: 0.9, head: 0.98, stride: 0.34, stoop: 0 },
  medium: { hip: 0.88, chest: 1.48, half: 0.22, deep: 0.16, limb: 1, head: 1, stride: 0.34, stoop: 0 },
  broad: { hip: 0.9, chest: 1.54, half: 0.27, deep: 0.185, limb: 1.14, head: 1.02, stride: 0.34, stoop: 0 },
  round: { hip: 0.79, chest: 1.38, half: 0.265, deep: 0.235, limb: 1.1, head: 1.02, stride: 0.32, stoop: 0 },
  tall: { hip: 0.99, chest: 1.62, half: 0.215, deep: 0.15, limb: 0.98, head: 1, stride: 0.35, stoop: 0 },
  oldSmall: { hip: 0.76, chest: 1.28, half: 0.2, deep: 0.16, limb: 0.92, head: 0.97, stride: 0.21, stoop: 0.24 },
  oldLarge: { hip: 0.84, chest: 1.4, half: 0.235, deep: 0.185, limb: 1, head: 1, stride: 0.22, stoop: 0.2 },
  little: { hip: 0.4, chest: 0.74, half: 0.145, deep: 0.12, limb: 0.78, head: 0.88, stride: 0.2, stoop: 0 },
  pupil: { hip: 0.55, chest: 0.95, half: 0.155, deep: 0.12, limb: 0.76, head: 0.9, stride: 0.25, stoop: 0 },
};
export type Build = (typeof builds)[keyof typeof builds];
export type BuildName = keyof typeof builds;

// How the legs are: a picture of the walk, from 0 to 7, or one of these.
export type Legs = number | 'stand' | 'sit' | 'kneel' | 'brace';
// Where an elbow and a hand are, from the shoulder: ahead and up, in metres for
// somebody whose trunk is 0.6 m high. `out` is how far aside the hand goes.
export type Arm = { elbow: [number, number]; hand: [number, number]; out?: number };
export type Prop = 'bag' | 'box' | 'phone' | 'slice' | 'umbrella' | 'kit';
export type Stance = {
  legs: Legs;
  // How far the trunk leans ahead, and the head besides that. `turn` is where
  // they look.
  bend: number;
  nod: number;
  turn: number;
  left: Arm;
  right: Arm;
  prop?: Prop;
  // Whether the left hand is free for a stick.
  free: boolean;
};

const hanging: Arm = { elbow: [-0.04, -0.27], hand: [0.05, -0.5] };
const pocket: Arm = { elbow: [-0.11, -0.25], hand: [0.05, -0.43], out: -0.03 };
// Both hands on something ahead of the chest.
const ahead = (x: number, y: number, out = 0): Arm => ({ elbow: [x * 0.36, y * 0.62 - 0.09], hand: [x, y], out });
const swing = (i: number) => Math.sin((i * PI) / 4);
function swinging(i: number, s: number): Arm {
  const by = s * swing(i);
  return { elbow: [-by * 0.17 - 0.04, -0.27], hand: [0.06 - by * 0.27, -0.5 + 0.1 * Math.abs(by)] };
}
const still: Stance = { legs: 'stand', bend: 0, nod: 0, turn: 0, left: hanging, right: hanging, free: true };
const walk = (i: number): Stance => ({ ...still, legs: i, left: swinging(i, -1), right: swinging(i, 1) });

export function stanceOf(step: number): Stance {
  const load = loadOf(step), i = step - load;
  if (load === POSE.bag) return { ...walk(i), left: { elbow: [-0.03, -0.27], hand: [0.07, -0.52] }, prop: 'bag', free: false };
  if (load === POSE.box) return { ...walk(i), left: ahead(0.33, -0.25, -0.03), right: ahead(0.33, -0.25, -0.03), prop: 'box', free: false };
  // A hand on either side of it, low down.
  if (load === POSE.crate) return { ...walk(i), left: ahead(0.4, -0.5, 0.2), right: ahead(0.4, -0.5, 0.2), free: false };
  if (load === POSE.umbrella) return { ...walk(i), right: ahead(0.2, -0.17, -0.1), prop: 'umbrella', free: false };
  if (step < POSE.stand) return walk(step);
  if (step >= POSE.eat && step < POSE.sit) {
    const bite = step - POSE.eat;
    return { ...still, right: { elbow: [0.09, -0.25], hand: [0.46 - bite * 0.07, -0.2 + bite * 0.12], out: -0.03 * bite }, prop: 'slice', free: false };
  }
  switch (step) {
    case POSE.phone: return { ...still, nod: 0.22, right: { elbow: [0.05, -0.27], hand: [0.33, -0.07], out: -0.08 }, prop: 'phone' };
    case POSE.pump: return { ...still, right: ahead(0.35, -0.28) };
    case POSE.sit: return { ...still, legs: 'sit', left: { elbow: [-0.03, -0.27], hand: [0.2, -0.41] }, right: { elbow: [-0.03, -0.27], hand: [0.2, -0.41] } };
    case POSE.listen: return { ...still, left: pocket, right: pocket };
    case POSE.tell: return { ...still, left: hanging, right: { elbow: [0.05, -0.26], hand: [0.3, -0.03], out: 0.1 } };
    case POSE.wave: return { ...still, right: { elbow: [0.06, 0.12], hand: [0.04, 0.5], out: 0.17 } };
    case POSE.reach: return { ...still, right: { elbow: [0.22, -0.17], hand: [0.48, -0.26], out: -0.04 } };
    case POSE.shelter: return { ...still, left: pocket, right: ahead(0.2, -0.17, -0.1), prop: 'umbrella', free: false };
    case POSE.heave: return { ...still, legs: 'brace', bend: 0.8, nod: -0.15, left: ahead(0.24, -0.62, 0.2), right: ahead(0.24, -0.62, 0.2), free: false };
    case POSE.look: return { ...still, bend: 0.42, nod: 0.2, left: { elbow: [-0.03, -0.27], hand: [0.03, -0.5] }, right: { elbow: [-0.03, -0.27], hand: [0.03, -0.5] } };
  }
  return { ...still, turn: 0.34 };
}

// Those who come to help. Whoever has to do with an engine bends over it, a medic kneels
// by whoever is on the ground, and an officer writes down what they are told.
export type Duty = 'medic' | 'mechanic' | 'officer' | 'motorist';
export function crewStance(step: number, duty: Duty): Stance {
  if (step >= CREW.work) {
    const other = step > CREW.work;
    if (duty === 'officer') return { ...still, nod: other ? -0.05 : 0.24, left: ahead(0.26, -0.2, -0.05), right: other ? { elbow: [0.05, -0.26], hand: [0.3, -0.03], out: 0.1 } : ahead(0.24, -0.15, -0.09), free: false };
    return duty === 'medic'
      ? { ...still, legs: 'kneel', bend: other ? 0.36 : 0.62, nod: 0.2, left: ahead(0.33, -0.42, -0.1), right: other ? ahead(0.36, -0.12) : ahead(0.36, -0.42, -0.1), free: false }
      : { ...still, legs: 'brace', bend: other ? 0.62 : 0.86, nod: other ? -0.1 : 0.1, left: ahead(0.3, -0.36, -0.04), right: other ? { elbow: [0.06, -0.22], hand: [0.3, 0.02] } : ahead(0.34, -0.4, -0.08), free: false };
  }
  if (step === CREW.stand) return { ...still, turn: 0.34 };
  // Only the first two have come with their tools.
  if (duty === 'officer' || duty === 'motorist') return walk(step);
  return { ...walk(step), right: { elbow: [-0.03, -0.27], hand: [0.04, -0.53] }, prop: 'kit', free: false };
}

export const SEAT = 0.45;
// Half as thick as the widest trousers, for the same limbs.
export const LAP = 0.1;
// How high the hips are: over a foot on the ground they are higher than between
// two, and on a bench or on the knees they are where that is.
const KNEELING = 0.47;
export const rise = (legs: Legs) => (typeof legs === 'number' ? 0.035 * Math.cos((legs * PI) / 4) ** 2 : 0);
export const hips = (b: Build, legs: Legs) =>
  legs === 'sit' ? SEAT + LAP * b.limb : legs === 'kneel' ? KNEELING : b.hip + rise(legs) - (legs === 'brace' ? 0.03 : 0);

// From somebody upright to this stance, for the trunk and all that is on it.
export function leaning(b: Build, { legs, bend }: Stance): Move {
  const c = Math.cos(bend), s = Math.sin(bend), up = hips(b, legs), back = legs === 'kneel' ? -0.1 : 0;
  return (p) => {
    const y = p[1] - b.hip, x = p[0] + b.stoop * Math.max(0, y);
    p[0] = x * c + y * s + back;
    p[1] = up + y * c - x * s;
    // The hem of a jacket lies on the seat, and not in it.
    if (legs === 'sit') p[1] = Math.max(SEAT, p[1]);
  };
}
export const shoulder = (b: Build, stance: Stance) => {
  const p: Point = [0, b.chest - 0.07 * b.limb, 0];
  leaning(b, stance)(p);
  return p;
};
// What the trunk and the head look like the same in.
export const carriage = ({ legs, bend }: Stance) =>
  (legs === 'stand' ? 'up2' : typeof legs === 'number' ? 'up' + (legs & 1 || legs & 2) : legs) + ' ' + bend;
