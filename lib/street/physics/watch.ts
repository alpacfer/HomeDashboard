// Whom the camera sees, and whose turn it is.
//
// Three in four of those who are on the move are never in the picture. Whoever is, or can
// be there soon, moves and thinks on every frame. The others take turns: on theirs they do
// everything for the whole time since the last one, on rails along their way (./cars/rails,
// ./bikes/rails), and until the next they only go on as fast as they went. They are still
// out there, and decide and arrive by themselves.
//
// Nobody has to say where the camera is. Then everybody is watched, and there are no turns.
import { EDGE, land } from '@/lib/street/land';
import type { ObjectState } from './body';

// Where a camera is and which way it looks, as lib/street/render/lens.ts has it.
export type View = { x: number; z: number; height: number; c: number; s: number; pitch: number; tele?: number };

// Half the width of the picture is this part of how far away something is.
const HALF = 640 / (2 * 386);
// How far beside the picture, or behind the camera, somebody still counts as in it. Where
// they are is right all the time, so this is for what else shows of them: half the length of a
// bus, their shadow, and the light of their lamps.
const BESIDE = 14;
// All round a camera, which can turn faster than anybody gets out of its way.
const NEAR = 20;
// Beyond this nothing out in the town is seen in the clearest air.
const HAZE = 310;
// While a camera turns, the picture counts as wider by as much as it turns in so many frames: at
// two hundred metres it sweeps over a street faster than anything drives. More than `WHIPS`
// from one frame to the next is a cut, and `WIDE` is enough for the fastest turn.
const SOON = 8, WHIPS = 0.25, WIDE = 0.7;
// For how many seconds yet somebody counts who has just left it.
const LINGERS = 0.5;

// What one camera takes in, spread out for a loop over everybody.
class Cone {
  private x = 0;
  private z = 0;
  private height = 0;
  private c = 1;
  private s = 0;
  private down = 0;
  private level = 1;
  private half = HALF;
  private beside = BESIDE;
  aim(view: View) {
    const turns = Math.abs(view.s * this.c - view.c * this.s);
    this.x = view.x;
    this.z = view.z;
    this.height = view.height;
    this.c = view.c;
    this.s = view.s;
    this.down = Math.sin(view.pitch);
    this.level = Math.cos(view.pitch);
    this.half = HALF / (view.tele ?? 1);
    if (turns < WHIPS) this.half += Math.min(WIDE, turns * SOON) * (1 + this.half * this.half);
    // Measured straight out from the edge of the picture, which runs at a slant.
    this.beside = BESIDE * Math.sqrt(1 + this.half * this.half);
  }
  // Whether somebody at a place, on ground that is so high, is in the picture or near it.
  // What is above or below it counts as well: on a slope, or for a camera that tilts.
  sees(x: number, z: number, ground: number) {
    const dx = this.x - x, dz = this.z - z;
    if (dx * dx + dz * dz < NEAR * NEAR) return true;
    const far = (this.s * dx + this.c * dz) * this.level + (this.height - ground) * this.down;
    return far > -BESIDE && Math.abs(this.c * dx - this.s * dz) < far * this.half + this.beside && (x >= EDGE || far < HAZE);
  }
}

// Seconds from one turn to the next at the most, for those near a camera and for those who
// are further off than this: in the first a car comes a little closer to the next one, and
// in the second not quite as far as it is long.
const OFTEN = 0.17, SELDOM = 0.3, OFF = 80;
// On every how manieth frame that is, always a power of two.
const every = (dt: number, most: number) => (dt * 8 <= most ? 8 : dt * 4 <= most ? 4 : dt * 2 <= most ? 2 : 1);

// Whether somebody can wait for their turn at all. Those who were hit, or who are led along
// with others to the centimetre, or whom somebody else is at work on, cannot; and nor can
// anybody of whom nothing says that they know about turns.
function patient(o: ObjectState) {
  const { driver: d, cyclist: r } = o;
  if (o.shock || o.lift || o.alarm || !o.spanX) return false;
  if (o.kind === 'parked') return !o.vx && !o.vz && !o.yaw;
  if (d) return !d.broken && !d.cable && !d.slip && !d.chased && !d.duty?.busy && !d.duty?.urgent && o.vx === d.vx && o.vz === d.vz;
  if (r) return !r.slip && o.vx === r.vx && o.vz === r.vz;
  return o.turns && (!o.guided || (!o.vx && !o.vz));
}

export class Watch {
  // The last camera on screen, and the one that comes next.
  private readonly on = new Cone();
  private readonly next = new Cone();
  private x = 0;
  private z = 0;
  private told = false;

  // Once a frame, after it was drawn: it is about the next one.
  look(on: View, next: View) {
    this.on.aim(on);
    this.next.aim(next);
    this.x = on.x;
    this.z = on.z;
    this.told = true;
  }

  // Before anybody moves in the frame `dt` seconds after the last: who rests in it.
  // Returns how many do.
  call(time: number, dt: number, frame: number, movers: readonly ObjectState[]) {
    const { told, on, next } = this, often = every(dt, OFTEN), seldom = every(dt, SELDOM);
    this.told = false;
    let rest = 0;
    for (let i = 0; i < movers.length; i++) {
      const o = movers[i], { x, z } = o, ground = told ? land(x, z) : 0;
      if (!told || on.sees(x, z, ground) || next.sees(x, z, ground)) o.seen = time;
      o.watched = time - o.seen <= LINGERS;
      const stride = (this.x - x) ** 2 + (this.z - z) ** 2 < OFF * OFF ? often : seldom;
      // What is parked has nothing to do on its turn, so it has none.
      o.rests = !o.watched && patient(o) && (o.kind === 'parked' || ((frame + o.slot) & (stride - 1)) !== 0);
      if (o.rests) rest++;
    }
    return rest;
  }
}
