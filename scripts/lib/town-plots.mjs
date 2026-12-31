// What stands along the way to the Lidl, made out of the map: which way a house looks, what
// kind it is likely to be, where its hedge runs and where there is room for a tree. The map
// has the outlines and the streets. The rest is made up, but always the same for the same
// place, and never where something else is. Part of `npm run town:build`.
import { fences, leaves, styles } from '../../lib/street/town/tiles.ts';
import { EDGE } from '../../lib/street/land.ts';
import { brinkAt, locate, rail, spotAt } from '../../lib/street/town/rail.ts';
import { roads, TRACK, WALK } from '../../lib/street/town/roads.ts';
import { byRail, chance, inTown, known, measured, ofSquare, road, special, taken, toLine } from './town-place.mjs';

const area = (line) => Math.abs(line.reduce((sum, [x, z], i) => { const [u, v] = line[(i + 1) % line.length]; return sum + x * v - u * z; }, 0)) / 2;
const middle = (line) => { const n = line.length - 1; return [line.slice(0, n).reduce((s, p) => s + p[0], 0) / n, line.slice(0, n).reduce((s, p) => s + p[1], 0) / n]; };
// The smallest rectangle round an outline.
function box(line, angle) {
  const fit = (a) => {
    const c = Math.cos(a), s = Math.sin(a), u = line.map(([x, z]) => x * c + z * s), v = line.map(([x, z]) => z * c - x * s);
    const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)], p = (u0 + u1) / 2, q = (v0 + v1) / 2;
    return { x: p * c - q * s, z: p * s + q * c, w: u1 - u0, d: v1 - v0, angle: a, size: (u1 - u0) * (v1 - v0) };
  };
  if (angle !== undefined) return fit(angle);
  let best;
  for (let i = 1; i < line.length; i++) {
    const one = fit(Math.atan2(line[i][1] - line[i - 1][1], line[i][0] - line[i - 1][0]));
    if (!best || one.size < best.size) best = one;
  }
  return best;
}
// The part of an outline between two lines across its length.
function slice(line, { c, s }, from, to) {
  for (const [at, side] of [[from, 1], [to, -1]]) {
    const part = [];
    for (let i = 0; i < line.length; i++) {
      const a = line[i], b = line[(i + 1) % line.length], p = (a[0] * c + a[1] * s - at) * side, q = (b[0] * c + b[1] * s - at) * side;
      if (p >= 0) part.push(a);
      if (p * q < 0) part.push([a[0] + ((b[0] - a[0]) * p) / (p - q), a[1] + ((b[1] - a[1]) * p) / (p - q)]);
    }
    line = part;
  }
  return line;
}

const cornersOf = (r) => {
  const c = Math.cos(r.angle), s = Math.sin(r.angle);
  return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([u, v]) => [r.x + (u * r.w * c) / 2 - (v * r.d * s) / 2, r.z + (u * r.w * s) / 2 + (v * r.d * c) / 2]);
};
// How far into the slopes of the railway a place is, with a little room.
const into = (x, z) => {
  const { d, off } = locate(x, z);
  return brinkAt(d, off > 0 ? 1 : -1) + 0.4 - Math.abs(off);
};

const residential = (e) => e.type === 'way' && ['residential', 'living_street', 'unclassified'].includes(e.tags.highway) && !/^Vangedevej|^Ellegårdsvej|^Kildebakke|^Kongelysvej/.test(e.tags.name ?? '');

