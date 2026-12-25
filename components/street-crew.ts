import { Crew, type Hand } from '@/lib/street/render';
import type { Note } from '@/lib/street/street';
import type { Answer, Ask } from './street-plates.worker';

// The workers that paint what stands behind the actors, and the crew that shares the work
// out among them. A browser that has none, or a device with nothing to spare, gets
// null: the street then keeps to its still shots, and makes them by itself.

export type StreetCrew = { crew: Crew<Note>; close(): void };

// `done` is called whenever one of them has sent something back.
export function openCrew(done: () => void): StreetCrew | null {
  // One processor is for the page. Of four the other three paint, each for about half of
  // its time, and the browser's own drawing takes turns with them; of fewer one is left to it.
  const cores = navigator.hardwareConcurrency || 1, count = cores > 3 ? 3 : cores - 2;
  if (typeof Worker === 'undefined' || count < 1) return null;
  const workers: Worker[] = [];
  try {
    for (let i = 0; i < count; i++) workers.push(new Worker(new URL('./street-plates.worker.ts', import.meta.url), { type: 'module' }));
  } catch {
    for (const worker of workers) worker.terminate();
    return null;
  }
  const crew = new Crew<Note>(workers.map((worker): Hand => ({
    warm: (light) => worker.postMessage({ warm: light } satisfies Ask),
    make: (order, buffer) => worker.postMessage({ order, buffer } satisfies Ask, [buffer]),
    soon: (soon, number) => worker.postMessage({ soon, number } satisfies Ask),
  })));
  for (const [i, worker] of workers.entries()) {
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ('warm' in data) crew.ready(i, data.warm);
      else if ('soon' in data) crew.prepared(i, data.number, data.soon);
      else crew.delivered(i, data.id, data.buffer, data.took);
      done();
    };
    // A worker that fails is let go. With none left there are only still shots.
    worker.onerror = () => {
      worker.terminate();
      crew.lost(i);
      done();
    };
  }
  return { crew, close: () => workers.forEach((worker) => worker.terminate()) };
}
