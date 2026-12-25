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
// `ACTIVE` is somebody on foot, who looks about here. Drivers and riders have eyes of
// their own: see ./cars/sight and ./bikes/sight.
const FIXED = 0, PARKED = 1, ACTIVE = 2, WALL = 3, MOVING = 4;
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
  // Positions in the sweep of everybody, of everything that can be pushed, of all but
  // the walls, and of those who look about them.
  private all = new Uint16Array(0);
  private loose = new Uint16Array(0);
  private open = new Uint16Array(0);
  private active = new Uint16Array(0);
  // How many of the last two there are before each position.
  private openBefore = new Uint16Array(0);
  private activeBefore = new Uint16Array(0);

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

  // Sweep along x once. Only nearby pairs can meet during this frame, and most only
  // matter if they are about to touch: nobody but somebody on foot looks any further. So
  // from each body it goes past everything that is close, and from there on only past
  // those who may still notice it. What decides that is read from flat arrays, and the
  // bodies only after that.
  sweep(dt: number) {
    const { objects, movers, pairs } = this;
    let moving = 0, touching = 0;
    const count = objects.length;
    if (this.weight.length < count) {
      const room = count * 2;
      this.xs = new Float64Array(room);
      this.zs = new Float64Array(room);
      this.spansX = new Float64Array(room);
      this.spansZ = new Float64Array(room);
      this.weight = new Uint8Array(room);
      this.all = new Uint16Array(room).map((_, i) => i);
      this.loose = new Uint16Array(room);
      this.open = new Uint16Array(room);
      this.active = new Uint16Array(room);
      this.openBefore = new Uint16Array(room);
      this.activeBefore = new Uint16Array(room);
    }
    const { xs, zs, spansX, spansZ, weight, all, loose, open, active, openBefore, activeBefore } = this;
    let last = 0, opens = 0, actives = 0;
    for (let i = 0; i < count; i++) {
      const o = objects[i];
      xs[i] = o.x;
      zs[i] = o.z;
      spansX[i] = o.spanX;
      spansZ[i] = o.spanZ;
      const w = (weight[i] = o.kind === 'wall' ? WALL : !o.massInv ? FIXED : o.kind === 'parked' ? PARKED : o.kind === 'walker' ? ACTIVE : MOVING);
      openBefore[i] = opens;
      activeBefore[i] = actives;
      if (o.massInv) loose[last++] = i;
      if (w !== WALL) open[opens++] = i;
      if (w === ACTIVE) active[actives++] = i;
      if (!o.still) movers[moving++] = o;
    }
    movers.length = moving;
    const close = 1 + dt * 40;
    let first = 0;
    for (let i = 0; i < count; i++) {
      const x = xs[i], z = zs[i], spanX = spansX[i], spanZ = spansZ[i], w = weight[i];
      if (first < last && loose[first] === i) first++;
      // Two things that cannot move have nothing to do with each other.
      const fixed = w === FIXED || w === WALL;
      let list = fixed ? loose : all, k = fixed ? first : i + 1, end = fixed ? last : count;
      // How far everybody on that list matters, and then those of the shorter one.
      let near = true, limit = w === ACTIVE ? WALL_SIGHT : Math.min(close, SIGHT);
      while (k < end) {
        const j = list[k], gap = xs[j] - x - spanX - spansX[j];
        if (gap > limit) {
          if (!near) break;
          near = false;
          limit = w === WALL ? WALL_SIGHT : SIGHT;
          list = w === ACTIVE ? open : active;
          k = (w === ACTIVE ? openBefore : activeBefore)[j];
          end = w === ACTIVE ? opens : actives;
          continue;
        }
        k++;
        const v = weight[j];
        const range = w !== ACTIVE && v !== ACTIVE ? close : w === WALL || v === WALL ? WALL_SIGHT : SIGHT;
        if (gap > range) continue;
        const lateral = Math.abs(z - zs[j]) - spanZ - spansZ[j];
        if (lateral > range) continue;
        const a = objects[i], b = objects[j];
        if (a.ownerOf === b.key || b.ownerOf === a.key) continue;
        if (w === ACTIVE) notice(a, b);
        if (v === ACTIVE) notice(b, a);
        if (gap <= close && lateral <= close && (collides(a.kind, b.kind) || (a.driver && b.driver))) {
          pairs[touching++] = a;
          pairs[touching++] = b;
        }
      }
    }
    pairs.length = touching;
  }
}
