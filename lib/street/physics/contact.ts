// Bodies that touch: pushed apart, slowed, shaken and sometimes broken.
import type { StreetEvents } from '@/lib/street/events';
import { norm } from '@/lib/street/traffic';
import { clamp, extent, now, type Impact, type Kind, type ObjectState } from './body';

// People and buses pass through each other and fixtures, and people through
// parked cars. Their own paths already lead around those. Two people nudge.
export function collides(a: Kind, b: Kind) {
  if (a === 'walker' && b === 'walker') return true;
  const solid = (kind: Kind) => kind === 'crate' || kind === 'bike' || kind === 'car' || kind === 'parked';
  if (!solid(a) && !solid(b)) return false;
  return !((a === 'walker' && b === 'parked') || (b === 'walker' && a === 'parked'));
}

// Project the two oriented footprints onto both pairs of axes. The least
// overlap gives a separating normal even when the cars meet at a corner. Returns
// whether they touch, and leaves how in `touch`.
const touch = { depth: 0, nx: 0, nz: 0 };
function contact(a: ObjectState, b: ObjectState) {
  const x = b.x - a.x,
    z = b.z - a.z;
  if (x * x + z * z > (a.radius + b.radius) ** 2) return false;
  let depth = Infinity,
    nx = 0,
    nz = 0;
  for (let i = 0; i < 4; i++) {
    const o = i < 2 ? a : b;
    const u = i % 2 ? -o.s : o.c,
      v = i % 2 ? o.c : o.s;
    const d = x * u + z * v;
    const overlap = extent(a, u, v) + extent(b, u, v) - Math.abs(d);
    if (overlap <= 0) return false;
    if (overlap < depth) {
      depth = overlap;
      nx = d < 0 ? -u : u;
      nz = d < 0 ? -v : v;
    }
  }
  touch.depth = depth;
  touch.nx = nx;
  touch.nz = nz;
  return true;
}

// Two people who stand too close, or who are squeezed together at a kerb, make a
// little room for each other. Those who have no way but one stay on it.
const ELBOWS = 0.46;
function nudge(a: ObjectState, b: ObjectState) {
  if (!a.minded || !b.minded || (a.guided && b.guided)) return;
  const x = b.x - a.x, z = b.z - a.z, d = norm(x, z);
  if (d >= ELBOWS || d < 0.001) return;
  const most = (Math.min(0.5, 4 * (ELBOWS - d)) * now.dt) / d / (a.guided || b.guided ? 1 : 2);
  if (!a.guided) {
    a.x -= x * most;
    a.z -= z * most;
  }
  if (!b.guided) {
    b.x += x * most;
    b.z += z * most;
  }
}

// Shake one body, and leave whoever is in it dazed for a moment.
function strike(o: ObjectState, nx: number, nz: number, speed: number) {
  if (o.kind === 'car') o.body.impactSpeed = Math.max(o.body.impactSpeed ?? 0, speed);
  o.shock = Math.max(o.shock, Math.min(1, speed * 0.32));
  o.kickX = nx * o.shock;
  o.kickZ = nz * o.shock;
  if (!o.massInv) return;
  o.body.reaction = 'impact';
  o.alarm = Math.max(o.alarm, Math.min(2.4, 0.28 + speed * 0.18));
  o.yaw += clamp((nz * o.c - nx * o.s) * speed * 0.12, 0.68);
}

// Push apart every pair that overlaps, and share out the blow. Whatever stood
// still until now joins the movers. Returns the hardest impact of late.
export function collide(
  pairs: ObjectState[], movers: ObjectState[], events: StreetEvents, impact: Impact | undefined,
) {
  const { time } = now;
  for (let pass = 0; pass < 3; pass++) {
    let overlap = false;
    for (let j = 0; j < pairs.length; j += 2) {
      const a = pairs[j], b = pairs[j + 1];
      if (a.kind === 'walker' && b.kind === 'walker') {
        if (!pass) nudge(a, b);
        continue;
      }
      if (a.lift || b.lift) {
        const lower = a.lift < b.lift ? a.kind : b.kind;
        const height = lower === 'crate' ? 0.85 : lower === 'bus' ? 3.3 :
          lower === 'wall' || lower === 'pole' ? 8 : 1.7;
        if (Math.abs(a.lift - b.lift) > height) continue;
      }
      if (!contact(a, b)) continue;
      const { depth, nx, nz } = touch;
      overlap = true;
      // Nobody on foot moves a car by leaning on it.
      const leans = a.kind === 'walker' ? b.kind === 'car' : b.kind === 'walker' && a.kind === 'car';
      const total = a.massInv + b.massInv,
        fa = leans ? Number(a.kind === 'walker') : a.massInv / total,
        fb = leans ? 1 - fa : b.massInv / total;
      a.x -= nx * depth * fa;
      a.z -= nz * depth * fa;
      b.x += nx * depth * fb;
      b.z += nz * depth * fb;
      const speed = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (speed <= 0) continue;
      const riders = a.kind === 'bike' && b.kind === 'bike';
      const impulse = speed * (riders ? 1 : 1.12);
      a.vx -= nx * impulse * fa;
      a.vz -= nz * impulse * fa;
      b.vx += nx * impulse * fb;
      b.vz += nz * impulse * fb;
      if (riders || speed < 0.36) continue;
      // Walking into something is not a crash. Being walked into neither.
      if ((a.kind === 'walker' && b.vx * nx + b.vz * nz > -0.8) ||
          (b.kind === 'walker' && a.vx * nx + a.vz * nz < 0.8)) continue;
      const pole = a.kind === 'pole' ? a : b.kind === 'pole' ? b : undefined;
      if (pole && speed > 5 && pole.brokenUntil <= time) {
        pole.brokenUntil = time + 48;
        if (pole.body.circuit) events.tripBreaker(pole.body.circuit, time);
      }
      strike(a, -nx, -nz, speed);
      strike(b, nx, nz, speed);
      for (const o of [a, b]) {
        if (!o.still) continue;
        o.still = false;
        movers.push(o);
      }
      if (!impact || time - impact.time > 1.8 || speed > impact.speed) {
        impact = {
          angle: Math.atan2(nz, nx),
          x: a.x + nx * extent(a, nx, nz),
          z: a.z + nz * extent(a, nx, nz),
          speed,
          time,
          a: a.key,
          b: b.key,
        };
      }
    }
    // A pass with no contacts changed no positions or velocities.
    // The next possible contact is after the next integration step.
    if (!overlap) break;
  }
  return impact;
}
