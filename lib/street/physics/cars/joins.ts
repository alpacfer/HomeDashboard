// Two ways that become one, out in the town: round a corner, or where a bus comes away from
// its stop. Somebody on the other one is not ahead yet, and will be. Whoever gets there
// first goes first, and the other one drives behind them from now on. And those who are left
// on a crossing when the light has changed.
import type { ObjectState } from '../body';
import { nextGate, type Driver } from './driver';
import { locate, type Gate } from './ways';

// How far ahead of their bumper is looked at, and in what steps.
const FAR = 20, STEP = 4;
const NEAR = 32;
// How far it is to the back of the other one, for whoever has to follow.
export const joint = { gap: Infinity };
// `at` and `off` are where the middle of `b` is on the way of `d` now.
export function joins(d: Driver, b: ObjectState, at: number, off: number, front: number) {
  const his = b.driver, { way } = d;
  if (!his || !his.way.town || his.way === way || his.speed < 0.3 || Math.abs(at - d.at) > NEAR) return false;
  const room = (d.make.width + his.make.width) / 2 + 0.25;
  // There already, and then they are seen anyway.
  if (Math.abs(off - d.off) < room) return false;
  const { way: other } = his, bow = his.at + his.nose;
  for (let far = 0; far <= FAR; far += STEP) {
    const i = Math.min(other.count - 1, Math.round((bow + far) / other.step));
    const p = locate(way, other.x[i], other.z[i], at + his.nose + far), k = Math.max(0, Math.min(way.count - 1, Math.round(p.at / way.step)));
    if (Math.abs(p.off - d.lane) >= room) continue;
    // Across it and not along it is another matter: see `crosses` in ./sight.
    if (way.c[k] * other.c[i] + way.s[k] * other.s[i] < 0.75 || p.at < d.at) return false;
    const mine = (p.at - front) / Math.max(2.5, d.speed), theirs = far / Math.max(1.5, his.speed);
    if (mine < theirs || (mine === theirs && d.key < his.key)) return false;
    joint.gap = Math.max(0.3, p.at - b.length - front - 0.5);
    return true;
  }
  return false;
}

// Whether `b` has waited in the middle of the crossing to turn left, and is on it still now
// that its light is red. Whoever has green lets them out before they set off.
export function trails({ way }: Gate, { driver, disabled }: ObjectState) {
  const gate = driver?.going && !disabled ? nextGate(driver) : undefined;
  return !!gate && gate.turn < 0 && !gate.way.open && gate.way !== way && gate.way.x === way.x && gate.way.z === way.z;
}
