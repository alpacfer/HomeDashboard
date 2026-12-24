// Every vehicle there is, by the number that an actor carries as its `paint`: what
// it is built like, how big and how heavy it is, and what its engine can do. The
// physics drives these figures, and lib/street/model/ draws them.
//
// 14 to 17 are the police car, the van that also stands in for the big rescue
// units, the goods vehicle and the ambulance of the motorway. They keep their
// numbers. A new car goes at the end of the list.

// What stands on the wheels. The model of each is in lib/street/model/.
export type Style =
  | 'city' | 'hatch' | 'saloon' | 'estate' | 'crossover' | 'suv' | 'coupe' | 'carrier' | 'electric' | 'classic'
  | 'beetle' | 'van' | 'pickup' | 'lorry' | 'police' | 'freight' | 'ambulance' | 'patrol' | 'tow' | 'crane';
// What it has on its roof, or wears: rails, a luggage box, a rack with bicycles or a
// ladder, a sign for a taxi or for a driving school, or a roof in another colour.
export type Extra = 'rails' | 'box' | 'ladder' | 'taxi' | 'learner' | 'black' | 'white' | 'bikes';

// Metres, kilograms and kilowatts. `wheelbase` lies `shift` ahead of the middle, `radius`
// is that of a tyre, and `soft` how much it leans and dives: 1 is an ordinary car.
type Build = {
  length: number; width: number; height: number; wheelbase: number; shift: number; radius: number;
  mass: number; power: number; soft: number;
};
const build = (
  length: number, width: number, height: number, wheelbase: number, shift: number, radius: number,
  mass: number, power: number, soft: number,
): Build => ({ length, width, height, wheelbase, shift, radius, mass, power, soft });
export const builds: Record<Style, Build> = {
  city: build(3.55, 1.66, 1.5, 2.38, 0.02, 0.29, 980, 52, 1.1),
  hatch: build(4.1, 1.78, 1.46, 2.58, 0.02, 0.32, 1240, 85, 1),
  saloon: build(4.6, 1.83, 1.45, 2.78, 0.05, 0.34, 1520, 120, 0.95),
  estate: build(4.6, 1.83, 1.5, 2.76, 0.06, 0.34, 1600, 115, 1.05),
  crossover: build(4.25, 1.82, 1.6, 2.62, 0.02, 0.35, 1420, 100, 1.1),
  suv: build(4.65, 1.9, 1.73, 2.76, 0.03, 0.39, 1950, 150, 1.25),
  coupe: build(4.3, 1.86, 1.28, 2.5, 0.04, 0.35, 1420, 230, 0.6),
  carrier: build(4.5, 1.84, 1.68, 2.78, 0.05, 0.34, 1680, 105, 1.2),
  electric: build(4.7, 1.9, 1.44, 2.9, 0.02, 0.35, 1900, 280, 0.75),
  classic: build(4.2, 1.64, 1.42, 2.46, 0.05, 0.32, 1080, 60, 1.45),
  beetle: build(3.95, 1.56, 1.5, 2.4, 0, 0.33, 820, 32, 1.35),
  van: build(4.95, 1.94, 2, 3.05, 0.12, 0.35, 2150, 100, 1.3),
  pickup: build(5.15, 1.9, 1.8, 3.15, 0.1, 0.39, 2150, 130, 1.3),
  lorry: build(6.1, 2.1, 2.9, 3.5, 0.28, 0.39, 3500, 110, 1.35),
  police: build(4.6, 1.83, 1.5, 2.76, 0.06, 0.34, 1750, 170, 0.85),
  freight: build(8.8, 2.36, 3.58, 5.6, 0.3, 0.46, 9000, 200, 1),
  ambulance: build(6.25, 2.36, 2.8, 4.15, 0.15, 0.44, 4200, 140, 1.2),
  // A police van, a recovery truck with a bed for a car, and a heavier one with a crane.
  patrol: build(5.2, 1.98, 2.3, 3.2, 0.12, 0.36, 2900, 140, 1.15),
  tow: build(6.25, 2.36, 2.32, 3.9, 0.35, 0.44, 6800, 155, 1),
  crane: build(6.4, 2.36, 2.86, 3.8, 0.35, 0.46, 8200, 180, 0.95),
};

