// Who lives by the square or comes there: forty of them, two of three at home behind one of
// its doors, and the others from further off. A child never walks alone, and a few of the
// adults come in pairs. And where each of them is when the street is first seen: some at home,
// and the rest in the middle of what they do.
import { childOf } from '../who';
import { accompany } from './along';
import { census, choose } from './errands';
import { edges, nodes } from './paths';
import { DO, createPerson, type Person } from './person';
import { dwellings, homes, places, type Place } from './places';
import type { Scene } from './scene';
import { legOf, setOut } from './way';

export const ADULTS = 32;
const SENIORS = 4, CHILDREN = 4;
// So many places there are on the square: those of the town come after them.
const SQUARE = dwellings[0].door;
const looks = [
  ...Array.from({ length: ADULTS }, (_, i) => i),
  ...Array.from({ length: SENIORS }, (_, i) => 48 + i),
  ...Array.from({ length: CHILDREN }, (_, i) => childOf(i)),
];

export function residents(random: () => number) {
  const list = looks.map((who, i) => {
    const p = createPerson(i, who, random);
    p.home = i % 3 < 2 ? homes[i % homes.length] : places.length - 1 - Math.floor(random() * edges.length);
    p.circle = Math.floor(random() * 4);
    return p;
  });
  const first = ADULTS + SENIORS;
  for (let i = 0; i < CHILDREN; i++) pair(list[i * 3 + 1], list[first + i]);
  for (let i = 0; i < 3; i++) pair(list[i * 5 + 14], list[i * 5 + 16]);
  return list;
}
function pair(a: Person, b: Person) {
  a.follower = b.index;
  b.leader = a.index;
  b.home = a.home;
  b.circle = a.circle;
  // Side by side, and as fast as the slower one.
  a.lane = 0.9;
  b.lane = -0.5;
  a.pace = b.pace = Math.min(a.pace, b.pace);
}

const home = (p: Person) => (places[p.home].kind === 'edge' ? DO.away : DO.inside);
function stand(p: Person, x: number, z: number, facing: number) {
  p.x = x;
  p.z = z;
  p.facing = facing;
  p.vx = p.pace * Math.cos(facing);
  p.vz = p.pace * Math.sin(facing);
}

// Everybody somewhere to begin with, `quota` of them out. `arrive` is for whoever is where
// they were going already.
export function scatter(list: readonly Person[], scene: Scene, quota: number, arrive: (p: Person, place: Place) => void) {
  const { random } = scene;
  for (const p of list) {
    if (p.rides) continue;
    const home = places[p.home];
    p.state = home.kind === 'edge' ? DO.away : DO.inside;
    p.goal = p.home;
    p.x = home.inX;
    p.z = home.inZ;
    p.since = scene.time - random() * 40;
    p.until = scene.time + 4 + random() * 70;
  }
  let out = 0;
  for (let i = 0; i < list.length && out < quota; i++) {
    const p = list[(i * 17) % list.length];
    if (p.leader >= 0 || p.rides) continue;
    census(list, scene);
    const place = places[choose(p, scene, p.follower < 0 ? 1 : 2)], from = places[Math.floor(random() * SQUARE)];
    if (place.kind === 'edge' || !setOut(p, place.index, scene, from.node)) continue;
    out++;
    // At a bench, a window or a stop one can be there already.
    if (place.kind !== 'door' && place.inX === place.x && p.follower < 0 && random() < 0.6) {
      p.x = place.x;
      p.z = place.z;
      arrive(p, place);
      continue;
    }
    // Or somewhere on the way, on a pavement and not too far out.
    let leg = -1;
    for (let k = 0, met = 0; k + 1 < p.count; k++) {
      const a = nodes[p.route[k]];
      if (legOf(p, k)!.way === 'walk' && Math.abs(a.x - 18) < 78 && Math.abs(a.z) < 105 && random() * ++met < 1) leg = k;
    }
    if (leg < 0) {
      p.state = home(p);
      p.goal = p.home;
      out--;
      continue;
    }
    p.leg = leg;
    const a = nodes[p.route[leg]], b = nodes[p.route[leg + 1]], share = 0.1 + 0.75 * random();
    stand(p, a.x + (b.x - a.x) * share, a.z + (b.z - a.z) * share, Math.atan2(b.z - a.z, b.x - a.x));
    const other = list[p.follower];
    if (!other) continue;
    out++;
    stand(other, p.x - Math.cos(p.facing) * 0.75, p.z - Math.sin(p.facing) * 0.75, p.facing);
    accompany(other, p, scene);
  }
}
