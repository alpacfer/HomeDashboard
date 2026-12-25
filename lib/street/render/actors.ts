// What stands or moves in front of the block: who is in view, and the drawing of
// one part of them. What has stood still for a while is kept in ./still.
import { EDGE, type Land } from '@/lib/street/land';
import { NEAR, type Lens } from './lens';
import type { Face, Ground, Instance, Mesh } from './mesh';
import type { Tiles } from './block';
import { facesOf, packOf, type Pack } from './pack';
import { CLIPPED, makeRoom, MIDDLES, OWN, PLAIN, ring, slots, type Raster } from './raster';
import { lie, settle } from './tilt';

// The numbers of a pose, in this order: x, y, z, angle, spin, pitch, roll, pivot.
export const POSE = 8;

// Everything in view, in the order it is drawn: every whole actor, then the
// parts of the assembled ones. The view has one and fills it anew every frame.
// The poses are copied out of the actors, once: the same field of twenty kinds
// of object is slow to read, and leaves a number behind every time.
export class Cast {
  count = 0;
  // The mesh to draw, which from afar is a simpler one.
  readonly meshes: Mesh[] = [];
  readonly packs: Pack[] = [];
  poses = new Float64Array(256 * POSE);
  // How far ahead it is.
  distances = new Float64Array(256);
  // Which actor it is, or is a part of, and whether all of that is at rest.
  units = new Int32Array(256);
  // Everybody from the nearest on, the parts of one together and in their own order: what is
  // drawn first is not painted over.
  order = new Int32Array(256);
  ranks = new Float64Array(256);
  rests = new Uint8Array(256);
  readonly parts: Instance[] = [];
  readonly owners: number[] = [];

  // Room for one more.
  grow() {
    const { poses, distances, units } = this, room = units.length * 2;
    (this.poses = new Float64Array(room * POSE)).set(poses);
    (this.distances = new Float64Array(room)).set(distances);
    (this.units = new Int32Array(room)).set(units);
    this.order = new Int32Array(room);
    this.ranks = new Float64Array(room);
    this.rests = new Uint8Array(room);
  }
}

// What the actors need of the view they are drawn into.
export type Stage = {
  readonly lens: Lens;
  readonly raster: Raster;
  readonly ground: Ground;
  // How high that ground lies, for everything that stands on it.
  readonly land: Land;
  // Whether the block covers the actor just placed: see `covered`.
  hidden(): boolean;
};