// Who tends to drive it, when that is not left to luck: see ./agents/temper.
type Habit = 'cautious' | 'steady' | 'impatient' | 'reckless';
// `common` is how many of these there are for each ordinary car.
type Entry = [style: Style, colour: number, common?: number, extra?: Extra, habit?: Habit];
const catalogue: Entry[] = [
  ['estate', 0x963c32, 1, 'rails'],
  ['hatch', 0xe1d7bc],
  ['city', 0x425976, 1, 'white'],
  ['hatch', 0x777e84],
  ['crossover', 0x292d3e],
  ['city', 0x358484],
  ['hatch', 0xe4b847],
  ['classic', 0x63805e, 0.5],
  ['crossover', 0x94324d, 1, 'black'],
  ['hatch', 0xc0c7ca],
  ['beetle', 0x4288af, 0.3],
  ['crossover', 0xe5e2d6, 1, 'rails'],
  ['city', 0xc4763b, 1, 'black'],
  ['hatch', 0x4c4150],
  // The four with a duty.
  ['police', 0xefe7ce, 0.25],
  ['van', 0xefe7ce, 0.8, 'ladder'],
  ['freight', 0xb74732, 0],
  ['ambulance', 0xf6e945, 0],
  // And the rest, too long for some of the bays.
  ['saloon', 0x31343f, 1.2],
  ['saloon', 0xb9bec2],
  ['saloon', 0x2f4a6e],
  ['estate', 0x8b9298, 1.2, 'rails'],
  ['estate', 0x274a45, 0.8, 'box'],
  ['estate', 0xe5e2d6, 0.8, 'bikes'],
  ['suv', 0x23262f, 1.1, 'rails'],
  ['suv', 0xe5e2d6],
  ['suv', 0x5c2f36, 0.7, 'box'],
  ['coupe', 0xb32b27, 0.35, undefined, 'reckless'],
  ['coupe', 0xe8b32a, 0.2, undefined, 'impatient'],
  ['coupe', 0x3b4048, 0.35, 'black', 'impatient'],
  ['carrier', 0x6e7f92],
  ['carrier', 0x7c3a2f, 0.7, 'box'],
  ['electric', 0xe9e8e2, 1.1, 'black'],
  ['electric', 0x9b2230, 0.7, 'black'],
  ['electric', 0x4d5a6a, 0.8],
  ['classic', 0xc9a24a, 0.3],
  ['beetle', 0xd9ceb0, 0.2],
  ['van', 0x2d5f9a, 0.6],
  ['van', 0xd08a2c, 0.5, undefined, 'impatient'],
  ['pickup', 0x8a3b2a, 0.5],
  ['pickup', 0x40464f, 0.4],
  ['lorry', 0x2f6f5c, 0.5],
  ['lorry', 0xc0442f, 0.5],
  ['saloon', 0xe9e4d4, 0.8, 'taxi', 'impatient'],
  ['carrier', 0x25272f, 0.5, 'taxi', 'impatient'],
  ['hatch', 0xe9e8e2, 0.5, 'learner', 'cautious'],
  ['police', 0x23344f, 0.1],
  ['patrol', 0xefe7ce, 0.1],
  ['ambulance', 0xefe7ce, 0],
  ['tow', 0xf39124, 0],
  ['tow', 0xc7402f, 0],
  ['crane', 0xe8b32a, 0],
];
export const POLICE = 14, VAN = 15, FREIGHT = 16, AMBULANCE = 17;
const of = (...styles: Style[]) => catalogue.flatMap(([style], paint) => (styles.includes(style) ? [paint] : []));
// What each of the services has in its garage.
export const garage = { police: of('police', 'patrol'), ambulance: of('ambulance'), tow: of('tow', 'crane') } as const;

const make = ([style, colour, common = 1, extra, habit]: Entry, paint: number) => {
  const { wheelbase, shift, ...figures } = builds[style];
  return {
    paint, style, colour, common, extra, habit, ...figures,
    // How far the axles are from the middle, and the wheels to either side of it.
    rear: wheelbase / 2 - shift, front: wheelbase / 2 + shift, track: figures.width / 2 - 0.1,
    // How hard it is to turn round, in kilogram square metres.
    inertia: (figures.mass * (figures.length ** 2 + figures.width ** 2)) / 12,
  };
};
export type Make = ReturnType<typeof make>;
export const makes: readonly Make[] = catalogue.map(make);
// The buses are not in the list: what they look like goes by their line.
export const bus: Make = {
  ...make(['freight', 0xc9a227], -1), length: 12, width: 2.6, height: 3.1, rear: 3.02, front: 3.15, track: 1.05,
  mass: 13500, power: 220, soft: 0.6, inertia: (13500 * (12 ** 2 + 2.6 ** 2)) / 12,
};

// Those that fit into the bays of the car park and between the pumps.
export const visiting: readonly number[] = makes.filter((m) => m.length < 4.3 && !m.habit).map((m) => m.paint);

// One out of those that `fits` lets through, by lot, `luck` being from 0 to 1.
export function lottery(fits: (m: Make) => boolean = () => true) {
  const list = makes.filter((m) => m.common > 0 && fits(m)), total = list.reduce((sum, m) => sum + m.common, 0);
  return (luck: number) => {
    let left = luck * total;
    for (let i = 0; i < list.length; i++) if ((left -= list[i].common) < 0) return list[i].paint;
    return list[list.length - 1].paint;
  };
}
