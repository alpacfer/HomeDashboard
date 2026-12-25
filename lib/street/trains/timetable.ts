// When the trains of line B call at Vangede. How often they do is the real thing: every ten
// minutes on weekdays from 6 to 19, otherwise every twenty from 5 to 1, and every thirty
// through the nights after Friday and Saturday. The minutes themselves were chosen here,
// once, because no source for them is at hand: three past towards Farum, and one minute
// later into town, so that now and then both stand there at once. All of it is Copenhagen time, and a train is early or late by a little.
import { COPENHAGEN } from '../../shared/copenhagen';

// Towards Farum, along the line, or into town, against it.
export type Way = 1 | -1;
export const ways = [1, -1] as const;
export const destination = { 1: 'FARUM', [-1]: 'HØJE TAASTRUP' } as const;
const MINUTE = { 1: 3, [-1]: 4 } as const;

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: COPENHAGEN, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export function dayAndMinute(now: number) {
  let day = 0, hour = 0, minute = 0;
  for (const { type, value } of clock.formatToParts(now)) {
    if (type === 'weekday') day = DAYS.indexOf(value);
    else if (type === 'hour') hour = Number(value);
    else if (type === 'minute') minute = Number(value);
  }
  return { day, minute: hour * 60 + minute };
}

// How many minutes there are between two trains, or none that run.
export function headway(day: number, minute: number) {
  const hour = minute / 60;
  if (hour >= 1 && hour < 5) return day === 5 || day === 6 ? 30 : 0;
  return day < 5 && hour >= 6 && hour < 19 ? 10 : 20;
}
export function calls(way: Way, day: number, minute: number) {
  const every = headway(day, minute);
  return every > 0 && minute % every === MINUTE[way];
}

// The same number for the same train, whoever asks, from 0 to 1.
export function chance(seed: number, salt = 0) {
  let h = Math.imul((seed | 0) ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(salt + 1, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const MINUTES = 60_000;
export type Call = {
  // The minute it is due, since 1970: with the way, that is its name.
  id: number;
  way: Way;
  // When it stands at the platform, in ms: due, and as early or late as it is.
  at: number;
  // Out of the rush only half a train runs.
  cars: 4 | 8;
};
function callAt(way: Way, id: number, minute: number): Call {
  const luck = chance(id, way), hour = minute / 60;
  // Up to twenty seconds early, mostly half a minute late, and now and then three.
  const late = -20 + 60 * luck + 140 * luck ** 7;
  return { id, way, at: id * MINUTES + late * 1000, cars: hour >= 20 || hour < 5.5 ? 4 : 8 };
}
// The next trains one way that stand at the platform at `now` or later, into `out`.
export function nextCalls(way: Way, now: number, count: number, out: Call[] = []) {
  out.length = 0;
  const first = Math.floor(now / MINUTES) - 4;
  // Minute by minute on from here. The clocks change at most once on the way, and the hour
  // is asked for again whenever a new one begins.
  let day = 0, minute = -1;
  for (let id = first; out.length < count && id < first + 6 * 60; id++) {
    if (minute < 0 || ++minute % 60 === 0) ({ day, minute } = dayAndMinute(id * MINUTES));
    if (!calls(way, day, minute)) continue;
    const call = callAt(way, id, minute);
    if (call.at >= now) out.push(call);
  }
  return out;
}
