import { Clearance } from '../../lib/street/camera.ts';
import { neighbourhood } from '../../lib/street/model.ts';
import { Street, streetDemo } from '../../lib/street/street.ts';
import { demoTransitData } from '../../lib/data/transit-demo.ts';

const START = Date.parse('2026-12-19T14:30:25Z');
export const space = new Clearance(neighbourhood(false, []));
space.ready(Infinity);

// The street as a camera is told about it, thirty times a second, for as many cameras
// at once as somebody likes to try. The actors are written over from frame to frame.
// The street has no film of its own: that would tell it of another camera, and whoever is
// out of the picture there moves only every few frames.
export function* stages({ seed = 0, seconds = 60, weather = 'clear', light = 'day', ahead = 1 / 6 } = {}) {
  const street = new Street(seed, true, true);
  let transit;
  for (let i = 0; i < seconds * 30; i++) {
    const t = i / 30, now = START + t * 1000;
    if (!transit || now - transit.generatedAt > 110000) transit = streetDemo(demoTransitData(now));
    const { actors } = street.advance({ seconds: t, now, time: now, weather: null, transit, light });
    yield { t, ahead, actors, space, impact: street.physics.impact, trips: street.trips, now, light, weather };
  }
}

// How far a camera has gone and turned since the last picture, in a second.
export function pace(a, b, dt = 1 / 30) {
  const forward = ({ c, s, pitch }) => [s * Math.cos(pitch), Math.sin(pitch), c * Math.cos(pitch)];
  const p = forward(a), q = forward(b), dot = p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  return { speed: Math.hypot(a.x - b.x, a.z - b.z, a.height - b.height) / dt, turn: Math.acos(Math.min(1, dot)) / dt };
}
