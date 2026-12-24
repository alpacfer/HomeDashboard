// People and what they carry.
//
// An outfit, 0 to 11, picks the clothes, and 4 is somebody old with a stick. A step
// picks the pose. The modules that move people choose both and put the step on
// each person they return (lib/street/agents.ts, drives.ts, pizza.ts, platform.ts):
//
//    0 to 7   walking, one gait cycle
//    8        standing
//    9        looking at a phone
//   10        holding the nozzle at a pump
//   11 to 18  walking with a shopping bag in the right hand
//   19 to 26  walking with a pizza box in both hands
//   27 to 30  eating, the slice nearer the mouth the higher the step
//
// Something new to carry is a function beside shoppingBag(), a range of steps in
// stance(), the place of the hand that holds it in freeArm(), and STEPS raised to match.

import { Model, texture, solid, type Mesh } from '@/lib/street/render';
import type { Actor } from './actor';
import { PI, white, metal, dark, gold, letters } from './materials';
import { model, limb } from './shapes';

// How many steps there are. walker() files each mesh by outfit and step.
const STEPS = 31;

const plaid = texture(0.47, (x, y) => (x % 32 < 5 || y % 32 < 5 ? 11 : ((x >> 5) + (y >> 5)) % 2 ? 15 : 19));
const quilt = texture(0.65, (_, y) => (y % 20 < 4 ? 12 : 17));
export const jackets = [
  0xc9473b, 0x236779, 0xe29b38, 0x626438, 0xad6d98, 0x39435d, 0xe4ddca, 0x38856b, 0x80483b, 0x5076a9, 0xc97934,
  0x373341,
];

// What an outfit looks like.
function outfit(i: number, child: boolean) {
  return {
    i,
    child,
    jacket: jackets[i],
    skin: [0xf2bd8e, 0x9a5d40, 0xd89868, 0x77412e, 0xe4a278][i % 5],
    hair: [0xc08248, 0x302427, 0x5c3324, 0x1e1b21, 0xd6c6af, 0xe3b66b][i % 6],
    trousers: [0x30394b, 0x42404f, 0x334f70, 0x715946, 0x263346, 0x506382][i % 6],
    senior: i === 4 && !child,
    coat: i % 4 === 1,
    cap: i % 4 === 2,
    pack: i % 4 === 0,
  };
}
type Outfit = ReturnType<typeof outfit>;

// What somebody is doing at a step.
function stance(step: number) {
  const carry = step >= 19 && step <= 26,
    eat = step >= 27;
  const bag = step >= 11 && step < 19,
    phone = step === 9,
    pump = step === 10;
  const moving = step < 8 || bag || carry;
  const phase = ((carry ? step - 19 : bag ? step - 11 : step) * PI) / 4;
  return { step, carry, eat, bag, phone, pump, moving, phase, swing: moving ? Math.sin(phase) : 0 };
}
type Stance = ReturnType<typeof stance>;

// What people carry. Each is drawn where the hand is: along the walk, up, and
// `arm` to the side.
export function pizzaBox(m: Model) {
  m.box(-0.31, 0, -0.305, 0.62, 0.102, 0.61, 0xd9472f);
  m.box(-0.32, 0.069, -0.315, 0.64, 0.048, 0.63, white);
  m.face(
    [
      [-0.21, 0.12, -0.13],
      [0.21, 0.12, -0.13],
      [0.21, 0.12, 0.13],
      [-0.21, 0.12, 0.13],
    ],
    0xb42927,
    letters('PIZZA'),
    1,
    true,
  );
}

function shoppingBag(body: Model, hand: number, wrist: number, arm: number) {
  for (const x of [-0.08, 0.08]) body.box(hand + x, 0.7, arm, 0.021, wrist - 0.69, 0.022, 0xd9bb85);
  body.box(hand - 0.173, 0.35, arm - 0.123, 0.35, 0.38, 0.2, 0xe1b978);
  body.box(hand - 0.176, 0.47, arm - 0.128, 0.36, 0.088, 0.21, 0x48835a);
}
function mobile(body: Model, hand: number, wrist: number, arm: number) {
  body.box(hand + 0.02, wrist, -0.074 + arm, 0.035, 0.207, 0.148, dark);
  body.box(hand + 0.016, wrist + 0.038, arm - 0.061, 0.01, 0.15, 0.122, 0x1ccefff);
}
function slice(body: Model, hand: number, wrist: number, arm: number) {
  body.face(
    [
      [hand + 0.06, wrist + 0.055, arm + 0.075],
      [hand + 0.06, wrist + 0.055, arm - 0.11],
      [hand - 0.15, wrist + 0.086, arm - 0.25],
    ],
    gold,
  );
  body.box(hand + 0.035, wrist + 0.04, arm - 0.12, 0.053, 0.052, 0.21, 0xd47e36);
  body.box(hand - 0.034, wrist + 0.071, arm - 0.078, 0.046, 0.024, 0.056, 0xbd3024);
}
function walkingStick(m: Model, body: Model, hand: number, arm: number, height: number, lift: number) {
  limb(m, hand, 0.94 + height, hand + 0.045, 0.021 + lift, arm, 0.025, 0x62452c);
  body.box(hand - 0.1, 0.95, arm - 0.032, 0.19, 0.047, 0.064, metal);
}

