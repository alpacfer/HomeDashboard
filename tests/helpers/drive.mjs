// A camera that goes along a line and back again, with both of those who draw: what is loaded
// on the way, what is kept, and whether the picture is the same on the way back.
import assert from 'node:assert/strict';
import { neighbourhood } from '../../lib/street/model.ts';
import { aim } from '../../lib/street/camera/framing.ts';
import { along, roads } from '../../lib/street/town.ts';
import { PlateMaker, StreetView } from '../../lib/street/render.ts';
import { Sight } from '../../lib/street/render/sight.ts';
import { forecastView } from '../../lib/data/forecast-view.ts';
import { demoWeatherHours } from '../../lib/data/weather-demo.ts';

export const at = new Date('2026-12-19T14:30:25Z');
export const weather = (kind) => kind && forecastView(demoWeatherHours(at, kind), at);
export const pixels = ({ data }) => new Uint32Array(data.buffer, data.byteOffset, data.length / 4).slice();
export const differ = (a, b) => a.reduce((n, colour, i) => n + (colour !== b[i]), 0);

// What may be loaded in a frame, in faces built: the budget of the main thread and that of a
// worker for a plate, and what the last step of it may go beyond that. The largest step is
// a row of houses.
export const MAIN = 120;
const HAND = 360;
export const STEP = 500;
// Where the road ends the camera turns round at once, and a plate needs all the shadows there.
const ABOUT = 960;
// Twelve metres a second, at 30 frames.
const PACE = 0.4;

// From the square to the Lidl, in the right-hand lane, and where one looks from there.
export const route = [roads.avenue, roads.bridge].flatMap((road) => Array.from({ length: Math.floor(road.length / PACE) }, (_, i) => {
  const { x, z, angle } = along(road, i * PACE, 1.75), to = along(road, Math.min(road.length, i * PACE + 12), 1.75);
  return Math.hypot(to.x - x, to.z - z) > 4 ? aim(x, z, 2.2, to.x, to.z, 1.8) : aim(x, z, 2.2, x + 12 * Math.cos(angle), z + 12 * Math.sin(angle), 1.8);
}));
// Round the square by bicycle, half as fast: up Lyngbyvej from the pizzeria, through the car park and past the
// gardens of Baldrianvej. One looks a little to the side, at the houses.
const corners = [[-7.6, 112], [-7.6, -74], [-46, -76], [-50, -40], [-14, -24], [-14, 44], [-150, 6]];
const TURN = Math.PI / 60, RIDE = PACE / 2;
export const round = corners.slice(1).flatMap(([u, v], i) => {
  const [x, z] = corners[i], length = Math.hypot(u - x, v - z), way = Math.atan2(v - z, u - x), a = Math.cos(way), b = Math.sin(way);
  const look = (x, z, way) => aim(x, z, 1.8, x + 10.8 * Math.cos(way - 0.38), z + 10.8 * Math.sin(way - 0.38), 1.8);
  const steps = Array.from({ length: Math.floor(length / RIDE) }, (_, k) => look(x + a * k * RIDE, z + b * k * RIDE, way));
  // At a corner one turns, and does not look the other way all at once.
  const [p, q] = corners[i + 2] ?? [2 * u - x, 2 * v - z], bend = Math.atan2(Math.sin(Math.atan2(q - v, p - u) - way), Math.cos(Math.atan2(q - v, p - u) - way)), n = Math.ceil(Math.abs(bend) / TURN);
  return [...steps, ...Array.from({ length: n }, (_, k) => look(u, v, way + (bend * k) / n))];
});

// On the square all of the town in sight is there, wherever the next cut goes, but that takes
// a quarter of a minute when the page has just begun: `stood` is for how many frames the
// camera has been at the start.
export function thereAndBack(light, kind, path, every = 500, stood = 0) {
  const mesh = neighbourhood(light === 'night'), forecast = weather(kind), view = new StreetView(2), maker = new PlateMaker(() => mesh);
  // `late` is what is made because a picture cannot do without it, and not ahead of it.
  let late = 0, n = 0, plate, faces = 0, bytes = 0, main = 0, hand = 0, parts = 0;
  const seen = maker.afar.seen.bind(maker.afar);
  maker.afar.seen = (lens, far) => {
    const before = maker.afar.work, found = seen(lens, far);
    // Nothing that is in sight is missing.
    const there = new Set(found.map((part) => part.key));
    maker.afar.parts.layers.forEach((_, layer) => {
      if (layer) for (const key of maker.afar.parts.seen(layer, new Sight().aim(lens, far), far)) assert.ok(there.has(key));
    });
    if (n > 60) late += maker.afar.work - before;
    return found;
  };
  const pictures = new Map();
  const drive = (path, back) => path.forEach((camera, i) => {
    n++;
    view.follow(light, mesh, [], forecast, n / 30);
    const before = [view.afar.work, maker.afar.work];
    // Two hands take turns, and this is one of them.
    if (n % 2 || !plate) plate = maker.make({ ...view.order(camera, 1), id: n, zoom: 2 });
    view.show(plate, []);
    if (n > 60) {
      main = Math.max(main, view.afar.work - before[0]);
      hand = Math.max(hand, maker.afar.work - before[1]);
    }
    faces = Math.max(faces, maker.afar.parts.faces, view.afar.parts.faces);
    parts = Math.max(parts, maker.afar.parts.count, view.afar.parts.count);
    const place = back ? path.length - 1 - i : i;
    if (place % every) return;
    bytes = Math.max(bytes, maker.afar.bytes, view.afar.bytes);
    // The same picture on the way back, whatever has been forgotten and built again. Once
    // the light on a face is known all over, a pixel on its edge may get another answer
    // than when it was asked by itself. On the square that is up to 52 pixels of 57,600.
    // It is ordered as the first one was, because the rain has gone on falling.
    const { order, first } = pictures.get(place) ?? { order: structuredClone({ ...view.order(camera, 1), id: n, zoom: 2 }) };
    const picture = pixels(maker.make({ ...order, id: n }).frame);
    if (!back) pictures.set(place, { order, first: picture });
    else assert.ok(differ(picture, first) < 80, `${light}: another picture at ${place}, by ${differ(picture, first)}`);
  });
  for (; n < stood; n++) {
    view.follow(light, mesh, [], forecast, n / 30);
    if (n % 2) maker.make({ ...view.order(path[0], 1), id: n, zoom: 2 });
  }
  drive(path, false);
  drive([...path].reverse(), true);
  if (process.env.DRIVE) console.log(`${light} ${kind}: late ${late.toFixed(0)}, a frame ${main.toFixed(0)}, a plate ${hand.toFixed(0)}, ${faces} faces, ${parts} parts, ${(bytes / 1e6).toFixed(1)} MB, ${path.length} frames each way`);
  assert.equal(pictures.size, Math.ceil(path.length / every));
  assert.ok(late < HAND, `${light}: ${late.toFixed(0)} too late, in all of the drive`);
  assert.ok(main <= MAIN + STEP, `${light}: ${main.toFixed(0)} in a frame`);
  assert.ok(hand <= HAND + ABOUT, `${light}: ${hand.toFixed(0)} in a plate`);
  assert.ok(faces <= 76000, `${light}: ${faces} faces`);
  assert.ok(parts <= 900, `${light}: ${parts} parts`);
  assert.ok(bytes < 12e6, `${light}: ${(bytes / 1e6).toFixed(1)} MB`);
}
