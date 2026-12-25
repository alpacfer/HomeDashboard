// The arithmetic of `npm run bench`: what is made of the milliseconds of every frame.
// `simulation`, `camera` and `drawing` are a frame of the page together. A `plate` is
// painted by a worker, in between.
const PARTS = ['simulation', 'camera', 'drawing'];
// The first seconds are left out. The code is cold, and the street fills up.
export const WARM_UP = 60;

const at = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;
const median = (list) => at(list.toSorted((a, b) => a - b), 0.5);

// The best of several plays, for every frame and each part of it by itself.
export function best(plays) {
  return Object.fromEntries(Object.keys(plays[0]).map((part) => [part, plays[0][part].map((_, i) => Math.min(...plays.map((play) => play[part][i])))]));
}

const frames = (run) => run.simulation.map((_, i) => PARTS.reduce((sum, part) => sum + run[part][i], 0));

export function summary(run) {
  const all = frames(run), sorted = all.slice(WARM_UP).toSorted((a, b) => a - b), usual = (part) => median(run[part].slice(WARM_UP));
  const slow = all.map((ms, i) => ({ i, all: ms, ...Object.fromEntries(PARTS.map((part) => [part, run[part][i]])) }))
    .slice(WARM_UP).sort((a, b) => b.all - a.all).slice(0, 10);
  return {
    usual: at(sorted, 0.5), p95: at(sorted, 0.95), worst: sorted.at(-1) ?? 0, ...Object.fromEntries(PARTS.map((part) => [part, usual(part)])),
    plate: median(run.plate.slice(WARM_UP).filter(Boolean)), garbageKb: run.garbageKb, slow,
  };
}

// How much of its time each part has gained or lost, as a share of what it was: that of
// the usual frame, set against the same frame of before. And the first of the
// fingerprints that is another one, or -1.
export function compare(before, after) {
  const change = (was, is) => {
    const shares = was.map((ms, i) => (ms > 0.01 && is[i] > 0 ? is[i] / ms : NaN)).slice(WARM_UP).filter((share) => share === share);
    return shares.length ? median(shares) - 1 : undefined;
  };
  const old = summary(before), now = summary(after);
  return {
    usual: change(frames(before), frames(after)), ...Object.fromEntries([...PARTS, 'plate'].map((part) => [part, change(before[part], after[part])])),
    p95: now.p95 / old.p95 - 1, worst: now.worst / old.worst - 1, garbageKb: now.garbageKb / old.garbageKb - 1,
    changed: after.prints.findIndex((print, i) => print !== before.prints[i]),
  };
}
