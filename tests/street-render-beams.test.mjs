import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, StreetView } from '../lib/street/render.ts';
import { motorwayCars } from '../lib/street/model/vehicles.ts';
import { headlights } from '../lib/street/render/beams.ts';
import { Lens } from '../lib/street/render/lens.ts';
import { CLIMB, land } from '../lib/street/land.ts';
import { streetColour } from '../lib/shared/tv-art.ts';

const block = [];
new Model(block).floor(-80, 0, -80, 160, 160, 0x777078);
const look = (x, z, height, tx, tz) => {
  const angle = Math.atan2(x - tx, z - tz);
  return { x, z, height, angle, c: Math.cos(angle), s: Math.sin(angle), pitch: Math.atan2(height, Math.hypot(tx - x, tz - z)) };
};
const above = look(0, 24, 18, 0, 0);
const unlit = Object.assign([...motorwayCars[1]], { beams: undefined });
const picture = (camera, light, mesh, angle = 0, more = {}) => {
  const view = new StreetView(2);
  view.doubled = false;
  view.draw(camera, light, block, [{ mesh, x: 0, y: 0, z: 0, angle, ...more }], null, 1);
  return new Uint32Array(view.frame.data.buffer).slice(0, 320 * 180);
};
const bright = (p) => (p & 255) + ((p >> 8) & 255) + ((p >> 16) & 255);
// The pixels that headlights change, as the columns and rows they are in.
const lit = (camera, light, angle, more) => {
  const without = picture(camera, light, unlit, angle, more), cells = [];
  picture(camera, light, motorwayCars[1], angle, more).forEach((p, i) => {
    if (p !== without[i]) cells.push({ column: i % 320, row: Math.floor(i / 320), more: bright(p) - bright(without[i]) });
  });
  return cells;
};

test('headlights light the road ahead of a car, at night only', () => {
  const right = lit(above, 'night', 0), left = lit(above, 'night', Math.PI);
  assert.ok(right.length > 200 && left.length > 200);
  assert.ok(right.every(({ column, more }) => column > 160 && more > 0));
  assert.ok(left.every(({ column, more }) => column < 160 && more > 0));
  assert.equal(lit(above, 'day', 0).length, 0);
  assert.equal(lit(above, 'night', 0, { broken: true }).length, 0, 'a broken lamp gives light');
});

test('a car that drives past, over or away from the camera lights what it should', () => {
  // The camera stands in the light, so part of the fan is behind it.
  const inside = lit(look(6, 0.5, 1.6, 30, 0.5), 'night', 0);
  assert.ok(inside.length > 100 && inside.every(({ more }) => more > 0));
  // With its back to the car, and with the fan ending behind it.
  assert.equal(lit(look(30, 0, 1.6, 60, 0), 'night', 0).length, 0);
  assert.equal(lit(look(0, 160, 40, 0, 0), 'night', 0).length, 0, 'too far away to see');
});

