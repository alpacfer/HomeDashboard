// Paints the plates, what stands behind the actors, away from the page's own thread: see
// lib/street/render/plates/. The page starts up to three of these and shares the plates
// out among them: ./street-crew.ts. Nothing is drawn or fetched here, only arrays are
// filled in, and they go back and forth without being copied.
import { neighbourhood } from '@/lib/street/model';
import { PlateMaker, type Order, type Soon } from '@/lib/street/render';
import type { Light } from '@/lib/shared/light';

// `soon` is a place that will be cut to: some more of what it takes is made on each, and the
// answer says whether that was all of it.
export type Ask = { warm: Light } | { soon: Soon; number: number } | { order: Order; buffer: ArrayBuffer };
export type Answer = { warm: number } | { soon: boolean; number: number } | { id: number; buffer: ArrayBuffer; took: number };

const maker = new PlateMaker((night) => neighbourhood(night));
const answer = (message: Answer, moved: Transferable[] = []) => self.postMessage(message, { transfer: moved });

self.onmessage = ({ data }: MessageEvent<Ask>) => {
  if ('warm' in data) return answer({ warm: maker.warm(data.warm) });
  if ('soon' in data) return answer({ soon: maker.prepare(data.soon), number: data.number });
  const { order, buffer } = data, began = performance.now();
  maker.make(order, buffer);
  answer({ id: order.id, buffer, took: performance.now() - began }, [buffer]);
};
