// The people of the street in a frame (lib/street/people.ts), and what moves with
// them: the doors they go through and the pizzas on the tables.
import type { Cast } from '@/lib/street/physics';
import { places, type People } from '@/lib/street/people';
import { visits } from '@/lib/street/plan';
import type { Place } from '@/lib/street/people/places';
import { junctions } from '@/lib/street/traffic';
import { DO, outdoors, type Person } from '@/lib/street/people/person';
import { POSE } from '@/lib/street/who';
import { homeLeaf, sliding } from './building';
import { asWalker } from './people';
import { flatLeaf, outdoorOrder } from './pizzeria';

// The two who are at each side of the square, for whoever wants to follow somebody.
const ids = [['walker1:0', 'walker1:1'], ['walker-1:0', 'walker-1:1']];
const followed: (Person | undefined)[] = [undefined, undefined, undefined, undefined];
const near = (p: Person, side: number, far: number) => {
  const j = junctions[side];
  return outdoors(p) && (p.x - j.x) ** 2 + (p.z - j.z) ** 2 < far * far;
};
function follow(list: readonly Person[]) {
  for (let i = 0; i < list.length; i++) list[i].body.id = undefined;
  for (let n = 0; n < 4; n++) {
    const side = n >> 1;
    let who = followed[n];
    if (!who || !list.includes(who) || !near(who, side, 40) || who.body.id) {
      who = undefined;
      for (let i = 0; i < list.length && !who; i++) if (!list[i].body.id && list[i].state === DO.walk && near(list[i], side, 24)) who = list[i];
      followed[n] = who;
    }
    if (who) who.body.id = ids[side][n & 1];
  }
}

// The doors of the shops and of the flats, one record each, put together once.
const angles = places.map(({ angle }) => angle + Math.PI / 2);
const shops = places.filter(({ kind, home, visit }) => kind === 'door' && !home && visit >= 0);
const flats = places.filter(({ kind, home }) => kind === 'door' && home);
function slide(cast: Cast, place: Place, open: number) {
  const d = visits[place.visit], c = Math.cos(d.angle), s = Math.sin(d.angle);
  for (let side = -1; side < 2; side += 2) {
    const leaf = cast.place(), along = side * open * 0.82;
    leaf.mesh = sliding[place.visit === 0 ? 1 : 0][side === 1 ? 1 : 0];
    leaf.x = d.x + c * along - s * 0.235;
    leaf.z = d.z + s * along + c * 0.235;
    leaf.y = d.y;
    leaf.angle = d.angle;
  }
}
// How far the leaf of a flat stands off the middle of its door.
const HINGE = 0.625, PROUD = 0.117, INSIDE = 0.7;

// `drivers` says how far those who came by car have a door open, by its name.
export function crowd(cast: Cast, people: People, drivers: { shell: number; homes: readonly number[] }) {
  const { list, scene } = people, { openings } = scene;
  for (let i = 0; i < shops.length; i++) {
    const place = shops[i], last = place.visit === visits.length - 1;
    slide(cast, place, Math.max(openings[place.index], last ? drivers.shell : 0));
  }
  for (let i = 0; i < flats.length; i++) {
    const place = flats[i], angle = angles[place.index], c = Math.cos(angle), s = Math.sin(angle);
    const leaf = cast.place();
    leaf.mesh = place.name === 'flat' ? flatLeaf : homeLeaf;
    // From just inside the threshold, which is all that is known of the door here.
    leaf.x = place.inX - s * (INSIDE + PROUD) - c * HINGE;
    leaf.z = place.inZ + c * (INSIDE + PROUD) - s * HINGE;
    leaf.angle = angle + 1.32 * Math.max(openings[place.index], drivers.homes[i] ?? 0);
  }
  follow(list);
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!outdoors(p)) continue;
    asWalker(p.body, p.who, p.body.step!);
    cast.add(p.body);
    if (p.state !== DO.visit || p.pose !== POSE.eat) continue;
    const order = cast.place();
    order.mesh = outdoorOrder;
    order.x = p.x + 0.55 * Math.cos(p.facing);
    order.z = p.z + 0.55 * Math.sin(p.facing);
    order.y = 1.174;
  }
}
