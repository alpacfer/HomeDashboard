import { GLASS, written } from '@/lib/street/gpu/glass';
import type { Told } from '@/lib/street/gpu/teller';
import { packed as carried } from '@/lib/street/gpu/wardrobe';
import { HEIGHT, WIDTH } from '@/lib/street/render';
import type { News, Options } from './street-gpu/player';
import type { Sent } from './street-gpu.worker';

// The graphics chip of the page: two canvases, the worker that draws on them and the one that builds
// the street for it. The page itself never touches the chip.

export type StreetChip = { label(text: string): void; add(told: Told): void; close(): void };

// Whether there is a chip for it. One that the browser only imitates would be slower than the
// drawing in ./street-drawn, unless somebody insists.
export function chipThere(insist: boolean) {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || !HTMLCanvasElement.prototype.transferControlToOffscreen) return false;
  try {
    const gl = new OffscreenCanvas(1, 1).getContext('webgl2', { failIfMajorPerformanceCaveat: !insist });
    const there = !!gl && (gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) as number) >= 256 && (gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) as number) >= 4;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return there;
  } catch {
    return false;
  }
}

// How often to look whether the worker is still there, and for how many looks in a row it may be
// silent: many before the first picture, for which it has to build half the street.
const LOOK_MS = 5000, PATIENCE = 12, QUIET = 3;
// What the page sends is on the screen by then.
const SHOWN_MS = 2000;

export function openChip(holder: HTMLElement, options: Options, tell: (news: News) => void): StreetChip {
  const canvas = (name: string, height = HEIGHT) => Object.assign(document.createElement('canvas'), { className: name, width: WIDTH, height });
  const world = canvas('tv-screen street-smooth'), glass = GLASS.map(({ name, from, to }) => canvas('street-instruments street-glass-' + name, to - from));
  world.setAttribute('role', 'img');
  for (const band of glass) band.setAttribute('aria-hidden', 'true');
  holder.replaceChildren(world, ...glass);
  const painter = new Worker(new URL('./street-gpu.worker.ts', import.meta.url), { type: 'module' });
  const builder = new Worker(new URL('./street-supply.worker.ts', import.meta.url), { type: 'module' });
  const between = new MessageChannel(), street = world.transferControlToOffscreen(), over = glass.map((band) => band.transferControlToOffscreen());
  let quiet = 0, begun = false, clearing = 0;
  painter.onmessage = ({ data }: MessageEvent<News>) => {
    quiet = 0;
    begun = true;
    tell(data);
  };
  painter.onerror = builder.onerror = () => tell('lost');
  builder.postMessage(between.port2, [between.port2]);
  painter.postMessage({ world: street, glass: over, builder: between.port1, options } satisfies Sent, [street, ...over, between.port1]);
  const watch = window.setInterval(() => {
    quiet = document.hidden ? 0 : quiet + 1;
    if (quiet > (begun ? QUIET : PATIENCE)) tell('lost');
  }, LOOK_MS);
  // A band is there before something is on it, and until nothing has been for a while.
  const clear = (bands: readonly boolean[]) => {
    window.clearTimeout(clearing);
    bands.forEach((is, i) => {
      if (!is) glass[i].classList.remove('street-glass-clear');
    });
    clearing = window.setTimeout(() => bands.forEach((is, i) => glass[i].classList.toggle('street-glass-clear', is)), SHOWN_MS);
  };
  return {
    label: (text) => world.setAttribute('aria-label', text),
    add(told) {
      const { parts, legend, said, clothes } = told;
      if (legend) clear(GLASS.map((band) => !written(legend.buffer, legend.width, band)));
      const moved = [parts.buffer as ArrayBuffer, ...(legend ? [legend.buffer] : []), ...(said?.art ? [said.art.pixels as ArrayBuffer] : []), ...(clothes ? carried(clothes) : [])];
      painter.postMessage({ told } satisfies Sent, moved);
    },
    close() {
      window.clearInterval(watch);
      window.clearTimeout(clearing);
      painter.terminate();
      builder.terminate();
      holder.replaceChildren();
    },
  };
}
