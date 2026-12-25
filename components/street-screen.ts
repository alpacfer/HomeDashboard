import type { Frame } from '@/lib/shared/pixel';
import { HEIGHT, WIDTH } from '@/lib/street/render';
import { Show, type News, type Picture, type Sheet } from './street-show';
import type { Sent } from './street-screen.worker';

// The two canvases of the street page and whoever shows pictures on them: a worker, which
// goes on at its even pace while the page is at work on a picture that takes long. A browser
// without one, or one that stops, gets the same on the page's own thread.

export type StreetScreen = {
  // What a screen reader says of it.
  label(text: string): void;
  // Send a picture that stays for so many refreshes. Its memory is only read.
  show(world: Frame | undefined, legend: Frame | null, every: number): void;
  close(): void;
};

// Buffers that wait to be filled again, at most, and how often to look whether the worker is
// still there. Its thread can go without a word, when a stick runs out of memory.
const SPARE = 4, LOOK_MS = 5000;

// `alone` is for a page on which next to nothing moves: that needs nobody to show it.
export function openScreen(holder: HTMLElement, alone: boolean, tell: (news: News) => void): StreetScreen {
  const spare: ArrayBuffer[] = [];
  let worker: Worker | undefined, show: Show | undefined, world!: HTMLCanvasElement, text = '';
  // Pictures that have not come on, and for how many looks in a row nothing has.
  let waiting = 0, quiet = 0;

  const canvas = (name: string) => Object.assign(document.createElement('canvas'), { className: name, width: WIDTH, height: HEIGHT });
  // New ones each time: a canvas can be given away only once.
  const lay = () => {
    const glass = canvas('street-instruments');
    world = canvas('tv-screen');
    world.setAttribute('role', 'img');
    world.setAttribute('aria-label', text);
    glass.setAttribute('aria-hidden', 'true');
    holder.replaceChildren(world, glass);
    return glass;
  };
  const hear = (news: News) => {
    quiet = 0;
    if (typeof news === 'object') {
      waiting--;
      for (const buffer of news.back) if (spare.length < SPARE) spare.push(buffer);
    }
    tell(news);
  };
  const byHand = () => {
    worker?.terminate();
    worker = undefined;
    const glass = lay();
    show = new Show(world, glass, hear);
    waiting = 0;
  };
  const fail = () => {
    byHand();
    tell('lost');
    tell('restored');
  };
  const begin = () => {
    if (alone || typeof Worker === 'undefined' || !HTMLCanvasElement.prototype.transferControlToOffscreen) return byHand();
    try {
      worker = new Worker(new URL('./street-screen.worker.ts', import.meta.url), { type: 'module' });
      const glass = lay().transferControlToOffscreen(), street = world.transferControlToOffscreen();
      worker.onmessage = ({ data }: MessageEvent<News>) => hear(data);
      worker.onerror = fail;
      worker.postMessage({ world: street, glass } satisfies Sent, [street, glass]);
    } catch {
      byHand();
    }
  };
  begin();
  const watch = window.setInterval(() => {
    quiet = worker && waiting > 0 && !document.hidden ? quiet + 1 : 0;
    if (quiet > 2) fail();
  }, LOOK_MS);

  const copy = ({ data, width }: Frame): Sheet => {
    const at = spare.findIndex((one) => one.byteLength === data.byteLength);
    const buffer = at < 0 ? new ArrayBuffer(data.byteLength) : spare.splice(at, 1)[0];
    // Another size will not come back soon, and its memory is wanted elsewhere.
    if (at < 0) spare.length = 0;
    new Uint8Array(buffer).set(data);
    return { buffer, width };
  };
  return {
    label(words) {
      text = words;
      world.setAttribute('aria-label', words);
    },
    show(street, legend, every) {
      const picture: Picture = { world: street && copy(street), legend: legend ? copy(legend) : undefined };
      waiting++;
      if (!worker) return show!.add(picture, every);
      worker.postMessage({ picture, every } satisfies Sent, [picture.world, picture.legend].flatMap((sheet) => (sheet ? [sheet.buffer] : [])));
    },
    close() {
      window.clearInterval(watch);
      worker?.terminate();
      show?.close();
      holder.replaceChildren();
    },
  };
}
