// A move that somebody has worked out beforehand: where one is to be at which second, and a
// line through all of that without a corner.
export type Key = readonly [at: number, ...values: number[]];

// What it is `t` seconds into it. It stands at both ends, and goes past the others at the speed
// that takes it from the one before to the one after.
export function along(keys: readonly Key[], t: number): number[] {
  const last = keys.length - 1;
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[last][0]) return keys[last].slice(1);
  let i = 1;
  while (keys[i][0] < t) i++;
  const a = keys[i - 1], b = keys[i], long = b[0] - a[0], u = (t - a[0]) / long;
  const pace = (n: number, k: number) => (n <= 0 || n >= last ? 0 : (keys[n + 1][k] - keys[n - 1][k]) / (keys[n + 1][0] - keys[n - 1][0]));
  return a.slice(1).map((from, n) => {
    const to = b[n + 1], v = pace(i - 1, n + 1) * long, w = pace(i, n + 1) * long, d = to - from;
    return from + v * u + (3 * d - 2 * v - w) * u * u + (v + w - 2 * d) * u * u * u;
  });
}
