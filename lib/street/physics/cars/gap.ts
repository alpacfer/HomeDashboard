// How a driver keeps their distance from whoever is in front, in this lane or in one
// they think of changing to.
import type { Driver } from './driver';

// How hard somebody wants to pull, or brake, behind another who is `gap` metres ahead
// and does `speed`: with nobody there, up to the pace they like. After Treiber's
// intelligent driver model.
export function follow(d: Driver, gap: number, speed: number) {
  const v = Math.abs(d.speed), free = d.pace > 0.1 ? v / d.pace : 9;
  // Much too fast is a fright, and no longer a matter of taste.
  const open = v > d.pace ? -Math.min(d.gentle * Math.max(1, 1.5 * free - 1), (v - d.pace) * 1.1) : d.lively * (1 - free * free * free * free);
  if (gap > 140) return open;
  const want = d.gap + Math.max(0, v * d.headway + (v * (v - speed)) / (2 * Math.sqrt(d.lively * d.gentle)));
  const press = want / Math.max(0.25, gap);
  return Math.min(open, d.lively * (1 - press * press));
}
