import { BOARD_EXPIRED_MS, boardKey, type TransitData } from '@/lib/data/transit';

// Coordinates in metres, +z down Lyngbyvej towards Copenhagen, +x across
// the motorway. The bridge meets the two service roads at different z.
//
// x = 0 and x = EAST are the lanes beside the motorway; the kerb lanes lie
// 3.55 m further out. Every number below was read off the map
// (© OpenStreetMap contributors, ODbL) and checked against aerial pictures.
export const EAST = 39.4;
export const SKEW = 0.6;
// Ellegårdsvej leaves the square at one angle and straightens out past the
// corner block. Kongelysvej and Gentoftegade bend as well.
export const WEST = 0.431;
export const WEST_BEND = -52.8;
const FAR_WEST = 0.31;
// Where Ellegårdsvej leaves the square for good, and lib/street/town/roads.ts has the rest.
export const JOIN = -170;
export const NORTH = -96.5;
export const NORTH_BENDS = [-50, 114] as const;
// Ellegårdsvej has two lanes each way beside the shops and one past the bend, where it is a
// good three and a half metres narrower: how much of that is gone by there.
const TAPER = { from: -54, over: 22, by: 1.8 } as const;
// The motorway: the feet of its two walls, the middle, and the lanes on each
// side of that. It lies this far below the streets beside it.
export const CUT = { west: 3.1, east: 32.2, middle: 18.3, floor: -6.2 } as const;
export const MOTORWAY_LANES = [2.9, 6.5, 10.1] as const;
export const CROSS = Math.atan(SKEW);
export const SIGNAL_OFFSET = 53;
export type Pose = { x: number; z: number; angle: number };
// Math.hypot for two numbers, digit for digit, without the list it makes.
export function norm(x: number, z: number) {
  const a = Math.abs(x), b = Math.abs(z), most = a > b ? a : b;
  if (!most) return 0;
  const p = a / most, q = b / most;
  return Math.sqrt(p * p + q * q) * most;
}
// The straights of the two bridges, from west to east.
const heading = (angle: number) => ({ angle, c: Math.cos(angle), s: Math.sin(angle) });
const southDeck = [heading(FAR_WEST), heading(WEST), heading(CROSS)] as const;
const northDeck = [heading(0.4), heading(0), heading(-0.72)] as const;
// Where each road turns, as a chainage and as a place.
const southTurns = [
  { at: WEST_BEND, x: WEST_BEND * southDeck[1].c, z: WEST_BEND * southDeck[1].s },
  { at: 0, x: 0, z: 0 },
];
const northTurns = NORTH_BENDS.map((at) => ({ at, x: at, z: NORTH }));
// Kongelysvej does not go straight on from the northern bridge: west of Lyngbyvej it lies two
// metres further south, and it is a narrow street. How far to the right of the line above its
// middle is, and how much of the way over it is there.
const SHIFT = { from: 2, over: 26, by: 2.1 };
const eased = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
export const narrowed = (distance: number) => eased((TAPER.from - distance) / TAPER.over);
// From the middle of it to the kerb. The square itself is wider yet.
export const WIDER = -8;
export const roadHalf = (distance: number) => (distance < WIDER ? 6.62 - TAPER.by * narrowed(distance) : 7.3);
export const northShift = (distance: number) => SHIFT.by * eased((SHIFT.from - distance) / SHIFT.over);
const veer = (distance: number) => {
  const u = (SHIFT.from - distance) / SHIFT.over;
  return u <= 0 || u >= 1 ? 0 : -Math.atan((SHIFT.by * 6 * u * (1 - u)) / SHIFT.over);
};
// It is a dead end. The middle of the circle where one turns, so far along it, and its size.
export const CIRCLE = { at: -212.5, radius: 7.5 } as const;
// A car keeps so much nearer to the middle there than on the bridge.
export const STREET_LANE = 1.32;
// Signed chainage is measured from the west service road, along each deck.
// Cars, pedestrians, markings and platforms use the same bend locations.
//
// A function here that ends in `out` fills that in and returns it, for the sake
// of those who ask on every frame. Everyone else leaves it out and gets a new one.
export function roadPose(distance: number, lane: number, far = false, out: Pose = { x: 0, z: 0, angle: 0 }): Pose {
  const straights = far ? northDeck : southDeck, bends = far ? northTurns : southTurns;
  const [west, east] = bends, turned = far ? veer(distance) : 0;
  if (far) lane += northShift(distance);
  // Lane offsets jump sideways at a sharp joint. Round the vehicle path
  // with a quadratic curve tangent to both straight sections of the road.
  const radius = far ? 9 : 6;
  const near = distance - west.at < east.at - distance ? 0 : 1, bend = bends[near];
  if (lane !== 0 && Math.abs(distance - bend.at) < radius) {
    const from = straights[near], to = straights[near + 1];
    const t = (distance - bend.at + radius) / (2 * radius);
    const a = (1 - t) ** 2 * radius,
      b = t ** 2 * radius;
    const angle = Math.atan2((1 - t) * from.s + t * to.s, (1 - t) * from.c + t * to.c);
    out.x = bend.x - a * from.c + b * to.c - lane * Math.sin(angle);
    out.z = bend.z - a * from.s + b * to.s + lane * Math.cos(angle);
    out.angle = angle;
    return out;
  }
  const { angle, c, s } = straights[distance < west.at ? 0 : distance > east.at ? 2 : 1];
  const start = distance < west.at ? west : east;
  const along = distance - start.at;
  out.x = start.x + along * c - lane * s;
  out.z = start.z + along * s + lane * c;
  out.angle = angle + turned;
  return out;
}
// The other way about: how far along a road a place is.
export function chainage(x: number, z: number, far = false) {
  const straights = far ? northDeck : southDeck, bends = far ? northTurns : southTurns;
  const at = x < bends[0].x ? 0 : x > bends[1].x ? 2 : 1, start = bends[at ? 1 : 0];
  const { c, s } = straights[at], along = start.at + (x - start.x) * c + (z - start.z) * s;
  return { along, off: (z - start.z) * c - (x - start.x) * s - (far ? northShift(along) : 0) };
}
// The 164 stops before the corner block, past the first door, and on its way back into town
// over on the other side of the motorway, by the shelter in front of Shell.
export const WEST_STOP = -42.4, EAST_STOP = 94.3;
const westBay = roadPose(WEST_STOP, -5.7), eastBay = roadPose(EAST_STOP, 5.7);
export const STOPS = {
  south: { x: -3.55, z: 66.3, angle: Math.PI / 2 },
  north: { x: EAST + 3.55, z: -12, angle: -Math.PI / 2 },
  west: { x: westBay.x, z: westBay.z, angle: Math.PI + WEST },
  east: eastBay,
};
export type Direction = keyof typeof STOPS;
// Where a 164 is out in the town, between the square and the Lidl: whether it is on its way
// back, the next stop out there with how far it is to that, in metres, whether somebody
// wants it to halt there, and the one that it stands at, with its doors open from `opens`
// until `closes`, by the time of day in milliseconds. The stops are in lib/street/town.
// Every bus with one is a 164 (`Bus.town`), and the bus itself says where it is.
// `key` is what its actor is called, and `entry` and `exit` are when the next one can go
// through each of its doors out there, in seconds.
export type Halt = 'kærvangen' | 'stationWest' | 'lidl' | 'stationEast' | 'ellemosevej';
export type TownRun = {
  readonly key: string; readonly home: boolean;
  next: Halt | undefined; left: number; asked: Halt | undefined; at: Halt | undefined; opens: number; closes: number;
  entry: number; exit: number;
};
export type Bus = Pose & {
  line: string;
  direction: Direction;
  due: number;
  realtime: boolean;
  dwell?: number;
  departure?: number;
  travel?: number;
  // Whether it stands at the stop with its doors open, if it drives by itself.
  docked?: boolean;
  town?: TownRun;
};
const cycle = (t: number) => t - Math.floor(t / 60) * 60;
export function signal(t: number, across: boolean) {
  const phase = cycle(t - (across ? 30 : 0));
  return { colour: phase < 21 ? 'green' : phase < 24 ? 'amber' : 'red', walk: phase >= 1 && phase < 9 };
}

