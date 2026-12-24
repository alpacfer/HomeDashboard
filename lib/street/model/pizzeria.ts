// Izzi Pizza: the shop on its court, the pizzas, and pizzaTraffic(), which adds
// the customers, their car, the delivery bicycle and the sliding door to a
// frame. Who comes when, and the way they walk, is lib/street/pizza.ts.

import { copyRide } from '@/lib/street/chassis';
import { pizzaBicycles, pizzaCustomers, pizzaDoor, pizzaTable } from '@/lib/street/pizza';
import type { Cast } from '@/lib/street/physics';
import { Model } from '@/lib/street/render';
import {
  PI, turn, white, metal, dark, red, gold, lamp, green, brick, awning, lawn, paving, letters,
} from './materials';
import { model } from './shapes';
import { roof, pane, sliding } from './building';
import { pizzaBox, asWalker } from './people';
import { riders, parkedBike, asBicycle } from './bicycles';
import { doorPanel, asCar } from './vehicles';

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
  wine = 0x9f302a,
  trim = 0x20463f;

// The sign over one side of the shop, and the striped awning with its bulbs.
function awnings(p: Model, centre: number, width: number) {
  p.box(centre - width / 2, 3.04, 0, width, 1.3, 0.16, trim);
  p.wall(centre - 3.98, 3.32, 0.18, 7.96, 0.73, 0x1ffe5a0, letters('IZZI PIZZA'), true);
  for (const y of [3.1, 4.23]) p.wall(centre - width / 2, y, 0.18, width, 0.057, gold);
  for (let i = 0; i < 24; i++) {
    const x = centre - width / 2 + (i * width) / 24,
      w = width / 24;
    const colour = i % 2 ? wine : cream;
    p.face(
      [
        [x, 3.06, 0],
        [x + w, 3.06, 0],
        [x + w, 2.73, 1.29],
        [x, 2.73, 1.29],
      ],
      colour,
      awning,
    );
    p.wall(x, 2.51, 1.29, w, 0.22, colour);
    if (i % 3 === 0) p.box(x, 2.46, 1.26, 0.079, 0.09, 0.08, lamp);
  }
}

// A window with its brick sill and lamps. The first two have a menu board in
// them and the last one the oven.
function shopWindow(shop: Model, x: number, night: boolean) {
  const w = x < 0 ? 2.9 : 3.22;
  shop.wall(x, 0.51, 0.04, w, 1.96, cream);
  shop.wall(x + 0.07, 0.56, 0.057, w - 0.14, 1.85, night ? 0x1a46034 : 0x694234);
  shop.box(x, 0.48, 0.07, w, 0.51, 0.15, 0xb95837, brick);
  shop.box(x - 0.04, 0.98, 0.07, w + 0.08, 0.11, 0.38, cream);
  for (const u of [0.58, 1.55, 2.39]) {
    shop.box(x + u, 2.11, 0.11, 0.024, 0.39, 0.02, dark);
    shop.box(x + u - 0.12, 2.04, 0.11, 0.27, 0.14, 0.22, lamp);
  }
  if (x > 4) {
    shop.box(x + 0.47, 1.13, 0.08, 2.26, 0.63, 0.09, 0xc77844, brick);
    shop.wall(x + 0.78, 1.14, 0.18, 1.64, 0.46, dark);
    for (let f = 0; f < 10; f++)
      shop.wall(x + 0.86 + 0.15 * f, 1.16, 0.19, 0.125, 0.15 + 0.13 * Math.sin(f * 2), f % 2 ? lamp : 0x1ff6331);
  } else {
    shop.wall(x + 0.39, 1.22, 0.09, 2.1, 0.71, 0x233d35);
    shop.wall(x + 0.57, 1.63, 0.1, 1.74, 0.18, cream, letters(x < 0 ? 'MENU' : 'TAKE AWAY'), true);
    for (const row of [1.32, 1.45]) for (const u of [0.61, 1.54]) shop.wall(x + u, row, 0.105, 0.68, 0.034, white);
  }
  for (const u of [0.01, w - 0.08]) shop.box(x + u, 0.48, 0.16, 0.066, 2.05, 0.11, trim);
}

