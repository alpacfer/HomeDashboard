// Izzi Pizza: the shop on Lyngbyvej and its car park, the pizzas, and pizzaTraffic(), which adds
// the customers, their car, the delivery bicycle and the sliding door to a
// frame. Who comes when, and the way they walk, is lib/street/pizza.ts.

import { copyRide } from '@/lib/street/chassis';
import { land } from '@/lib/street/land';
import { pizzaBay, pizzaBicycles, pizzaCustomers, pizzaDoor, pizzaFront, pizzaHome, pizzaLot, pizzaTables } from '@/lib/street/pizza';
import type { Cast } from '@/lib/street/physics';
import { Model, texture, type Point } from '@/lib/street/render';
import {
  PI, turn, white, metal, dark, glass, lamp, green, brick, asphalt, lawn, paving, roofFelt, letters,
} from './materials';
import { model } from './shapes';
import { type Actor, obstacle } from './actor';
import { roof, pane, sliding } from './building';
import { pizzaBox, asWalker } from './people';
import { riders, parkedBike, asBicycle } from './bicycles';
import { doorPanel, asCar, parkedCar } from './vehicles';

function pie(m: Model) {
  for (let i = 0; i < 8; i++) {
    const a = (PI * i) / 4,
      b = a + PI / 4;
    for (const [r, h, c] of [
      [0.263, 0.018, 0xbf692d],
      [0.223, 0.025, 0xffc963],
    ]) {
      m.face(
        [
          [0, h, 0],
          [r * Math.cos(a), h, r * Math.sin(a)],
          [r * Math.cos(b), h, r * Math.sin(b)],
        ],
        c,
      );
    }
    m.floor(0.152 * Math.cos(a) - 0.032, 0.029, 0.152 * Math.sin(a) - 0.032, 0.064, 0.064, i % 3 ? 0xb63321 : green);
  }
}

const cream = 0xffedc4,
  wine = 0xb0302a,
  trim = 0x2c2f38,
  yellow = 0xd8b06c;

// The shop's end of the front: glass from the kerb stone up, under a thin flat
// canopy, with the red sign over it and the menu and the oven behind the panes.
function shopfront(p: Model, night: boolean) {
  const { u } = pizzaFront.door;
  p.wall(10.1, 0.12, 0.03, 5.7, 2.75, trim);
  p.box(9.9, 2.84, 0, 6, 0.16, 1.05, 0x4a4c55);
  p.box(10.2, 3, 0.02, 5.5, 0.72, 0.16, wine);
  p.wall(10.9, 3.1, 0.2, 4.1, 0.52, 0x1ffe5a0, letters('IZZI PIZZA'), true);
  p.wall(u - 0.93, 0.15, 0.035, 1.86, 2.41, 0x37292a);
  p.floor(u - 1, 0.165, 0, 2, 0.7, 0x42353a);
  for (const x of [10.25, 13.95]) {
    const w = 1.75;
    p.wall(x, 0.42, 0.05, w, 2.3, cream);
    p.wall(x + 0.07, 0.49, 0.06, w - 0.14, 2.16, night ? 0x1a46034 : 0x694234);
    if (x < 12) {
      p.wall(x + 0.2, 1.4, 0.075, 1.35, 0.6, 0x233d35);
      p.wall(x + 0.32, 1.72, 0.085, 1.1, 0.2, cream, letters('MENU'), true);
      for (const y of [1.48, 1.6]) p.wall(x + 0.35, y, 0.085, 1, 0.05, white);
    } else {
      p.wall(x + 0.25, 0.7, 0.075, 1.25, 1, 0xc77844, brick);
      p.wall(x + 0.45, 0.8, 0.085, 0.85, 0.5, dark);
      for (let f = 0; f < 6; f++)
        p.wall(x + 0.5 + 0.13 * f, 0.82, 0.095, 0.11, 0.16 + 0.12 * Math.sin(f * 2), f % 2 ? lamp : 0x1ff6331);
    }
    for (const v of [0.45, 1.25]) p.box(x + v, 2.42, 0.08, 0.2, 0.12, 0.14, lamp);
  }
  if (night) p.light(u, 2.6, 1.1);
}

