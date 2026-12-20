import { overlaps, type Plot } from './street-plan';

// A gate is a set of feasible states (time, position, velocity) across a
// lane, driveway or open area. A singleton reserves a stop or a crossing.
export type State = [time: number, x: number, z: number, vx: number, vz: number];
export type Gate = State[];
// Each candidate curve can be sampled hundreds of times during planning.
// Compute the Hermite coefficients once for both position and velocity.
function curve(a: State, b: State) {
  const dt = b[0] - a[0];
  const dx = dt * a[3], dz = dt * a[4];
  const ax = 3 * (b[1] - a[1]) - dt * (2 * a[3] + b[3]);
  const az = 3 * (b[2] - a[2]) - dt * (2 * a[4] + b[4]);
  const bx = 2 * (a[1] - b[1]) + dt * (a[3] + b[3]);
  const bz = 2 * (a[2] - b[2]) + dt * (a[4] + b[4]);
  return (time: number) => {
    const t = (time - a[0]) / dt;
    return {
      x: a[1] + t * (dx + t * (ax + t * bx)),
      z: a[2] + t * (dz + t * (az + t * bz)),
      u: (dx + t * (2 * ax + 3 * t * bx)) / dt,
      v: (dz + t * (2 * az + 3 * t * bz)) / dt,
    };
  };
}
export function interpolate(a: State, b: State, time: number) {
  return curve(a, b)(time);
}

// Search a directed lattice in increasing time order. Unlike choosing
// the cheapest next move, this retains alternatives up to the destination.
export function route(gates: Gate[], obstacles: Plot[], seed: number) {
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const caution = 0.3 + random();
  // The cubic stays inside the bounds of its four Bézier control points,
  // including bends that swing beyond both endpoints. Cull once per edge
  // before sampling its full length. Preserve obstacle order and margins.
  const bounds = obstacles.map((plot) => {
    const r = 3 + plot[2] / 2 + plot[3] / 2;
    return { plot, r };
  });
  const nearby: typeof bounds = [];
  function cost(a: State, b: State) {
    const duration = b[0] - a[0];
    const h = duration / 3;
    const ax = a[1] + h * a[3], bx = b[1] - h * b[3];
    const az = a[2] + h * a[4], bz = b[2] - h * b[4];
    const x0 = Math.min(a[1], ax, bx, b[1]) - 1e-6, x1 = Math.max(a[1], ax, bx, b[1]) + 1e-6;
    const z0 = Math.min(a[2], az, bz, b[2]) - 1e-6, z1 = Math.max(a[2], az, bz, b[2]) + 1e-6;
    nearby.length = 0;
    for (const entry of bounds) {
      const { plot, r } = entry;
      if (plot[0] < x0 - r || plot[0] > x1 + r || plot[1] < z0 - r || plot[1] > z1 + r) continue;
      nearby.push(entry);
    }
    const count = Math.ceil(Math.hypot(b[1] - a[1], b[2] - a[2]) / 0.48) + 2;
    const sample = curve(a, b);
    let score = 0,
      previous: number | undefined,
      speed = Math.hypot(a[3], a[4]);
    for (let i = 0; i <= count; i++) {
      const { x, z, u, v } = sample(a[0] + (duration * i) / count);
      const next = Math.hypot(u, v);
      if (next < 0.001) continue;
      const angle = Math.atan2(v, u);
      if (previous !== undefined) {
        const yaw = (Math.acos(Math.min(1, Math.cos(angle - previous))) * count) / duration;
        score +=
          (yaw * yaw * caution +
            Math.abs(next - speed) * 0.25 +
            Math.max(0, yaw - 0.97) * 40 +
            Math.max(0, yaw - 0.28 * next) * 12) /
          count;
      }
      previous = angle;
      speed = next;
      for (const { plot: obstacle, r } of nearby) {
        if (Math.abs(x - obstacle[0]) > r || Math.abs(z - obstacle[1]) > r) continue;
        const footprint: Plot = [x, z, 4.24, 1.88, angle, 0, 0];
        if (overlaps(footprint, obstacle, 0.07)) return Infinity;
        if (overlaps(footprint, obstacle, 0.43)) score += caution / count;
      }
    }
    return score + random() * 0.22;
  }
  let paths = gates[0].map((state) => ({ score: 0, states: [state] }));
  for (const gate of gates.slice(1)) {
    const next = [];
    for (const goal of gate) {
      let best = Infinity,
        states: State[] = [];
      for (const path of paths) {
        const start = path.states[path.states.length - 1];
        const score = path.score + cost(start, goal);
        if (score < best) {
          best = score;
          states = [...path.states, goal];
        }
      }
      if (Number.isFinite(best)) next.push({ score: best, states });
    }
    if (!next.length) return null;
    paths = next;
  }
  return paths.sort((a, b) => a.score - b.score)[0].states;
}