export function pizzeria(m: Model, night: boolean) {
  m.floor(-25, 0.149, 76.8, 14.9, 5.25, 0xbca892, paving);
  m.floor(-42.25, 0.095, 76.25, 17.3, 2.96, 0xab9b82, paving);
  // A corner sign facing the bus stop and a glazed dining frontage on the court.
  const shop = m.at(pizzaDoor.x, 0, pizzaDoor.z, PI);
  shop.box(-4.4, 0, -11, 13, 4.52, 10.97, 0xcd925f, brick);
  roof(shop.at(-4.4, 0, -11), 13, 11, 4.52, 2.18, red);
  shop.box(6.3, 4, -5.7, 0.84, 3.8, 0.84, 0x904635, brick);
  shop.box(6.2, 7.8, -5.8, 1.04, 0.16, 1.04, metal);
  const road = shop.at(-4.4, 0, -5.5, turn);
  for (const u of [-4.6, -2.16, 0.28, 2.72]) pane(road, u, 0.56, 1.99, 2.04, night);
  awnings(shop, 2.1, 12.9);
  awnings(road, 0, 10.9);
  shop.wall(-4.35, 0.13, 0, 12.9, 2.86, trim);
  shop.wall(-0.93, 0.15, 0.035, 1.86, 2.41, 0x37292a);
  shop.floor(-1, 0.165, 0, 2, 1.12, 0x42353a);
  for (const x of [-4.06, 1.16, 4.56]) shopWindow(shop, x, night);
  for (const x of [-3.6, 7.06]) {
    shop.box(x, 0.15, 0.54, 0.79, 0.55, 0.66, 0x9d5037);
    shop.box(x - 0.09, 0.7, 0.45, 0.97, 0.45, 0.84, green, lawn);
  }
  for (const x of [pizzaTable.x, -23.25]) {
    const table = m.at(x, 0.15, pizzaTable.z);
    table.box(-0.33, 0, -0.33, 0.66, 0.06, 0.66, metal);
    table.box(-0.07, 0, -0.07, 0.14, 0.94, 0.14, trim);
    for (let i = 0; i < 5; i++) table.box(-0.48, 0.94, -0.47 + 0.19 * i, 0.96, 0.084, 0.18, 0xce8650);
    table.box(0.24, 1.025, 0.25, 0.15, 0.26, 0.15, wine);
    table.box(0.23, 1.28, 0.24, 0.17, 0.03, 0.17, white);
  }
  if (night) shop.light(2, 2.5, 1.35);
}

const bikeRack = model((m) => {
  m.box(-0.88, 0.78, -0.23, 0.6, 0.052, 0.46, metal);
  m.box(-0.73, 0.5, -0.037, 0.04, 0.3, 0.074, dark);
});
const bikeOrder = model((m) => pizzaBox(m.at(-0.62, 0.84, 0)));
const outdoorOrder = model((m) => {
  m.box(-0.31, 0, -0.31, 0.62, 0.055, 0.62, white);
  m.box(0.28, 0.04, -0.31, 0.032, 0.51, 0.62, 0xe3b98e);
  pie(m.at(0, 0.052, 0));
});
const names = { car: 'pizza-car', terrace: 'pizza-terrace', home: 'pizza-home', bike: 'pizza-bike' };
const bare = [bikeRack], loaded = [bikeRack, bikeOrder];
// The records `pizza.ts` fills in for a frame. Nothing is read from them after it.
const customers: ReturnType<typeof pizzaCustomers> = [];
const deliveries: ReturnType<typeof pizzaBicycles> = [];
// The customer's car stands in the parking court, facing the shop.
const bay = { x: -15, z: 69, angle: turn };

export function pizzaTraffic(cast: Cast, seconds: number, seed: number) {
  let opening = 0;
  pizzaCustomers(seconds, seed, customers);
  for (let i = 0; i < customers.length; i++) {
    const { person, destination, door, carDoor, eating } = customers[i];
    opening = Math.max(opening, door);
    if (person) {
      const a = cast.place();
      asWalker(a, person.outfit, person.step);
      a.x = person.x;
      a.z = person.z;
      a.y = 0.16 - person.crouch;
      a.angle = person.angle;
      a.id = a.key = names[destination];
      if (destination === 'car') a.ownerOf = 'pizza-parked';
    }
    if (eating) {
      const order = cast.place();
      order.mesh = outdoorOrder;
      order.x = pizzaTable.x;
      order.z = pizzaTable.z;
      order.y = 1.174;
    }
    if (destination === 'car') {
      const car = cast.place();
      car.x = bay.x;
      car.z = bay.z;
      car.angle = bay.angle;
      car.paint = 3;
      car.ride = cast.ride();
      asCar(car, carDoor > 0, true);
      if (carDoor > 0) {
        const panel = cast.place();
        doorPanel(panel, bay, 3, 0.78 * carDoor);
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
    leaf.x = pizzaDoor.x - side * opening * 0.86;
    leaf.z = pizzaDoor.z - 0.18;
    leaf.y = 0.17;
    leaf.angle = PI;
  }
}
