// Makes lib/street/town/map.ts: the houses, gardens, trees, side streets and the lie of
// the land along the way from the square to the Lidl in Vangede.
//
// `npm run town:build` asks OpenStreetMap what stands there and Mapterhorn how high the
// ground is, once: the answers are kept in .cache/town/, and `--refresh` asks again. All
// the thinking is done here, on a computer that has the time for it. Which side of a house
// faces the street, where a hedge can run and a tree can stand, how the ground is best cut
// into triangles: the display only reads the answer. Nothing is fetched while it runs.
//
//   --refresh   Ask the servers again. They are public and free: once is enough.
//   --draw <f>  Also draw a plan of the result, as a PNG.
//
// © OpenStreetMap contributors (ODbL), © Mapterhorn (terrain of Denmark).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { printHelp } from './lib/browser.mjs';
import { barriers, buildings, lots, sideStreets, trees } from './lib/town-plots.mjs';
import { terrain } from './lib/town-terrain.mjs';
import { write } from './lib/town-code.mjs';
import { AREA, toWorld } from './lib/town-place.mjs';

const { values } = parseArgs({ options: { refresh: { type: 'boolean' }, draw: { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
if (values.help) { await printHelp(import.meta.url); process.exit(0); }

const CACHE = '.cache/town', FILE = 'lib/street/town/map.ts';
await mkdir(CACHE, { recursive: true });
// What was asked before, or a new answer.
async function kept(name, ask) {
  const path = CACHE + '/' + name;
  if (!values.refresh) try { return await readFile(path); } catch { /* not asked yet */ }
  const response = await ask(AbortSignal.timeout(120_000));
  if (!response.ok) throw new Error(name + ': ' + response.status);
  const data = Buffer.from(await response.arrayBuffer());
  await writeFile(path, data);
  return data;
}

const kinds = ['building', 'highway', 'landuse', 'leisure', 'natural', 'amenity', 'barrier', 'railway'];
const query = '[out:json][timeout:90];(' + kinds.map((k) => 'way["' + k + '"](' + AREA + ');').join('') +
  ['natural"="tree', 'highway', 'shop'].map((k) => 'node["' + k + '"](' + AREA + ');').join('') + ');out tags geom;';
const answer = await kept('area.json', (signal) => fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', signal, headers: { 'User-Agent': 'street-map-extract/1.0' }, body: new URLSearchParams({ data: query }),
}));
const elements = JSON.parse(answer).elements.map((e) => ({
  id: e.id, type: e.type, tags: e.tags ?? {}, line: (e.geometry ?? [e]).filter((p) => p && p.lat !== undefined).map((p) => toWorld(p.lat, p.lon)),
})).filter((e) => e.line.length);

const ground = await terrain((x, y, z) => kept(z + '-' + x + '-' + y + '.webp', (signal) =>
  fetch('https://tiles.mapterhorn.com/' + z + '/' + x + '/' + y + '.webp', { signal, headers: { 'User-Agent': 'street-map-extract/1.0' } })));
const houses = buildings(elements), streets = sideStreets(elements), parking = lots(elements);
const gardens = JSON.parse(await readFile('data/street-gardens.json'));
const { hedges, drives } = barriers(elements, houses, streets, parking, gardens);
const woods = trees(elements, houses, streets, parking, hedges, drives, gardens);

const text = write({ ground, houses, streets, parking, hedges, drives, trees: woods });
await writeFile(FILE, text);
const count = (list) => Object.entries(list).map(([name, all]) => all.length + ' ' + name).join(', ');
console.log(FILE + ': ' + Math.round(text.length / 1024) + ' kB, ' + count({ houses, streets, parking, hedges, drives, trees: woods }));
console.log('The ground is ' + ground.error.toFixed(2) + ' m off the scan on the roads, on average, and ' + ground.worst.toFixed(2) + ' m at worst.');
if (values.draw) await (await import('./lib/town-draw.mjs')).draw(values.draw, { houses, streets, parking, hedges, drives, trees: woods });
