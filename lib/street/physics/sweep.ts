// Which bodies are near each other. Every pair in range gets to notice the
// other, and those about to touch are listed for the contacts.
import type { ObjectState } from './body';
import { collides } from './contact';
import { notice } from './notice';

// Whether a comes after b along x. Passengers in a line stand level to the
// last bit, and they look at whoever comes first. Always ask it of the body
// listed later, so that rounding settles a tie the same way every time.
function behind(a: ObjectState, b: ObjectState) {
  return a.order > b.order ? a.edge - b.x + b.spanX >= 0 : b.edge - a.x + a.spanX < 0;
}
// Somebody `DRIVEN` has eyes of their own: see ./cars/sight.
const FIXED = 0, PARKED = 1, ACTIVE = 2, WALL = 3, DRIVEN = 4;
// How far off anybody is looked at, and a wall: nobody is afraid of one until
// it is close ahead, and there is always one beside the road.
const SIGHT = 22, WALL_SIGHT = 9;

export class Sweep {
  // Everybody, in order along x.
  readonly objects: ObjectState[] = [];
  // Those new in this frame, on their way into that order.
  readonly arrivals: ObjectState[] = [];
  // Whatever may move in this frame, so not the walls and posts at rest.
  readonly movers: ObjectState[] = [];
  // Those close enough to touch, two by two.
  readonly pairs: ObjectState[] = [];
  private xs = new Float64Array(0);
  private zs = new Float64Array(0);
  private spansX = new Float64Array(0);
  private spansZ = new Float64Array(0);
  private weight = new Uint8Array(0);
  // Positions in the sweep of everything that can be pushed.
  private loose = new Uint16Array(0);

  // Keep last frame's order along x. Few bodies change places in a frame, so
  // an insertion sort has next to nothing to do.
  arrange(states: Map<string, ObjectState>, frame: number) {
    const { objects, arrivals } = this;
    let n = 0;
    for (let i = 0; i < objects.length; i++) {
      const o = objects[i];
      if (o.frame === frame) objects[n++] = o;
      else if (states.get(o.key) === o) states.delete(o.key);
    }
    for (let i = 0; i < arrivals.length; i++) objects[n++] = arrivals[i];
    if (arrivals.length) arrivals.length = 0;
    if (objects.length !== n) objects.length = n;
    for (let i = 1; i < objects.length; i++) {
      const o = objects[i];
      let j = i;
      for (; j > 0 && behind(objects[j - 1], o); j--) objects[j] = objects[j - 1];
      objects[j] = o;
    }
  }

  // Sweep along x once. Only nearby pairs can meet during this frame. Four
  // thousand pairs are looked at and one in six is near, so what decides it is
  // read from flat arrays and the bodies only after that.
  sweep(dt: number) {
    const { objects, movers, pairs } = this;
    let moving = 0, touching = 0;
    const count = objects.length;
    if (this.weight.length < count) {
      this.xs = new Float64Array(count * 2);
      this.zs = new Float64Array(count * 2);
      this.spansX = new Float64Array(count * 2);
      this.spansZ = new Float64Array(count * 2);
      this.weight = new Uint8Array(count * 2);
      this.loose = new Uint16Array(count * 2);
    }
    const { xs, zs, spansX, spansZ, weight, loose } = this;
    let last = 0;
    for (let i = 0; i < count; i++) {
      const o = objects[i];
      xs[i] = o.x;
      zs[i] = o.z;
      spansX[i] = o.spanX;
      spansZ[i] = o.spanZ;
      weight[i] = o.kind === 'wall' ? WALL : !o.massInv ? FIXED : o.kind === 'parked' ? PARKED : o.driver ? DRIVEN : ACTIVE;
      if (o.massInv) loose[last++] = i;
      if (!o.still) movers[moving++] = o;
    }
    movers.length = moving;
    const close = 1 + dt * 40;
    let first = 0;
    for (let i = 0; i < count; i++) {
      const x = xs[i], z = zs[i], spanX = spansX[i], spanZ = spansZ[i], w = weight[i];
      if (first < last && loose[first] === i) first++;
      // Two things that cannot move have nothing to do with each other.
      const fixed = w === FIXED || w === WALL, end = fixed ? last : count;
      for (let k = fixed ? first : i + 1; k < end; k++) {
        const j = fixed ? loose[k] : k;
        const gap = xs[j] - x - spanX - spansX[j];
        if (gap > SIGHT) break;
        const v = weight[j];
        const range = w !== ACTIVE && v !== ACTIVE ? close : w === WALL || v === WALL ? WALL_SIGHT : SIGHT;
        if (gap > range) continue;
        const lateral = Math.abs(z - zs[j]) - spanZ - spansZ[j];
        if (lateral > range) continue;
        const a = objects[i], b = objects[j];
        if (a.ownerOf === b.key || b.ownerOf === a.key) continue;
        if (w === ACTIVE && !a.airborne) notice(a, b);
        if (v === ACTIVE && !b.airborne) notice(b, a);
        if (gap <= close && lateral <= close && (collides(a.kind, b.kind) || (a.driver && b.driver))) {
          pairs[touching++] = a;
          pairs[touching++] = b;
        }
      }
    }
    pairs.length = touching;
  }
}
