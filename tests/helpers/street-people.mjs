// What the suites about the people on foot share. Not a suite.
import { People } from '../../lib/street/people.ts';

const RATE = 15;
// The people by themselves, on an empty street where everybody gets where they mean to.
export function* alone(seconds, { seed = 0, night = false, wet = false, from = 0, rate = RATE, people = new People(seed) } = {}) {
  for (let i = 0; i <= seconds * rate; i++) {
    const t = from + i / rate;
    people.step(t, [], t * 1000, undefined, night, wet);
    yield { t, people, list: people.list };
  }
}
