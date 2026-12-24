// What stands or moves in front of the block: who is in view, and the drawing of
// one part of them. What has stood still for a while is kept in ./still.
import { halfX, halfY, NEAR, planeX, planeY, type Lens } from './lens';
import type { Face, Ground, Instance, Mesh } from './mesh';
import type { Tiles } from './block';
import { scratch, type Raster } from './raster';

// Rigid parts rotate about their local origin. Cache a conservative radius
// per shared mesh, never per actor or frame.
const radii = new WeakMap<Mesh, number>();
function radiusOf(mesh: Mesh) {
  const cached = radii.get(mesh);
  if (cached !== undefined) return cached;
  let squared = 0;
  for (const face of mesh)
    for (const p of face.points) squared = Math.max(squared, p[0] ** 2 + p[1] ** 2 + p[2] ** 2);
  const radius = Math.sqrt(squared) + 1e-6;
  radii.set(mesh, radius);
  return radius;
}

// The faces of an actor share most of their corners, and most cover no pixel
// at all. Keep each distinct corner once, in one flat array, so that a face can
// be turned down on two small integers per corner. The first eight are the
// corners of the bounding box. Texture coordinates stay with the face.
type Pack = { places: Float64Array; corners: Uint16Array; starts: Uint16Array };
const packs = new WeakMap<Mesh, Pack>();
function packOf(mesh: Mesh) {
  const cached = packs.get(mesh);
  if (cached) return cached;
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (const face of mesh)
    for (const p of face.points)
      for (let axis = 0; axis < 3; axis++) {
        low[axis] = Math.min(low[axis], p[axis]);
        high[axis] = Math.max(high[axis], p[axis]);
      }
  const places: number[] = [], corners: number[] = [], starts = [0];
  for (let i = 0; i < 8; i++)
    for (let axis = 0; axis < 3; axis++) places.push((i >> axis) & 1 ? high[axis] : low[axis]);
  for (const face of mesh) {
    for (const [x, y, z] of face.points) {
      // Shared corners belong to the same box or limb, never far back.
      let at = places.length - 3;
      const oldest = Math.max(24, places.length - 48);
      while (at >= oldest && (places[at] !== x || places[at + 1] !== y || places[at + 2] !== z)) at -= 3;
      if (at < oldest) at = places.push(x, y, z) - 3;
      corners.push(at / 3);
    }
    starts.push(corners.length);
  }
  const pack = { places: Float64Array.from(places), corners: Uint16Array.from(corners), starts: Uint16Array.from(starts) };
  packs.set(mesh, pack);
  return pack;
}

// Corners of the actor being drawn: on the screen with inverse depth, or in
// camera space with depth when it is close enough to be clipped. Then the first
// pixel centre at or after each, across and down.
const cornerRoom = (count: number) => ({
  across: new Float64Array(count),
  down: new Float64Array(count),
  nearness: new Float64Array(count),
  columns: new Uint16Array(count),
  rows: new Uint16Array(count),
});
let placed = cornerRoom(1024);

// What the actors need of the view they are drawn into.
export type Stage = {
  readonly lens: Lens;
  readonly raster: Raster;
  readonly ground: Ground;
  // Whether the block covers the actor just placed: see `covered`.
  hidden(): boolean;
};

// Everything in view, in the order it is drawn: every whole actor, then the
// parts of the assembled ones. The view has one and fills it anew every frame.
export class Cast {
  count = 0;
  readonly items: Instance[] = [];
  // The mesh to draw, which from afar is a simpler one.
  readonly meshes: Mesh[] = [];
  distances = new Float64Array(256);
  // Which actor it is, or is a part of, and whether all of that is at rest.
  units = new Int32Array(256);
  rests = new Uint8Array(256);
  readonly parts: Instance[] = [];
  readonly owners: number[] = [];

  add(item: Instance, mesh: Mesh, distance: number, unit: number) {
    const i = this.count++;
    if (i === this.units.length) this.grow();
    this.items[i] = item;
    this.meshes[i] = mesh;
    this.distances[i] = distance;
    this.units[i] = unit;
  }

  private grow() {
    const { distances, units } = this, room = units.length * 2;
    (this.distances = new Float64Array(room)).set(distances);
    (this.units = new Int32Array(room)).set(units);
    this.rests = new Uint8Array(room);
  }
}