// From how many metres on somebody is drawn in their simpler form, ten pixels tall, unless the
// mesh says otherwise. As metres go at the full size: at half of it that is half as far, and
// through a long lens farther.
const SIMPLE = 72;
export function gather(stage: Stage, actors: Instance[], cast: Cast) {
  const { width: WIDTH, focal: FOCAL, zoom, tele, camera, cp, sp, halfX, halfY, planeX, planeY } = stage.lens;
  const { parts, owners, meshes, packs } = cast, whole = actors.length;
  const scale = (tele / zoom) ** 2, near = 42 ** 2 * scale, far = SIMPLE ** 2 * scale, { land, raster } = stage;
  // Who is out in the town is not seen through the haze, and the longest of them is a bus.
  const lost = raster.hazeStart + 31 / raster.shades.air.hazeRate + 12;
  let made = 0, count = 0, settled: Instance | undefined;
  for (let i = 0; i < whole + made; i++) {
    const item = i < whole ? actors[i] : parts[i - whole];
    let { x, z } = item, y = item.y + land(x, z);
    const rx = camera.x - x,
      rz = camera.z - z;
    let ahead = camera.s * rx + camera.c * rz, aside = Math.abs(camera.c * rx - camera.s * rz);
    let distance = ahead * cp + (camera.height - y) * sp;
    if (distance < -8 || (x < EDGE && distance > lost) || aside > (distance * WIDTH) / (2 * FOCAL) + 11) continue;
    if (item.assemble) {
      const away = rx * rx + rz * rz, own = item.assemble(stage.ground, away < near, away > far);
      for (let j = 0; j < own.length; j++) {
        parts[made] = own[j];
        owners[made++] = i;
      }
      continue;
    }
    let { mesh } = item;
    // Distant models only affect drawing. Physics and the camera still
    // follow the original actor, including its wheels and steering.
    const away = rx * rx + rz * rz;
    while (mesh.distant && away > (mesh.until === undefined ? far : mesh.until * mesh.until * scale)) mesh = mesh.distant;
    if (!mesh.length) continue;
    const { angle, spin = 0, pivot = 0.54 } = item, pack = packOf(mesh), owner = i < whole ? item : actors[owners[i - whole]];
    let { pitch = 0, roll = 0 } = item;
    const vehicle = owner.aboard ?? owner, { axles } = vehicle;
    if (axles) {
      // The parts of one come one after another.
      if (vehicle !== settled) settle(land, (settled = vehicle), axles);
      const { east, south } = lie, over = item.y - lie.y + pivot, c = Math.cos(angle), s = Math.sin(angle);
      y = item.y + lie.ground + east * (x - lie.x) + south * (z - lie.z);
      x -= east * over;
      z -= south * over;
      pitch += east * c + south * s;
      if (lie.leans) roll += south * c - east * s;
      const u = camera.x - x, v = camera.z - z;
      ahead = camera.s * u + camera.c * v;
      aside = Math.abs(camera.c * u - camera.s * v);
      distance = ahead * cp + (camera.height - y) * sp;
    }
    const size = reachOf(pack.radius, pitch, roll, pivot), vertical = sp * ahead + cp * (y - camera.height);
    if (distance + size < NEAR || aside > distance * halfX + size * planeX || Math.abs(vertical) > distance * halfY + size * planeY) continue;
    if (count === cast.units.length) cast.grow();
    const { poses } = cast, k = count * POSE;
    poses[k] = x;
    poses[k + 1] = y;
    poses[k + 2] = z;
    poses[k + 3] = angle;
    poses[k + 4] = spin;
    poses[k + 5] = pitch;
    poses[k + 6] = roll;
    poses[k + 7] = pivot;
    meshes[count] = mesh;
    packs[count] = pack;
    cast.distances[count] = distance;
    cast.units[count++] = i < whole ? i : owners[i - whole];
  }
  cast.count = count;
  // How far whole actors are is known by the first part of each. Few change places from one
  // to the next, so each is let down to where it belongs.
  const { order, ranks, units, distances } = cast;
  for (let i = 0, first = 0; i < count; i++) {
    if (units[i] !== units[first]) first = i;
    ranks[i] = distances[first];
    let j = i;
    for (; j && ranks[order[j - 1]] > ranks[i]; j--) order[j] = order[j - 1];
    order[j] = i;
  }
}

// How far from its middle any corner of a mesh can be that is tilted like this.
const reachOf = (radius: number, pitch: number, roll: number, pivot: number) =>
  radius + (Math.abs(pitch) + Math.abs(roll)) * (2 * radius + Math.abs(pivot));

// How the actor being drawn is turned, and what it is seen through. `place`
// reads it back for every group of corners.
const frame = new Float64Array(19);
let tilted = false, close = false;
// The rectangle the box around it covers, and its nearest point: see `covered`.
const bounds = new Float64Array(5);

function pose(raster: Raster, poses: Float64Array, k: number) {
  const { width, height, focal, camera, cp, sp } = raster.lens;
  const x = poses[k], y = poses[k + 1], z = poses[k + 2], angle = poses[k + 3], spin = poses[k + 4];
  const pitch = poses[k + 5], roll = poses[k + 6], pivot = poses[k + 7];
  const lean = pivot === 0 ? roll : 0;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const rx = camera.x - x, rz = camera.z - z;
  // The camera, as the actor sees it.
  frame[0] = rx * cos + rz * sin;
  frame[1] = camera.height - y;
  frame[2] = rz * cos - rx * sin;
  frame[3] = camera.c * cos - camera.s * sin;
  frame[4] = camera.s * cos + camera.c * sin;
  frame[5] = cp;
  frame[6] = sp;
  frame[7] = width / 2;
  frame[8] = height / 2;
  frame[9] = focal;
  frame[10] = raster.hazeStart;
  frame[11] = raster.shades.air.hazeRate;
  frame[12] = spin ? Math.cos(spin) : 1;
  frame[13] = spin ? Math.sin(spin) : 0;
  frame[14] = pitch;
  frame[15] = lean ? 0 : roll;
  frame[16] = pivot;
  frame[17] = lean ? Math.cos(lean) : 1;
  frame[18] = lean ? Math.sin(lean) : 0;
  tilted = !!(spin || pitch || roll);
}

