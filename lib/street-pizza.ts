import { drivePose, pedalStep } from './street-chassis';
import { walkRoute } from './street-drives';
import { cycleLane } from './street-traffic';

// The terrace faces the parking court. All routes cross the same
// threshold, then fan out clear of the counter, table and bike rack.
export const pizzaDoor = { x: -16, z: 82 };
export const pizzaTable = { x: -20, z: 79 };
export const pizzaRack = { x: -11.24, z: 75.8 };
export const pizzaHome = { x: -40 - 5 * Math.sin(0.29), z: 71 + 5 * Math.cos(0.29) };
type Mark = [number, number, number];
const destinations = ['car', 'terrace', 'home', 'bike'] as const;
type Destination = (typeof destinations)[number];
const stops: Record<Destination, number> = { car: 61, terrace: 25, home: 37, bike: 49 };
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const swing = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
const table = [pizzaTable.x - 0.7, pizzaTable.z] as const;
const entrance: Mark = [0, pizzaDoor.x, 82.65];
const paths: Record<Destination, Mark[]> = {
  car: [entrance, [1.44, -16, 80.3], [6.3, -13.57, 72], [7.95, -13.57, 69.2], [8.65, -14.42, 69.2]],
  bike: [entrance, [1.45, -16, 80.3], [4.62, -11.99, 76.1], [5.3, -11.38, 75.8]],
  home: [
    entrance,
    [1.52, -16, 80.35],
    [4.45, -18.48, 76.35],
    [15.9, -36.6, 78.54],
    [19.1, -42.08, 77.94],
    [20.65, pizzaHome.x + 0.17, pizzaHome.z - 0.57],
  ],
  terrace: [entrance, [1.6, -16, 80.35], [4.55, -20.7, 80.4], [5.5, ...table]],
};
const dine: Mark[] = [
  [0, -22.55, 69.2],
  [1.9, -22.55, 72.2],
  [7, -16, 79.8],
  [8.85, -16, 82.65],
];
const leave: Mark[] = [
  [0, ...table],
  [4.4, -22.55, 72.2],
  [6.3, -22.55, 69.2],
];

function visit(seconds: number, seed: number, destination: Destination, cycle: number) {
  const index = destinations.indexOf(destination);
  const key = (Math.imul(seed + cycle, 1664525) + index * 1769) >>> 0;
  const t = seconds - stops[destination] - cycle * 64 - 0.38 * Math.sin(key);
  const bike = destination === 'bike',
    patio = destination === 'terrace';
  const order = 5.1 + 0.63 * Math.cos(key);
  return { key, t, order, bike, patio };
}
function currentVisit(seconds: number, destination: Destination) {
  return Math.floor((seconds - stops[destination] + 30) / 64);
}
export function pizzaCustomers(seconds: number, seed = 0) {
  return destinations.map((destination) => {
    const { key, t, order, bike, patio } = visit(seconds, seed, destination, currentVisit(seconds, destination));
    const path = paths[destination],
      end = path[path.length - 1][0];
    const taking = t >= 0;
    const elapsed = taking ? t : -order - t;
    const eating = patio && t >= 5.5 && t < 24;
    const position =
      patio && !taking
        ? walkRoute(dine, 8.85 - elapsed)
        : patio && t >= 24
          ? walkRoute(leave, t - 24)
          : walkRoute(path, elapsed);
    const visible = elapsed >= 0.21 && elapsed <= (patio ? (taking ? 30.3 : 8.85) : end);
    const carrying = taking && t < (patio ? 5.5 : end - 0.55);
    const step = Math.floor(position.distance * 4.86) & 7;
    const arm = Math.round(3 * swing((Math.cos(t * 2.35) + 0.4) * 0.82));
    const person = visible
      ? {
          x: position.x,
          z: position.z,
          angle: eating ? 0.065 * Math.sin(t * 1.6) : position.angle + (!taking && !patio ? Math.PI : 0),
          step: eating ? 27 + arm : carrying ? 19 + step : step,
          outfit: bike ? 0 : key % 12,
          crouch: destination === 'car' ? 0.65 * swing((elapsed - end + 0.56) / 0.55) : 0,
        }
      : undefined;
    const door = swing((1.45 - Math.abs(position.z - 82)) / 1.18) * swing((elapsed + 0.76) / 0.68);
    const carDoor =
      destination === 'car' ? swing((elapsed - end + 1.48) / 0.47) * swing((end + 0.56 - elapsed) / 0.49) : 0;
    return { destination, person, carrying, eating, door, carDoor, t, elapsed };
  });
}

// Include the neighbouring trips until the previous rider is beyond
// the scenery. Changing customers at the shop must never reset a moving bike.
export function pizzaBicycles(seconds: number, seed = 0) {
  const current = currentVisit(seconds, 'bike');
  const bikes = [];
  for (let cycle = current - 1; cycle <= current + 1; cycle++) {
    const { t, order } = visit(seconds, seed, 'bike', cycle);
    const elapsed = t >= 0 ? t : -order - t;
    const parked = elapsed <= 5.3;
    const time = Math.max(0, elapsed - 5.3);
    const distance = 4.25 * (time < 2 ? (time * time) / 4 : time - 1);
    const z = pizzaRack.z + (t >= 0 ? distance : -distance);
    const x = (s: number) =>
      pizzaRack.x + (cycleLane(s, 1) - pizzaRack.x) * swing(Math.max(0, Math.abs(s - pizzaRack.z) - 1.1) / 10);
    if (Math.abs(z) < 205)
      bikes.push({
        cycle,
        ...drivePose(
          0,
          (s) => ({ x: x(s), z: s }),
          z,
          4.25 * Math.min(1, time / 2),
          time > 0 && time < 2 ? (t >= 0 ? 2.125 : -2.125) : 0,
          true,
        ),
        parked,
        loaded: t >= 4.75,
        step: pedalStep(z - pizzaRack.z),
      });
  }
  return bikes;
}