export function gather(stage: Stage, actors: Instance[], cast: Cast) {
  const { width: WIDTH, focal: FOCAL, zoom, camera, cp, sp } = stage.lens;
  const { parts, owners } = cast, whole = actors.length;
  let made = 0;
  cast.count = 0;
  for (let i = 0; i < whole + made; i++) {
    const item = i < whole ? actors[i] : parts[i - whole];
    const rx = camera.x - item.x,
      rz = camera.z - item.z;
    const distance = (camera.s * rx + camera.c * rz) * cp + (camera.height - item.y) * sp;
    if (distance < -8 || Math.abs(camera.c * rx - camera.s * rz) > (distance * WIDTH) / (2 * FOCAL) + 11) continue;
    if (item.assemble) {
      for (const part of item.assemble(stage.ground, rx * rx + rz * rz < (42 / zoom) ** 2)) {
        parts[made] = part;
        owners[made++] = i;
      }
      continue;
    }
    if (!item.pitch && !item.roll) {
      const radius = radiusOf(item.mesh);
      const vertical = sp * (camera.s * rx + camera.c * rz) + cp * (item.y - camera.height);
      if (distance + radius < NEAR ||
          Math.abs(camera.c * rx - camera.s * rz) > distance * halfX + radius * planeX ||
          Math.abs(vertical) > distance * halfY + radius * planeY) continue;
    }
    // Distant models only affect drawing. Physics and the camera still
    // follow the original actor, including its wheels and steering.
    const far = zoom === 2 && item.mesh.distant && rx * rx + rz * rz > 36 * 36;
    cast.add(item, far ? item.mesh.distant! : item.mesh, distance, i < whole ? i : owners[i - whole]);
  }
}

export function drawActor(
  stage: Stage, raster: Raster, item: Instance, mesh: Mesh, distance: number, surface: number,
) {
  const { lens } = stage;
  const { width: WIDTH, height: HEIGHT, focal: FOCAL, camera, cp, sp } = lens;
  const { places, corners, starts } = packOf(mesh), points = scratch;
  const count = places.length / 3;
  if (placed.across.length < count) placed = cornerRoom(count);
  const { across, down, nearness, columns, rows } = placed;
  const spin = item.spin, pitch = item.pitch ?? 0, roll = item.roll ?? 0, pivot = item.pivot ?? 0.54;
  const lean = item.pivot === 0 && item.roll ? item.roll : 0;
  const leanC = lean ? Math.cos(lean) : 1,
    leanS = lean ? Math.sin(lean) : 0;
  const spinC = spin ? Math.cos(spin) : 1,
    spinS = spin ? Math.sin(spin) : 0;
  const cos = Math.cos(item.angle),
    sin = Math.sin(item.angle);
  const rx = camera.x - item.x,
    rz = camera.z - item.z;
  const x = rx * cos + rz * sin,
    z = rz * cos - rx * sin,
    height = camera.height - item.y;
  const c = camera.c * cos - camera.s * sin,
    s = camera.s * cos + camera.c * sin;
  const tilt = pitch || roll;
  // How far tilting can carry a corner beyond the radius of the mesh.
  const radius = radiusOf(mesh);
  const reach = radius + (Math.abs(pitch) + Math.abs(roll)) * (2 * radius + Math.abs(pivot));
  // Too close to project without clipping, so keep camera space.
  const close = distance - reach < NEAR + 1e-6;
  for (let i = 0, j = 0; i < count; i++, j += 3) {
    if (i === 8 && !close && stage.hidden()) return;
    const px = places[j], py = places[j + 1], pz = places[j + 2];
    let dx = px - x,
      dy = py - height,
      dz = pz - z;
    if (spin) {
      dx = spinC * px - spinS * py - x;
      dy = spinS * px + spinC * py - height;
    }
    if (lean) {
      // A spinning wheel and its fork share a rigid lean about
      // the axle. A shear here would stretch the tyre in bends.
      const localY = dy + height;
      dy = leanC * localY + leanS * pz - height + pitch * px;
      dz = leanC * pz - leanS * localY - z;
    } else if (tilt) {
      // Small-angle suspension rotation around the chassis centre.
      dx -= pitch * (dy + height - pivot);
      dz -= roll * (dy + height - pivot);
      dy += pitch * px + roll * pz;
    }
    const forward = -s * dx - c * dz;
    const u = c * dx - s * dz,
      v = -(sp * forward + cp * dy),
      d = cp * forward - sp * dy;
    if (close) {
      across[i] = u;
      down[i] = v;
      nearness[i] = d;
      continue;
    }
    const inv = 1 / d;
    across[i] = WIDTH / 2 + u * FOCAL * inv;
    down[i] = HEIGHT / 2 + v * FOCAL * inv;
    nearness[i] = inv;
    columns[i] = Math.min(WIDTH, Math.max(0, Math.ceil(across[i] - 0.5)));
    rows[i] = Math.min(HEIGHT, Math.max(0, Math.ceil(down[i] - 0.5)));
  }
  for (let index = 0; index < mesh.length; index++) {
    const from = starts[index], sides = starts[index + 1] - from;
    if (close) {
      drawClose(raster, mesh[index], corners, from, sides, surface);
      continue;
    }
    if (sides > 2) {
      // With no pixel centre between its corners, a face covers nothing.
      const first = corners[from];
      let wide = 0, tall = 0;
      for (let i = from + 1; i < from + sides; i++) {
        wide |= columns[corners[i]] ^ columns[first];
        tall |= rows[corners[i]] ^ rows[first];
      }
      if (!wide || !tall) continue;
    }
    const face = mesh[index];
    for (let i = 0; i < sides; i++) {
      const at = corners[from + i], p = face.points[i], q = points[i];
      const inv = nearness[at];
      q[0] = across[at];
      q[1] = down[at];
      q[2] = inv;
      q[3] = p[3] * inv;
      q[4] = p[4] * inv;
    }
    raster.polygon(points, sides, face, surface);
  }
}

