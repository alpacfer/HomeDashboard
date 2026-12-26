import test from 'node:test';
import assert from 'node:assert/strict';
import { neighbourhood } from '../lib/street/model.ts';
import { aim } from '../lib/street/camera/framing.ts';
import { PlateMaker, StreetView } from '../lib/street/render.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { built } from './helpers/meshes.mjs';

// A room round a camera in the square, big enough to rain in, with lamps of its own. Its walls
// do not quite meet, or it would be a box, of which nobody ever sees the inside.
const at = new Date('2026-12-19T14:30:25Z'), corner = aim(9, 1, 3, -14, -23, 2.5), shade = aim(-20, -52, 3, -9, -60, 2.5);
const room = built((m) => {
  for (const y of [0.5, 6]) m.floor(-5, y, -5, 10, 10, y > 1 ? 0x1406090 : 0x1808080);
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2).wall(-5.1, 0.4, -5, 10.2, 5.7, 0x1a0a0a0);
});
const inside = Object.assign(room.map((face) => ({ ...face })), { indoors: true });
const actor = (mesh, camera) => ({ mesh, x: camera.x, y: 0, z: camera.z, angle: 0 });

// The same room a moment later, by the way that a moving camera takes and that of one at rest.
function pictures(mesh, light, kind, camera) {
  const block = neighbourhood(light === 'night'), weather = forecastView(demoWeatherHours(at, kind), at), maker = new PlateMaker(() => block), all = [];
  for (const moving of [true, false]) {
    const view = new StreetView(1);
    for (const seconds of [1, 3.1]) {
      if (moving) view.follow(light, block, [], weather, seconds);
      const frame = moving ? view.show(maker.make({ ...view.order(camera, seconds), id: seconds, zoom: 1 }), [actor(mesh, camera)]) : view.draw(camera, light, block, [actor(mesh, camera)], weather, seconds);
      all.push(new Uint32Array(frame.data.buffer).slice());
    }
  }
  return all;
}
const differ = (a, b) => a.reduce((n, p, i) => n + (p !== b[i] ? 1 : 0), 0);

test('inside of something it neither rains nor snows, and no sun or street lamp shines on its walls', () => {
  for (const [light, kind, camera] of [['day', 'heavy-rain', corner], ['night', 'snow', corner], ['day', 'clear', shade]]) {
    const [first, ...rest] = pictures(inside, light, kind, camera);
    for (const other of rest) assert.equal(differ(first, other), 0, `${light} ${kind}`);
    // The same room out in the street is wet, or in the shade of the houses.
    const open = pictures(room, light, kind, camera);
    assert.ok(differ(first, open[0]) > 20, `${light} ${kind}: it would not have been seen`);
  }
});
