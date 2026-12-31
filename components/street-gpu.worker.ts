// Has the two canvases of the street page and the graphics chip, and plays on them what the page
// tells: see ./street-gpu/player.ts.
import type { Told } from '@/lib/street/gpu/teller';
import { Player, type News, type Options } from './street-gpu/player';

export type Sent = { world: OffscreenCanvas; glass: OffscreenCanvas; builder: MessagePort; options: Options } | { told: Told };

let player: Player | undefined;
const tell = (news: News) => self.postMessage(news);
self.onmessage = ({ data }: MessageEvent<Sent>) => {
  if ('told' in data) return player?.add(data.told);
  try {
    player = new Player(data.world, data.glass, data.builder, tell, data.options);
  } catch (error) {
    console.warn(error);
    tell('lost');
  }
};