// Whether the box around an actor, in the first eight corners, is off the
// screen or wholly behind the block.
export function covered(lens: Lens, tiles: Tiles) {
  const { width: WIDTH, height: HEIGHT } = lens, { farthest, across: tilesAcross } = tiles;
  const { across, down, nearness } = placed;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity, nearest = 0;
  for (let i = 0; i < 8; i++) {
    left = Math.min(left, across[i]);
    right = Math.max(right, across[i]);
    top = Math.min(top, down[i]);
    bottom = Math.max(bottom, down[i]);
    nearest = Math.max(nearest, nearness[i]);
  }
  // Leave room for roundoff on every side.
  if (right < -0.01 || left > WIDTH + 0.01 || bottom < -0.01 || top > HEIGHT + 0.01) return true;
  nearest *= 1.000001;
  const x0 = Math.max(0, left - 0.01) >> 3, x1 = Math.min(WIDTH - 1, right + 0.01) >> 3;
  const y0 = Math.max(0, top - 0.01) >> 3, y1 = Math.min(HEIGHT - 1, bottom + 0.01) >> 3;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) if (farthest[y * tilesAcross + x] < nearest) return false;
  return true;
}

// A face that may cross the near plane, its corners still in camera space.
function drawClose(
  raster: Raster, face: Face, corners: Uint16Array, from: number, sides: number, surface: number,
) {
  const { width: WIDTH, height: HEIGHT, focal: FOCAL } = raster.lens;
  const { across, down, nearness } = placed;
  let mask = 31, near = false;
  for (let i = 0; i < sides; i++) {
    const at = corners[from + i], p = face.points[i], q = scratch[i];
    const u = (q[0] = across[at]), v = (q[1] = down[at]), d = (q[2] = nearness[at]);
    q[3] = p[3];
    q[4] = p[4];
    if (d < NEAR) near = true;
    const w = (d * WIDTH) / (2 * FOCAL),
      h = (d * HEIGHT) / (2 * FOCAL);
    mask &= (u < -w ? 1 : 0) | (u > w ? 2 : 0) | (v < -h ? 4 : 0) | (v > h ? 8 : 0) | (d < NEAR ? 16 : 0);
  }
  if (!mask && (sides > 2 || !near)) raster.project(face, sides, near, surface);
}
