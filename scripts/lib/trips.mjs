// Keeps a diary of everybody who is on the way somewhere (`Outing` in
// lib/street/people/town/outing.ts), for `npm run street:trips`: what they went by, how long
// each part took, and where their car or bicycle stood while they were away from it.

const round = (v, digits = 0) => Number(v.toFixed(digits));

export function diary() {
  const trips = new Map(), odd = [], missing = new Set();
  return {
    // Once every so often: who is out at time `t`, and the actors there are, by name.
    look(t, outings, actors) {
      for (const o of outings) {
        let trip = trips.get(o);
        if (!trip) trips.set(o, (trip = { key: o.key, by: o.by, to: o.to, from: t, legs: [], stood: [] }));
        const last = trip.legs.at(-1);
        trip.until = t;
        if (last?.leg !== o.leg) trip.legs.push({ leg: o.leg, from: t, until: t });
        else last.until = t;
        // They may have to think again on the way.
        if (o.by !== trip.by) trip.changed = o.by;
        // Whoever has just come to the end of the map is one frame ahead of their trip.
        if (!o.ride || actors.has(o.ride)) missing.delete(o);
        else if (!missing.has(o)) missing.add(o);
        else if (odd.length < 20) odd.push(`${t.toFixed(0)} ${o.key} rides in ${o.ride}, which is nowhere`);
        const own = o.own !== undefined && o.own !== o.ride ? actors.get(o.own) : undefined;
        if (!own) continue;
        const spot = trip.stood.at(-1);
        if (spot && Math.hypot(spot.x - own.x, spot.z - own.z) < 1) spot.until = t;
        else trip.stood.push({ x: round(own.x, 1), z: round(own.z, 1), angle: round(own.angle, 2), from: t, until: t });
      }
      const now = new Set(outings);
      for (const [o, trip] of trips) trip.over = !now.has(o);
    },
    done: () => ({ trips: [...trips.values()], odd }),
  };
}

// How many of each kind there were, how many of them came to their end, and how long those
// took from door to door in minutes: the shortest, the middle one and the longest.
export function tally(trips) {
  const kinds = new Map();
  for (const trip of trips) {
    const name = trip.by + (trip.changed ? ', then ' + trip.changed : '') + ' to ' + trip.to, one = kinds.get(name) ?? { name, begun: 0, over: 0, times: [] };
    kinds.set(name, one);
    one.begun++;
    if (!trip.over) continue;
    one.over++;
    one.times.push((trip.until - trip.from) / 60);
  }
  return [...kinds.values()].sort((a, b) => b.begun - a.begun).map(({ times, ...one }) => {
    times.sort((a, b) => a - b);
    return { ...one, minutes: times.length ? [times[0], times[times.length >> 1], times.at(-1)].map((v) => round(v, 1)) : [] };
  });
}

// Whether cars park as they like: how often one stood somewhere, and how many of those were
// like no other, by more than a hand's breadth or half a degree.
export function variety(spots) {
  let apart = 0;
  for (const a of spots) if (!spots.some((b) => b !== a && Math.hypot(a.x - b.x, a.z - b.z) < 0.15 && Math.abs(Math.sin(a.angle - b.angle)) < 0.01)) apart++;
  return { spots: spots.length, apart };
}
