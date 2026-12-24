// How long the cars that turn leave a crossing to those on foot after the lights have
// changed. The people themselves are in lib/street/people.ts, and look for themselves.
import { random } from './temper';

const plan = (key: number, i: number) => {
  const k = key + i * 31 + 801;
  return {
    start: 1.3 + i * 0.8 + random(k) * 1.9,
    speed: Math.floor(random(k + 5) * 12) === 4 ? 1.19 + 0.12 * random(k + 1) : 1.39 + 0.49 * random(k + 1),
  };
};
export function clearTime(key: number, side: number) {
  const a = plan(key, 0), b = plan(key, 1);
  const reach = side > 0 ? 9.03 : 10.48;
  return Math.max(a.start + (reach + 3) / a.speed, b.start + (reach + 3) / b.speed);
}
