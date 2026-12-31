// What is built round the pizzeria: its car park with the roof for the bicycles, the firewood,
// and Merianvej behind it. Where people and cars find room there is street-pizza.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { court } from '../lib/street/model/pizzeria/court.ts';
import { firewood, merianvej, totems } from '../lib/street/model/pizzeria/yard.ts';
import { pizzaFront, pizzaLot } from '../lib/street/pizza.ts';
import { Model } from '../lib/street/render.ts';

const built = (draw) => {
  const mesh = [];
  draw(new Model(mesh));
  return mesh;
};
const works = { court: (m, night) => court(m, night), firewood: (m) => firewood(m), merianvej: (m, night) => merianvej(m, night), totems: (m, night) => totems(m, night) };

test('each piece stands by the pizzeria, and none of it is far too dear', () => {
  const xs = [pizzaFront.x, ...pizzaLot.map(([x]) => x)], zs = [pizzaFront.z, ...pizzaLot.map(([, z]) => z)], NEAR = 34;
  for (const [name, draw] of Object.entries(works)) for (const night of [false, true]) {
    const mesh = built((m) => draw(m, night));
    assert.ok(mesh.length > 10 && mesh.length < 2500, `${name}: ${mesh.length} faces`);
    for (const { points } of mesh) for (const [x, y, z] of points) {
      assert.ok(Number.isFinite(x + y + z), name);
      assert.ok(x > Math.min(...xs) - NEAR && x < Math.max(...xs) + NEAR && z > Math.min(...zs) - NEAR && z < Math.max(...zs) + NEAR && y > -6 && y < 14, `${name}: something at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
});
