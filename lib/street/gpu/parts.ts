// Everything that moves, as a list of numbers for one moment: who is in sight, which mesh each
// part of them has, and where it stands. The page works this out some fifteen times a second and
// sends it to whoever draws, who fills in the pictures between: see ./timeline.
import { EDGE, type Land } from '@/lib/street/land';
import { FOCAL, HEIGHT, lie, settle, WIDTH, type Camera, type Ground, type Instance, type Mesh } from '@/lib/street/render';
import { BEAM, INDOORS, PART } from './pose';

// From how many metres on somebody is drawn in a simpler form, and nearer than which one sees
// how they move. A picture of 1280 x 720 shows more than one of 640 x 360, so it is farther off
// than where the processor draws: see `gather` in ../render/actors.
const SIMPLE = 100, MOVING = 60, FINER = 1.4;
// Nobody is longer than this, and by the next moment the camera has turned a little.
const LONG = 13, TURNS = 0.2;
// Headlights are too faint to see from farther away, and how far to either side the road under
// them is measured.
const AWAY = 95, SPAN = 4;
// Whoever has no name is known by where they were a moment ago. The fastest car on the motorway
// comes this many metres at the most, which is less than the next lane is away.
const STRIDES = 2.6;

export type Who = { mesh(mesh: Mesh): number; dyes(dyes: readonly number[] | undefined): number };
type Actor = Instance & { key?: string };
type Nameless = { x: number; z: number; y: number; mesh?: Mesh; parts: number; n: number };

export class Parts {
  private list = new Float32Array(256 * PART);
  private count = 0;
  // A number for everybody, for as long as they have as many parts: from another form of them
  // there is no way to go over to this one.
  private readonly numbers = new Map<string, { n: number; parts: number; seen: number }>();
  // Those without a name: the cars on the motorway, doors, the lamps that blink on a car. The records are used again.
  private nameless: Nameless[] = [];
  private before: Nameless[] = [];
  private unnamed = 0;
  private were = 0;
  private next = 1;
  private turn = 0;

  // The list is only lent until the next call.
  tell(actors: readonly Actor[], camera: Camera, far: number, land: Land, ground: Ground, night: boolean, who: Who): Float32Array {
    const { x: cx, z: cz, height, c, s, tele = 1 } = camera, cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
    const wide = WIDTH / (2 * FOCAL * tele) + TURNS, tall = HEIGHT / (2 * FOCAL * tele) + TURNS;
    const simple = (SIMPLE * tele) ** 2, moving = (MOVING * tele) ** 2, finer = (FINER * tele) ** 2;
    this.count = 0;
    this.turn++;
    [this.nameless, this.before] = [this.before, this.nameless];
    this.were = this.unnamed;
    this.unnamed = 0;
    for (const actor of actors) {
      const { x, z } = actor, y = actor.y + land(x, z), dx = cx - x, dz = cz - z, up = height - y;
      const ahead = s * dx + c * dz, distance = ahead * cp + up * sp, aside = Math.abs(c * dx - s * dz), over = Math.abs(sp * ahead - cp * up);
      if (distance < -LONG || (x < EDGE && distance > far + LONG) || aside > Math.max(0, distance) * wide + LONG || over > Math.max(0, distance) * tall + LONG) continue;
      const away = dx * dx + dz * dz, own = actor.assemble?.(ground, away < moving, away > simple), parts = own?.length ?? 1;
      const number = (actor.key === undefined ? this.known(actor, parts) : this.number(actor.key, parts)) * 64;
      for (let j = 0; j < parts; j++) {
        const item = own ? own[j] : actor;
        let { mesh } = item;
        while (mesh.distant && away > (mesh.until === undefined ? simple : mesh.until * mesh.until * finer)) mesh = mesh.distant;
        if (mesh.length) this.put(actor, item, mesh, number + Math.min(j, 62), land, who);
      }
      if (night && actor.mesh.beams && !actor.broken && distance < AWAY) this.shine(actor, number + 63, land, y);
    }
    if (this.turn % 64 === 0) for (const [key, one] of this.numbers) if (one.seen < this.turn - 64) this.numbers.delete(key);
    return this.list.subarray(0, this.count * PART);
  }