// Two storeys of yellow brick with a hipped grey roof, its long side along
// Lyngbyvej. Past the shop is a white door to the flat, and then a blank grey
// wall with two slits.
function building(m: Model, night: boolean) {
  const { x, z, length, depth } = pizzaFront;
  const p = m.at(x, 0, z, pizzaFront.angle).level(land(x + 1.6, pizzaDoor.z));
  p.box(0, -0.8, -depth, length, 6.5, depth, yellow, brick);
  roof(p.at(0, 0, -depth), length, depth, 5.7, 2.7, 0x50535d);
  p.box(4.4, 6.4, -depth * 0.55, 0.8, 2.7, 0.8, 0xb98f55, brick);
  p.box(4.3, 9.1, -depth * 0.55 - 0.1, 1, 0.14, 1, metal);
  for (let i = 0; i < 7; i++) pane(p, 0.95 + i * 2.17, 3.95, 0.85, 1.05, night && (i === 1 || i === 4));
  p.wall(0.4, -0.5, 0.04, 6.9, 3.4, 0xa3a19c);
  for (const u of [1.9, 5]) p.wall(u, 1.5, 0.06, 0.24, 1.1, glass);
  const home = p.at(length - (pizzaHome.z - (z - length)), 0, 0);
  home.wall(-0.6, 0.12, 0.05, 1.2, 2.4, trim);
  home.wall(-0.5, 0.14, 0.06, 1, 2.26, 0x2b2730);
  shopfront(p, night);
  // The other sides have ordinary windows.
  const back = p.at(length, 0, -depth, PI), north = p.at(length, 0, 0, -turn), south = p.at(0, 0, -depth, turn);
  for (const x of [1.5, 5.2, 9, 12.6]) for (const y of [1, 3.85]) pane(back, x, y, 1.4, 1.2, night && x === 5.2 && y > 2);
  for (const side of [north, south]) for (const x of [2, 7.6]) pane(side, x, 3.85, 1.3, 1.15, night && x > 5);
}

function table(m: Model, x: number, z: number, assets?: Actor[]) {
  const t = m.at(x, 0.15, z);
  // Its chairs with it: there is no way between them.
  obstacle(assets, t, 0.88, 1.94);
  t.box(-0.3, 0, -0.3, 0.6, 0.05, 0.6, metal);
  t.box(-0.05, 0, -0.05, 0.1, 0.94, 0.1, trim);
  t.box(-0.44, 0.94, -0.44, 0.88, 0.07, 0.88, 0x3d4049);
  t.box(0.22, 1.01, 0.22, 0.12, 0.24, 0.12, wine);
  // Black chairs on the two free sides.
  for (const v of [-0.95, 0.6]) {
    t.box(-0.2, 0.42, v, 0.4, 0.05, 0.38, dark);
    t.box(-0.2, 0.47, v < 0 ? v : v + 0.33, 0.4, 0.45, 0.05, dark);
    for (const u of [-0.18, 0.14]) t.box(u, 0, v + 0.16, 0.04, 0.42, 0.04, dark);
  }
}

// Firewood for the oven against a concrete wall, the covered bicycle stand and
// the shed, on the way to the car park.
function besides(m: Model, assets?: Actor[]) {
  const wood = m.at(-12.9, 0, 88.4, -turn);
  obstacle(assets, wood.at(0, 0, -0.38), 3.4, 0.76);
  wood.box(-1.7, 0, -0.75, 3.4, 1.9, 0.2, 0xa9a69f);
  wood.box(-1.5, 0.1, -0.55, 3, 1.35, 0.55, 0x9a6a3c, logs);
  const stand = m.at(-15.9, 0, 78, -turn - 0.12);
  obstacle(assets, stand.at(-0.15, 0, -0.05), 5.1, 2);
  for (const x of [-2.6, 0, 2.6]) for (const z of [-1, 0.9]) stand.box(x - 0.05, 0, z, 0.1, 2.15, 0.1, metal);
  stand.box(-2.8, 2.15, -1.3, 5.6, 0.12, 2.5, 0x6b7076, roofFelt);
  for (let i = 0; i < 6; i++) stand.box(-2.3 + i * 0.85, 0.05, -0.6, 0.05, 0.7, 1.1, metal);
  const shed = m.at(-21.3, 0, 86.9, 0.3).level();
  obstacle(assets, shed, 8, 5.7);
  shed.box(-4, -0.4, -2.85, 8, 2.9, 5.7, 0xb9a98d, brick);
  shed.box(-4.2, 2.5, -3.05, 8.4, 0.16, 6.1, 0x5a5d66, roofFelt);
}
const logs = texture(1.1, (x, y) => {
  const u = (x % 32) - 16, v = ((y + (x & 32 ? 16 : 0)) % 32) - 16, r = Math.hypot(u, v);
  return r > 15 ? 6 : r > 12.5 ? 11 : 17 + Math.sin(r * 1.6) * 1.5;
});

