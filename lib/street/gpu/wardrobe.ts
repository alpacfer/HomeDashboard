// The meshes of everybody who moves, by number. A mesh is sent to whoever draws the first time
// that somebody has it, and forgotten a good while after nobody has: people walk by in some
// thousands of poses.
import type { Mesh } from '@/lib/street/render';
import { steps } from './coplanar';
import { Skins, type Skin } from './skins';
import { pack, Reaches, WORN, type Solid } from './vertex';

export type Clothes = {
  meshes: ({ id: number } & Solid)[];
  // Colours of a person, in rows of `DYES` with four bytes each. The last is 255 for one that shines.
  dyes: { row: number; colours: Uint8Array }[];
  skins: Skin[];
  drop: number[];
};
// Textures, rows of colours and colours in a row. After some hours the street has had seventy textures: every
// line of the buses, every firm that has its name on a van, and what people wear.
export const STACK = 160, ROWS = 512, DYES = 16;
// So many corners are kept, which is eight megabytes. What was worn in the last few hundred moments
// stays even so: some of those are still on their way to the screen.
const ROOM = 260_000, STAYS = 400;

type Worn = { id: number; corners: number; used: number };

export class Wardrobe {
  private readonly skins = new Skins(STACK);
  private readonly reaches = new Reaches();
  private readonly meshes = new Map<Mesh, Worn>();
  private readonly rows = new Map<readonly number[], { row: number; used: number }>();
  private readonly spare: number[] = [];
  private next = 0;
  private taken = 0;
  private corners = 0;
  private turn = 0;
  private parcel = empty();

  // The number of a mesh, or of its colours.
  mesh(mesh: Mesh): number {
    let worn = this.meshes.get(mesh);
    if (!worn) {
      steps(mesh);
      const id = this.spare.pop() ?? this.next++, solid = pack(mesh, this.skins, this.reaches, mesh.dyes?.length, undefined, WORN);
      this.meshes.set(mesh, (worn = { id, corners: solid.corners, used: 0 }));
      this.corners += solid.corners;
      this.parcel.meshes.push({ id, ...solid });
    }
    worn.used = this.turn;
    return worn.id;
  }

  dyes(dyes: readonly number[] | undefined): number {
    if (!dyes) return 0;
    let own = this.rows.get(dyes);
    if (!own) {
      // The first row belongs to those who have none.
      let row = this.taken + 1;
      if (row < ROWS) this.taken = row;
      else {
        const [oldest, { row: free }] = [...this.rows].reduce((a, b) => (b[1].used < a[1].used ? b : a));
        this.rows.delete(oldest);
        row = free;
      }
      this.rows.set(dyes, (own = { row, used: 0 }));
      const colours = new Uint8Array(DYES * 4);
      dyes.slice(0, DYES).forEach((colour, i) => colours.set([(colour >> 16) & 255, (colour >> 8) & 255, colour & 255, colour > 0xffffff ? 255 : 0], i * 4));
      this.parcel.dyes.push({ row, colours });
    }
    own.used = this.turn;
    return own.row;
  }

  // What is new since the last time, if there is anything.
  send(): Clothes | undefined {
    this.turn++;
    const { parcel } = this;
    parcel.skins = this.skins.fresh();
    if (this.corners > ROOM && this.turn % 50 === 0) for (const [mesh, { id, corners, used }] of this.meshes) {
      if (this.corners <= ROOM * 0.8) break;
      if (used > this.turn - STAYS) continue;
      this.meshes.delete(mesh);
      this.corners -= corners;
      this.spare.push(id);
      parcel.drop.push(id);
    }
    if (!parcel.meshes.length && !parcel.dyes.length && !parcel.skins.length && !parcel.drop.length) return undefined;
    this.parcel = empty();
    return parcel;
  }
}
const empty = (): Clothes => ({ meshes: [], dyes: [], skins: [], drop: [] });
export const packed = ({ meshes, dyes, skins }: Clothes): ArrayBuffer[] =>
  [...meshes.flatMap(({ vertices, indices }) => [vertices, indices.buffer as ArrayBuffer]), ...dyes.map(({ colours }) => colours.buffer as ArrayBuffer), ...skins.map(({ texels }) => texels.buffer as ArrayBuffer)];
