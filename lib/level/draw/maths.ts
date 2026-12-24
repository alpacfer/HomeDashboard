// The small sums every drawing of the level needs.

// The remainder, and never a negative one: for whatever goes round.
export const mod = (value: number, by: number) => ((value % by) + by) % by;
export const between = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
// From 0 to 1 the way a thing eases: slow to leave and slow to arrive.
export const smooth = (t: number) => t * t * (3 - 2 * t);
// A whole number per block of the far town, the same every time it is asked.
export const hash = (n: number) => (Math.imul(n | 0, 0x9e3779b1) >>> 0) % 100;
// A number in [0, 1) from any whole number, well mixed: for things scattered
// that must not line up.
export function rnd(n: number) {
  let h = Math.imul(n | 0, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
