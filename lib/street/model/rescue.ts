// What rescue vehicles carry and show while they are at work: a blue or amber light, a
// car on the bed, and the rope between a recovery truck and what it pulls.
import { chassis, garage } from '@/lib/street/chassis';
import type { Body, Cast } from '@/lib/street/physics';
import { dark } from './materials';
import { model } from './shapes';
import { distantCars } from './vehicles';

const beacons = [0x139a8ff, 0x1ffaa22].map(colour =>
  [-1, 1].map(side => model(m => {
    m.box(-0.15, 0, -0.74, 0.3, 0.1, 1.48, dark);
    m.box(-0.17, 0.09, side * 0.48 - 0.26, 0.34, 0.21, 0.52, colour);
  })));
export function beacon(cast: Cast, unit: Body, seconds: number) {
  const tow = garage.tow.includes(unit.paint!), a = cast.place();
  a.mesh = beacons[Number(tow)][Math.floor(seconds * 5) & 1];
  a.x = unit.x;
  a.z = unit.z;
  a.y = 0.105 + chassis(unit.paint!).height;
  a.angle = unit.angle;
  a.parentKey = unit.key;
}
export function carried(cast: Cast, unit: Body, paint: number, up: number) {
  const a = cast.place(), back = -0.95 - 5 * (1 - up);
  a.mesh = distantCars[paint];
  a.x = unit.x + back * Math.cos(unit.angle);
  a.z = unit.z + back * Math.sin(unit.angle);
  a.y = 0.105 + 0.83 * up;
  a.angle = unit.angle;
  a.parentKey = unit.key;
  return a;
}
export function winch(cast: Cast, unit: Body, wreck: Body) {
  const a = cast.place(), back = unit.length / 2, x = unit.x - back * Math.cos(unit.angle), z = unit.z - back * Math.sin(unit.angle);
  const nose = wreck.length / 2;
  a.x = x;
  a.z = z;
  a.y = 0.105;
  a.mesh = model(m => m.wire([0, 0.75, 0], [wreck.x + nose * Math.cos(wreck.angle) - x, 0.45, wreck.z + nose * Math.sin(wreck.angle) - z], dark));
}
