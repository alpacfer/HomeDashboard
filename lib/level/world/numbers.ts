// Rolls and small sums. One level is one seed: every roll moves it on, so a
// roll added, dropped or made in another order changes all that is laid after
// it. What must not do that is decided by `hash`.

import type { Level } from './state';

export function random(l: Level) {
  l.seed = (Math.imul(l.seed, 1664525) + 1013904223) >>> 0;
  return l.seed / 4294967296;
}
export const pick = (l: Level, from: number, to: number) => from + Math.floor(random(l) * (to - from + 1));
// One of `options`, each as likely as its weight, unless the level wishes for
// one by `key`. The roll is made either way, so a wish changes nothing else.
export function choose<T extends string>(l: Level, key: string, options: readonly T[], weights: readonly number[] = options.map(() => 1)): T {
  let roll = random(l) * weights.reduce((sum, weight) => sum + weight, 0);
  const wished = l.wish[key];
  if (wished && (options as readonly string[]).includes(wished)) return wished as T;
  for (let i = 0; i < options.length; i++) if ((roll -= weights[i]) < 0) return options[i];
  return options[options.length - 1];
}
// The same list in an order of its own, shuffled where it stands.
export function shuffle<T>(l: Level, list: T[]) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = pick(l, 0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
// A number from 0 to 1 for `n`, the same every time: the events are decided
// by it so that they take no rolls from the generator, and a level is laid
// down the same with them as without them.
export function hash(n: number) {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function smoothStep(t: number) {
  const p = Math.min(1, Math.max(0, t));
  return p * p * (3 - 2 * p);
}
export const between = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