  private number(key: string, parts: number) {
    let one = this.numbers.get(key);
    if (!one || one.parts !== parts || one.seen < this.turn - 1) this.numbers.set(key, (one = { n: this.fresh(), parts, seen: 0 }));
    one.seen = this.turn;
    return one.n;
  }
  private fresh() {
    // Below this every number of a part is a whole one, also where there is little room for it.
    if (this.next > 260000) this.next = 1;
    return this.next++;
  }

  // The nearest that was there a moment ago, looks the same and is not somebody else by now.
  private known({ x, y, z, mesh }: Actor, parts: number) {
    const { before, were } = this;
    let best: Nameless | undefined, least = STRIDES * STRIDES;
    for (let i = 0; i < were; i++) {
      const one = before[i], d = (one.x - x) ** 2 + (one.z - z) ** 2 + (one.y - y) ** 2;
      if (d < least && one.parts === parts && one.mesh === mesh) {
        best = one;
        least = d;
      }
    }
    const n = best?.n ?? this.fresh(), one = (this.nameless[this.unnamed++] ??= { x, y, z, mesh, parts, n });
    if (best) best.mesh = undefined;
    one.x = x;
    one.y = y;
    one.z = z;
    one.mesh = mesh;
    one.parts = parts;
    one.n = n;
    return n;
  }

  private row() {
    if ((this.count + 1) * PART > this.list.length) {
      const { list } = this;
      (this.list = new Float32Array(list.length * 2)).set(list);
    }
    return this.count++ * PART;
  }

  private put(actor: Actor, item: Instance, mesh: Mesh, id: number, land: Land, who: Who) {
    const { angle, spin = 0, pivot = 0.54 } = item, vehicle = actor.aboard ?? actor, { axles } = vehicle, under = land(item.x, item.z);
    let { x, z, pitch = 0, roll = 0 } = item, y = item.y + under;
    if (axles) {
      // On a slope all of it leans as the road does.
      settle(land, vehicle, axles);
      const { east, south } = lie, over = item.y - lie.y + pivot, c = Math.cos(angle), s = Math.sin(angle);
      y = item.y + lie.ground + east * (x - lie.x) + south * (z - lie.z);
      x -= east * over;
      z -= south * over;
      pitch += east * c + south * s;
      if (lie.leans) roll += south * c - east * s;
    }
    const at = this.row(), { list } = this;
    list[at] = id;
    list[at + 1] = who.mesh(mesh);
    list[at + 2] = who.dyes(mesh.dyes);
    list[at + 3] = mesh.indoors ? INDOORS : 0;
    list[at + 4] = under;
    list[at + 5] = x;
    list[at + 6] = y;
    list[at + 7] = z;
    list[at + 8] = angle;
    list[at + 9] = spin;
    list[at + 10] = pitch;
    list[at + 11] = roll;
    list[at + 12] = pivot;
  }

  // The light on the road ahead of a car, which lies as the road does there.
  private shine({ x, z, angle, mesh }: Actor, id: number, land: Land, y: number) {
    const at = this.row(), { list } = this, c = Math.cos(angle), s = Math.sin(angle), nose = mesh.beams!, u = x + c * (nose + SPAN), v = z + s * (nose + SPAN);
    list[at] = id;
    list[at + 1] = Math.round(nose * 10);
    list[at + 2] = 0;
    list[at + 3] = BEAM;
    list[at + 4] = land(x, z);
    list[at + 5] = x;
    list[at + 6] = y;
    list[at + 7] = z;
    list[at + 8] = angle;
    list[at + 9] = 0;
    list[at + 10] = (land(u, v) - land(x, z)) / (nose + SPAN);
    list[at + 11] = (land(x - s * SPAN, z + c * SPAN) - land(x + s * SPAN, z - c * SPAN)) / (2 * SPAN);
    list[at + 12] = 0.0001;
  }
}
