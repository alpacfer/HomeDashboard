// The shape of a car. This file is the way in, and the parts are in cars/:
//
//   bodies       the outline of every body, from the side: a new one begins here
//   look         which body, wheels, bumpers and glass each vehicle has
//   shape        a body over its axles, and where its metal and its glass are
//   shell        the sides, the arches, the bonnet, and what is behind an open door
//   cabin        the roof, the windows and the driver
//   trim         bumpers, grille, plates, mirrors, stripes, the words on a van
//   extras       what is on the roof or behind it: rails, a box, a taxi's sign
//   lamps        the lamps, and those that go on and off
//   wheels       tyres, and the rims that turn on them
//   police       the livery and the light bar
//   beetle       the one with wings
//   work         the bed of a pickup, and the lorry
//   silhouette   all of them from far away
//   panel        how a sheet of metal catches the light, and the colours
//
// A car is known by its paint number: lib/street/chassis/makes.ts says what each
// is. The finished meshes are in ./vehicles. The parts import from each other and
// never from this file.

import { AMBULANCE, FREIGHT, makes } from '@/lib/street/chassis';
import { Model, type Point } from '@/lib/street/render';
import { ambulance, commercial } from './trucks';
import { dark, metal } from './materials';
import { beetle, beetleLamps } from './cars/beetle';
import { cabin, driver } from './cars/cabin';
import { extras } from './cars/extras';
import { brakeLamps, indicators, reversingLamps } from './cars/lamps';
import { lookOf } from './cars/look';
import { between, inset, panel, plastic, shaded } from './cars/panel';
import { livery } from './cars/police';
import { shapeOf } from './cars/shape';
import { shell, type Detail } from './cars/shell';
import { lorrySilhouette, silhouette } from './cars/silhouette';
import { trim } from './cars/trim';
import { paintedWheel, wheelsOf } from './cars/wheels';
import { bed, lorry, lorryDriver, lorryLamps } from './cars/work';

export { lit } from './cars/lamps';

// Those without a body of the kind in ./cars/bodies.
const boxes = new Set<string>(['lorry', 'freight', 'ambulance', 'tow', 'crane']);
const special = (paint: number) => boxes.has(makes[paint].style);
export const rims = (paint: number) => wheelsOf(makes[paint].radius, lookOf(paint).wheels);

// The body of a vehicle. `near` leaves out the wheels, which turn by themselves,
// and otherwise they are painted on. With `open` the driver's door is missing.
export function car(m: Model, paint: number, detail: Detail) {
  if (paint === FREIGHT) return commercial(m, detail.near);
  if (paint === AMBULANCE) return ambulance(m, detail.near);
  if (special(paint)) return lorry(m, paint, detail.near);
  const shape = shapeOf(paint), { make, look } = shape;
  if (make.style === 'beetle') beetle(m, shape, detail);
  else {
    shell(m, shape, detail);
    cabin(m, shape, detail);
    trim(m, shape, detail);
    if (make.style === 'pickup') bed(m, shape, detail.near);
    if (make.style === 'police') livery(m, shape, detail.near);
    if (!detail.near) for (const x of shape.wheels) for (const hand of [-1, 1])
      paintedWheel(m, x, hand, shape.half, shape.radius, shape.arch, look);
  }
  extras(m, shape, make.extra, detail.near);
}

// Somebody at the wheel, seen through the glass.
export function occupant(m: Model, paint: number) {
  if (makes[paint].style === 'lorry') lorryDriver(m, paint);
  else if (!special(paint)) driver(m, shapeOf(paint));
}

export function far(m: Model, paint: number) {
  if (paint === AMBULANCE) return ambulance(m, false);
  if (paint === FREIGHT) return commercial(m, false);
  if (special(paint)) return lorrySilhouette(m, paint);
  silhouette(m, shapeOf(paint));
}

// What lights up over a body: with a foot on the brake, going backwards, or
// blinking on the sides in the list, -1 being the left.
export function lamps(m: Model, paint: number, kind: 'brake' | 'reverse' | readonly number[]) {
  if (special(paint)) return lorryLamps(m, paint, kind);
  const shape = shapeOf(paint);
  if (shape.make.style === 'beetle') return beetleLamps(m, shape, kind);
  if (kind === 'brake') brakeLamps(m, shape);
  else if (kind === 'reverse') reversingLamps(m, shape);
  else indicators(m, shape, kind);
}

// Where the driver's door hangs: how far ahead, and how far to the left.
export function hingeOf(paint: number) {
  if (special(paint)) return { x: 2.7, z: makes[paint].width / 2 - 0.05 };
  const { door: [, x], half, make } = shapeOf(paint);
  return { x, z: make.style === 'beetle' ? 0.56 : half };
}

// The driver's door, hung from its front edge.
export function door(m: Model, paint: number) {
  if (special(paint)) return;
  const shape = shapeOf(paint), { door: [from, hinge], colour, look, floor, tuck, sideways, pillar, deckAt, make } = shape;
  const flush = make.style === 'beetle' ? 0 : tuck, out = hingeOf(paint).z;
  const at = (x: number, y: number, z: number): Point => [x - hinge, y, z];
  // The left of the car is where z is negative, so inwards on the door is more.
  const skin = (x: number, y: number, inwards = 0) => at(x, y, out - pillar(x, y) + inwards);
  const sill = floor + 0.1, waist = Math.min(shape.waist(hinge), 0.72);
  for (const [z, paint_] of [[0, colour], [0.07, dark]] as const) {
    panel(m, [at(from, waist, z), at(hinge, waist, z), at(hinge, sill, z), at(from, sill, z)], paint_, 0.95);
    panel(m, [at(from, deckAt(from), z + flush), at(hinge, deckAt(hinge), z + flush), at(hinge, waist, z), at(from, waist, z)], paint_);
  }
  panel(m, [at(from, deckAt(from), 0), at(from, deckAt(from), 0.07 + flush), at(from, sill, 0.07), at(from, sill, 0)], shaded(colour, 0.7));
  m.box(from - hinge + 0.15, deckAt(from) - 0.2, 0.08, 0.46, 0.06, 0.07, metal);
  m.wire(at(from + 0.07, deckAt(from) - 0.1, flush * 0.6 - 0.02), at(from + 0.24, deckAt(from) - 0.1, flush * 0.6 - 0.02), shaded(colour));
  // The window in its frame.
  const window = between(sideways, from, hinge);
  if (window.length > 2) {
    m.face(window.map(([x, y]) => skin(x, y)), plastic);
    const pane = inset(window, 0.04);
    if (pane.length > 2) for (const z of [-0.008, 0.008]) m.face(pane.map(([x, y]) => skin(x, y, z)), look.glass);
  }
  m.box(-0.1, deckAt(hinge) + 0.02, -0.12, 0.1, 0.13, 0.13 + flush, shape.cover);
}
