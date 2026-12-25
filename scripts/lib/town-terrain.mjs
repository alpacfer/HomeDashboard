// The lie of the land west of the square, as heights on a coarse grid: the corners of the
// triangles that the ground is drawn with, set so that these lie as near to the laser scan
// as they can, and nearest of all on the roads. Part of `npm run town:build`.
import { GRID, home, ROWS, COLUMNS, EDGE, NORTH } from '../../lib/street/land.ts';
import { roads } from '../../lib/street/town/roads.ts';
import { CUTTING, rail } from '../../lib/street/town/rail.ts';
import { toLine, toMap } from './town-place.mjs';

const ZOOM = 16, SIZE = 512, WORLD = 2 ** ZOOM * SIZE;
// The scan's height of the sea there, below the crossing on the square.
const SEA = 25.522;

export async function terrain(fetched) {
  const { default: sharp } = await import('sharp').catch(() => { throw new Error('This needs `sharp`, which comes with Next.js: run npm ci.'); });
  const pictures = new Map();
  const cell = async (px, py) => {
    const x = Math.floor(px / SIZE), y = Math.floor(py / SIZE), key = x + '/' + y;
    if (!pictures.has(key)) pictures.set(key, sharp(await fetched(x, y, ZOOM)).removeAlpha().raw().toBuffer().catch(() => null));
    const data = await pictures.get(key), i = ((py - y * SIZE) * SIZE + px - x * SIZE) * 3;
    return data ? data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768 - SEA : NaN;
  };
  const scan = async (x, z) => {
    const [lat, lon] = toMap(x, z), u = ((lon + 180) / 360) * WORLD - 0.5, v = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * WORLD - 0.5;
    const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
    const [a, b, c, d] = [await cell(i, j), await cell(i + 1, j), await cell(i, j + 1), await cell(i + 1, j + 1)];
    return (a * (1 - f) + b * f) * (1 - g) + (c * (1 - f) + d * f) * g;
  };
  // The cutting of the railway is not the lie of the land: from one brink to the other.
  const lie = async (x, z) => {
    if (z < CUTTING.from + 20 && z > CUTTING.to - 40) {
      const { away, at } = toLine(rail, x, z);
      if (away < 27) {
        const [p, q] = [toLine(rail, at[0] - 6, at[1] - 12).at, toLine(rail, at[0] + 6, at[1] + 12).at], long = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const u = (q[0] - p[0]) / long, v = (q[1] - p[1]) / long, side = (x - at[0]) * v - (z - at[1]) * u;
        const [low, high] = [await scan(at[0] - 29 * v, at[1] + 29 * u), await scan(at[0] + 29 * v, at[1] - 29 * u)];
        return low + ((high - low) * (side + 29)) / 58;
      }
    }
    return scan(x, z);
  };

  const heights = new Float64Array(ROWS * COLUMNS), weight = new Float64Array(ROWS * COLUMNS);
  // Every place of which the height is asked, with the three corners of its triangle.
  const samples = [];
  const ask = async (x, z, share) => {
    const h = await lie(x, z);
    if (!Number.isFinite(h)) return;
    const u = x / GRID - (EDGE / GRID - COLUMNS + 1), v = (z - NORTH) / GRID, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
    if (i < 0 || j < 0 || i >= COLUMNS - 1 || j >= ROWS - 1) return;
    const at = j * COLUMNS + i, corners = f > g ? [[at, 1 - f], [at + 1, f - g], [at + COLUMNS + 1, g]] : [[at, 1 - g], [at + COLUMNS, g - f], [at + COLUMNS + 1, f]];
    samples.push({ h, share, corners, x, z });
    for (const [k, w] of corners) { heights[k] += h * w; weight[k] += w; }
  };
  const west = EDGE - GRID * (COLUMNS - 1);
  for (let x = west + 4; x < EDGE; x += 8) for (let z = NORTH + 4; z < NORTH + GRID * (ROWS - 1); z += 8) await ask(x, z, 1);
  for (const road of Object.values(roads)) for (let i = 0; i < road.count; i++)
    for (const off of [-6, 0, 6]) await ask(road.x[i] - off * road.s[i], road.z[i] + off * road.c[i], 5);
  // Along the eastern edge the ground is that of the square. Where the scan does not reach,
  // it goes on level.
  const fixed = (k) => k % COLUMNS === COLUMNS - 1;
  for (let k = 0; k < heights.length; k++) heights[k] = fixed(k) ? home(EDGE, NORTH + GRID * Math.floor(k / COLUMNS)) : weight[k] > 0.2 ? heights[k] / weight[k] : NaN;
  for (let round = 0; round < 60; round++) for (let k = 0; k < heights.length; k++) if (Number.isNaN(heights[k])) {
    const near = [k - 1, k + 1, k - COLUMNS, k + COLUMNS].map((n) => heights[n]).filter(Number.isFinite);
    if (near.length) heights[k] = near.reduce((a, b) => a + b) / near.length;
  }
  // Each sample pulls the corners of its triangle a little its way, over and over.
  for (let round = 0; round < 400; round++) {
    const pull = new Float64Array(heights.length), all = new Float64Array(heights.length).fill(0.4);
    for (const { h, share, corners } of samples) {
      const [[a, u], [b, v], [c, w]] = corners, off = h - heights[a] * u - heights[b] * v - heights[c] * w;
      for (const [k, part] of corners) { pull[k] += share * part * off; all[k] += share * part; }
    }
    for (let k = 0; k < heights.length; k++) if (!fixed(k)) heights[k] += (1.4 * pull[k]) / all[k];
  }
  let sum = 0, worst = 0, n = 0;
  for (const { h, share, corners } of samples) if (share > 1) {
    const off = Math.abs(h - corners.reduce((y, [k, w]) => y + heights[k] * w, 0));
    sum += off; n++; worst = Math.max(worst, off);
  }
  return { heights, error: sum / n, worst };
}
