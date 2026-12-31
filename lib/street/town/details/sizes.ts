// The small things there are, how much room each needs, and from how far off one sees it. How
// they are drawn is in lib/street/model/details.ts.

// 1 for what is a metre or more, 2 for what a hand can hold with some trouble, 3 for what one
// sees standing in front of it.
export type Ring = 1 | 2 | 3;
// `w` across and `d` deep, for whoever looks at its front, and `h` how high it may be.
export type Size = { readonly ring: Ring; readonly w: number; readonly d: number; readonly h: number };
const of = (ring: Ring, w: number, d: number, h: number): Size => ({ ring, w, d, h });
export const sizes = {
  // What grows.
  shrub: of(1, 1.5, 1.5, 1.8), rhododendron: of(1, 2, 2, 2), rose: of(2, 0.9, 0.9, 1.3), hydrangea: of(2, 1.1, 1.1, 1.2),
  forsythia: of(1, 1.7, 1.7, 2), ball: of(2, 0.95, 0.95, 1), cube: of(2, 0.8, 0.8, 0.9), thuja: of(1, 0.9, 0.9, 3.4), juniper: of(1, 1.9, 1.9, 0.8),
  pampas: of(1, 1.8, 1.8, 2.5), lavender: of(2, 1.6, 0.6, 0.7), heather: of(2, 1.3, 0.9, 0.45), flowers: of(2, 1.9, 0.95, 0.6),
  vegetables: of(1, 2.6, 2, 0.6), sapling: of(1, 1.4, 1.4, 3), maple: of(1, 1.8, 1.8, 2.4), pot: of(3, 0.5, 0.5, 1.2), tuft: of(3, 0.6, 0.3, 0.4),
  litter: of(3, 2.4, 1.6, 0.05), stones: of(3, 0.9, 0.5, 0.4), trellis: of(2, 1.7, 0.2, 2.2),
  // On the terraces and the lawns.
  table: of(1, 3, 2.4, 1), parasol: of(1, 1, 1, 2.8), bench: of(1, 1.7, 0.7, 0.95), grill: of(2, 0.8, 0.7, 1.1), trampoline: of(1, 3.8, 3.8, 2.7),
  greenhouse: of(1, 2.5, 3.2, 2.5), playhouse: of(1, 1.8, 1.6, 2.1), woodpile: of(1, 2, 0.6, 1.5), pool: of(1, 4.4, 4.4, 0.9),
  swing: of(1, 2.8, 1.8, 2.2), tent: of(1, 3.3, 3.3, 2.9), flagpole: of(1, 0.5, 0.5, 9), pathLamp: of(3, 0.3, 0.3, 0.7),
  // By the drive.
  bin: of(1, 0.66, 0.8, 1.15), letterBox: of(2, 0.5, 0.4, 1.35), letterBank: of(2, 1.7, 0.4, 1.6), trailer: of(1, 1.7, 3.6, 1.3),
  caravan: of(1, 2.2, 5.5, 2.6), boat: of(1, 2, 5, 1.9), container: of(1, 2, 3.4, 1.4), bicycle: of(2, 1.8, 0.6, 1.1), bikeRack: of(1, 2.3, 1.9, 2),
  basket: of(1, 1.2, 1, 3.7),
  // What somebody is fond of.
  laundry: of(1, 3, 1, 1.9), birdHouse: of(2, 0.4, 0.4, 2), gnome: of(3, 0.3, 0.3, 0.6), cat: of(3, 0.6, 0.3, 0.45), hammock: of(1, 3, 0.9, 1.3),
  // Along the pavement.
  cabinet: of(1, 0.85, 0.4, 1.2), manhole: of(3, 0.7, 0.7, 0.02), gully: of(3, 0.5, 0.4, 0.02), bollard: of(2, 0.4, 0.4, 1.05),
  parkingSign: of(1, 0.6, 0.3, 2.5), litterBin: of(1, 0.5, 0.4, 1.3), deepBins: of(1, 3, 1.4, 1.35), saleBoard: of(1, 0.8, 0.3, 1.6), streetName: of(2, 1.6, 0.2, 2.5),
  keepRight: of(1, 0.6, 0.3, 1.8), hydrant: of(2, 0.4, 0.4, 1), pillar: of(1, 1.5, 1.5, 3.7), scooter: of(2, 1.2, 0.4, 1.2),
  // In front of the shops.
  trolleys: of(1, 3.4, 0.7, 1.05), picnic: of(1, 2, 1.7, 0.8), board: of(1, 0.9, 0.8, 1.4), whiteBand: of(2, 0.3, 0.3, 1.05),
  whiteBin: of(1, 0.5, 0.5, 1.2), bowl: of(1, 1.2, 1.2, 1.3), poster: of(1, 1.1, 0.1, 1.6), guardRail: of(1, 2.4, 0.2, 1.05), flowerRack: of(1, 1.9, 0.8, 1.5), crates: of(1, 1.6, 0.8, 1), clothesBin: of(1, 1.2, 1.1, 2.1),
} as const;
export type Kind = keyof typeof sizes;
export const kinds = Object.keys(sizes) as Kind[];

// How large it looks, in metres: what lies flat is seen at a slant.
export const looks = ({ w, d, h }: Size) => Math.sqrt(Math.max(w, d) * Math.max(h, 0.3 * Math.min(w, d)));
// From how many metres off it is there: from where it is some three pixels large, unless
// there are so many of its kind that nobody would miss it. A pixel is a 386th of the
// distance at 640 x 360.
export const FAR = 140, WIDE = 100, MIDDLE = 48, CLOSE = 20;
export const isLarge = (size: Size) => size.ring === 1 && looks(size) >= 2.1;
export const seenFrom = (size: Size) => Math.min(110 * looks(size), size.ring === 3 ? CLOSE : size.ring === 2 ? MIDDLE : isLarge(size) ? FAR : WIDE);
// From where on it has its form for close by. Before that it has the plain one, but for what
// is so small that it has none.
export const closeFrom = (size: Size) => (size.ring === 3 ? seenFrom(size) : Math.min(CLOSE, 7 + 6 * looks(size)));
