// From above: straight down, from a helicopter, and down out of the sky.
import { land } from '@/lib/street/land';
import { clamp, ease, either, frame, look, mix, part, toward, turn, type Eye, type Rig, type Stage, type Subject } from '../stage';
import { chase, trailing } from './behind';

// Keeps a camera that is up in the air above the roofs. It rises before it gets to them.
export class Over {
  private lift = 0;
  private fresh = true;
  // `roof` is how high whatever is there is, for whoever has looked already.
  clear({ space }: Stage, dt: number, eye: Eye, room = 5, margin = 2.5, roof = space.roof(eye.x, eye.z, room)): Eye {
    const above = eye.height - land(eye.x, eye.z);
    // Down between the houses there are other ways to keep clear of them.
    const need = Math.max(0, roof + margin - eye.height) * clamp((above - 7) / 5);
    this.lift += (need - this.lift) * (this.fresh ? 1 : toward(need > this.lift ? 4 : 1, dt));
    this.fresh = false;
    return { ...eye, height: eye.height + this.lift };
  }
}

// Straight down on somebody, with where they are going at the top of the picture. The
// faster they go, the more of the street is in it.
export function overhead(subject: Subject, salt: number): Rig {
  const trail = trailing(1.1), over = new Over(), length = 11 + 5 * part(salt, 1), fast = subject.length > 2.5;
  let high = fast ? 40 : 27;
  return {
    name: 'overhead', family: 'above', length, subject,
    at(stage, _age, dt) {
      if (!subject.follow(stage)) return;
      const heading = trail(subject, dt);
      high += ((fast ? 17 + 0.55 * subject.speed : 11 + 0.8 * subject.speed) - high) * toward(0.9, dt);
      return frame(over.clear(stage, dt, {
        ...subject.from(-0.27 * high, 0, heading), height: land(subject.x, subject.z) + high,
        angle: Math.atan2(-Math.cos(heading), -Math.sin(heading)), pitch: 1.42,
      }, 2));
    },
  };
}

// The helicopter of the evening news: in a circle, with a long lens and a hand that is
// not quite steady.
export function helicopter(subject: Subject, salt: number): Rig {
  const side = either(salt), length = 13 + 5 * part(salt, 1), high = 22 + 9 * part(salt, 2);
  const start = 2 * Math.PI * part(salt, 3), over = new Over();
  let x = NaN, z = NaN;
  return {
    name: 'helicopter', family: 'above', length, subject,
    at(stage, age, dt) {
      if (!subject.follow(stage)) return;
      // The pilot is always a little behind.
      const k = toward(1.7, dt);
      x = Number.isNaN(x) ? subject.x : x + (subject.x - x) * k;
      z = Number.isNaN(z) ? subject.z : z + (subject.z - z) * k;
      const a = start + side * 0.13 * age, r = 25;
      const eye = { x: x + r * Math.cos(a), z: z + r * Math.sin(a), y: land(x, z) + high };
      const shake = 0.35 * Math.sin(age * 1.9) + 0.22 * Math.sin(age * 3.1 + 1);
      const at = { x: mix(x, subject.x, 0.7) + shake, z: mix(z, subject.z, 0.7) - 0.7 * shake, y: subject.up(-1.5) };
      return frame(over.clear(stage, dt, look(eye, at, mix(1.15, 2.1, ease((age - 1.6) / 2.4)))), { overlay: 'sky' });
    },
  };
}

export const between = (a: Eye, b: Eye, u: number): Eye => ({
  x: mix(a.x, b.x, u), z: mix(a.z, b.z, u), height: mix(a.height, b.height, u), angle: a.angle + turn(b.angle - a.angle) * u,
  pitch: mix(a.pitch, b.pitch, u), tele: mix(a.tele ?? 1, b.tele ?? 1, u),
});

// Out of the sky and in behind somebody, all in one go.
export function swoop(subject: Subject, salt: number): Rig {
  const after = chase(subject, salt), over = new Over(), fall = 3.8, start = 58 + 22 * part(salt, 4), twist = either(salt) * (0.8 + part(salt, 5));
  return {
    name: 'swoop', family: 'above', length: after.length + 2, subject,
    at(stage, age, dt) {
      const low = after.at(stage, Math.max(0, age - fall), dt);
      if (!low || age >= fall) return low;
      const u = age / fall, { camera } = low;
      const above = { x: subject.x, z: subject.z, height: land(subject.x, subject.z) + start, angle: camera.angle + twist, pitch: 1.5 };
      // Down fast, then level out close above the ground.
      const down = 1 - (1 - ease(u)) ** 1.7, eye = between(above, { ...camera }, ease(u));
      eye.height = mix(above.height, camera.height, down);
      eye.pitch = mix(1.5, camera.pitch, ease(u * 1.05 - 0.05) ** 1.6);
      return frame(over.clear(stage, dt, eye, 2));
    },
  };
}

// Up and away from somebody, until the whole square is in the picture.
export function soar(subject: Subject, salt: number): Rig {
  const before = chase(subject, salt), start = 2, length = 11 + 2 * part(salt, 4), twist = either(salt, 1) * (0.7 + 0.8 * part(salt, 5));
  const over = new Over();
  // Where it let go of them, and how fast it was going: that wears off on the way up.
  let from: Eye | undefined, spot = { x: 0, z: 0, y: 0 }, vx = 0, vz = 0;
  return {
    name: 'soar', family: 'above', length, subject,
    at(stage, age, dt) {
      if (age < start || !from) {
        const low = before.at(stage, age, dt);
        if (!low) return;
        const { camera } = low;
        if (from && dt) [vx, vz] = [(camera.x - from.x) / dt, (camera.z - from.z) / dt];
        from = camera;
        spot = { x: subject.x, z: subject.z, y: subject.up(-2) };
        return low;
      }
      const glide = dt * Math.exp((start - age) / 1.3);
      from = { ...from, x: from.x + vx * glide, z: from.z + vz * glide };
      spot = { ...spot, x: spot.x + vx * glide, z: spot.z + vz * glide };
      const u = clamp((age - start) / (length - start)), up = ease(u), a = from.angle + twist * up, away = 28 * up;
      const r = Math.hypot(from.x - spot.x, from.z - spot.z) + away, first = Math.atan2(from.x - spot.x, from.z - spot.z);
      const way = first + turn(a - first) * up;
      const eye = { x: spot.x + r * Math.sin(way), z: spot.z + r * Math.cos(way), y: mix(from.height, spot.y + 54, up) };
      const at = look(eye, spot), k = ease(u * 2.5);
      return frame(over.clear(stage, dt, { ...at, angle: from.angle + turn(at.angle - from.angle) * k, pitch: mix(from.pitch, at.pitch, k) }));
    },
  };
}