export function buildings(elements) {
  const list = [], ways = elements.filter(residential);
  // Where whoever stands in front of it would stand: on the nearest street.
  const street = (x, z) => {
    const main = road(x, z), at = [main.road.x[0], main.road.z[0]];
    const f = Math.max(0, Math.min(main.road.count - 1, Math.round((main.d / main.road.length) * (main.road.count - 1))));
    at[0] = main.road.x[f]; at[1] = main.road.z[f];
    let least = main.away - 12;
    for (const { line } of ways) { const near = toLine(line, x, z); if (near.away < least) { least = near.away; at[0] = near.at[0]; at[1] = near.at[1]; } }
    return at;
  };
  for (const { id, tags, line, type } of elements) {
    if (!tags.building || type !== 'way' || line.length < 4 || special.has(id) || known(line)) continue;
    const size = area(line), [x, z] = middle(line);
    if (size < 7 || !inTown(x, z) || taken(x, z)) continue;
    const { edge } = road(x, z), rect = box(line), full = size / rect.size;
    if (size < 14 && edge > 45) continue;
    const near = edge < 48, luck = chance(x, z), [px, pz] = street(x, z);
    const kind = tags.building, long = Math.max(rect.w, rect.d) / Math.min(rect.w, rect.d);
    let style;
    if (size < 24) style = 'shed';
    else if (size < 48) style = luck < 0.6 ? 'shed' : 'garage';
    else if (kind === 'apartments' || size > 520) style = 'flats';
    else if (kind === 'terrace' || (size > 230 && long > 2.4)) style = 'terrace';
    else if (size > 330) style = kind === 'yes' && luck < 0.5 ? 'offices' : 'flats';
    else if (size > 128 && long > 1.35 && luck < 0.62) style = 'bungalow';
    else if (luck < 0.13) style = 'cube';
    else if (luck < 0.2 && size > 90) style = 'bungalow';
    else style = luck < 0.68 ? 'cottage' : 'villa';
    const add = (r) => {
      // The railway has its slopes, which are wider here than there. What would stand on them
      // moves back or, if it is small, is left out, as is what stands between the tracks.
      const steep = Math.max(...cornersOf(r).map(([u, v]) => (byRail(u, v, 0.4) ? into(u, v) : 0)));
      if (steep > 0) {
        if (size < 48 || steep > 4) return;
        const { d, off } = locate(r.x, r.z), side = Math.sign(off), p = spotAt(d, off + side * steep);
        r.x = p.x;
        r.z = p.z;
      }
      // Of its four sides the one that looks at the street is the front.
      const aim = Math.atan2(pz - r.z, px - r.x) - Math.PI / 2, turns = Math.round((aim - r.angle) / (Math.PI / 2));
      const odd = Math.abs(turns) % 2 === 1;
      // The roads here are a little wider than they are there: what would stand on the
      // pavement moves back, and a shed is left out.
      const over = 0.5 - Math.min(...cornersOf(r).map(([u, v]) => road(u, v).edge));
      if (over > 0) {
        const near = road(r.x, r.z), at = Math.round((near.d / near.road.length) * (near.road.count - 1)), side = Math.sign(near.off);
        if (size < 48 || over > 7) return;
        const f = Math.max(0, Math.min(near.road.count - 1, at));
        r.x -= side * over * near.road.s[f];
        r.z += side * over * near.road.c[f];
      }
      list.push({ x: r.x, z: r.z, w: odd ? r.d : r.w, d: odd ? r.w : r.d, angle: r.angle + (turns * Math.PI) / 2, style: styles.indexOf(style), near, line, id });
    };
    const before = list.length;
    // A large one that goes round corners is a row of slices.
    if (size > 200 && full < 0.8) {
      const a = rect.w >= rect.d ? rect.angle : rect.angle + Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      const along = line.map(([u, v]) => u * c + v * s), from = Math.min(...along), length = Math.max(...along) - from, n = Math.max(2, Math.round(length / 13));
      for (let i = 0; i < n; i++) {
        const part = slice(line.slice(0, -1), { c, s }, from + (length * i) / n, from + (length * (i + 1)) / n);
        if (part.length > 2 && area(part) > 20) add(box([...part, part[0]], a));
      }
    } else add(rect);
    // The streets of the square are longer here than they are there. What would stand in one
    // moves back as a whole, however many slices it has, and leaves room for a hedge.
    const mine = list.slice(before), least = Math.min(...mine.flatMap(cornersOf).map(([u, v]) => ofSquare(u, v).edge));
    if (least < 0.5) {
      const { u, v } = ofSquare(...middle(line));
      for (const h of mine) { h.x += u * (1.6 - least); h.z += v * (1.6 - least); }
    }
  }
  return list;
}

