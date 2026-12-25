// Bodies that touch: pushed apart, slowed, shaken and sometimes broken.
import type { StreetEvents } from '@/lib/street/events';
import { norm } from '@/lib/street/traffic';
import { clamp, extent, now, type Impact, type Kind, type ObjectState } from './body';

const solid = (kind: Kind) => kind === 'crate' || kind === 'bike' || kind === 'car' || kind === 'parked';
// People and buses pass through each other and fixtures, and people through
// parked cars. Their own paths already lead around those. Two people nudge. But a wall
// holds people back: whoever jumps aside for a bicycle would be in the shop behind it, and
// never find the way out.
export function collides(a: Kind, b: Kind) {
  if (a === 'walker' && (b === 'walker' || b === 'wall')) return true;
  if (a === 'wall' && b === 'walker') return true;
  if (!solid(a) && !solid(b)) return false;
  return !((a === 'walker' && b === 'parked') || (b === 'walker' && a === 'parked'));
}

// Project the two oriented footprints onto both pairs of axes. The least
// overlap gives a separating normal even when the cars meet at a corner. Returns
// whether they touch, and leaves how in `touch`.
const touch = { depth: 0, nx: 0, nz: 0, x: 0, z: 0 };
function contact(a: ObjectState, b: ObjectState) {
  const x = b.x - a.x,
    z = b.z - a.z;
  if (x * x + z * z > (a.radius + b.radius) ** 2) return false;
  let depth = Infinity,
    nx = 0,
    nz = 0,
    edge = 0;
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
      edge = i;
    }
  }
  if (a.turnInv || b.turnInv) {
    // The corner of one is against the flank of the other, or flank lies along flank.
    // Then the middle of the length that they share takes the blow.
    const corner = edge < 2 ? b : a, away = edge < 2 ? -1 : 1;
    const u = away * (nx * corner.c + nz * corner.s), v = away * (nz * corner.c - nx * corner.s);
    const p = clamp(u * 8, 1) * corner.length / 2, q = clamp(v * 8, 1) * corner.width / 2;
    const px = corner.x + p * corner.c - q * corner.s, pz = corner.z + p * corner.s + q * corner.c;
    const ra = extent(a, -nz, nx), rb = extent(b, -nz, nx), tb = z * nx - x * nz;
    const along = Math.max(-ra, tb - rb, Math.min(ra, tb + rb, (pz - a.z) * nx - (px - a.x) * nz));
    const out = extent(a, nx, nz) - depth / 2;
    touch.x = a.x + out * nx - along * nz;
    touch.z = a.z + out * nz + along * nx;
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
  if (!o.turnInv) o.yaw += clamp((nz * o.c - nx * o.s) * speed * 0.12, 0.68);
}

// The blow between two of which at least one is a vehicle that has weight: it pushes
// where they touch, so it turns them as well, and metal scrapes along metal. How fast
// they met there is what it returns.
const BOUNCE = 0.14, SCRAPE = 0.32;
function blow(a: ObjectState, b: ObjectState) {
  const { nx, nz } = touch, ax = touch.x - a.x, az = touch.z - a.z, bx = touch.x - b.x, bz = touch.z - b.z;
  const dx = a.vx - a.yaw * az - b.vx + b.yaw * bz, dz = a.vz + a.yaw * ax - b.vz - b.yaw * bx;
  const speed = dx * nx + dz * nz;
  if (speed <= 0) return speed;
  const mass = a.massInv + b.massInv, na = ax * nz - az * nx, nb = bx * nz - bz * nx;
  const push = (speed * (1 + (speed > 1.5 ? BOUNCE : 0))) / (mass + a.turnInv * na * na + b.turnInv * nb * nb);
  const slide = dz * nx - dx * nz, ta = ax * nx + az * nz, tb = bx * nx + bz * nz;
  const drag = clamp(slide / (mass + a.turnInv * ta * ta + b.turnInv * tb * tb), SCRAPE * push);
  const x = push * nx - drag * nz, z = push * nz + drag * nx;
  a.vx -= x * a.massInv;
  a.vz -= z * a.massInv;
  a.yaw -= (ax * z - az * x) * a.turnInv;
  b.vx += x * b.massInv;
  b.vz += z * b.massInv;
  b.yaw += (bx * z - bz * x) * b.turnInv;
  return speed;
}

// Nobody on foot moves a car by leaning on it, or a bicycle that somebody has left there: it
// would roll along in front of them, and its owner would come back to an empty place.
const firm = ({ kind, cyclist }: ObjectState) => kind === 'car' || (kind === 'bike' && cyclist !== undefined && cyclist.afoot);
// A bicycle that its rider pushes back with both feet is no more of a blow than one that
// stands there.
const stands = ({ kind, vx, vz }: ObjectState) => Math.abs(vx) + Math.abs(vz) < (kind === 'bike' ? 1 : 0.5);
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
      // Whoever is led through a door, or past a bumper, is not pushed off their way by
      // what only stands there.
      if ((a.guided && stands(b)) || (b.guided && stands(a))) continue;
      if (a.lift || b.lift) {
        const lower = a.lift < b.lift ? a.kind : b.kind;
        const height = lower === 'crate' ? 0.85 : lower === 'bus' ? 3.3 :
          lower === 'wall' || lower === 'pole' ? 8 : 1.7;
        if (Math.abs(a.lift - b.lift) > height) continue;
      }
      if (!contact(a, b)) continue;
      const { depth, nx, nz } = touch;
      overlap = true;
      const leans = a.kind === 'walker' ? firm(b) : b.kind === 'walker' && firm(a);
      const total = a.massInv + b.massInv,
        fa = leans ? Number(a.kind === 'walker') : a.massInv / total,
        fb = leans ? 1 - fa : b.massInv / total;
      a.x -= nx * depth * fa;
      a.z -= nz * depth * fa;
      b.x += nx * depth * fb;
      b.z += nz * depth * fb;
      const riders = a.kind === 'bike' && b.kind === 'bike';
      let speed;
      if (!leans && (a.turnInv || b.turnInv)) {
        speed = blow(a, b);
        if (speed <= 0) continue;
      } else {
        speed = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (speed <= 0) continue;
        const impulse = speed * (riders ? 1 : 1.12);
        a.vx -= nx * impulse * fa;
        a.vz -= nz * impulse * fa;
        b.vx += nx * impulse * fb;
        b.vz += nz * impulse * fb;
      }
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
