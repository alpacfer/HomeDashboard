// What headlights light up at night: a short fan on the road ahead of each
// vehicle, over the finished picture. Only the rows and columns that the fan
// covers are looked at, and it falls on whatever stands in it.
import { CLIMB, CREASE, EDGE, FALL, TOP, flat, type Land } from '@/lib/street/land';
import { NEAR, type Lens } from './lens';
import type { Instance } from './mesh';

// How far the light reaches, half its width at the lamps, how much wider it is
// for every metre, and how far away a vehicle still has any.
const REACH = 11, LAMPS = 0.85, SPREAD = 0.2, AWAY = 95;
// How far to either side of a vehicle the slope that it is on is measured.
const SPAN = 4;
// Less light than this is too little to see.
const FAINT = 0.03;
// The corners of the fan, seen from the camera: to the right, up and ahead. Two
// more of each for the corners made where the fan passes behind the camera.
const near = { side: new Float64Array(4), up: new Float64Array(4), d: new Float64Array(4) };
const u = new Float64Array(6), v = new Float64Array(6);
// The road under the vehicle: how high, and how much it rises for a metre in x and z.
const road = { y: 0, x: 0, z: 0 };

// The fan of one vehicle on the screen, `reach` metres long, into `u` and `v`. Says
// how many corners.
function outline(lens: Lens, { x, z, angle }: Instance, nose: number, reach: number) {
  const { width, height, focal, camera, cp, sp } = lens, { side, up, d } = near;
  const c = Math.cos(angle), s = Math.sin(angle);
  for (let i = 0; i < 4; i++) {
    const far = i === 1 || i === 2, a = nose + (far ? reach : 0);
    const b = (i < 2 ? -1 : 1) * (LAMPS + (far ? reach * SPREAD : 0));
    const px = a * c - b * s, pz = a * s + b * c;
    const dx = x + px - camera.x, dz = z + pz - camera.z, dy = road.y + road.x * px + road.z * pz - camera.height;
    const f = -camera.s * dx - camera.c * dz;
    side[i] = camera.c * dx - camera.s * dz;
    d[i] = cp * f - sp * dy;
    up[i] = sp * f + cp * dy;
  }
  let n = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    if (d[i] >= NEAR) {
      u[n] = width / 2 + (focal * side[i]) / d[i];
      v[n++] = height / 2 - (focal * up[i]) / d[i];
    }
    if (d[i] >= NEAR === d[j] >= NEAR) continue;
    const t = (NEAR - d[i]) / (d[j] - d[i]);
    u[n] = width / 2 + (focal * (side[i] + t * (side[j] - side[i]))) / NEAR;
    v[n++] = height / 2 - (focal * (up[i] + t * (up[j] - up[i]))) / NEAR;
  }
  return n;
}

