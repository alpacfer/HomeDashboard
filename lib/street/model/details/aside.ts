// The small parts of the square that its big mesh does without: the posts of a balcony, the
// handle of a window, the jars behind a shop door. Whoever builds the square hands them over
// here where it draws them, and they come in when a camera is near enough to see them.
//
// They are put into cells like the things of the town in ./cell, but there is nothing to
// build: they are made with the square, and are few.
import { Model, type Face, type Fade, type Layer, type Mesh } from '@/lib/street/render';
import { CLOSE } from '@/lib/street/town/details/sizes';

// No part of the square is looked for from farther away than this.
export const PARTS = 60;
// How far away something may be per metre that it is large: it is two and a half pixels then.
const SEEN = 160;
export const partSeen = (w: number, h: number) => Math.min(PARTS, SEEN * Math.sqrt(w * h));

type Cells = Map<string, Face[]>;
const kept = new WeakMap<Mesh, { parts: Cells; close: Cells }>();

// What is long comes in piece by piece: all that is in the same three metres goes by the
// middle of them.
const PIECE = 3;
export function pieces(faces: readonly Face[], to: number, start = 0) {
  const known = new Map<string, Fade>();
  for (let i = start; i < faces.length; i++) {
    const { points } = faces[i], [x, y, z] = [0, 1, 2].map((k) => (Math.floor(points.reduce((sum, p) => sum + p[k], 0) / points.length / PIECE) + 0.5) * PIECE), key = `${x},${y},${z}`;
    let fade = known.get(key);
    if (!fade) known.set(key, (fade = { x, y, z, from: 0, to }));
    faces[i].fade = fade;
  }
}

function put(cells: Cells, side: number, p: Model, to: number, build: (p: Model) => void) {
  const faces: Mesh = [];
  faces.land = p.mesh.land;
  build(new Model(faces, p.x, p.y, p.z, p.c, p.s, p.base));
  pieces(faces, to);
  for (const face of faces) {
    const key = `${Math.floor(face.fade!.x / side)},${Math.floor(face.fade!.z / side)}`, cell = cells.get(key);
    if (cell) cell.push(face);
    else cells.set(key, [face]);
  }
}
const SIDE = 32, NEAR_SIDE = 16, REST = 90;
// Something `w` by `h` metres large. It goes where it is drawn in a mesh that has no cells: a
// model that stands somewhere else each time. It must not be a floor that people walk on, for
// the kerbs and the ground go by the big mesh.
export function aside(p: Model, w: number, h: number, build: (p: Model) => void) {
  const cells = kept.get(p.mesh);
  if (cells) put(cells.parts, SIDE, p, partSeen(w, h), build);
  else build(p);
}
// What is only there from close by, and nowhere else.
export function closeBy(p: Model, build: (p: Model) => void) {
  const cells = kept.get(p.mesh);
  if (cells) put(cells.close, NEAR_SIDE, p, CLOSE, build);
}

const layer = (cells: Cells, side: number, reach: number, mesh: Mesh): Layer => ({
  side, reach, over: 5, holds: (i, j) => cells.has(`${i},${j}`),
  *build(i, j) {
    const part: Mesh = [...cells.get(`${i},${j}`)!];
    part.land = mesh.land;
    // They are there already, but whoever asks counts them as if they were built just now.
    for (let n = REST; n < part.length; n += REST) yield n;
    return part;
  },
});
// From now on `mesh` has cells, and these are the layers of them.
export function keepAside(mesh: Mesh): readonly Layer[] {
  const cells = { parts: new Map(), close: new Map() };
  kept.set(mesh, cells);
  return [{ ...layer(cells.parts, SIDE, PARTS, mesh), bears: true }, layer(cells.close, NEAR_SIDE, CLOSE, mesh)];
}
