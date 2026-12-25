// Where the pizzeria is, and what there is about it. Whoever comes for a pizza decides that
// for themselves: street-people.test.mjs, street-physics-parking and -visits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { populationOf } from '../lib/street/model.ts';
import { places } from '../lib/street/people.ts';
import { bays, spots } from '../lib/street/physics.ts';
import { pizzaBay, pizzaDoor, pizzaFront, pizzaHome, pizzaLot, pizzaTables } from '../lib/street/pizza.ts';
import { live } from './helpers/road.mjs';

test('the doors are in the front of it, and the tables outside stand before that', () => {
  const south = pizzaFront.z, north = pizzaFront.z - pizzaFront.length;
  for (const door of [pizzaDoor, pizzaHome]) assert.ok(door.x === pizzaFront.x && door.z < south && door.z > north);
  assert.ok(Math.abs(pizzaDoor.z - pizzaHome.z) > 2, 'one for the shop and one for the flat over it');
  for (const { x, z } of pizzaTables) assert.ok(x > pizzaFront.x + 0.8 && x < -7.8 && Math.abs(z - pizzaDoor.z) > 1.5);
});

test('there is somewhere to leave a car and a bicycle near the door', () => {
  const near = (list, far) => list.filter(({ footX, footZ }) => Math.hypot(footX - pizzaDoor.x, footZ - pizzaDoor.z) < far);
  assert.ok(near(bays, 45).length >= 4 && near(spots, 30).length >= 5);
  const inside = ({ x, z }) => pizzaLot.every(([ax, az], i) => {
    const [bx, bz] = pizzaLot[(i + 1) % 4];
    return (bx - ax) * (z - az) - (bz - az) * (x - ax) > 0;
  });
  assert.ok(inside(pizzaBay) && bays.filter((bay) => bay.yard.name === 'pizza').every(inside));
});

test('people come for a pizza because they want one', () => {
  const shop = places.findIndex((p) => p.name === 'pizza' && p.kind === 'door'), came = new Set();
  assert.ok(shop >= 0);
  // Everybody is after something else, so it may take more than one street.
  for (const seed of [8, 177, 5, 42]) {
    if (came.size >= 3) break;
    live(seed, 100, (fleet, t, street, i) => {
      if (i % 15) return false;
      for (const p of populationOf(street.physics).list) if (p.goal === shop) came.add(seed + ':' + p.index);
      return came.size >= 3;
    });
  }
  assert.ok(came.size >= 3, [...came].join());
});
