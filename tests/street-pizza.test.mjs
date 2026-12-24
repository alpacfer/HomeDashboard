import test from 'node:test';
import assert from 'node:assert/strict';
import { pizzaCustomers, pizzaBicycles, pizzaRack } from '../lib/street/pizza.ts';

test('customers enter empty handed, order inside and leave through the open door with a pizza', () => {
  for (const [destination, stop] of Object.entries({ car: 61, bike: 49 })) {
    const customer = (t) => pizzaCustomers(stop + t).find((p) => p.destination === destination);
    assert.ok(customer(-7).person);
    assert.equal(customer(-7).carrying, false);
    assert.equal(customer(-2).person, undefined);
    assert.equal(customer(-2).door, 0);
    const exit = -customer(0).t;
    assert.equal(customer(exit + 0.44).door, 1);
    assert.ok(customer(1).person.step >= 19);
    assert.equal(customer(1).carrying, true);
    if (destination === 'car') assert.ok(customer(18.2).carDoor > 0.65);
  }
});
test('bicycle stops for collection, takes the box and rides beyond the court without resetting', () => {
  const rider = (t) => pizzaBicycles(t).find((b) => b.cycle === 0);
  assert.equal(rider(30).parked, false);
  assert.equal(rider(46).z, pizzaRack.z);
  assert.equal(rider(46).loaded, false);
  assert.ok(rider(55).loaded);
  assert.ok(rider(58).z > pizzaRack.z + 8);
  for (let i = 0; i < 815; i++) {
    const a = rider(i / 10),
      b = rider((i + 1) / 10);
    assert.ok(b.z >= a.z && Math.hypot(b.x - a.x, b.z - a.z) < 0.65);
  }
});
