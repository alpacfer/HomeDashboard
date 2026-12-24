// The arithmetic the passes over the pixels share.

export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
// streetColour in two parts. An opaque colour is above 2^31 when unsigned, and
// JavaScript then allocates it wherever it crosses a call that is not inlined,
// which was a megabyte a frame. Signed, it is a small integer.
export function blend(a: number, b: number, k: number) {
  const n = (a + (b - a) * k + 4) | 0;
  return n < 0 ? 0 : n > 255 ? 248 : n & 248;
}
export const opaque = (r: number, g: number, b: number) => 0xff000000 | (b << 16) | (g << 8) | r;

export function tint(p: number, r: number, g: number, b: number, k: number) {
  return opaque(blend(p & 255, r, k), blend((p >> 8) & 255, g, k), blend((p >> 16) & 255, b, k));
}