// Each car has its own arrival at the back of the queue, reaction time and
// stop position. The last car clears the far bridge signal on the same green.
export function queue(t: number, across: boolean, rank: number) {
  const phase = cycle(t - (across ? 30 : 0) - rank * 1.6 + 28) - 28;
  const stop = -(across ? 12 : 17) - rank * 6;
  const remaining = Math.max(0, -phase - 10 + rank * 1.35);
  const moving = Math.max(0, phase);
  const travel = (s: number) => (s < 3 ? s * s * 1.65 : (s - 1.5) * 9.9);
  return stop + travel(moving) - travel(remaining);
}

export function crossing(t: number, across: boolean, rank: number) {
  const start = 1.2 + rank * 1.17;
  const phase = cycle(t - (across ? 30 : 0) - start + 30) - 30;
  const wait = 5 + rank * 1.7;
  const curb = (across ? 6.4 : 9.5) + rank * 0.8;
  const moving = phase < -wait || phase > 0;
  return { distance: -curb + (Math.min(0, phase + wait) + Math.max(0, phase)) * 1.65, moving };
}

// Map geometry at each end of the two bridges. The blue strip follows
// Lyngbyvej. The zebra beside it is on the outside of the junction only.
//
// `walk` is how far out that zebra is, and `arms` where the two across
// Lyngbyvej are: before the bridge and after it, as you go south.
const crossings = [
  { north: false, side: 1, walk: 12.4, arms: [-14.6, 15.5] },
  { north: false, side: -1, walk: 13.3, arms: [-16.9, 19.5] },
  { north: true, side: 1, walk: 12.8, arms: [-11.7, 12.1] },
  { north: true, side: -1, walk: 10.1, arms: [-12.7, 10.2] },
] as const;
export const junctions = crossings.map(({ north, side, walk, arms }) => {
  const x = side === 1 ? 0 : EAST,
    z = north ? NORTH : x * SKEW;
  const slope = north ? 0 : x === 0 ? Math.tan(WEST) : SKEW;
  const walkX = x - side * walk;
  const reach = north ? (side === 1 ? 4.75 : 5.3) : side === 1 ? 7.1 : 8.55;
  const mid = z - side * walk * slope + (north ? northShift(walkX) : 0);
  // Where those who wait for green stand: in Lyngbyvej, and in the road across.
  const stop = side * arms[side === 1 ? 0 : 1] - 4.6;
  const deckStop = -(walk * Math.hypot(1, slope) + 3.35);
  return { north, x, z, side, walk, walkX, mid, reach, slope, arms, stop, deckStop };
});
export const junctionAt = (side: number, north = false) => junctions[(north ? 2 : 0) + (side === 1 ? 0 : 1)];
export type Junction = (typeof junctions)[number];
// The raised islands between the two directions of the road across, each along the
// middle line of its deck: the refuges of the outer zebras. On the bridges themselves there
// is only paint (./model/paint). The model and the paths of cars use the same ones.
// `at` is the chainage of the middle, on the northern bridge if `far`.
export const islands = [
  ...junctions.filter((j) => !j.north).map((j) => {
    const x = j.walkX - j.side * 1.25;
    return { at: x / Math.cos(Math.atan(j.slope)), far: false, length: 5.7, width: 1.2 };
  }),
].map((o) => ({ ...o, ...roadPose(o.at, 0, o.far) }));
// How far from the middle line a car drives at this chainage if it would otherwise
// keep `lane` metres from it. Beside an island, and between those of the southern
// bridge, that is at least half a car and a hand's breadth more than the island
// takes. It is eased in and out over fourteen metres.
const reserved = [false, true].map((far) => {
  const own = islands.filter((o) => o.far === far);
  return {
    from: Math.min(...own.map((o) => o.at - o.length / 2)), to: Math.max(...own.map((o) => o.at + o.length / 2)),
    least: Math.max(0, ...own.map((o) => o.width / 2)) + 1.13,
  };
});
export function keepRight(distance: number, lane: number, far = false) {
  const { from, to, least } = reserved[far ? 1 : 0];
  const u = Math.min(1, (15 - Math.max(from - distance, distance - to)) / 14);
  return u > 0 && lane < least ? lane + (least - lane) * u * u * (3 - 2 * u) : lane;
}
export const streetLights = [1, -1].flatMap((side) => {
  const x = side === 1 ? 0 : EAST;
  // `at` is how far along Lyngbyvej, or along the road across.
  const lights: (Pose & { side: number; at: number; across: boolean })[] = [];
  // Baldrianvej comes out into Lyngbyvej at 47, so the lamp there stands before it.
  for (const z of [-182, -147, -118, -78, -52, -28, 23, side === 1 ? 39 : 45, 88, 112, 143, 177]) {
    if (Math.abs(z - x * SKEW) < 20 || Math.abs(z - (side === 1 ? STOPS.south.z : STOPS.north.z)) < 18) continue;
    lights.push({ x: x - side * 7.42, z, angle: side === 1 ? 0 : Math.PI, side, at: z, across: false });
  }
  for (const distance of [-160, -122, -90, -66, -31, 89, 125, 154, 189]) {
    const p = roadPose(distance, side * (distance < 0 ? 9.13 - TAPER.by * narrowed(distance) : 9.66));
    lights.push({ ...p, angle: p.angle - (side * Math.PI) / 2, side, at: distance, across: true });
  }
  return lights;
});