// Turn some corners of the actor into slots: onto the screen, or into camera
// space when it is close enough to be clipped.
function place(places: Float64Array, first: number, last: number, slot: number) {
  const { x: across, y: down, w: nearness, haze, cell } = slots;
  const x = frame[0], height = frame[1], z = frame[2], c = frame[3], s = frame[4], cp = frame[5], sp = frame[6];
  const midX = frame[7], midY = frame[8], FOCAL = frame[9], start = frame[10], rate = frame[11];
  const WIDTH = midX * 2, HEIGHT = midY * 2;
  for (let i = first, j = first * 3, at = slot; i < last; i++, j += 3, at++) {
    const px = places[j], py = places[j + 1], pz = places[j + 2];
    let dx = px - x,
      dy = py - height,
      dz = pz - z;
    if (tilted) {
      const spinC = frame[12], spinS = frame[13], pitch = frame[14], roll = frame[15], leanC = frame[17], leanS = frame[18];
      // How far ahead of the axle it has come by spinning.
      let front = px;
      if (spinS || spinC !== 1) {
        front = spinC * px - spinS * py;
        dx = front - x;
        dy = spinS * px + spinC * py - height;
      }
      if (leanS) {
        // A spinning wheel and its fork share a rigid lean about
        // the axle. A shear here would stretch the tyre in bends.
        const localY = dy + height;
        const above = leanC * localY + leanS * pz;
        dx -= pitch * above;
        dy = above - height + pitch * front;
        dz = leanC * pz - leanS * localY - z;
      } else {
        // Small-angle suspension rotation around the chassis centre.
        const above = dy + height - frame[16];
        dx -= pitch * above;
        dz -= roll * above;
        dy += pitch * front + roll * pz;
      }
    }
    const forward = -s * dx - c * dz;
    const u = c * dx - s * dz,
      v = -(sp * forward + cp * dy),
      d = cp * forward - sp * dy;
    if (close) {
      across[at] = u;
      down[at] = v;
      nearness[at] = d;
      continue;
    }
    const inv = 1 / d, column = midX + u * FOCAL * inv, row = midY + v * FOCAL * inv;
    across[at] = column;
    down[at] = row;
    nearness[at] = inv;
    haze[at] = (d - start) * rate;
    cell[at] = (Math.min(HEIGHT, Math.max(0, Math.ceil(row - 0.5))) << 16) | Math.min(WIDTH, Math.max(0, Math.ceil(column - 0.5)));
  }
}

// Whether two places on the screen have no pixel centre between them, across or
// down, so that nothing between them shows.
function between(left: number, right: number, size: number) {
  return Math.max(0, Math.ceil(left - 0.5)) >= Math.min(size, Math.ceil(right - 0.5));
}

// Note the rows and columns of what has just been measured.
function touch({ lens: { width: WIDTH, height: HEIGHT }, lefts, rights }: Raster) {
  const left = Math.max(0, Math.floor(bounds[0] - 0.01)) | 0, right = Math.min(WIDTH, Math.floor(bounds[1] + 0.01) + 1) | 0;
  const top = Math.max(0, Math.floor(bounds[2] - 0.01)) | 0, bottom = Math.min(HEIGHT, Math.floor(bounds[3] + 0.01) + 1) | 0;
  for (let row = top; row < bottom; row++) {
    if (left < lefts[row]) lefts[row] = left;
    if (right > rights[row]) rights[row] = right;
  }
}

