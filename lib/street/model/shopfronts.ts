// The ground floor of the corner block towards the streets: the posters, windows
// and signs of the shops on Lyngbyvej and Ellegårdsvej, and Lulu Market on the
// diagonal between them. The rest of the block is in ./corner.
//
// Positions run along a front from the left, heights from the pavement at 315A.

import type { Model } from '@/lib/street/render';
import { entrances, market, shops } from '@/lib/street/plan';
import { white, metal, dark, glass, red, gold, green, letters } from './materials';
import { pane, canopy } from './building';
import { aside } from './details/aside';

// Opaque posters from the diagonal to the street door. Nobody sees into the shop.
function posters(p: Model, length: number) {
  p.wall(0, 0.35, 0.1, length, 2.5, dark);
  const count = 12, w = length / count;
  for (let i = 0; i < count; i++) {
    const x = i * w, blue = i % 2 === 0;
    p.wall(x, 1, 0.12, w, 1.81, blue ? 0x232e62 : 0xf2eee6);
    p.wall(x + 0.09, blue ? 1.86 : 2.39, 0.14, w - 0.2, blue ? 0.55 : 0.29, blue ? white : 0x27355c,
      letters(blue ? 'LYCA' : 'BAZAR LULU'), true);
    if (blue) p.wall(x, 1, 0.14, w, 0.36, 0x3461b1);
    else
      for (let j = 0; j < 4; j++)
        p.wall(x + 0.1 + j * 0.37, 1.12, 0.14, 0.32, 0.59 + ((i + j) % 3) * 0.22, [green, red, gold, glass][j]);
  }
}

export function lyngbyvejShops(p: Model, night: boolean) {
  p.wall(0, -3, 0.04, 36.8, 3.72, 0x606c7c);
  canopy(p, 0, 19.7);
  canopy(p, 22.2, 14.6);
  posters(p, 19.5);
  // Waxing, then the Thai massage: glass, a golden panel and red bands.
  for (const [x, w] of [[22.3, 1.7], [26.9, 1.35], [30.85, 2.4], [33.35, 2.6]]) {
    pane(p, x, 0.65, w, 2.12, night);
    if (x < 30) continue;
    p.wall(x + 0.08, 2.25, 0.1, w - 0.16, 0.44, 0xc3362c);
    p.wall(x + 0.08, 0.75, 0.1, w - 0.16, 0.4, 0x76437b);
    for (let j = 0; j < 4; j++) p.wall(x + 0.3 + j * 0.5, 2.37, 0.12, 0.2, 0.18, gold);
  }
  p.wall(26.98, 1.9, 0.11, 1.2, 0.36, white, letters('WAXING'), true);
  p.wall(28.3, 0.6, 0.09, 0.55, 2.2, 0xc99a3c);
  p.wall(36.05, 0.6, 0.09, 0.62, 2.2, 0xc99a3c);
}

export function ellegardsvejShops(p: Model, night: boolean) {
  const { u } = shops.salon;
  pane(p, 24.45, 0.8, 1.9, 2.02, night);
  p.wall(24.55, 1.31, 0.095, 1.7, 1.24, 0x384551);
  p.wall(24.62, 1.77, 0.11, 1.56, 0.4, white, letters('ELLE CAPELLI'), true);
  p.box(u - 1.1, 2.62, 0, 2.2, 0.12, 0.6, metal);
  // Beyond the last residents' door the wall is the parcel shop's.
  const from = entrances.ellegardsvej[2] + 1.05, length = 37.2 - from;
  canopy(p, from, length);
  p.wall(from, 0.45, 0.08, length, 2.41, dark);
  p.wall(from + 0.05, 1.02, 0.11, 3.55, 1.74, 0x85ae33);
  p.wall(from + 0.65, 1.69, 0.14, 2.35, 0.59, white, letters('BRING'), true);
  p.wall(from + 3.6, 1.02, 0.11, 1.4, 1.74, 0x313d79);
  p.wall(from + 3.75, 2.13, 0.14, 1.1, 0.4, white, letters('GLS'), true);
  p.wall(from + 5, 1.02, 0.11, 1.9, 1.74, white);
}

// The door fills half of the short diagonal, with a poster on either side of it.
export function marketFront(shop: Model) {
  const { length } = market, { u } = shops.market;
  shop.wall(0, 0.1, 0.04, length, 3.4, dark);
  canopy(shop, 0, length);
  shop.wall(u - 1.4, 2.93, 0.76, 2.8, 0.62, 0x487735);
  shop.wall(u - 1.28, 3.03, 0.8, 2.56, 0.42, 0x1fffacb, letters('LULU MARKET'), true);
  for (const x of [0.2, length - 1.12]) {
    shop.wall(x, 0.85, 0.08, 0.95, 1.85, white);
    shop.wall(x, 0.85, 0.1, 0.95, 0.66, 0x27355c);
    for (let j = 0; j < 3; j++) shop.wall(x + 0.08 + j * 0.28, 1.65, 0.1, 0.23, 0.8, [green, red, gold][j]);
  }
}

// Keep an interior behind the leaves as they part. The warm back wall,
// shelf edges and threshold remain fixed while the handles travel.
export function shopDoorway(door: Model, trim: number, night: boolean) {
  const w = 1.75;
  door.wall(-w / 2 - 0.05, 0, 0.108, w + 0.1, 2.4, 0x222334);
  door.wall(-w / 2 + 0.065, 0.12, 0.122, w - 0.13, 2.07, night ? 0x1c98b50 : 0x706054);
  for (const row of [0.49, 0.93, 1.37]) door.wall(-0.68, row, 0.146, 1.36, 0.097, 0x4c3733);
  aside(door, 0.2, 0.3, (door) => {
    for (const row of [0.49, 0.93, 1.37]) for (let k = 0; k < 6; k++)
      door.wall(-0.65 + 0.22 * k, row + 0.1, 0.146, 0.15, 0.205, [0xa85c3a, 0xd1a358, 0x81864b][k % 3]);
  });
  door.wall(-0.52, 2.026, 0.155, 1.04, 0.066, 0x1fff5cf);
  door.box(-w / 2 - 0.084, -0.057, 0.09, w + 0.168, 0.07, 0.81, 0xa7a392);
  door.floor(-w / 2 + 0.02, 0.029, 0.42, w - 0.04, 0.65, 0x282639);
  for (let k = 0; k < 5; k++) door.floor(-0.8, 0.032, 0.47 + k * 0.126, 1.6, 0.04, metal);
  for (const side of [-1, 1]) {
    const u = (side * w) / 2 + (side < 0 ? -0.095 : 0);
    door.box(u, 0, 0.11, 0.098, 2.38, 0.26, trim);
    door.wall(u, 0, 0.377, 0.095, 2.38, white);
  }
  door.box(-w / 2 - 0.1, 2.24, 0.088, w + 0.2, 0.19, 0.326, trim);
  door.wall(-w / 2 - 0.076, 2.37, 0.42, w + 0.152, 0.044, white);
  door.wall(-0.49, 2.252, 0.423, 0.98, 0.048, 0x1fff2b0);
}