// The route search, collision solver and signal meshes use the same bases.
export const signals = junctions.flatMap((j) =>
  [-1, 1].flatMap((sign) => {
    const { x, z, side, slope, north, arms } = j;
    // Behind the cycle track on one side of Lyngbyvej, and on the other on the corner
    // of the bridge, short of the railing above the motorway.
    const kerb = sign === -side, dx = sign * (kerb ? 7.53 : 3.2);
    return [
      { j, deck: false, x: x + dx, z: z + dx * slope + arms[side === 1 ? 0 : 1] - side * (kerb ? 2.35 : 1.6), angle: side === 1 ? Math.PI : 0 },
      {
        j,
        deck: true,
        x: j.walkX - side * 1.72,
        z: j.mid + sign * (north ? j.reach + 1.05 : 11.49) - side * 1.72 * slope,
        angle: (side * Math.PI) / 2,
      },
    ];
  }),
);
export function zebra(j: Junction, arm: number, along: number, across = 0, out = { x: 0, z: 0 }) {
  if (arm) {
    out.x = j.x + along;
    out.z = j.z + j.arms[arm < 0 ? 0 : 1] + along * j.slope + across;
  } else {
    out.x = j.walkX + across;
    out.z = j.mid + along;
  }
  return out;
}

export const trackWidth = 1.84;
export function cycleLane(z: number, side: number) {
  // The two +Way stops sit on boarding islands. Ride behind the shelters.
  const stop = side > 0 ? STOPS.south : STOPS.north;
  const ramp = Math.max(0, Math.min(1, (18 - Math.abs(z - stop.z)) / 10));
  return (side === 1 ? 0 : EAST) - side * (6.22 + 2.55 * ramp * ramp * (3 - 2 * ramp));
}
export function bridgeLane(distance: number, side: number, out?: Pose) {
  // A narrower approach west of the market, past the 164 stop.
  const lane = 8.24 - 0.72 * Math.min(1, Math.max(0, (-distance - 7) / 14)) - TAPER.by * narrowed(distance);
  return roadPose(distance, side * lane, false, out);
}