// At this distance a person is under ten pixels tall. Keep the colour,
// silhouette and stride, but skip tiny clothing details and accessories.
function silhouette(m: Model, body: Model, look: Outfit, swing: number, height: number) {
  const { jacket, skin, hair, trousers, senior, coat, cap } = look;
  body.box(-0.18, coat ? 0.69 : 0.83, -0.28, 0.36, coat ? 0.8 : 0.66, 0.56, jacket);
  body.box(-0.14, 1.47, -0.15, 0.31, 0.32, 0.3, skin);
  body.box(-0.16, 1.71, -0.17, 0.34, 0.13, 0.34, cap ? jacket : hair);
  for (const side of [-1, 1])
    limb(m, 0, 0.89 + height, side * swing * (senior ? 0.19 : 0.3), 0.06, side * 0.11, 0.105, trousers);
}

function torso(body: Model, look: Outfit, carry: boolean) {
  const { i, child, jacket, senior, coat, pack } = look;
  body.box(
    -0.16,
    coat ? 0.69 : 0.83,
    -0.215,
    child ? 0.31 : 0.325,
    coat ? 0.8 : 0.66,
    0.43,
    jacket,
    i % 3 === 0 ? plaid : i % 3 === 1 ? quilt : solid,
  );
  if (child) {
    body.box(-0.34, 0.91, -0.2, 0.19, 0.5, 0.4, 0x3479aa);
    body.box(-0.36, 1.03, -0.17, 0.04, 0.15, 0.34, gold);
  }
  if (carry) pizzaBox(body.at(0.51, 1.205, 0));
  if (senior) {
    body.box(-0.14, 1.41, -0.23, 0.36, 0.095, 0.46, 0x6a364b);
  }
  body.box(0.166, 0.89, -0.014, 0.012, 0.55, 0.028, coat ? gold : dark);
  if (coat) {
    body.box(-0.17, 1.395, -0.24, 0.37, 0.115, 0.48, i === 1 ? gold : 0xcd5a46);
    body.box(0.17, 1.11, 0.07, 0.036, 0.33, 0.085, i === 1 ? gold : 0xcd5a46);
  } else if (pack) {
    body.box(-0.34, 0.94, -0.18, 0.21, 0.48, 0.36, 0x29354a);
    body.box(-0.37, 1, -0.15, 0.04, 0.18, 0.3, 0x566988);
    for (const s of [-1, 1]) body.box(-0.175, 1.24, s * 0.135 - 0.027, 0.35, 0.26, 0.054, dark);
  } else if (i % 3 === 0) body.box(-0.17, 1.19, -0.22, 0.35, 0.09, 0.44, white);
}

function headAndHair(body: Model, look: Outfit, { step, phone, swing }: Stance) {
  const { i, jacket, skin, hair, coat, cap } = look;
  const head = body.at(phone ? 0.06 : 0.025, phone ? 1.425 : 1.47, 0, step === 8 ? 0.34 : swing * 0.09);
  head.box(-0.14, 0, -0.14, 0.28, 0.325, 0.28, skin);
  head.box(-0.175, 0.245, -0.16, 0.325, 0.118, 0.32, cap ? jacket : hair);
  head.box(-0.18, coat ? -0.07 : 0.095, -0.15, 0.085, coat ? 0.36 : 0.18, 0.3, hair);
  for (const s of [-1, 1]) head.box(0.138, 0.15, s * 0.069 - 0.017, 0.012, 0.043, 0.034, dark);
  if (cap) head.box(0.1, 0.245, -0.15, 0.17, 0.03, 0.3, jacket);
  if (i === 3 || i === 7) head.box(-0.21, 0.31, -0.097, 0.18, 0.14, 0.194, hair);
}

function leg(m: Model, look: Outfit, s: number, stride: number, lift: number, height: number) {
  const { i, trousers } = look;
  const z = s * 0.105,
    hip = 0.89 + height;
  const knee = stride * 0.47 + lift * 1.3 + 0.025;
  const ky = (hip + 0.12 + lift) / 2;
  limb(m, -0.02, hip, knee, ky - 0.035, z, 0.093, trousers);
  limb(m, knee, ky + 0.03, stride, 0.08 + lift, z, 0.082, trousers);
  m.box(stride - 0.102, lift, z - 0.088, 0.29, 0.125, 0.176, i % 3 ? dark : 0xd9d3bb);
}

// Both hands on the bonnet of a car.
function pushingArm(body: Model, { jacket, skin }: Outfit, s: number) {
  const arm = s * 0.27;
  limb(body, 0, 1.415, 0.25, 1.17, arm, 0.08, jacket);
  limb(body, 0.25, 1.17, 0.53, 1.04, arm, 0.069, jacket);
  body.box(0.49, 0.98, arm - 0.06, 0.13, 0.14, 0.12, skin);
}