// Draw one part of the cast, and mark its pixels as those of an actor or as PLAIN.
export function drawActor(stage: Stage, raster: Raster, cast: Cast, index: number, surface = raster.actor) {
  const { width: WIDTH, height: HEIGHT, focal: FOCAL, halfX, halfY, planeX, planeY } = raster.lens;
  const mesh = cast.meshes[index], pack = cast.packs[index], { poses } = cast, k = index * POSE;
  const { radius } = pack, stretch = Math.abs(poses[k + 5]) + Math.abs(poses[k + 6]);
  // Whether any of it is too close to project without clipping.
  const reach = reachOf(radius, poses[k + 5], poses[k + 6], poses[k + 7]);
  close = cast.distances[index] - reach < NEAR + 1e-6;
  pose(raster, poses, k);
  if (!close) {
    place(pack.box, 0, 8, OWN);
    measure();
    if (stage.hidden()) return;
    if (surface !== PLAIN) touch(raster);
  } else {
    // No box to go by. `drawClose` says where each face of it landed, because half a
    // bus is no reason to look for light on the whole screen.
    bounds[0] = bounds[2] = Infinity;
    bounds[1] = bounds[3] = -Infinity;
  }
  const faces = (pack.faces ??= facesOf(mesh));
  const { groups, middles, radii, firstCorner, firstFace, places, corners, starts, inks, levels, plain, flat, outs, floors } = faces;
  makeRoom(MIDDLES + groups);
  const { x, y, w, u, v, haze, cell } = slots, { shades } = raster, own = OWN, round = ring;
  place(middles, 0, groups, MIDDLES);
  // How high the camera is as the actor has it, tilted as that is: whether it could look into
  // an underside. One that is turned on its side has it anywhere.
  const pitch = frame[14], roll = frame[15], bent = pitch * pitch + roll * roll;
  const above = frame[13] || frame[18] ? -Infinity : (frame[1] - pitch * frame[0] - roll * frame[2] + bent * frame[16]) / (1 + bent) - 0.05;
  for (let group = 0; group < groups; group++) {
    const at = MIDDLES + group, size = radii[group] * (1 + stretch);
    if (close) {
      const d = w[at];
      if (d + size < NEAR || Math.abs(x[at]) > d * halfX + size * planeX || Math.abs(y[at]) > d * halfY + size * planeY) continue;
    } else {
      const part = size * w[at];
      // Up to a quarter of the way to the camera, no corner is further from the
      // middle on the screen than this. Room for roundoff on every side.
      if (part < 0.25) {
        const col = x[at], row = y[at], far = part * (1 + 1.34 * part);
        const wide = far * (FOCAL + Math.abs(col - WIDTH / 2)) + 1e-6, tall = far * (FOCAL + Math.abs(row - HEIGHT / 2)) + 1e-6;
        if (between(col - wide, col + wide, WIDTH) || between(row - tall, row + tall, HEIGHT)) continue;
      }
    }
    place(places, firstCorner[group], firstCorner[group + 1], own);
    const solid = floors[group] <= above;
    for (let index = firstFace[group], last = firstFace[group + 1]; index < last; index++) {
      const from = starts[index], sides = starts[index + 1] - from;
      if (solid && averted(corners[from], corners[from + 1], corners[from + 2], outs[index])) continue;
      if (close) {
        drawClose(raster, mesh[index], corners, from, sides, shades.of(inks[index]), surface);
        continue;
      }
      const a = corners[from];
      if (sides === 2) {
        raster.wire(a, corners[from + 1], shades.of(inks[index]), surface);
        continue;
      }
      // With no pixel centre between its corners, a face covers nothing.
      const first = cell[a];
      let spread = 0;
      for (let i = from + 1; i < from + sides; i++) spread |= cell[corners[i]] ^ first;
      if (!(spread & 0xffff) || !(spread >>> 16)) continue;
      if (plain[index]) {
        const ramp = shades.of(inks[index]), level = levels[index];
        round[0] = a;
        if (flat[index]) {
          for (let i = 1; i < sides; i++) round[i] = corners[from + i];
          raster.fill(sides, ramp, level, surface);
        } else for (let i = 2; i < sides; i++) {
          round[1] = corners[from + i - 1];
          round[2] = corners[from + i];
          raster.fill(3, ramp, level, surface);
        }
        continue;
      }
      const face = mesh[index];
      for (let i = 0; i < sides; i++) {
        const at = corners[from + i], p = face.points[i], inv = w[at];
        x[i] = x[at];
        y[i] = y[at];
        w[i] = inv;
        u[i] = p[3] * inv;
        v[i] = p[4] * inv;
        haze[i] = haze[at];
      }
      raster.polygon(0, sides, face, shades.of(inks[index]), surface);
    }
  }
  if (close && surface !== PLAIN && bounds[0] <= bounds[1]) touch(raster);
}

