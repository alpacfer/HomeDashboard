// The ways into the car park of the Lidl, round it, and out again.
import assert from 'node:assert/strict';
import test from 'node:test';
import { exit, lapOf, lotExit, lotWay } from '../lib/street/physics/cars/lot.ts';
import { crossable, lot } from '../lib/street/physics/cars/ground.ts';
import { gatewayOf, wayBack, wayFrom, wayHome, wayOn } from '../lib/street/physics/cars/routes.ts';
import { read } from '../lib/street/physics/cars/ways.ts';
import { asphalt, lidlBays, wayIn, wayOut } from '../lib/street/town/carpark.ts';
import { homes, kerbOf } from '../lib/street/town/homes.ts';

const gateways = ['avenue', 'north', 'south', 'allé'];
const near = (way, x, z) => way.x.reduce((least, px, i) => Math.min(least, Math.hypot(px - x, way.z[i] - z)), Infinity);
const gap = (box, x, z) => {
  const c = Math.cos(box.angle), s = Math.sin(box.angle), dx = x - box.x, dz = z - box.z;
  return Math.max(Math.abs(dx * c + dz * s) - box.length / 2, Math.abs(dz * c - dx * s) - box.width / 2);
};

test('from every road a way leads in at the low kerb, and out again at the other', () => {
  for (const from of gateways) {
    assert.ok(near(lotWay(from), wayIn.x, wayIn.z) < 0.6, `${from} in`);
    assert.ok(near(lotExit(from), wayOut.x, wayOut.z) < 0.6, `${from} out`);
  }
});

test('nothing on them is too tight for a car, and none of it jumps', () => {
  for (const way of gateways.flatMap((name) => [lotWay(name), lotExit(name)])) for (let i = 1; i < way.count; i++) {
    assert.ok(Math.abs(way.bend[i]) < 1 / 4, `${way.name} at ${i * way.step}: ${1 / way.bend[i]}`);
    assert.ok(Math.hypot(way.x[i] - way.x[i - 1], way.z[i] - way.z[i - 1]) < 1.2 * way.step, `${way.name} at ${i * way.step}`);
  }
});

test('the round of it goes past the bays without going through one', () => {
  assert.equal(asphalt.length, 2);
  for (const way of [lotWay('avenue'), lotExit('avenue')]) {
    const lap = lapOf(way);
    for (let at = lap.enters; at < lap.to; at += 0.5) {
      const { x, z } = read(way, at);
      assert.ok(lot.open(x, z), `${way.name} off the asphalt at ${at}`);
      for (const thing of lot.things) assert.ok(gap(thing, x, z) > 0.95, `${way.name} close to something at ${at}`);
    }
    for (const bay of lidlBays) assert.ok(near(way, bay.x, bay.z) < 9);
  }
});

test('one goes in with the light and out when nobody comes', () => {
  for (const from of gateways) {
    const [lights, last] = [lotWay(from).gates, lotExit(from).gates.find((gate) => gate.way === exit)];
    assert.ok(lights.length && lights.every((gate) => !gate.way.mouth));
    assert.ok(last && last.way.mouth && !last.way.open);
  }
});

test('there is a way from every house to everywhere, and one home past its own drive', () => {
  for (const home of homes.filter(crossable)) {
    for (const luck of [0, 0.3, 0.6, 0.99]) {
      for (const to of ['lidl', 'away']) assert.ok(near(wayFrom(home, to, luck), kerbOf(home).x, kerbOf(home).z) < 9, `${home.index} to ${to}`);
      // By the town, or by the square and on from there.
      const way = wayHome(home, luck);
      assert.ok(near(way.town ? way : wayOn(home, 'home', luck), kerbOf(home).x, kerbOf(home).z) < 9, `${home.index} home`);
    }
    assert.ok(near(wayBack(home, 'home', 0), kerbOf(home).x, kerbOf(home).z) < 9, `${home.index} from the Lidl`);
    assert.ok(gateways.includes(gatewayOf(home)));
  }
  assert.equal(wayOn(undefined, 'lidl', 0), lotWay('avenue'));
});