// The side streets, in pieces that are short enough for the net of the ground.
const PIECE = 30;
export function sideStreets(elements) {
  const list = [];
  for (const e of elements) {
    const wide = residential(e), path = e.type === 'way' && e.tags.highway === 'service';
    if (!wide && !path) continue;
    const half = wide ? 3 : e.tags.service === 'driveway' ? 1.6 : 2, all = [];
    // Points a metre apart, and which of them are ours to lay.
    for (let i = 1; i < e.line.length; i++) {
      const [a, b] = [e.line[i - 1], e.line[i]], far = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 0; d < far; d += 1) all.push([a[0] + ((b[0] - a[0]) * d) / far, a[1] + ((b[1] - a[1]) * d) / far, i]);
      if (i === e.line.length - 1) all.push([...b, i]);
    }
    let run = [];
    const lay = () => {
      if (run.length > 4) for (let from = 0; from < run.length - 1;) {
        let to = from + 1;
        // As far as it runs straight, and no further than a piece.
        while (to < run.length - 1 && to - from < PIECE && run.slice(from, to + 2).every(([x, z]) => toLine([run[from], run[to + 1]], x, z).away < 0.25)) to++;
        const [a, b] = [run[from], run[to]];
        list.push({ x: a[0], z: a[1], length: Math.hypot(b[0] - a[0], b[1] - a[1]) + (to < run.length - 1 ? 0.5 : 0), angle: Math.atan2(b[1] - a[1], b[0] - a[0]), half, kind: wide ? 0 : 1 });
        from = to;
      }
      run = [];
    };
    for (const p of all) {
      const near = road(p[0], p[1]);
      // It comes out of the pavement of the main road, whose asphalt is not cut for it.
      if (p[0] < EDGE && near.edge > (wide ? -WALK - TRACK - 0.1 : -0.1) && inTown(p[0], p[1], 150) && !taken(p[0], p[1], 0, wide)) run.push(p);
      else lay();
    }
    lay();
  }
  return list;
}

// Other places to park, as the rectangle round them.
export function lots(elements) {
  return elements.filter((e) => e.type === 'way' && e.tags.amenity === 'parking').map((e) => box(e.line)).filter((r) => r.x < EDGE && inTown(r.x, r.z) && !taken(r.x, r.z) && road(r.x, r.z).edge > Math.min(r.w, r.d) / 2);
}

const clear = (houses, x, z, margin) => houses.every((h) => {
  const dx = x - h.x, dz = z - h.z, c = Math.cos(h.angle), s = Math.sin(h.angle);
  return Math.abs(dx * c + dz * s) > h.w / 2 + margin || Math.abs(dz * c - dx * s) > h.d / 2 + margin;
});

