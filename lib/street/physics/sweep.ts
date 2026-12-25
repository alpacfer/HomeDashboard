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
// their own: see ./cars/sight and ./bikes/sight. Whoever rests (./watch) looks at nobody, and
// is looked at by those whose turn it is.
const FIXED = 0, PARKED = 1, ACTIVE = 2, WALL = 3, MOVING = 4, RESTING = 5;
// How far off something on wheels is looked at by somebody on foot, and anything else: nobody
// is afraid of a wall until it is close ahead, and there is always one beside the road.
// ./notice has nothing to say about a post or somebody else on foot who is further off.
const SIGHT = 22, WALL_SIGHT = 9;

export class Sweep {
  // Everybody, in order along x, or along z while anybody rests. The street runs from north to
  // south, and so along z a third fewer are on the way from one to the next. But in what order
  // two and two meet decides the last digit of where they end up, and a street without turns is
  // to come out as it always has.
  readonly objects: ObjectState[] = [];
  // Those new in this frame, on their way into that order.
  readonly arrivals: ObjectState[] = [];
  // Whatever may move in this frame, so not the walls and posts at rest.
  readonly movers: ObjectState[] = [];
  // Those close enough to touch, two by two.
  readonly pairs: ObjectState[] = [];
  private north = false;
  private xs = new Float64Array(0);
  private zs = new Float64Array(0);
  private spansX = new Float64Array(0);
  private spansZ = new Float64Array(0);
  private weight = new Uint8Array(0);
  // From how far off each is looked at.
  private sight = new Float64Array(0);
  // Positions in the sweep of everybody, of everything that can be pushed and does not rest,
  // of what somebody on foot looks out for from further off than a wall, and of those who do.
  private all = new Uint16Array(0);
  private loose = new Uint16Array(0);
  private open = new Uint16Array(0);
  private active = new Uint16Array(0);
  // How many of the last two there are before each position.
  private openBefore = new Uint16Array(0);
  private activeBefore = new Uint16Array(0);

  // Keep last frame's order. Few bodies change places in a frame, so
  // an insertion sort has next to nothing to do.
  arrange(states: Map<string, ObjectState>, frame: number, north: boolean) {
    const { objects, arrivals } = this, turned = north !== this.north;
    this.north = north;
    let n = 0;
    for (let i = 0; i < objects.length; i++) {
      const o = objects[i];
      if (o.frame === frame) objects[n++] = o;
      else if (states.get(o.key) === o) states.delete(o.key);
    }
    for (let i = 0; i < arrivals.length; i++) objects[n++] = arrivals[i];
    if (arrivals.length) arrivals.length = 0;
    if (objects.length !== n) objects.length = n;
    if (north || turned) {
      for (let i = 0; i < n; i++) {
        const o = objects[i];
        o.edge = north ? o.z - o.spanZ : o.x - o.spanX;
      }
    }
    for (let i = 1; i < objects.length; i++) {
      const o = objects[i], { edge, order } = o;
      let j = i;
      for (; j > 0; j--) {
        const a = objects[j - 1];
        // Along z nobody stands level to the last bit.
        if (north ? a.edge < edge || (a.edge === edge && a.order < order) : !behind(a, o)) break;
        objects[j] = a;
      }
      objects[j] = o;
    }
  }

  // Sweep along it once. Only nearby pairs can meet during this frame, and most only
  // matter if they are about to touch: nobody but somebody on foot looks any further. So
  // from each body it goes past everything that is close, and from there on only past
  // those who may still notice it. What decides that is read from flat arrays, and the
  // bodies only after that.
  sweep(dt: number) {
    const { objects, movers, pairs, north } = this;
    let moving = 0, touching = 0;
    const count = objects.length;
    if (this.weight.length < count) {
      const room = count * 2;
      this.xs = new Float64Array(room);
      this.zs = new Float64Array(room);
      this.spansX = new Float64Array(room);
      this.spansZ = new Float64Array(room);
      this.weight = new Uint8Array(room);
      this.sight = new Float64Array(room);
      this.all = new Uint16Array(room).map((_, i) => i);
      this.loose = new Uint16Array(room);
      this.open = new Uint16Array(room);
      this.active = new Uint16Array(room);
      this.openBefore = new Uint16Array(room);
      this.activeBefore = new Uint16Array(room);
    }
    const { xs, zs, spansX, spansZ, weight, sight, all, loose, open, active, openBefore, activeBefore } = this;
    const close = 1 + dt * 40, touch = Math.min(close, SIGHT), nearby = Math.max(touch, WALL_SIGHT);
    let last = 0, opens = 0, actives = 0;
    for (let i = 0; i < count; i++) {
      const o = objects[i];
      xs[i] = north ? o.z : o.x;
      zs[i] = north ? o.x : o.z;
      spansX[i] = north ? o.spanZ : o.spanX;
      spansZ[i] = north ? o.spanX : o.spanZ;
      const w = (weight[i] = o.rests ? RESTING : o.kind === 'wall' ? WALL : !o.massInv ? FIXED : o.kind === 'parked' ? PARKED : o.kind === 'walker' ? ACTIVE : MOVING);
      openBefore[i] = opens;
      activeBefore[i] = actives;
      if (o.massInv && !o.rests) loose[last++] = i;
      const wheels = w !== WALL && o.kind !== 'pole' && o.kind !== 'walker';
      sight[i] = w === WALL ? WALL_SIGHT : wheels ? SIGHT : nearby;
      if (wheels) open[opens++] = i;
      if (w === ACTIVE) active[actives++] = i;
      if (!o.still) movers[moving++] = o;
    }
    movers.length = moving;
    let first = 0;
    for (let i = 0; i < count; i++) {
      const x = xs[i], z = zs[i], spanX = spansX[i], spanZ = spansZ[i], w = weight[i];
      if (first < last && loose[first] === i) first++;
      // Two things that cannot move have nothing to do with each other, nor have two who
      // both rest: on the next turn of either they are looked at.
      const fixed = w === FIXED || w === WALL || w === RESTING;
      // Nor has whatever is too far from the next one that can move anything to do with the rest.
      // That is most walls, and most of those who rest.
      if (fixed && (first === last || xs[loose[first]] - x - spanX - spansX[loose[first]] > Math.max(touch, sight[i]))) continue;
      let list = fixed ? loose : all, k = fixed ? first : i + 1, end = fixed ? last : count;
      // How far everybody on that list matters, and then those of the shorter one.
      let near = true, limit = w === ACTIVE ? nearby : touch;
      while (k < end) {
        const j = list[k], gap = xs[j] - x - spanX - spansX[j];
        if (gap > limit) {
          if (!near) break;
          near = false;
          limit = w === ACTIVE ? SIGHT : sight[i];
          list = w === ACTIVE ? open : active;
          k = (w === ACTIVE ? openBefore : activeBefore)[j];
          end = w === ACTIVE ? opens : actives;
          continue;
        }
        k++;
        const v = weight[j];
        const range = w === ACTIVE ? sight[j] : v === ACTIVE ? sight[i] : close;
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
