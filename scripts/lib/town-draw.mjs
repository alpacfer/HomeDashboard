// A plan of what `npm run town:build` made, four pixels to a metre and less if it is large:
// the quickest way to see a hedge that runs through a house.
import { writeFile } from 'node:fs/promises';
import { land } from '../../lib/street/land.ts';
import { rail } from '../../lib/street/town/rail.ts';
import { roads, TRACK, WALK } from '../../lib/street/town/roads.ts';
import { png } from './png.mjs';

export async function draw(file, { houses, streets, parking, hedges, drives, trees }, [x0, z0, x1, z1] = [-960, -960, -150, 200], scale = 1.6) {
  const width = Math.round((x1 - x0) * scale), height = Math.round((z1 - z0) * scale), data = new Uint8ClampedArray(width * height * 4);
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const h = land(x0 + i / scale, z0 + j / scale), ring = Math.abs(h - Math.round(h)) < 0.05 ? 20 : 0;
    data.set([190 + h * 4 - ring, 215 + h * 3 - ring, 170 + h * 3 - ring, 255], (j * width + i) * 4);
  }
  const fill = (points, colour) => {
    const p = points.map(([x, z]) => [(x - x0) * scale, (z - z0) * scale]), rows = p.map((q) => q[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...rows))); y <= Math.min(height - 1, Math.max(...rows)); y++) {
      const cut = [];
      p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (a[1] <= y + 0.5 !== b[1] <= y + 0.5) cut.push(a[0] + ((y + 0.5 - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); });
      cut.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cut.length; i += 2) for (let x = Math.max(0, Math.round(cut[i])); x < Math.min(width, cut[i + 1]); x++) data.set([...colour, 255], (y * width + x) * 4);
    }
  };
  const bar = (x, z, angle, length, half, colour) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    fill([[x + half * s, z - half * c], [x + length * c + half * s, z + length * s - half * c], [x + length * c - half * s, z + length * s + half * c], [x - half * s, z + half * c]], colour);
  };
  const rect = (o, colour) => bar(o.x - (o.w / 2) * Math.cos(o.angle), o.z - (o.w / 2) * Math.sin(o.angle), o.angle, o.w, o.d / 2, colour);
  for (const o of parking) rect(o, [200, 200, 212]);
  for (const o of streets) bar(o.x, o.z, o.angle, o.length, o.half, o.kind ? [170, 170, 176] : [120, 120, 130]);
  for (const o of Object.values(roads)) for (let i = 1; i < o.count; i++) for (const [half, colour] of [[o.half[i] + TRACK + WALK, [205, 200, 190]], [o.half[i] + TRACK, [130, 120, 130]], [o.half[i], [80, 80, 92]], [o.gap[i], [205, 200, 190]]])
    bar(o.x[i - 1], o.z[i - 1], Math.atan2(o.z[i] - o.z[i - 1], o.x[i] - o.x[i - 1]), 2.1, half, colour);
  for (let i = 1; i < rail.length; i++) bar(rail[i - 1][0], rail[i - 1][1], Math.atan2(rail[i][1] - rail[i - 1][1], rail[i][0] - rail[i - 1][0]), Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][1] - rail[i - 1][1]), 3.5, [170, 60, 60]);
  for (const o of drives) bar(o.x, o.z, o.angle, o.length, 1.4, [222, 212, 190]);
  const paint = [[150, 150, 150], [150, 120, 110], [70, 70, 90], [214, 120, 90], [190, 80, 60], [245, 240, 225], [220, 180, 90], [160, 90, 70], [90, 70, 70]];
  for (const o of houses) { rect(o, paint[o.style]); bar(o.x - (o.d / 2) * Math.sin(o.angle), o.z + (o.d / 2) * Math.cos(o.angle), o.angle, 1.5, 0.6, [255, 255, 255]); }
  for (const o of hedges) bar(o.x, o.z, o.angle, o.length, 0.45, o.kind < 3 ? [40, 110, 45] : [130, 80, 40]);
  for (const o of trees) bar(o.x - 1, o.z, 0, 2, 1, [[210, 90, 140], [30, 130, 40], [150, 200, 60], [10, 80, 40], [10, 90, 70], [60, 120, 40], [90, 140, 60]][o.kind]);
  await writeFile(file, png({ width, height, data }));
}
