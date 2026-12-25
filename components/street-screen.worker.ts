// Has the two canvases of the street page, and shows on them what the page sends: see
// ./street-show.ts. Nothing is worked out here, so that it is always in time.
import { Show, type Picture } from './street-show';

export type Sent = { world: OffscreenCanvas; glass: OffscreenCanvas } | { picture: Picture; every: number };

let show: Show | undefined;
self.onmessage = ({ data }: MessageEvent<Sent>) => {
  if ('picture' in data) show?.add(data.picture, data.every);
  else show = new Show(data.world, data.glass, (news, moved = []) => self.postMessage(news, { transfer: moved }));
};