// What divides the gardens from the street and from each other, and where one drives in.
export function barriers(elements, houses, streets, parking, gardens) {
  const hedges = [], drives = [], homes = houses.filter((h) => styles[h.style] !== 'shed' && styles[h.style] !== 'garage');
  const onStreet = (x, z, margin) => streets.some((o) => {
    const dx = x - o.x, dz = z - o.z, c = Math.cos(o.angle), s = Math.sin(o.angle), u = dx * c + dz * s;
    return u > -1.5 && u < o.length + 1.5 && Math.abs(dz * c - dx * s) < o.half + (o.kind ? 0 : 1.6) + margin;
  });
  // Kongelysvej belongs to the square.
  const north = elements.filter((e) => e.tags.name === 'Kongelysvej').map((e) => e.line), onNorth = (x, z) => north.some((line) => toLine(line, x, z).away < 7.5);
  const free = (x, z) => x < EDGE - 1 && !onNorth(x, z) && ofSquare(x, z).edge > 0.1 && !taken(x, z, 1) && !byRail(x, z) && road(x, z).edge > 0.1 && !onStreet(x, z, 0.1) && clear(houses, x, z, 0.4) &&
    parking.every((p) => clear([p], x, z, 0.3));
  const row = (points, kind, real = false) => {
    if (!real && points.length && measured(...points[0])) return;
    // As few straight pieces as follow it to a hand's breadth.
    for (let from = 0; from < points.length - 1;) {
      let to = from + 1;
      while (to < points.length - 1 && to - from < 28 && points.slice(from, to + 2).every(([x, z]) => toLine([points[from], points[to + 1]], x, z).away < 0.2)) to++;
      const [a, b] = [points[from], points[to]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length > 0.8) hedges.push({ x: a[0], z: a[1], length, angle: Math.atan2(b[1] - a[1], b[0] - a[0]), kind: fences.indexOf(kind) });
      from = to;
    }
  };
  const taste = (x, z) => {
    const luck = chance(x, z, 3);
    return luck < 0.2 ? 'low' : luck < 0.5 ? 'hedge' : luck < 0.68 ? 'tall' : luck < 0.77 ? 'pickets' : luck < 0.86 ? 'boards' : luck < 0.94 ? 'stones' : 'iron';
  };
  // Along one side of a street: `edge` gives the places, a metre apart, with the way from
  // the street into the gardens.
  const front = (edge, seen = false) => {
    let garden, run = [];
    const finish = () => {
      if (run.length > 4) {
        const kind = garden ? taste(garden.x, garden.z) : 'tall';
        let points = run;
        // Room to drive in, at one end.
        if (garden && run.length > 9) {
          const last = chance(garden.x, garden.z, 5) < 0.5, gate = last ? run.slice(-4) : run.slice(0, 4);
          points = last ? run.slice(0, -4) : run.slice(4);
          const [x, z, u, v] = gate[1];
          let deep = 0;
          while (deep < 14 && clear(houses, x + u * (deep + 2), z + v * (deep + 2), 0.2) && !byRail(x + u * deep, z + v * deep)) deep += 0.5;
          if (deep > 3) drives.push({ x: x - u * 0.6, z: z - v * 0.6, angle: Math.atan2(v, u), length: deep });
        }
        // What runs along the main roads was looked at from the street: ./fronts has it.
        row(points, kind, seen);
        // And from its far end back between the gardens.
        const [x, z, u, v] = run[run.length - 1], back = [];
        for (let d = 0; d < 24 && free(x + u * (d + 0.6), z + v * (d + 0.6)); d++) back.push([x + u * (d + 0.6), z + v * (d + 0.6)]);
        if (back.length > 6) row(back, ['tall', 'hedge', 'boards', 'hedge'][Math.floor(chance(x, z, 6) * 4)]);
      }
      run = [];
    };
    for (const p of edge) {
      if (!p || !free(p[0], p[1])) { finish(); garden = undefined; continue; }
      let mine, least = 42;
      for (const h of homes) { const away = Math.hypot(h.x - p[0] - p[2] * 9, h.z - p[1] - p[3] * 9); if (away < least) { least = away; mine = h; } }
      if (mine?.id !== garden?.id) finish();
      garden = mine;
      run.push(p);
    }
    finish();
  };
  for (const one of Object.values(roads)) for (const side of [-1, 1]) front(Array.from({ length: Math.floor(one.length) }, (_, d) => {
    const f = Math.min(one.count - 1, Math.round((d / one.length) * (one.count - 1))), t = (d / one.length) * (one.count - 1) - f, k = Math.max(0, Math.min(one.count - 1, f + Math.sign(t)));
    const c = one.c[f], s = one.s[f], off = one.half[f] + TRACK + WALK + 0.45, x = one.x[f] + Math.abs(t) * (one.x[k] - one.x[f]), z = one.z[f] + Math.abs(t) * (one.z[k] - one.z[f]);
    return [x - side * off * s, z + side * off * c, -side * s, side * c];
  }), true);
  for (const o of streets) if (!o.kind) for (const side of [-1, 1]) front(Array.from({ length: Math.floor(o.length) + 1 }, (_, d) => {
    const c = Math.cos(o.angle), s = Math.sin(o.angle), off = o.half + 2;
    const p = [o.x + d * c - side * off * s, o.z + d * s + side * off * c, -side * s, side * c];
    return road(p[0], p[1]).edge < 60 ? p : undefined;
  }));
  // Those that were measured: low behind a pavement, and higher between two gardens.
  const front0 = [...hedges];
  for (const [ax, az, bx, bz] of gardens.hedges) {
    const far = Math.hypot(bx - ax, bz - az), n = Math.ceil(far), middle = [(ax + bx) / 2, (az + bz) / 2];
    if (!measured(...middle) || !inTown(...middle)) continue;
    const luck = chance(...middle, 3), open = road(...middle).edge < 2.5 || onStreet(...middle, 1.6);
    const kind = open ? (luck < 0.45 ? 'low' : 'hedge') : luck < 0.55 ? 'hedge' : luck < 0.9 ? 'tall' : 'boards';
    let run = [];
    const lay = () => { if (run.length > 2) row(run, kind, true); run = []; };
    for (let i = 0; i <= n; i++) {
      const p = [ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n];
      if (free(...p) && !front0.some((h) => toLine([[h.x, h.z], [h.x + h.length * Math.cos(h.angle), h.z + h.length * Math.sin(h.angle)]], ...p).away < 1.3) && !drives.some((o) => toLine([[o.x, o.z], [o.x + o.length * Math.cos(o.angle), o.z + o.length * Math.sin(o.angle)]], ...p).away < 1.7)) run.push(p);
      else lay();
    }
    lay();
  }
  // Those that are on the map.
  for (const e of elements) if (e.type === 'way' && ['hedge', 'fence', 'wall'].includes(e.tags.barrier)) {
    let run = [];
    for (let i = 1; i < e.line.length; i++) {
      const [a, b] = [e.line[i - 1], e.line[i]], far = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 0; d <= far; d++) {
        const p = [a[0] + ((b[0] - a[0]) * d) / far, a[1] + ((b[1] - a[1]) * d) / far], { edge, u, v } = ofSquare(...p), over = Math.max(0, 0.6 - edge);
        // Back from the streets of the square, as the houses are.
        p[0] += u * over;
        p[1] += v * over;
        const known = hedges.some((h) => toLine([[h.x, h.z], [h.x + h.length * Math.cos(h.angle), h.z + h.length * Math.sin(h.angle)]], ...p).away < 2.5);
        if (inTown(p[0], p[1], 100) && free(p[0], p[1]) && !known) run.push(p);
        else { row(run, 'hedge'); run = []; }
      }
    }
    row(run, 'hedge');
  }
  return { hedges, drives };
}