export function headlights(
  lens: Lens, pixels: Uint32Array, depth: Float32Array, actors: readonly Instance[], land: Land = flat,
) {
  const { width, height, focal, sideRay, camera, cp, sp } = lens;
  for (let k = 0; k < actors.length; k++) {
    const actor = actors[k], nose = actor.mesh.beams;
    if (!nose || actor.broken) continue;
    const { x, y, z, angle } = actor;
    const rx = x - camera.x, rz = z - camera.z, ahead = -camera.s * rx - camera.c * rz;
    if (ahead < -nose - REACH || ahead > AWAY) continue;
    road.y = y + land(x, z);
    road.x = land !== flat && x < CREASE ? FALL : 0;
    road.z = land !== flat && z < TOP ? CLIMB : 0;
    if (land !== flat && x < EDGE) {
      // Out in the town it is another slope every so many metres.
      road.x = (land(x + SPAN, z) - land(x - SPAN, z)) / (2 * SPAN);
      road.z = (land(x, z + SPAN) - land(x, z - SPAN)) / (2 * SPAN);
    }
    // It goes no further than there is light to see. The last two metres of every fan
    // are too faint, and of a car that comes this way they fill most of the screen.
    const strength = Math.min(1, (AWAY - ahead) / 40);
    if (strength <= FAINT) continue;
    const reach = REACH * (1 - Math.sqrt(FAINT / strength));
    const n = outline(lens, actor, nose, reach);
    if (n < 3) continue;
    let top = Infinity, bottom = -Infinity, west = Infinity, east = -Infinity;
    for (let i = 0; i < n; i++) {
      top = Math.min(top, v[i]);
      bottom = Math.max(bottom, v[i]);
      west = Math.min(west, u[i]);
      east = Math.max(east, u[i]);
    }
    if (east < 0.5 || west > width - 0.5) continue;
    const c = Math.cos(angle), s = Math.sin(angle);
    // The camera's bearing and the vehicle's, as one turn.
    const along = camera.c * c - camera.s * s, across = camera.s * c + camera.c * s;
    const a0 = -rx * c - rz * s - nose, b0 = rx * s - rz * c;
    const over0 = camera.height - road.y + road.x * rx + road.z * rz, overRay = road.z * camera.s - road.x * camera.c;
    for (let row = Math.max(0, Math.ceil(top - 0.5)); row < Math.min(height, bottom - 0.5); row++) {
      // Where this row enters the fan and leaves it.
      const at = row + 0.5;
      let left = Infinity, right = -Infinity;
      for (let i = 0; i < n; i++) {
        const j = i + 1 === n ? 0 : i + 1;
        if (v[i] <= at === v[j] <= at) continue;
        const cross = u[i] + ((at - v[i]) * (u[j] - u[i])) / (v[j] - v[i]);
        left = Math.min(left, cross);
        right = Math.max(right, cross);
      }
      const vy = (at - height / 2) / focal, forward = cp - sp * vy;
      const aRow = -forward * across, bRow = -forward * along;
      const overRow = forward * (road.x * camera.s + road.z * camera.c) - sp - cp * vy;
      const end = Math.min(width, right - 0.5);
      for (let col = Math.max(0, Math.ceil(left - 0.5)), i = row * width + col; col < end; col++, i++) {
        const inv = depth[i], ray = sideRay[col];
        if (inv < 0.006) continue;
        // How far ahead of the lamps and to the side of them, how wide the fan is there,
        // and how far above the road. All four times the nearness: that is enough to
        // turn down the half that has no light, and a division is the dearest thing
        // that the stick's processor can be asked for.
        const a = a0 * inv + aRow + ray * along;
        if (a < 0 || a > reach * inv) continue;
        const b = b0 * inv + bRow - ray * across, wide = LAMPS * inv + a * SPREAD;
        if (b >= wide || b <= -wide) continue;
        const over = over0 * inv + overRow + ray * overRay;
        if (over > 1.1 * inv || over < -0.6 * inv) continue;
        // One division for the two that are needed.
        const both = 1 / (inv * wide), metres = a * wide * both, off = b * inv * both;
        const rim = (1 - off * off) * 1.6, fall = 1 - metres * (1 / REACH);
        const light = strength * fall * fall * (metres < 0.65 ? 0.35 + metres : 1) * (rim < 1 ? rim : 1);
        if (light < FAINT) continue;
        // `streetColour`, written out, as in ./lamps.
        const p = pixels[i] | 0, r = p & 255, g = (p >> 8) & 255, blue = (p >> 16) & 255;
        const r2 = (r + (r * 1.1 + 52) * light + 4) | 0, g2 = (g + (g * 0.95 + 44) * light + 4) | 0, b2 = (blue + (blue * 0.5 + 18) * light + 4) | 0;
        pixels[i] = 0xff000000 | (b2 > 255 ? 248 : b2 & 248) << 16 | (g2 > 255 ? 248 : g2 & 248) << 8 | (r2 > 255 ? 248 : r2 & 248);
      }
    }
  }
}
