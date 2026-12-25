// A trip that somebody makes from their own front door, out into the world and home again, as
// anybody else may read it. Nobody plans one beforehand: they decide at each step what the next
// one is (./shopping), and this only says how far they are. A camera that follows them goes by
// it (lib/street/camera/abroad.ts).

// What they go by. They choose it at the door, and may have to think again on the way.
export const means = ['bus', 'car', 'bike', 'foot'] as const;
export type Means = (typeof means)[number];
// In the order in which they can come, though no trip has all of them.
// 'getting in' is from the door to their car or bicycle and off, and 'riding' the way there in
// or on whatever they took. 'parking' is from when they come to where they can leave it until
// they have got out of it or off it, and 'parking at home' the same in front of their own door.
export const legs = [
  'to the stop', 'waiting', 'getting in', 'riding', 'parking', 'walking there', 'inside',
  'walking back', 'waiting there', 'riding home', 'parking at home', 'walking home',
] as const;
export type Leg = (typeof legs)[number];
export type Outing = {
  // The name of their actor, which there is none of while they ride or are inside. It is another
  // one after a ride between the square and the town.
  key: string;
  readonly who: number;
  by: Means;
  // For the shopping, home from somewhere off the map, or off to there.
  to: 'lidl' | 'home' | 'away';
  // Whether they live by the square, or in one of the houses out there.
  readonly from: 'square' | 'town';
  leg: Leg;
  // Since when, in seconds.
  since: number;
  // The name of the bus, the car or the bicycle that they are in or on, while they are; and that
  // of the one which is their own, wherever it stands.
  ride: string | undefined;
  own: string | undefined;
  // Where they are in any case, and the front door that they come home to.
  x: number;
  z: number;
  home: { readonly x: number; readonly z: number; readonly angle: number } | undefined;
};
