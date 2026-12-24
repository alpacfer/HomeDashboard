import { drivePose, pedalStep, type Ride } from './chassis';
import { walkOf, walkRoute, type Mark, type Walk } from './drives';
import { cycleLane, norm, type Pose } from './traffic';

// The front stands along Lyngbyvej, seen from the pavement: it starts at the south
// corner and the shop is at the far end of it. All routes cross the same
// threshold, then fan out clear of the tables and the bike rack.
export const pizzaFront = { x: -11.6, z: 106.9, angle: -Math.PI / 2, length: 15.9, depth: 11.3, door: { u: 12.9 } } as const;
export const pizzaDoor = { x: pizzaFront.x, z: pizzaFront.z - pizzaFront.door.u };
export const pizzaTable = { x: -9.95, z: 91.4 };
export const pizzaRack = { x: -9.3, z: 87.6 };
// The white door beside the shop, to the flat over it.
export const pizzaHome = { x: pizzaFront.x, z: 98 };
// The car park behind the hedges, and where the customer leaves the car.
export const pizzaLot = [[-30, 52.6], [-15.7, 53.4], [-21.1, 84.7], [-39.2, 79]] as const;
export const pizzaBay = { x: -23.4, z: 77.6, angle: Math.PI / 2 };
const destinations = ['car', 'terrace', 'home', 'bike'] as const;
type Destination = (typeof destinations)[number];
// When they come, and come again, in seconds. As often as the traffic lights change, so
// that whoever comes by bicycle, and has to be here on time, crosses the junction on green.
const stops: Record<Destination, number> = { car: 61, terrace: 25, home: 37, bike: 49 };
const EVERY = 60;
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const swing = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
const table = [pizzaTable.x - 0.72, pizzaTable.z] as const;
const inside = pizzaDoor.x - 0.65, step = pizzaDoor.x + 1.6;
const entrance: Mark = [0, inside, pizzaDoor.z];
const threshold = (t: number): Mark => [t, step, pizzaDoor.z];
const paths: Record<Destination, Walk> = {
  car: walkOf(
    entrance, threshold(1.44), [6.6, -9.7, 84.4], [10.2, -15.4, 83], [13.6, -20.8, 83.1], [15.5, -21.7, 80.3], [17.1, -21.9, 77.8], [17.8, -22.6, 77.8],
  ),
  bike: walkOf(entrance, threshold(1.45), [4.62, -9.8, 88.4], [5.3, -9.44, 87.6]),
  home: walkOf(entrance, threshold(1.52), [3.9, step, pizzaHome.z], [4.9, pizzaHome.x + 0.3, pizzaHome.z]),
  terrace: walkOf(entrance, threshold(1.6), [4.55, table[0], 92.3], [5.5, ...table]),
};
const dine = walkOf([0, -9.5, 79.4], [7, -9.6, 92.4], [7.9, step, pizzaDoor.z], [8.85, inside, pizzaDoor.z]);
const leave = walkOf([0, ...table], [1.3, -9.2, 89.9], [6.3, -9.5, 80.2]);

// One collection at the shop. One object for all of them, filled in afresh.
const order = { key: 0, t: 0, elapsed: 0 };
function visit(seconds: number, seed: number, index: number, cycle: number) {
  const key = (Math.imul(seed + cycle, 1664525) + index * 1769) >>> 0;
  const t = seconds - stops[destinations[index]] - cycle * EVERY - 0.38 * Math.sin(key);
  order.key = key;
  order.t = t;
  order.elapsed = t >= 0 ? t : -(5.1 + 0.63 * Math.cos(key)) - t;
}
function currentVisit(seconds: number, destination: Destination) {
  return Math.floor((seconds - stops[destination] + 30) / EVERY);
}

type Person = Pose & { step: number; outfit: number; crouch: number };
const createCustomer = (destination: Destination) => ({
  destination, person: undefined as Person | undefined, carrying: false, eating: false,
  door: 0, carDoor: 0, t: 0, elapsed: 0,
  // The bicycle they came on, by the name it has in `pizzaBicycles`.
  cycle: NaN, bicycle: undefined as string | undefined,
  // Who `person` is whenever there is one to be seen.
  body: { x: 0, z: 0, angle: 0, step: 0, outfit: 0, crouch: 0 } as Person,
});
type Customer = ReturnType<typeof createCustomer>;
const stride = { x: 0, z: 0, distance: 0, speed: 0, angle: 0 };

// Whoever comes for a pizza, one for each place they take it. The records in
// `out`, if there are any, are filled in again for this moment.
export function pizzaCustomers(seconds: number, seed = 0, out: Customer[] = []) {
  for (let index = 0; index < destinations.length; index++) {
    const destination = destinations[index], cycle = currentVisit(seconds, destination);
    visit(seconds, seed, index, cycle);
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
    if (destination === 'bike' && customer.cycle !== cycle) {
      customer.cycle = cycle;
      customer.bicycle = bicycle(cycle);
    }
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
    customer.door = swing((1.45 - norm(stride.x - pizzaDoor.x, stride.z - pizzaDoor.z)) / 1.18) * swing((elapsed + 0.76) / 0.68);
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
const bicycle = (cycle: number) => 'pizza-cycle' + cycle;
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
      bike.name = bicycle(cycle);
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