// The boards of the street, in the order they are read.
const boardsHere = (['north', 'south', 'west'] as const).flatMap((direction) =>
  (direction === 'west' ? ['164'] : ['184', '150S']).map((line) => ({ line, direction, key: boardKey(line, direction) })));
// The departures that `streetBuses` is working on, the first to leave first. The
// first `called` records are those of this call, and the rest wait to be used.
type Trip = Pick<Bus, 'line' | 'direction' | 'due' | 'realtime'> & { cancelled: boolean };
const calls: Trip[] = [];
let called = 0;
function call(line: string, direction: Direction, due: number, realtime: boolean, cancelled: boolean) {
  for (let i = 0; i < called; i++) {
    const last = calls[i];
    if (last.due === due && last.line === line && last.direction === direction) return;
  }
  const trip = (calls[called] ??= { line, direction, due, realtime, cancelled });
  trip.line = line;
  trip.direction = direction;
  trip.due = due;
  trip.realtime = realtime;
  trip.cancelled = cancelled;
  let at = called++;
  for (; at > 0 && calls[at - 1].due > due; at--) calls[at] = calls[at - 1];
  calls[at] = trip;
}
// How many seconds before the 164 comes it is known, for whoever wants to go with it and has
// to walk to the stop first.
const AHEAD = 200;
const lastDeparture: Record<Direction, number> = { north: 0, south: 0, west: 0, east: 0 };
const deck: Pose = { x: 0, z: 0, angle: 0 };

