// Somebody in a pose: the pieces they are made of, near and from across the street.
//
// A piece is known by its name, which has to say everything it depends on.
// Whoever has the same build, clothes and pose shares it.

import type { Mesh, Model, Point } from '@/lib/street/render';
import { white } from '../materials';
import * as carry from './carry';
import { HEMS, bulk, gear, legs, scarf, tails, trunk, type Bottom, type Gear, type Hem, type Sleeve, type Top } from './clothes';
import * as far from './far';
import { hair, headwear, skull, type Feature, type Hair, type Hat } from './head';
import { TRIM, moved, piece } from './shape';
import { builds, carriage, hips, leaning, shoulder, type Arm, type BuildName, type Stance } from './stance';

export type Figure = {
  build: BuildName;
  hair: Hair;
  hat?: Hat;
  features: readonly Feature[];
  top: Top;
  sleeve: Sleeve;
  bottom: Bottom;
  // What hangs below the hips, the outermost first.
  hems: readonly Hem[];
  gear?: Gear;
  scarf?: boolean;
  aid?: 'stick' | 'rollator';
  // Whether there are bandages in the box they carry, or tools.
  medic?: boolean;
  // By the numbers in ./shape.
  dyes: readonly number[];
};

// The most faces somebody far away is made of.
export const FAR = 27;
const same = (mesh: Mesh, dyes: readonly number[]) => Object.assign(mesh, { dyes });
const digits = (...list: (number | string)[]) => list.map((n) => (typeof n === 'number' ? n.toFixed(4) : n)).join(' ');

