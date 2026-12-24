// Home TV's four scenes, drawn into a 160 x 90 frame. Pure: given the moment
// and what is known, the same pixels every time, so a test can draw any scene
// in any state and components/home-tv.tsx only has to copy the result to the
// screen. Every position here is a pixel on that grid. See docs/HOME_TV.md.
//
// The frame fills the screen at eight times, so the outer few pixels are the
// part a television may crop. Text is kept at least two pixels in from every
// edge, and nothing that has to be read sits in the outermost one.
//
// The parts are in lib/tv/scenes/: kit.ts is what every scene shares, and
// studio.ts, forecast.ts (the weather and the week) and leave.ts are the
// scenes. A new scene is a file there, a case below and a name in SCENES
// (lib/shared/debug-flags.ts).

import type { Frame } from '@/lib/shared/pixel';
import { week, weather } from './scenes/forecast';
import type { TvFrame } from './scenes/kit';
import { leave } from './scenes/leave';
import { studio } from './scenes/studio';

export { BUBBLE_TOP, FRAME_MS, TICKER_TOP, TV_HEIGHT, TV_WIDTH, type TvFrame } from './scenes/kit';

export function drawTv(f: Frame, tv: TvFrame) {
  switch (tv.scene) {
    case 'weather': return weather(f, tv);
    case 'week': return week(f, tv);
    case 'leave': return leave(f, tv);
    default: return studio(f, tv);
  }
}
