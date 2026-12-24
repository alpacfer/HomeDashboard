// Those who come to help: medics and mechanics, in the clothes of their work. What
// they do at a step is CREW in lib/street/who.ts.

import { CREW, CREW_POSES } from '@/lib/street/who';
import type { Model } from '@/lib/street/render';
import { white, dark } from './materials';
import { model } from './shapes';
import { pedestrian } from './people';

// Which walk goes with a step, and whether both arms are out ahead.
function stance(step: number) {
  const base = step >= CREW.carry ? CREW.carry : step >= CREW.work ? CREW.work : step >= CREW.push ? CREW.push : CREW.walk;
  return { walk: base === CREW.work ? CREW.stand : step - base, ahead: base !== CREW.walk, toolbox: base === CREW.walk };
}
const crew = (draw: (m: Model, step: number) => void) =>
  Array.from({ length: CREW_POSES }, (_, step) => model((m) => draw(m, step)));

export const medics = crew((m, step) => {
  const { walk, ahead } = stance(step);
  pedestrian(m, walk, 2, false, ahead);
  m.box(-0.16, 0.86, -0.22, 0.32, 0.46, 0.44, 0xddee48);
  m.box(-0.17, 1, -0.23, 0.34, 0.08, 0.46, white);
});
export const mechanics = crew((m, step) => {
  const { walk, ahead, toolbox } = stance(step);
  pedestrian(m, walk, 4, false, ahead);
  m.box(-0.17, 0.85, -0.23, 0.34, 0.49, 0.46, 0xed7729);
  m.box(-0.18, 0.99, -0.24, 0.36, 0.08, 0.48, white);
  if (!toolbox) return;
  m.box(-0.18, 0.48, 0.26, 0.36, 0.24, 0.16, 0xb33526);
  m.box(-0.09, 0.72, 0.31, 0.18, 0.06, 0.05, dark);
});