export function figure(person: Figure, stance: Stance): Mesh {
  const { build, hat, top, bottom, hems } = person, b = builds[build], more = bulk(top), pose = stance.legs;
  const near: Mesh = [], distant: Mesh = [];
  const add = (name: string, draw: (m: Model) => void) => {
    near.push(...piece(name, draw));
  };
  // Those that matter most come first, and what there is no room for stays away.
  const afar = (name: string, draw: (m: Model) => void) => {
    const faces = piece('far ' + name, draw);
    if (distant.length + faces.length <= FAR) distant.push(...faces);
  };
  const lean = leaning(b, stance), held = build + ' ' + carriage(stance), sits = pose === 'sit';
  const onTrunk = (draw: (m: Model) => void) => (m: Model) => {
    draw(m);
    moved(m, lean);
  };
  // A head is drawn around the chin, and then put on the shoulders.
  const { turn, nod } = stance, c = Math.cos(nod), s = Math.sin(nod), size = b.head;
  const onHead = (draw: (m: Model) => void) => (m: Model) => {
    draw(m.at(0, 0, 0, turn));
    moved(m, (p) => {
      const x = p[0] * size, y = p[1] * size;
      p[0] = 0.025 + x * c + y * s;
      p[1] = b.chest - 0.012 + y * c - x * s;
      p[2] *= size;
      lean(p);
    });
  };
  const faced = digits(held, turn, nod), child = b.hip < 0.6;

  const [sx, sy] = shoulder(b, stance), from: Point = [sx, sy, 0];
  const walking = typeof pose === 'number' ? pose : 2, by = Math.sin((walking * Math.PI) / 4);
  const wheels = person.aid === 'rollator' && stance.free && !sits, cane = person.aid === 'stick' && stance.free;
  const grip: Point = [0.33, 0.88, 0];
  let { left, right } = stance;
  if (wheels) {
    left = carry.armTo(b, from, grip[0], grip[1]);
    if (typeof pose === 'number' || pose === 'stand' && right.hand[1] < -0.45) right = left;
  } else if (cane) left = sits ? carry.armTo(b, from, 0.37, 0.8) : carry.armTo(b, from, typeof pose === 'number' ? 0.27 + by * 0.09 : 0.27, b.hip + 0.03);
  const hands = [carry.handOf(b, from, left, -1, more), carry.handOf(b, from, right, 1, more)];

  const spot = child ? 0.72 : 1;
  if (!sits) add('spot ' + spot, (m) => m.floor(-0.4 * spot, 0.025, -0.25 * spot, 0.76 * spot, 0.5 * spot, 0x51474a));
  add('legs ' + build + bottom + pose, (m) => legs(m, b, bottom, pose));
  // A step with the left foot opens it as one with the right foot does.
  for (const hem of hems) add('tails ' + build + hem + (typeof pose === 'number' ? pose % 4 : pose), (m) => tails(m, b, hem, pose));
  add('trunk ' + held + top, onTrunk((m) => trunk(m, b, hat === 'hood' && top === 'hoodie' ? 'plain' : top)));
  if (person.scarf) add('scarf ' + held + more, onTrunk((m) => scarf(m, b, more)));
  add('skull ' + faced + person.features, onHead((m) => skull(m, person.features)));
  const covered = !!hat && hat !== 'headphones', hidden = hat === 'hood' || hat === 'headscarf';
  if (!hidden) add('hair ' + faced + person.hair + covered, onHead((m) => hair(m, person.hair, covered)));
  if (hat) add('hat ' + faced + hat + more, onHead((m) => headwear(m, hat, b.deep + more + 0.03)));
  // Whatever is on the back comes off it to sit down.
  const own = sits && person.gear !== 'crossbody' ? undefined : person.gear;
  if (own) add('gear ' + held + own + more, onTrunk((m) => gear(m, b, own, more)));
  const armed = (a: Arm, side: number) =>
    add(digits('arm ' + build + person.sleeve, sx, sy, ...a.elbow, ...a.hand, a.out ?? 0, side, more), (m) => carry.arm(m, b, from, a, side, person.sleeve, more));
  armed(left, -1);
  armed(right, 1);

  const { prop } = stance, inHand = hands[prop === 'bag' ? 0 : 1], low = b.chest + 0.45 * size + (hat === 'pompom' ? 0.08 : 0);
  if (prop) {
    const thing = (m: Model) => {
      if (prop === 'bag') carry.shoppingBag(m, inHand);
      else if (prop === 'phone') carry.phone(m, inHand);
      else if (prop === 'slice') carry.slice(m, inHand);
      else if (prop === 'umbrella') carry.umbrella(m, inHand, low);
      else if (prop === 'kit') carry.kit(m, inHand, !!person.medic);
      else {
        carry.pizzaBox(m);
        moved(m, (p) => [p[0], p[1], p[2]] = [p[0] * spot + inHand[0] + 0.2 * spot, p[1] * spot + inHand[1] + 0.05, p[2] * spot] as Point);
      }
    };
    add(digits(prop, ...inHand, spot, person.medic ? 1 : 0, prop === 'umbrella' ? low : 0), thing);
  }
  if (cane) {
    const lifted = typeof pose === 'number' ? Math.max(0, -Math.cos((pose * Math.PI) / 4)) * 0.05 : 0;
    add(digits('stick', ...hands[0], lifted), (m) => carry.stick(m, hands[0], lifted));
  }
  if (wheels) add('rollator', (m) => carry.rollator(m, grip, b.half + 0.03));

  const bare = bottom === 'skirt' || bottom === 'gown' || bottom === 'shorts';
  afar('trunk ' + held + more, onTrunk((m) => far.farTrunk(m, b, more)));
  afar('skull ' + faced, onHead(far.farSkull));
  afar('hair ' + faced + person.hair + hat, onHead((m) => far.farHair(m, person.hair, hat)));
  afar('legs ' + build + pose + bare, (m) => far.farLegs(m, b, pose, bare));
  if (prop === 'umbrella') afar(digits('umbrella', ...inHand, low), (m) => far.farUmbrella(m, inHand, low, carry.CANOPY));
  if (prop === 'box') afar(digits('box', ...inHand), (m) => far.farBox(m, inHand));
  if (prop === 'bag') afar(digits('bag', ...inHand), (m) => far.farLoad(m, inHand, 0xe1b978));
  if (prop === 'kit') afar(digits('kit', ...inHand, person.medic ? 1 : 0), (m) => far.farLoad(m, inHand, person.medic ? white : carry.TOOLS));
  for (const [i, { hand }] of [left, right].entries())
    if (hand[1] > -0.4 && prop !== 'umbrella') afar(digits('arm', ...from, ...hands[i], b.limb), (m) => far.farArm(m, from, hands[i], 0.07 * b.limb));
  if (!sits) for (const hem of hems) afar('tails ' + build + hem + pose, (m) => far.farTails(m, b, hem, HEMS[hem], hips(b, pose)));
  if (own) afar('gear ' + held + own + more, onTrunk((m) => far.farGear(m, b, own, more)));
  if (bottom === 'shorts' && !sits) afar('shorts ' + build + pose, (m) => far.farTails(m, b, 'skirt', 0.36, hips(b, pose)));
  const band = { yoke: [0.58, 1.01], sweater: [0.5, 0.72], vest: [0.45, 0.57], dress: [0, 0.1] }[top as string];
  if (band) afar('band ' + held + more + top, onTrunk((m) => far.farBand(m, b, more, band[0], band[1], top === 'vest' ? white : TRIM)));
  afar('locks ' + faced + person.hair + hat, onHead((m) => far.farLocks(m, person.hair, hat)));

  const mesh = same(near.slice(), person.dyes);
  mesh.distant = same(distant.slice(), person.dyes);
  return mesh;
}
