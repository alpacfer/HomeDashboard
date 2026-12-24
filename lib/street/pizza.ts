import { drivePose, pedalStep, type Ride } from './chassis';
import { walkOf, walkRoute, type Mark, type Walk } from './drives';
import { cycleLane, type Pose } from './traffic';

// The terrace faces the parking court. All routes cross the same
// threshold, then fan out clear of the counter, table and bike rack.
export const pizzaDoor = { x: -16, z: 82 };
export const pizzaTable = { x: -20, z: 79 };
export const pizzaRack = { x: -11.24, z: 75.8 };
export const pizzaHome = { x: -40 - 5 * Math.sin(0.29), z: 71 + 5 * Math.cos(0.29) };
const destinations = ['car', 'terrace', 'home', 'bike'] as const;
type Destination = (typeof destinations)[number];
const stops: Record<Destination, number> = { car: 61, terrace: 25, home: 37, bike: 49 };
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const swing = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
const table = [pizzaTable.x - 0.7, pizzaTable.z] as const;
const entrance: Mark = [0, pizzaDoor.x, 82.65];
const paths: Record<Destination, Walk> = {
  car: walkOf(entrance, [1.44, -16, 80.3], [6.3, -13.57, 72], [7.95, -13.57, 69.2], [8.65, -14.42, 69.2]),
  bike: walkOf(entrance, [1.45, -16, 80.3], [4.62, -11.99, 76.1], [5.3, -11.38, 75.8]),
  home: walkOf(
    entrance,
    [1.52, -16, 80.35],
    [4.45, -18.48, 76.35],
    [15.9, -36.6, 78.54],
    [19.1, -42.08, 77.94],
    [20.65, pizzaHome.x + 0.17, pizzaHome.z - 0.57],
  ),
  terrace: walkOf(entrance, [1.6, -16, 80.35], [4.55, -20.7, 80.4], [5.5, ...table]),
};
const dine = walkOf(
  [0, -22.55, 69.2],
  [1.9, -22.55, 72.2],
  [7, -16, 79.8],
  [8.85, -16, 82.65],
);
const leave = walkOf(
  [0, ...table],
  [4.4, -22.55, 72.2],
  [6.3, -22.55, 69.2],
);

// One collection at the shop. One object for all of them, filled in afresh.
const order = { key: 0, t: 0, elapsed: 0 };
function visit(seconds: number, seed: number, index: number, cycle: number) {
  const key = (Math.imul(seed + cycle, 1664525) + index * 1769) >>> 0;
  const t = seconds - stops[destinations[index]] - cycle * 64 - 0.38 * Math.sin(key);
  order.key = key;
  order.t = t;
  order.elapsed = t >= 0 ? t : -(5.1 + 0.63 * Math.cos(key)) - t;
}
function currentVisit(seconds: number, destination: Destination) {
  return Math.floor((seconds - stops[destination] + 30) / 64);
}

type Person = Pose & { step: number; outfit: number; crouch: number };
const createCustomer = (destination: Destination) => ({
  destination, person: undefined as Person | undefined, carrying: false, eating: false,
  door: 0, carDoor: 0, t: 0, elapsed: 0,
  // Who `person` is whenever there is one to be seen.
  body: { x: 0, z: 0, angle: 0, step: 0, outfit: 0, crouch: 0 } as Person,
});
type Customer = ReturnType<typeof createCustomer>;
const stride = { x: 0, z: 0, distance: 0, speed: 0, angle: 0 };

// Whoever comes for a pizza, one for each place they take it. The records in
// `out`, if there are any, are filled in again for this moment.
export function pizzaCustomers(seconds: number, seed = 0, out: Customer[] = []) {
  for (let index = 0; index < destinations.length; index++) {
    const destination = destinations[index];
    visit(seconds, seed, index, currentVisit(seconds, destination));
    const { key, t, elapsed } = order;
    const patio = destination === 'terrace';
    const path = paths[destination],
      end = path.marks[3 * path.count - 3];
    const taking = t >= 0;
    const eating = patio && t >= 5.5 && t < 24;
    if (patio && !taking) walkRoute(dine, 8.85 - elapsed, stride);
    else if (patio && t >= 24) walkRoute(leave, t - 24, stride);
    else walkRoute(path, elapsed, stride);
    const customer = (out[index] ??= createCustomer(destination));
    const carrying = taking && t < (patio ? 5.5 : end - 0.55);
    customer.t = t;
    customer.elapsed = elapsed;
    customer.carrying = carrying;
    customer.eating = eating;
    customer.person = undefined;
    if (elapsed >= 0.21 && elapsed <= (patio ? (taking ? 30.3 : 8.85) : end)) {
      const step = Math.floor(stride.distance * 4.86) & 7;
      const person = (customer.person = customer.body);
      person.x = stride.x;
      person.z = stride.z;
      person.angle = eating ? 0.065 * Math.sin(t * 1.6) : stride.angle + (!taking && !patio ? Math.PI : 0);
      person.step = eating ? 27 + Math.round(3 * swing((Math.cos(t * 2.35) + 0.4) * 0.82)) : carrying ? 19 + step : step;
      person.outfit = destination === 'bike' ? 0 : key % 12;
      person.crouch = destination === 'car' ? 0.65 * swing((elapsed - end + 0.56) / 0.55) : 0;
    }
    customer.door = swing((1.45 - Math.abs(stride.z - 82)) / 1.18) * swing((elapsed + 0.76) / 0.68);
    customer.carDoor =
      destination === 'car' ? swing((elapsed - end + 1.48) / 0.47) * swing((end + 0.56 - elapsed) / 0.49) : 0;
  }
  return out;
}

const spot = { x: 0, z: 0 };
// From the rack to the cycle track and along it.
const rideAway = (z: number) => {
  spot.x = pizzaRack.x + (cycleLane(z, 1) - pizzaRack.x) * swing(Math.max(0, Math.abs(z - pizzaRack.z) - 1.1) / 10);
  spot.z = z;
  return spot;
};
type Delivery = Pose & { cycle: number; name: string; ride?: Ride; parked: boolean; loaded: boolean; step: number };

// Include the neighbouring trips until the previous rider is beyond
// the scenery. Changing customers at the shop must never reset a moving bike.
export function pizzaBicycles(seconds: number, seed = 0, out: Delivery[] = []) {
  const current = currentVisit(seconds, 'bike'), index = destinations.indexOf('bike');
  let count = 0;
  for (let cycle = current - 1; cycle <= current + 1; cycle++) {
    visit(seconds, seed, index, cycle);
    const { t, elapsed } = order;
    const time = Math.max(0, elapsed - 5.3);
    const distance = 4.25 * (time < 2 ? (time * time) / 4 : time - 1);
    const z = pizzaRack.z + (t >= 0 ? distance : -distance);
    if (Math.abs(z) >= 205) continue;
    const bike = (out[count++] ??= {
      x: 0, z: 0, angle: 0, cycle: NaN, name: '', ride: undefined, parked: false, loaded: false, step: 0,
    });
    if (bike.cycle !== cycle) {
      bike.cycle = cycle;
      bike.name = 'pizza-cycle' + cycle;
    }
    drivePose(
      0,
      rideAway,
      z,
      4.25 * Math.min(1, time / 2),
      time > 0 && time < 2 ? (t >= 0 ? 2.125 : -2.125) : 0,
      true,
      bike,
    );
    bike.parked = elapsed <= 5.3;
    bike.loaded = t >= 4.75;
    bike.step = pedalStep(z - pizzaRack.z);
  }
  if (out.length !== count) out.length = count;
  return out;
}