function freeArm(
  m: Model,
  body: Model,
  look: Outfit,
  pose: Stance,
  s: number,
  stride: number,
  lift: number,
  height: number,
) {
  const { i, jacket, skin, senior } = look;
  const { step, carry, eat, bag, phone, pump, swing } = pose;
  const cane = senior && s === -1 && !bag && !carry && !eat;
  const bite = eat && s === 1;
  const hold = carry || cane || bite || (bag ? s === -1 : s === 1 && (pump || phone));
  const elbow = hold ? 0.055 : -stride * 0.57 - 0.04;
  const hand = cane
    ? 0.26 - stride * 0.49
    : bite
      ? 0.48 - (step - 27) * 0.064
      : hold
        ? bag
          ? 0.095
          : 0.35
        : 0.06 - stride * 0.88;
  const wrist = cane
    ? 0.93
    : carry
      ? 1.15
      : bite
        ? 1.21 + 0.12 * (step - 27)
        : phone && hold
          ? 1.36
          : pump && hold
            ? 1.13
            : 0.91 + 0.1 * Math.abs(swing);
  const arm = s * 0.272;
  limb(body, 0, 1.415, elbow, 1.125, arm, 0.079, jacket);
  limb(body, elbow, 1.19, hand, wrist, arm, 0.066, i === 6 ? skin : jacket);
  body.box(hand - 0.061, wrist - 0.075, arm - 0.063, 0.13, 0.139, 0.126, skin);
  if (cane) walkingStick(m, body, hand, arm, height, lift);
  if (bite) slice(body, hand, wrist, arm);
  if (hold && phone && s === 1) mobile(body, hand, wrist, arm);
  if (hold && bag) shoppingBag(body, hand, wrist, arm);
}

export function pedestrian(m: Model, step: number, i: number, child = false, distant = false, pushing = false) {
  const look = outfit(i, child),
    pose = stance(step);
  const { moving, phase, swing } = pose;
  const rise = moving ? 0.035 * Math.cos(phase) ** 2 : 0;
  const height = rise + ((i % 4) - 1.5) * 0.043;
  const body = m.at(0, height, 0);
  if (distant) return silhouette(m, body, look, swing, height);
  m.floor(-0.43, 0.025, -0.26, 0.79, 0.52, 0x51474a);
  torso(body, look, pose.carry);
  headAndHair(body, look, pose);
  for (const s of [-1, 1]) {
    const stride = s * swing * (look.senior ? 0.19 : 0.29 + 0.022 * (i % 3));
    const lift = moving ? Math.max(0, s * Math.cos(phase)) * 0.135 : 0;
    leg(m, look, s, stride, lift, height);
    if (pushing) pushingArm(body, look, s);
    else freeArm(m, body, look, pose, s, stride, lift, height);
  }
}

// Every person is one of these, made the first time that outfit takes that step.
// Room for everybody from the start. Filled in here and there as they turn up, a
// list that grew would be slow to look things up in.
const walkers = new Array<Mesh | undefined>(24 * STEPS);
export function walker(outfit: number, step: number, child = false) {
  const key = (outfit + (child ? 12 : 0)) * STEPS + step;
  return (walkers[key] ??= dress(outfit, step, child));
}
function dress(outfit: number, step: number, child: boolean) {
  const mesh = model((m) => pedestrian(m, step, outfit, child));
  mesh.distant = model((m) => pedestrian(m, step, outfit, child, true));
  if (child || outfit === 4)
    for (const face of [...mesh, ...mesh.distant])
      for (const v of face.points) {
        if (child) {
          v[0] *= 0.78;
          v[2] *= 0.78;
          v[1] = 0.66 * v[1] + 0.22 * Math.max(0, v[1] - 1.46);
        } else {
          v[0] += 0.18 * Math.max(0, v[1] - 0.92);
          v[1] *= 0.94;
        }
      }
  return mesh;
}

// Makes somebody on foot of an actor: how they look in the step their journey has
// them in, and the room they take.
export function asWalker(a: Actor, outfit: number, step: number, child = false) {
  a.mesh = walker(outfit, step, child);
  a.look = outfit + (child ? 12 : 0);
  a.step = step;
  a.kind = 'walker';
  a.length = 0.44;
  a.width = child ? 0.36 : 0.51;
}

// Once it is known how somebody really moved: the step of the walk that goes with
// the metres they have come, so that their feet do not slide, or one that stands.
// What they carry stays in their hands. Short legs take more steps.
export function inStep(a: Actor) {
  const look = a.look!, step = a.step!, { walked } = a;
  const load = step >= 19 && step <= 26 ? 19 : step >= 11 && step <= 18 ? 11 : 0;
  // Halfway through a stride both feet are on the ground: 2 of the 8.
  const next = walked !== undefined
    ? load + (Math.floor(walked * (look >= 12 ? 7.2 : look === 4 ? 8 : 5.6)) & 7)
    : load ? load + 2 : step < 8 ? 8 : step;
  if (next === step) return;
  a.step = next;
  a.mesh = walker(look % 12, next, look >= 12);
}
