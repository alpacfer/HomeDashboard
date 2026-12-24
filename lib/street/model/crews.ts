// Those who come to help, in the clothes of their work, and people who have broken down,
// in the yellow vest that everybody has in the car. What they do at a step is CREW in
// lib/street/who.ts, and how that looks is crewStance() in ./people/stance.ts.

import { CREW_POSES } from '@/lib/street/who';
import type { Mesh } from '@/lib/street/render';
import { figure, type Figure } from './people/figure';
import { person } from './people/looks';
import { crewStance, type Duty } from './people/stance';

const crew = (duty: Duty, ...figures: Figure[]): readonly (readonly Mesh[])[] =>
  figures.map((one) => Array.from({ length: CREW_POSES }, (_, step) => figure(one, crewStance(step, duty))));

// Signal yellow above red: nobody else on foot wears the two together.
const care: Parameters<typeof person>[6] = { hat: ['helmet', 'white', 'red'], gear: ['backpack', 'red', 'white'], hands: 'royal' };
export const medics = crew('medic',
  { ...person('medium', 2, ['short', 'dark'], ['vest', 'signal', 'white'], ['pant', 'red'], 'black', care), medic: true },
  { ...person('slim', 6, ['bun', 'black'], ['vest', 'signal', 'white', 'red'], ['pant', 'red'], 'black', care), medic: true },
);
// Orange from the shoulders to the ankles.
export const mechanics = crew('mechanic',
  person('broad', 1, ['short', 'brown'], ['vest', 'orange', 'white'], ['pant', 'orange'], 'black', { hat: ['cap', 'navy', 'navy'], face: ['beard'] }),
  person('slim', 5, ['ponytail', 'black'], ['vest', 'orange', 'white', 'navy'], ['wide', 'orange'], 'black', { hat: ['cap', 'yellow', 'yellow'] }),
);
// Signal yellow over dark blue, with the cap that goes with it.
export const officers = crew('officer',
  person('tall', 1, ['cropped', 'blond'], ['vest', 'signal', 'white', 'navy'], ['pant', 'navy'], 'black', { hat: ['cap', 'navy', 'black'] }),
  person('medium', 4, ['ponytail', 'dark'], ['vest', 'signal', 'white', 'navy'], ['pant', 'navy'], 'black', { hat: ['cap', 'navy', 'black'] }),
);
// The vest, over whatever they wear.
export const motorists = crew('motorist',
  person('medium', 1, ['short', 'dark'], ['vest', 'yellow', 'white', 'faded'], ['pant', 'denim'], 'brown'),
  person('small', 3, ['long', 'dark'], ['vest', 'yellow', 'white', 'coral'], ['slim', 'black'], 'white'),
  person('round', 0, ['ring', 'grey'], ['vest', 'yellow', 'white', 'forest'], ['pant', 'sand'], 'chocolate', { face: ['beard'] }),
  person('tall', 7, ['cropped', 'black'], ['vest', 'yellow', 'white', 'white'], ['pant', 'charcoal'], 'black'),
  person('slim', 5, ['bob', 'black'], ['vest', 'yellow', 'white', 'plum'], ['slim', 'navy'], 'red'),
);