// The car park has hedges round it, and one way in, from Baldrianvej.
function court(m: Model, assets?: Actor[]) {
  const [a, b, c, d] = pizzaLot;
  m.face([a, b, c, d].map(([x, z]): Point => [x, 0.1, z]), 0x928a84, asphalt);
  for (const [i, [[x, z], [u, v]]] of [[a, d], [c, d], [b, c]].entries()) {
    const length = Math.hypot(u - x, v - z) - (i === 2 ? 3.4 : 0), row = m.at(x, 0, z, Math.atan2(v - z, u - x));
    row.box(0, 0, -0.45, length, 1.2, 0.9, 0x5f7a37, lawn);
    obstacle(assets, row.at(length / 2, 0, 0), length, 0.9);
  }
  // Bollards on both sides of the entrance, and its sign.
  for (const x of [-26.6, -19.4]) {
    m.box(x, 0, 52.7, 0.16, 0.95, 0.16, dark);
    obstacle(assets, m.at(x + 0.08, 0, 52.78), 0.16, 0.16);
  }
  m.box(-19, 0, 53, 0.1, 2.6, 0.1, metal);
  obstacle(assets, m.at(-18.95, 0, 53.05), 0.1, 0.1);
  m.at(-19.4, 1.9, 53, PI).wall(-0.8, 0, 0.03, 0.8, 0.7, 0x2f5fa3);
  m.at(-19.4, 1.9, 53, PI).wall(-0.65, 0.08, 0.05, 0.5, 0.54, white, letters('P'), true);
  for (const [i, [x, z]] of [[-33.6, 70.5], [-32.8, 67.9], [-31.2, 62.7], [-19.6, 59.2], [-20, 61.8]].entries())
    parkedCar(assets, m.at(x, 0.1, z, 0.29 + (x > -25 ? PI : 0)), i + 2);
}

export function pizzeria(m: Model, night: boolean, assets?: Actor[]) {
  court(m, assets);
  m.floor(-23.5, 0.11, 78, 15.7, 34, 0xb9ad99, paving);
  building(m, night);
  besides(m, assets);
  for (const { x, z } of pizzaTables) table(m, x, z, assets);
}

const bikeRack = model((m) => {
  m.box(-0.88, 0.78, -0.23, 0.6, 0.052, 0.46, metal);
  m.box(-0.73, 0.5, -0.037, 0.04, 0.3, 0.074, dark);
});
const bikeOrder = model((m) => pizzaBox(m.at(-0.62, 0.84, 0)));
// The leaf of that white door, hung like those of the flats (`homeLeaf` in ./building).
export const flatLeaf = model((m) => {
  const p = m.at(0.625, 0, -0.117);
  p.box(-0.5, 0.14, 0.07, 1, 2.26, 0.05, 0xeeeae0);
  p.wall(-0.36, 1.35, 0.125, 0.72, 0.8, glass);
});
export const outdoorOrder = model((m) => {
  m.box(-0.31, 0, -0.31, 0.62, 0.055, 0.62, white);
  m.box(0.28, 0.04, -0.31, 0.032, 0.51, 0.62, 0xe3b98e);
  pie(m.at(0, 0.052, 0));
});
const names = { car: 'pizza-car', bike: 'pizza-bike' };
const bare = [bikeRack], loaded = [bikeRack, bikeOrder];
// The records `pizza.ts` fills in for a frame. Nothing is read from them after it.
const customers: ReturnType<typeof pizzaCustomers> = [];
const deliveries: ReturnType<typeof pizzaBicycles> = [];

// `opening` is how far those on foot have the door open.
export function pizzaTraffic(cast: Cast, seconds: number, seed: number, opening = 0) {
  pizzaCustomers(seconds, seed, customers);
  for (let i = 0; i < customers.length; i++) {
    const { person, destination, door, carDoor, bicycle } = customers[i];
    opening = Math.max(opening, door);
    if (person) {
      const a = cast.place();
      asWalker(a, person.who, person.step);
      a.x = person.x;
      a.z = person.z;
      a.y = -person.crouch;
      a.stands = true;
      a.angle = person.angle;
      a.id = a.key = names[destination];
      // Whoever gets off is not in the way of what they came on.
      a.ownerOf = destination === 'car' ? 'pizza-parked' : bicycle;
    }
    if (destination === 'car') {
      const car = cast.place();
      car.x = pizzaBay.x;
      car.z = pizzaBay.z;
      car.angle = pizzaBay.angle;
      car.paint = 3;
      car.ride = cast.ride();
      asCar(car, carDoor > 0, true);
      if (carDoor > 0) {
        const panel = cast.place();
        doorPanel(panel, pizzaBay, 3, 0.78 * carDoor);
        panel.parentKey = 'pizza-parked';
      }
    }
  }
  pizzaBicycles(seconds, seed, deliveries);
  for (let i = 0; i < deliveries.length; i++) {
    const bike = deliveries[i];
    const a = cast.place();
    a.x = bike.x;
    a.z = bike.z;
    a.angle = bike.angle;
    a.id = bike.name;
    a.ride = cast.ride();
    copyRide(a.ride, bike.ride!);
    asBicycle(a, bike.parked ? parkedBike : riders[0][bike.step], bike.parked ? undefined : 0, bike.loaded ? loaded : bare);
  }
  for (let side = -1; side < 2; side += 2) {
    const leaf = cast.place();
    leaf.mesh = sliding[1][side === 1 ? 1 : 0];
    leaf.x = pizzaDoor.x + 0.18;
    leaf.z = pizzaDoor.z - side * opening * 0.86;
    leaf.y = 0.17;
    leaf.angle = pizzaFront.angle;
  }
}
