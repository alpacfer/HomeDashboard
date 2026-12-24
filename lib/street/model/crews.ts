// Those who come to help: medics and mechanics, in the clothes of their work. What
// they do at a step is CREW in lib/street/who.ts, and how that looks is
// crewStance() in ./people/stance.ts.

import { CREW_POSES } from '@/lib/street/who';
import { figure, type Figure } from './people/figure';
import { person } from './people/looks';
import { crewStance } from './people/stance';

const crew = (one: Figure) => Array.from({ length: CREW_POSES }, (_, step) => figure(one, crewStance(step, !!one.medic)));

// Signal yellow above red: nobody else on foot wears the two together.
export const medics = crew({
  ...person('medium', 2, ['short', 'dark'], ['vest', 'signal', 'white'], ['pant', 'red'], 'black', { hat: ['helmet', 'white', 'red'], gear: ['backpack', 'red', 'white'], hands: 'royal' }),
  medic: true,
});
// Orange from the shoulders to the ankles. There are two of them, and whoever
// sends one may choose.
export const mechanics = crew(
  person('broad', 1, ['short', 'brown'], ['vest', 'orange', 'white'], ['pant', 'orange'], 'black', { hat: ['cap', 'navy', 'navy'], face: ['beard'] }),
);
export const otherMechanics = crew(
  person('slim', 5, ['ponytail', 'black'], ['vest', 'orange', 'white', 'navy'], ['wide', 'orange'], 'black', { hat: ['cap', 'yellow', 'yellow'] }),
);
