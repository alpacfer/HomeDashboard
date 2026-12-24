// People on foot: those who cross at the lights, and those who go in and out of
// a shop.
import { visit, zebra, type Junction } from '@/lib/street/traffic';
import { random, roll, smooth, type Traveller } from './temper';

function walkerPlan(key: number, i: number) {
  const k = key + i * 31 + 801;
  return {
    start: 1.3 + i * 0.8 + random(k) * 1.9,
    speed: Math.floor(random(k + 5) * 12) === 4 ? 1.19 + 0.12 * random(k + 1) : 1.39 + 0.49 * random(k + 1),
    wait: 3 + random(k + 2) * 5,
    offset: 0.18 + random(k + 3) * 0.23,
    turn: random(k + 4) < 0.54,
    paint: Math.floor(random(k + 5) * 12),
  };
}
export function clearTime(key: number, side: number) {
  const a = walkerPlan(key, 0),
    b = walkerPlan(key, 1);
  const reach = side > 0 ? 9.03 : 10.48;
  return Math.max(a.start + (reach + 3) / a.speed, b.start + (reach + 3) / b.speed);
}

export function walkersAt(t: number, seed: number, j: Junction, arm: number): Traveller[] {
  const clock = t - (arm ? 30 : 0);
  const wave = Math.floor((clock + 26) / 60);
  const phase = clock - wave * 60;
  const key = seed + wave * 7919 + j.side * 331 + arm * 127;
  const curb = arm ? 7.18 : j.reach + 1.93;
  const plans = [walkerPlan(key, 0), walkerPlan(key, 1)];
  const distances = plans.map(
    ({ start, speed, wait }) => -curb + speed * (roll(phase - start, 0.65) - roll(start - wait - phase, 0.65)),
  );
  const people: Traveller[] = [];
  const pair = !arm && random(key + 978) < 0.36 ? Number(random(key + 979) > 0.5) : -1;
  for (const [i, plan] of plans.entries()) {
    const dir = i ? 1 : -1;
    const d = distances[i];
    const excess = Math.abs(d) - curb;
    if (excess > (arm ? 2.1 : 12)) continue;
    const separation = Math.abs(d + distances[1 - i]);
    const giveWay = smooth((4 - separation) / 3);
    const point = (s: number) => {
      // Split around oncoming walkers, then choose the continuation
      // along the shopfront or the pavement parallel to the cycle path.
      const offset = dir * (plan.offset + giveWay * 0.28 + 0.09 * Math.sin(s * 0.54 + plan.wait));
      const bend = arm || plan.turn;
      const radius = arm ? 0.85 : 1.65;
      const beyond = Math.abs(s) - curb;
      const out = bend ? roll(beyond + radius, 2 * radius) : 0;
      const along = dir * (s - Math.sign(s) * out);
      const p = zebra(j, arm, along, offset + (arm || -j.side) * out);
      if (!arm) p.z -= j.side * out * j.slope;
      return p;
    };
    const p = point(d),
      q = point(d + 0.12);
    const waiting = phase <= plan.start && phase >= plan.start - plan.wait;
    const glance = waiting ? 0.42 * Math.sin((phase - plan.start) * 1.8) * smooth(plan.start - phase) : 0;
    people.push({
      ...p,
      key: 'cross:' + key + ':' + i,
      angle: Math.atan2(q.z - p.z, q.x - p.x) + glance,
      paint: plan.paint,
      step: waiting
        ? plan.paint !== 4 && plan.paint % 3 === 1 && phase < plan.start - 0.8
          ? 9
          : 8
        : Math.floor((d + curb) * (4.45 + plan.offset * 1.8)) & 7,
      id: arm ? undefined : 'walker' + j.side + ':' + i,
    });
    if (i === pair) {
      // A companion falls in behind on narrow corners and steps back
      // alongside on the open crossing. Keep both out of oncoming feet.
      const room = smooth((curb - Math.abs(d)) / 2.7) * (1 - giveWay);
      const lag = 1.28 - 0.77 * room + 0.12 * Math.sin(d * 0.73);
      const friend = point(d - lag);
      const ahead = point(d - lag + 0.15);
      const angle = Math.atan2(ahead.z - friend.z, ahead.x - friend.x);
      const child = random(key + 981) < 0.56;
      const chatting = waiting && phase < plan.start - 0.45;
      people.push({
        ...friend,
        key: 'friend:' + key,
        child,
        x: friend.x + dir * room * 0.69,
        angle: angle + (chatting ? 0.35 : 0.11 * Math.sin(phase * 1.6)),
        paint: (plan.paint + 3 + Math.floor(random(key + 980) * 7)) % 12,
        step: waiting ? 8 : Math.floor((d - lag + curb) * (child ? 6.75 : 5.05) + 3) & 7,
      });
    }
  }
  return people.sort((a, b) => Number(!!b.id) - Number(!!a.id));
}

// A different errand each time the door opens. Any saved walking time
// is spent indoors, so the plan only switches while the shop is empty.
export function shopper(time: number, seed: number, reach: number, along: number, pause: number, inside: number) {
  const period = (2 * (reach + 0.65 + Math.abs(along))) / 1.35 + pause + inside;
  const trip = Math.floor(time / period);
  const k = seed + trip * 7919;
  const speed = 1.17 + random(k + 1) * 0.49;
  const distance = along * (0.25 + 0.75 * random(k + 2));
  const linger = 0.8 + random(k + 3) * 3.6;
  const remaining = period - (2 * (reach + 0.65 + Math.abs(distance))) / speed - linger;
  const person = visit(time - trip * period, reach, distance, linger, remaining, speed);
  return {
    ...person,
    step: person.moving
      ? (Math.floor((Math.abs(person.x) + person.z + 1) * 5.6) & 7) + (random(k + 6) < 0.48 ? 11 : 0)
      : random(k + 5) < 0.46
        ? 9
        : 8,
    paint: Math.floor(random(k + 4) * 12),
  };
}
