// The same mesh in another light. The lamps of the platform are too far below the street for
// the pools that the renderer lays on the ground, and it does not know that a tunnel is dark.
// So what stands down there is drawn from a copy: darker, or by night as if the lamps shone
// on it. A copy is made once for each, and has its corners in common with the first.
import type { Face, Mesh } from '@/lib/street/render';
import { levels } from '../shapes';

// By day in the mouth of the tunnel and further in, by night beside the platform and on it. In a
// car the lamps are always on, and for a camera that is in there nothing else counts.
export type Light = 'plain' | 'dusk' | 'dark' | 'glow' | 'lit' | 'cabin' | 'indoors';
const SHINE = 0x1000000;
const lights: Record<Exclude<Light, 'plain'>, { shade: number; shine: number }> = {
  dusk: { shade: 0.6, shine: 0 }, dark: { shade: 0.34, shine: 0 }, glow: { shade: 0.3, shine: SHINE }, lit: { shade: 0.6, shine: SHINE },
  cabin: { shade: 0.95, shine: SHINE }, indoors: { shade: 0.95, shine: SHINE },
};
type Copies<T> = Partial<Record<Light, T>>;
const meshes = new WeakMap<Mesh, Copies<Mesh>>(), faces = new WeakMap<Face, Copies<Face>>(), dyes = new WeakMap<readonly number[], readonly number[]>();
function kept<K extends object, T>(all: WeakMap<K, Copies<T>>, key: K, light: Light, make: () => T) {
  let copies = all.get(key);
  if (!copies) all.set(key, (copies = {}));
  return (copies[light] ??= make());
}

export function under(mesh: Mesh, light: Light): Mesh {
  if (light === 'plain') return mesh;
  const { shade, shine } = lights[light], own = mesh.dyes?.length ?? 0;
  return kept(meshes, mesh, light, () => {
    const copy: Mesh = mesh.map((face) => kept(faces, face, light, () => {
      // What shines by itself does so everywhere. A colour that is the number of a dye is
      // no colour yet.
      if (face.colour > 0xffffff) return face;
      return { ...face, shade: face.shade * shade, colour: face.colour < own ? face.colour : face.colour | shine };
    }));
    if (light === 'indoors') copy.indoors = true;
    if (mesh.dyes) copy.dyes = shine ? brighter(mesh.dyes, shine) : mesh.dyes;
    if (mesh.distant) levels(copy, mesh.until, under(mesh.distant, light));
    return copy;
  });
}
function brighter(list: readonly number[], shine: number) {
  let copy = dyes.get(list);
  if (!copy) dyes.set(list, (copy = list.map((colour) => (colour > 0xffffff ? colour : colour | shine))));
  return copy;
}
