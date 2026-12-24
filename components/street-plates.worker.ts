// Paints the plates of a camera that moves, away from the page's own thread: see
// lib/street/render/plates/. The page starts two of these and shares the plates out
// among them: ./street-crew.ts. Nothing is drawn or fetched here, only arrays are
// filled in, and they go back and forth without being copied.
import { neighbourhood } from '@/lib/street/model';
import { PlateMaker, type Order } from '@/lib/street/render';
import type { Light } from '@/lib/shared/light';

export type Ask = { warm: Light } | { order: Order; buffer: ArrayBuffer };
export type Answer = { warm: number } | { id: number; buffer: ArrayBuffer; took: number };

const maker = new PlateMaker((night) => neighbourhood(night));
const answer = (message: Answer, moved: Transferable[] = []) => self.postMessage(message, { transfer: moved });

self.onmessage = ({ data }: MessageEvent<Ask>) => {
  if ('warm' in data) return answer({ warm: maker.warm(data.warm) });
  const { order, buffer } = data, began = performance.now();
  maker.make(order, buffer);
  answer({ id: order.id, buffer, took: performance.now() - began }, [buffer]);
};