// Whether a face looks away from the camera, by which way round three of its corners go on
// the screen, or would if they are too near to be there.
function averted(a: number, b: number, c: number, out: number) {
  const { x, y, w } = slots;
  if (!close) return out * ((x[b] - x[a]) * (y[c] - y[a]) - (y[b] - y[a]) * (x[c] - x[a])) > 0;
  return out * (x[a] * (y[b] * w[c] - w[b] * y[c]) + y[a] * (w[b] * x[c] - x[b] * w[c]) + w[a] * (x[b] * y[c] - y[b] * x[c])) > 0;
}

function measure() {
  const { x, y, w } = slots;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity, nearest = 0;
  for (let i = OWN; i < OWN + 8; i++) {
    left = Math.min(left, x[i]);
    right = Math.max(right, x[i]);
    top = Math.min(top, y[i]);
    bottom = Math.max(bottom, y[i]);
    nearest = Math.max(nearest, w[i]);
  }
  bounds[0] = left;
  bounds[1] = right;
  bounds[2] = top;
  bounds[3] = bottom;
  bounds[4] = nearest;
}

// Whether the box around an actor is off the screen or wholly behind the block.
export function covered(lens: Lens, tiles: Pick<Tiles, 'farthest' | 'across'>) {
  const { width: WIDTH, height: HEIGHT } = lens, { farthest, across: tilesAcross } = tiles;
  const left = bounds[0], right = bounds[1], top = bounds[2], bottom = bounds[3];
  // Leave room for roundoff on every side.
  if (right < -0.01 || left > WIDTH + 0.01 || bottom < -0.01 || top > HEIGHT + 0.01) return true;
  const nearest = bounds[4] * 1.000001;
  const x0 = Math.max(0, left - 0.01) >> 3, x1 = Math.min(WIDTH - 1, right + 0.01) >> 3;
  const y0 = Math.max(0, top - 0.01) >> 3, y1 = Math.min(HEIGHT - 1, bottom + 0.01) >> 3;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) if (farthest[y * tilesAcross + x] < nearest) return false;
  return true;
}

// A face that may cross the near plane, its corners still in camera space. Widens the
// bounds to where it lands.
function drawClose(
  raster: Raster, face: Face, corners: Uint8Array, from: number, sides: number, ramp: Uint32Array, surface: number,
) {
  const { x, y, w, u, v } = slots, { halfX, halfY } = raster.lens;
  let mask = 31, near = false;
  for (let i = 0; i < sides; i++) {
    const at = corners[from + i], p = face.points[i];
    const across = (x[i] = x[at]), down = (y[i] = y[at]), d = (w[i] = w[at]);
    u[i] = p[3];
    v[i] = p[4];
    if (d < NEAR) near = true;
    const wide = d * halfX, tall = d * halfY;
    mask &= (across < -wide ? 1 : 0) | (across > wide ? 2 : 0) | (down < -tall ? 4 : 0) | (down > tall ? 8 : 0) |
      (d < NEAR ? 16 : 0);
  }
  if (mask || (sides < 3 && near)) return;
  const first = near ? CLIPPED : 0, end = first + raster.project(face, sides, near, ramp, surface);
  for (let i = first; i < end; i++) {
    bounds[0] = Math.min(bounds[0], x[i]);
    bounds[1] = Math.max(bounds[1], x[i]);
    bounds[2] = Math.min(bounds[2], y[i]);
    bounds[3] = Math.max(bounds[3], y[i]);
  }
}
