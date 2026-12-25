// What an actor is drawn as, when that is more than one mesh: wheels that turn
// under a body that leans. `assemble` asks for the parts of a car or a bicycle in
// sight on every frame, a thousand of them, so each actor keeps its own.
//
// They are good until the same actor is assembled again.
import type { Instance, Mesh } from '@/lib/street/render';

const nothing: Mesh = [];

export class Parts {
  readonly list: Instance[] = [];
  private readonly pool: Instance[] = [];
  private count = 0;

  // Begin again with none.
  clear() {
    this.count = 0;
    return this;
  }

  // One more, level and not turning. It is for the caller to say where it is.
  add(mesh: Mesh) {
    const i = this.count++;
    // One shape for every part, and numbers where there will be numbers: see the
    // note in lib/street/physics/cast.ts.
    const part = (this.pool[i] ??= {
      mesh: nothing, x: 0, y: 0, z: 0, angle: 0, pitch: 0, roll: 0, spin: 0,
      pivot: undefined, bulb: undefined, broken: undefined, axles: undefined, aboard: undefined, assemble: undefined,
    });
    part.mesh = mesh;
    part.pitch = part.roll = part.spin = 0;
    part.pivot = undefined;
    this.list[i] = part;
    return part;
  }

  close() {
    if (this.list.length !== this.count) this.list.length = this.count;
    return this.list;
  }
}
