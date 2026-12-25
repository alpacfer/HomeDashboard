// The people on foot, and how they are asked for. Who somebody is and what they do
// are the numbers of lib/street/who.ts, which the modules that move people choose.
// The parts are in ./people/:
//
//   looks.ts     who is who: a row for each of the 64, and the colours there are
//   stance.ts    how big people are, and how they hold themselves in each pose
//   figure.ts    somebody in a pose, put together from pieces, near and far
//   clothes.ts   tops, skirts, legs and bags
//   head.ts      hair, hats and faces
//   carry.ts     arms, and what is in the hands
//   far.ts       the same people from across the street
//   shape.ts     tapered blocks, and the pieces that people share
//
// Something new to carry is a pose in who.ts, its arms and its `prop` in stanceOf(),
// and a function beside shoppingBag(), which figure() calls.

import type { Mesh, Model, Point } from '@/lib/street/render';
import { worn } from '@/lib/street/render/mesh';
import { CYCLISTS, LOOKS, POSES, POSE, isChild, isSenior, loadOf } from '@/lib/street/who';
import type { Actor } from './actor';
import { cyclists } from './people/cyclists';
import { figure } from './people/figure';
import { looks } from './people/looks';
import { stanceOf } from './people/stance';

export { pizzaBox } from './people/carry';

// Somebody drawn into something else, in colours of their own. `pushing` puts both
// hands on whatever is ahead of them.
export function pedestrian(m: Model, step: number, who: number, distant = false, pushing = false) {
  const stance = stanceOf(step), out = { elbow: [0.13, -0.22], hand: [0.36, -0.2] } as { elbow: [number, number]; hand: [number, number] };
  const near = pushing ? figure(looks[who], { ...stance, left: out, right: out, free: false }) : walker(who, step);
  const mesh = distant ? near.distant! : near;
  for (const { points, colour, texture, shade } of mesh)
    m.face(points.map(([x, y, z]): Point => [x, y, z]), worn(mesh, colour), texture, shade, !!texture.words);
}

// Every person is one of these, made the first time they take that step. Room for
// everybody from the start. Filled in here and there as they turn up, a list that
// grew would be slow to look things up in.
// Those who came by bicycle are after all the others.
const walkers = new Array<Mesh | undefined>((LOOKS + CYCLISTS) * POSES);
const lookOf = (who: number) => (who < LOOKS ? looks[who] : cyclists[who - LOOKS]);
export function walker(who: number, step: number) {
  const key = who * POSES + step;
  return (walkers[key] ??= figure(lookOf(who), stanceOf(step)));
}

// Makes somebody on foot of an actor: how they look in the step their journey has
// them in, and the room they take.
export function asWalker(a: Actor, who: number, step: number) {
  a.mesh = walker(who, step);
  a.look = who;
  a.step = step;
  a.kind = 'walker';
  a.length = 0.44;
  a.width = isChild(who) ? 0.36 : 0.51;
}

// Once it is known how somebody really moved: the step of the walk that goes with
// the metres they have come, so that their feet do not slide, or one that stands.
// What they carry stays in their hands. Short legs take more steps.
export function inStep(a: Actor) {
  const look = a.look!, step = a.step!, { walked } = a;
  const load = loadOf(step);
  const next = walked !== undefined
    ? load + (Math.floor(walked * (isChild(look) ? 7.2 : isSenior(look) ? 8 : 5.6)) & 7)
    : load === POSE.umbrella ? POSE.shelter : load ? load + 2 : step < 8 ? POSE.stand : step;
  if (next === step) return;
  a.step = next;
  a.mesh = walker(look, next);
}
