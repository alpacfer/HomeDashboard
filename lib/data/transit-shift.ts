import type { Departure, TransitData } from './transit';

// A board moved in time by `ms`. With the clock pinned (`?time=`), a board
// from the real now would be hours old or hours ahead of the clock on screen;
// moving it by the same offset keeps every countdown as it really is.
export function shiftTransit(data: TransitData | null, ms: number): TransitData | null {
  if (!data || !ms) return data;
  const boards: Record<string, Departure[]> = {};
  for (const [key, departures] of Object.entries(data.boards)) {
    boards[key] = departures.map(departure => ({ ...departure, scheduled: departure.scheduled + ms, expected: departure.expected + ms }));
  }
  return { ...data, generatedAt: data.generatedAt + ms, boards };
}
