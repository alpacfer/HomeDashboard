// The shots that stand still, for a device that cannot have any others: with nobody to paint
// the pictures of a camera that moves, the street is shown from one place after another. There
// is no way to get from one to the next then, so these are the only cuts there are.
import type { Actor } from '@/lib/street/model';
import { aim, hash, type Framing } from './framing';
import { viewpoints } from './viewpoints';

// How many of them have to be on before one comes again.
const OTHERS = 6;

export class Rests {
  private readonly stood: number[] = [];

  // The one with most going on in it. A small random bias lets the quieter corners have
  // their turn.
  next(actors: readonly Actor[], salt: number): Framing {
    let best = -Infinity, selected = 0;
    viewpoints.forEach(([, , , x, z], i) => {
      const score = this.stood.includes(i) ? -Infinity : (hash(salt + i * 701) % 120) + busy(actors, x, z);
      if (score > best) [best, selected] = [score, i];
    });
    this.stood.push(selected);
    if (this.stood.length > OTHERS) this.stood.shift();
    const [x, z, h, tx, tz, ty] = viewpoints[selected];
    return { camera: aim(x, z, h, tx, tz, ty) };
  }
}

function busy(actors: readonly Actor[], x: number, z: number) {
  let score = 0;
  for (const a of actors) {
    if (!a.kind || a.kind === 'pole' || a.kind === 'parked') continue;
    const d = (a.x - x) ** 2 + (a.z - z) ** 2;
    if (d < 400) score += (1 - d / 400) * (a.service || a.disabled ? 65 : a.intent ? 11 : 3);
  }
  return score;
}