// Expected at the platform is the departure instant. The feed has no GPS.
// Allow at least twelve seconds at the kerb, then accelerate away. The route can drop
// a just-departed trip on refresh, so keep only those already driving away.
//
// `previous` is what this returned last time, so the buses are new ones every time.
export function streetBuses(data: TransitData | null, now: number, previous: Bus[] = [], seconds?: number): Bus[] {
  if (data?.status !== 'ready' || now - data.generatedAt > BOARD_EXPIRED_MS) return [];
  const buses: Bus[] = [];
  const oldest = seconds === undefined ? 19 : 46;
  const near = (due: number, ahead = 114) => (now - due) / 1000 >= -ahead && (now - due) / 1000 <= oldest;
  called = 0;
  for (let i = 0; i < boardsHere.length; i++) {
    const { line, direction, key } = boardsHere[i], board = data.boards[key];
    if (!board) continue;
    for (let k = 0; k < board.length; k++) {
      const d = board[k];
      if (near(d.expected, direction === 'west' && seconds !== undefined ? 34 + AHEAD : undefined)) call(line, direction, d.expected, d.realtime, d.cancelled);
    }
  }
  for (let i = 0; i < previous.length; i++) {
    const bus = previous[i];
    // Those on the way back into town are on no board, and drive on by themselves.
    if (bus.direction !== 'east' && bus.due < now && near(bus.due)) call(bus.line, bus.direction, bus.due, bus.realtime, false);
  }
  // The board stays authoritative. Only the animation waits for the
  // previous vehicle to clear the berth and for passengers to transfer.
  lastDeparture.north = lastDeparture.south = lastDeparture.west = -Infinity;
  for (let i = 0; i < called; i++) {
    const { line, direction, due, realtime, cancelled } = calls[i];
    if (cancelled) continue;
    const stop = STOPS[direction];
    // Work back from the posted time. If a red would make that impossible,
    // use the previous green and spend the extra time at the platform. A
    // westbound bus needs enough green to cross both ends of the bridge.
    const across = direction === 'west';
    const distance = across
      ? EAST / Math.cos(CROSS) - WEST_STOP + 12
      : Math.abs(stop.z - (direction === 'south' ? 0 : EAST * SKEW)) - junctionAt(direction === 'south' ? 1 : -1).stop - 2;
    const entry =
      seconds === undefined
        ? 0
        : cycle(seconds + SIGNAL_OFFSET - (now - due) / 1000 - 14 - distance / 8 - (across ? 30 : 0));
    // Reserve the first part of the green for the long vehicle, before
    // kerb-lane drivers reach the right turn and block the approach.
    const plannedDwell = 12 + Math.max(0, entry - (across ? 7 : 2));
    const arrival = due - plannedDwell * 1000;
    const berth = Math.max(arrival, lastDeparture[direction] + 6000);
    const departure = Math.max(due, berth + 12000);
    lastDeparture[direction] = departure;
    const age = (now - departure) / 1000;
    const dwell = (departure - berth) / 1000;
    const s = Math.max(0, age, (arrival - now) / 1000);
    // One that drives itself has to set out from the edge of the map.
    if (age < 0 && s > (seconds === undefined ? 27 : across ? AHEAD : 80)) continue;
    let travel = (s < 4 ? s * s : 8 * (s - 2)) * (age < 0 ? -1 : 1);
    // The northbound bus also meets the second bridge after its stop.
    // Brake to the line and leave on the next green if the tail would
    // still occupy the zebra when cross traffic starts.
    if (direction === 'north' && age >= 4 && seconds !== undefined) {
      const limit = stop.z - NORTH + junctionAt(-1, true).stop - 4;
      const arrival = 2 + limit / 8;
      const phase = cycle(seconds + SIGNAL_OFFSET - age + arrival - 29);
      if (phase < 12 || phase > 54) {
        const wait = Math.max(2, cycle(12 - phase));
        const before = Math.max(0, arrival + 2 - age);
        const after = Math.max(0, age - arrival - wait);
        const ramp = (t: number) => (t < 4 ? t * t : 8 * (t - 2));
        travel = limit - ramp(before) + ramp(after);
      }
    }
    if (travel > 140) continue;
    if (berth > arrival && now < berth) {
      const f = Math.min(1, (berth - now) / 6000);
      travel = Math.min(travel, -13 * f * f * (3 - 2 * f));
    }
    const west = roadPose(WEST_STOP - travel, -5.7, false, deck);
    buses.push({
      line,
      direction,
      due,
      realtime,
      departure,
      dwell,
      travel: travel || 0,
      angle: across ? west.angle + Math.PI : stop.angle,
      x: across ? west.x : stop.x + Math.cos(stop.angle) * travel,
      z: across ? west.z : stop.z + Math.sin(stop.angle) * travel,
    });
  }
  // When two lines bunch up at the same mast, queue the later one behind
  // the first instead of drawing two buses in exactly the same space.
  for (let i = 1; i < buses.length; i++) {
    const b = buses[i],
      dx = Math.cos(b.angle),
      dz = Math.sin(b.angle);
    for (let j = i - 1; j >= 0; j--) {
      const a = buses[j];
      if (a.direction !== b.direction) continue;
      const gap = (a.x - b.x) * dx + (a.z - b.z) * dz;
      if (gap < 13) {
        b.travel = (a.travel ?? 0) - 13;
        b.x = a.x - 13 * dx;
        b.z = a.z - 13 * dz;
      }
      break;
    }
  }
  return buses;
}