export function trees(elements, houses, streets, parking, hedges, drives, gardens) {
  const list = [];
  const lines = hedges.map((h) => [[h.x, h.z], [h.x + h.length * Math.cos(h.angle), h.z + h.length * Math.sin(h.angle)]]);
  const ways = drives.map((d) => [[d.x, d.z], [d.x + d.length * Math.cos(d.angle), d.z + d.length * Math.sin(d.angle)]]);
  const plant = (x, z, kind, height, room = 1.6) => {
    if (x > EDGE - 2 || byRail(x, z, 2) || road(x, z).edge < room || ofSquare(x, z).edge < room || taken(x, z, 1.5) || !clear(houses, x, z, room) || parking.some((p) => !clear([p], x, z, 1))) return false;
    if (streets.some((o) => toLine([[o.x, o.z], [o.x + o.length * Math.cos(o.angle), o.z + o.length * Math.sin(o.angle)]], x, z).away < o.half + (o.kind ? 0.6 : 2.4))) return false;
    if (lines.some((l) => toLine(l, x, z).away < 0.7) || ways.some((l) => toLine(l, x, z).away < 2.6) || list.some((t) => Math.hypot(t.x - x, t.z - z) < 3.4)) return false;
    list.push({ x, z, kind: leaves.indexOf(kind), height: Math.min(21, height) });
    return true;
  };
  // The measured ones first: a wide crown is a high tree, and what is green all year a fir.
  for (const [x, z, wide, evergreen] of gardens.trees) if (measured(x, z) && inTown(x, z)) {
    const luck = chance(x, z, 41), kind = evergreen ? (luck < 0.6 ? 'spruce' : 'pine') : wide < 2.6 ? 'bush' : wide < 4 ? 'fruit' : luck < 0.25 ? 'birch' : 'round';
    plant(x, z, kind, { spruce: 2.4 + 1.5 * wide, pine: 2 + 1.4 * wide, bush: 0.8 + 0.45 * wide, fruit: 1.2 + 0.8 * wide, birch: 3 + 1.2 * wide, round: 1.6 + 1.05 * wide }[kind], 0.6);
  }
  for (const e of elements) if (e.tags.natural === 'tree' && inTown(...e.line[0])) plant(...e.line[0], 'round', 9);
  const pick = (luck) => luck < 0.3 ? ['fruit', 3.5, 2] : luck < 0.52 ? ['round', 6, 5] : luck < 0.66 ? ['birch', 8, 5] : luck < 0.76 ? ['pine', 9, 6] : luck < 0.87 ? ['spruce', 7, 7] : ['bush', 1.6, 1.4];
  for (const h of houses) {
    if (['shed', 'garage'].includes(styles[h.style]) || measured(h.x, h.z)) continue;
    const { edge } = road(h.x, h.z), many = edge < 45 ? 3 : edge < 90 ? 2 : 1;
    for (let i = 0; i < many; i++) for (let go = 0; go < 6; go++) {
      const a = 2 * Math.PI * chance(h.x, h.z, 11 + i * 7 + go * 31), r = Math.max(h.w, h.d) / 2 + 2 + 9 * chance(h.x, h.z, 12 + i * 7 + go * 31);
      const [kind, least, more] = pick(chance(h.x, h.z, 13 + i * 7));
      if (plant(h.x + r * Math.cos(a), h.z + r * Math.sin(a), kind, least + more * chance(h.x, h.z, 14 + i * 7))) break;
    }
  }
  // The trees and scrub on either side of the railway, and between it and the gardens.
  for (let z = -900; z < 180; z += 7) for (const side of [-1, 1]) {
    const near = toLine(rail, -600, z), x = near.at[0] + side * (15 + 6 * chance(side, z, 21));
    if (chance(side, z, 22) < 0.72 && road(x, z).edge < 120) plant(x, z, ['round', 'bush', 'birch', 'bush', 'pine'][Math.floor(5 * chance(side, z, 23))], 2 + 7 * chance(side, z, 24));
  }
  // The tall pines across from the Lidl, and what hides the ground at the back.
  for (const [x, z, height] of [[-790, -688, 15], [-784, -694, 16], [-779, -688, 14], [-774, -693, 13], [-797, -700, 12], [-768, -700, 10], [-803, -712, 11], [-790, -702, 9]]) plant(x, z, 'pine', height, 0.6);
  for (let i = 0; i < 1500; i++) {
    const x = EDGE - 2 - 860 * chance(i, 1, 31), z = -960 + 1180 * chance(i, 2, 32), { edge } = road(x, z);
    if (edge > 40 && edge < 250 && !measured(x, z)) plant(x, z, chance(i, 3, 33) < 0.6 ? 'round' : 'birch', 6 + 6 * chance(i, 4, 34), 4);
  }
  return list;
}
