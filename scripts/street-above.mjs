// The street from straight above, as a map: what the model has where, to lay beside an
// aerial picture or a plan of the place. Without perspective, so a metre is a metre
// everywhere, and with the roofs, or cut off below them. See docs/DEBUGGING.md.
//
//   npm run street:above -- "[-90,-125,40,10]"      from x, z to x, z
//   --scale 8        pixels a metre
//   --below 3        only what is lower than this above the ground: hedges, cars, paths
//   --bare           without the small things that only come in close by
//   --out file.png   defaults to screenshots/above.png
// North on the display is up, which is 31 degrees off the real one. No network or server.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { land } from '../lib/street/land.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { printHelp } from './lib/browser.mjs';
import { png } from './lib/png.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  scale: { type: 'string', default: '8' }, below: { type: 'string' }, bare: { type: 'boolean' },
  out: { type: 'string', default: 'screenshots/above.png' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help || !positionals.length) { await printHelp(import.meta.url); process.exit(0); }
const [x0, z0, x1, z1] = JSON.parse(positionals[0]), scale = Number(values.scale), below = values.below ? Number(values.below) : Infinity;
const width = Math.round((x1 - x0) * scale), height = Math.round((z1 - z0) * scale);
const data = new Uint8ClampedArray(width * height * 4), depth = new Float32Array(width * height).fill(-Infinity);

const home = neighbourhood(false), meshes = [home];
for (const layer of [home.beyond, ...(values.bare ? [] : home.close ?? [])]) {
  const { side, over } = layer;
  for (let j = Math.floor((z0 - over) / side); j <= Math.floor((z1 + over) / side); j++) for (let i = Math.floor((x0 - over) / side); i <= Math.floor((x1 + over) / side); i++) {
    if (!layer.holds(i, j)) continue;
    const steps = layer.build(i, j);
    let step = steps.next();
    while (!step.done) step = steps.next();
    meshes.push(step.value);
  }
}
for (const mesh of meshes) for (const { points, texture, colour, shade } of mesh) {
  if (points.length < 3 || Math.max(...points.map(([x, y, z]) => y - land(x, z))) > below) continue;
  const mean = texture.pixels.reduce((a, b) => a + b, 0) / texture.pixels.length / 16 || 1, light = Math.min(1.15, shade * mean);
  const paint = [(colour >> 16) & 255, (colour >> 8) & 255, colour & 255].map((v) => v * light);
  for (let k = 2; k < points.length; k++) {
    const [a, b, c] = [points[0], points[k - 1], points[k]].map(([x, y, z]) => [(x - x0) * scale - 0.5, (z - z0) * scale - 0.5, y]);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-6) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))); y <= Math.min(height - 1, Math.max(a[1], b[1], c[1])); y++)
      for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))); x <= Math.min(width - 1, Math.max(a[0], b[0], c[0])); x++) {
        const v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area, w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
        if (v < 0 || w < 0 || v + w > 1) continue;
        const at = y * width + x, high = a[2] + v * (b[2] - a[2]) + w * (c[2] - a[2]);
        if (high < depth[at]) continue;
        depth[at] = high;
        data.set([...paint, 255], at * 4);
      }
  }
}
mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, png({ width, height, data }));
console.log(values.out + ': ' + width + ' x ' + height + ', ' + meshes.reduce((n, m) => n + m.length, 0) + ' faces.');