// The northern lights release a short wave between the two through queues.
// Opposite ends have different windows because Lyngbyvej is one-way on each side.
export function northSignal(t: number, east: boolean, across: boolean) {
  const phase = cycle(t - (east ? 29 : 28));
  // Kongelysvej has a loop in the road: whoever waits there, as the car from the
  // car park does, gets a few seconds once the queue in Lyngbyvej is through.
  if (!east && phase >= 37.6 && phase < 45.5) {
    if (across) return phase < 38.7 ? 'red' : phase < 43.4 ? 'green' : phase < 44.4 ? 'amber' : 'red';
    return phase < 38.6 ? 'amber' : 'red';
  }
  if (across) return phase < (east ? 9.8 : 11) ? 'green' : phase < (east ? 11 : 11.7) ? 'amber' : 'red';
  return phase >= 12 && phase < 58 ? 'green' : phase >= 58 && phase < 59 ? 'amber' : 'red';
}
export function bridgeCar(t: number, side: number, rank: number) {
  const westbound = side < 0;
  const distance = queue(t + (westbound ? 1 : 2), true, rank);
  const position = roadPose((westbound ? EAST : 0) + side * distance, side * 1.72, true);
  return { ...position, angle: position.angle + (westbound ? Math.PI : 0) };
}

// A door's local +z points out of the building. A visit starts behind the
// glass, crosses the threshold, pauses outside and returns through the door.
// Side trips use the pavement after clearing the shop display.
export type Visit = { x: number; z: number; moving: boolean; angle: number; opening: number };
export function visit(
  seconds: number, reach: number, along: number, pause: number, inside: number, speed: number,
  out: Visit = { x: 0, z: 0, moving: false, angle: 0, opening: 0 },
) {
  const duration = (reach + 0.65 + Math.abs(along)) / speed;
  const period = duration * 2 + pause + inside;
  const t = seconds % period;
  const returnStart = duration + pause;
  const elapsed = t < duration ? t : t < returnStart ? duration : Math.max(0, returnStart + duration - t);
  const walk = elapsed * speed - 0.65;
  const moving = t < duration || (t >= returnStart && t < returnStart + duration);
  const heading = walk > reach ? (along < 0 ? Math.PI : 0) : Math.PI / 2;
  out.x = Math.sign(along) * Math.max(0, walk - reach);
  out.z = Math.min(walk, reach);
  out.moving = moving;
  out.angle = moving ? heading + (t >= returnStart ? Math.PI : 0) : Math.PI / 2 + 0.35 * Math.sin(t);
  out.opening = Math.min(1, Math.max(0, 1.6 - Math.abs(walk - 0.18) * 2.5));
  return out;
}