test('every pixel of a sloping road gets the light of the plain sum, worked out one place at a time', () => {
  const lens = new Lens(2), { width, height, focal, sideRay } = lens, nose = 2.1;
  const actors = [[0, 0, 0.3], [4, -9, 2.8], [-3, 6, -1.2], [9, -40, 1.5], [2, 14, 1.7]].map(([x, z, angle]) => ({ mesh: { beams: nose }, x, y: 0, z, angle }));
  let most = 0;
  for (const camera of [above, look(12, 9, 3, 0, 0), look(5, 22, 1.4, 1, 0), look(0, 80, 20, 0, 0)]) {
    lens.aim(camera);
    const { cp, sp } = lens, depth = new Float32Array(width * height), dark = new Uint32Array(depth.length).fill(0xff382820);
    const expected = dark.slice(), places = [];
    for (let i = 0; i < depth.length; i++) {
      const vy = (Math.floor(i / width) + 0.5 - height / 2) / focal, ray = sideRay[i % width], forward = cp - sp * vy;
      const down = -(-sp - cp * vy + CLIMB * (ray * camera.s + forward * camera.c));
      if (down > 0) depth[i] = down / (camera.height - CLIMB * camera.z);
      if (depth[i] < 0.006) continue;
      const d = 1 / depth[i];
      places.push([i, camera.x + d * (ray * camera.c - forward * camera.s), camera.z - d * (ray * camera.s + forward * camera.c)]);
    }
    for (const { x, z, angle } of actors) {
      const c = Math.cos(angle), s = Math.sin(angle);
      const strength = Math.min(1, (95 + camera.s * (x - camera.x) + camera.c * (z - camera.z)) / 40);
      for (const [i, px, pz] of places) {
        const a = (px - x) * c + (pz - z) * s - nose, across = ((pz - z) * c - (px - x) * s) / (0.85 + a * 0.2);
        if (a < 0 || a > 11 || Math.abs(across) >= 1) continue;
        const light = strength * (1 - a / 11) ** 2 * Math.min(1, 0.35 + a) * Math.min(1, (1 - across ** 2) * 1.6);
        if (light < 0.03) continue;
        const p = expected[i], r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255;
        expected[i] = streetColour(r + (r * 1.1 + 52) * light, g + (g * 0.95 + 44) * light, b + (b * 0.5 + 18) * light);
      }
    }
    const pixels = dark.slice();
    headlights(lens, pixels, depth, actors, land);
    assert.equal(pixels.findIndex((colour, i) => colour !== expected[i]), -1);
    most = Math.max(most, pixels.filter((colour) => colour !== dark[0]).length);
  }
  assert.ok(most > 5000, most + ' pixels lit at most');
});

test('on a steep road of the town the light lies in front of the car', () => {
  const lens = new Lens(2), { width, height } = lens, x = -566, z = -442, up = land(x, z);
  const car = [{ mesh: { beams: 2.1 }, x, y: 0, z, angle: 0.5 }], camera = { ...look(18, 14, 8, 8, 4) };
  camera.x += x;
  camera.z += z;
  camera.height += up;
  lens.aim(camera);
  // The road itself, as deep in the picture as it is there.
  const fall = [(land(x + 4, z) - land(x - 4, z)) / 8, (land(x, z + 4) - land(x, z - 4)) / 8], depth = new Float32Array(width * height), pixels = new Uint32Array(depth.length).fill(0xff382820);
  for (let i = 0; i < depth.length; i++) {
    const side = lens.sideRay[i % width], vy = (Math.floor(i / width) + 0.5 - height / 2) / lens.focal, forward = lens.cp - lens.sp * vy, rise = -lens.sp - lens.cp * vy;
    const dx = side * camera.c - forward * camera.s, dz = -(side * camera.s + forward * camera.c);
    const d = (up + fall[0] * (camera.x - x) + fall[1] * (camera.z - z) - camera.height) / (rise - fall[0] * dx - fall[1] * dz);
    if (d > 0) depth[i] = 1 / d;
  }
  assert.ok(Math.hypot(...fall) > 0.06, 'it is flat there');
  headlights(lens, pixels, depth, car, land);
  // As wide on the road as on any other: a fan that grows by so much for every metre ahead.
  let lit = 0, beside = 0, far = 0;
  pixels.forEach((p, i) => {
    if (p === 0xff382820) return;
    const side = lens.sideRay[i % width], vy = (Math.floor(i / width) + 0.5 - height / 2) / lens.focal, forward = lens.cp - lens.sp * vy, d = 1 / depth[i];
    const dx = camera.x + d * (side * camera.c - forward * camera.s) - x, dz = camera.z - d * (side * camera.s + forward * camera.c) - z;
    const ahead = dx * Math.cos(0.5) + dz * Math.sin(0.5) - 2.1, across = dz * Math.cos(0.5) - dx * Math.sin(0.5);
    far = Math.max(far, ahead);
    lit++;
    beside = Math.max(beside, Math.abs(across) / (1 + Math.max(0, ahead)));
    if (ahead < -0.3) beside = Infinity;
  });
  assert.ok(lit > 300 && beside < 1 && far > 6, `${lit} pixels, ${far} m ahead, ${beside} wide`);
});
