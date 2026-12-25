// Who there is on foot, and what they can be doing. Those who move people say who
// it is and what they do, those who draw them know what that looks like
// (./model/people.ts), and neither needs anything else of the other.
//
// Somebody is a number from 0 to LOOKS - 1, and looks the same for as long as they
// are in the street, and the next time they come.

// The adults come first, the last of them old, and the children after them.
export const LOOKS = 64;
// And how many cyclists there are, who are numbered apart: on foot they come after all
// the others, from LOOKS on. These two have a child on the back, and do not leave it.
export const CYCLISTS = 24;
export const WITH_CHILD: readonly number[] = [7, 16];
const SENIORS = 48, CHILDREN = 56;
export const isSenior = (who: number) => who >= SENIORS && who < CHILDREN;
export const isChild = (who: number) => who >= CHILDREN && who < LOOKS;

const within = (n: number, count: number) => ((Math.floor(n) % count) + count) % count;
// Any number makes somebody: one of the adults, or one of the children.
export const grownUp = (n: number) => within(n, CHILDREN);
export const childOf = (n: number) => CHILDREN + within(n, LOOKS - CHILDREN);

// The poses, by the number of the first picture of each. A walk has eight, and
// comes with empty hands or with something carried. Halfway through a stride, at 2,
// both feet are on the ground: that is how somebody stands who carries something.
export const POSE = {
  walk: 0,
  stand: 8,
  phone: 9,
  // Holding the nozzle at a pump.
  pump: 10,
  // Walking with a shopping bag in the right hand.
  bag: 11,
  // Walking with a pizza box in both hands.
  box: 19,
  // Four pictures: the slice nearer the mouth the higher the number.
  eat: 27,
  // On a bench, the seat 0.45 m above the ground, the back towards -x.
  sit: 31,
  // Talking to whoever is in front, with the hands down and with one raised.
  listen: 32,
  tell: 33,
  wave: 34,
  // An arm out ahead: the button at a crossing, a door, a shelf.
  reach: 35,
  // Walking under an umbrella, and standing under one.
  umbrella: 36,
  shelter: 44,
  // Bent forward a little, to see what is in a window or on the ground.
  look: 45,
  // Walking with both arms round a crate, which is no part of the picture: whoever
  // moves the crate draws it. And bent over one on the ground, to lift it.
  crate: 46,
  heave: 54,
} as const;
export const POSES = 55;

// The walks somebody can be in the middle of, the first picture of each.
const walks = [POSE.umbrella, POSE.box, POSE.bag, POSE.crate] as const;
export const loadOf = (pose: number) => {
  for (let i = 0; i < walks.length; i++) if (pose >= walks[i] && pose < walks[i] + 8) return walks[i];
  return POSE.walk;
};

// Somebody on a bicycle, by the number of the picture: sixteen of the pedals, the left
// foot on the ground or the right one, and an arm held out to one side, with the feet
// level one way round and the other.
export const SEAT = { pedal: 0, left: 16, right: 17, armLeft: 18, armRight: 20 } as const;
export const SEATS = 22;

// Those who come to help, in the clothes of their work.
export const CREW = {
  walk: 0,
  stand: 8,
  // Bent over the engine or over somebody on the ground, two pictures.
  work: 9,
} as const;
export const CREW_POSES = 11;
