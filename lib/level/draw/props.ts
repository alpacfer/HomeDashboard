// Every kind of prop there is, and what draws it: the lists of the files that
// draw them, joined. A kind with no drawing does not compile here.

import { BUS } from './bus';
import { BOARDING } from './bus-boarding';
import { ROOF } from './bus-roof';
import { BUS_STOP } from './bus-stop';
import { FORECAST } from './forecast';
import { GEAR_FOUND } from './hero-gear';
import { OBSTACLES } from './obstacles';
import type { At, Kind, Layer, Of, Painters } from './painter';
import { STATIONS } from './stations';
import { THINGS } from './things';
import { WEEK } from './week';
import { LEVEL_WIDTH as W, thingX, type Level } from '@/lib/level/world';
import type { Frame } from '@/lib/shared/pixel';

// Kinds that stand on no layer, and what draws them instead, called by name
// from level.ts.
const ELSEWHERE = {
  // An hour's sky, and whose backdrop it is: every column asks columns.ts.
  weather: {},
  scenery: {},
  // sky.ts, bus-roof.ts and bus-stop.ts.
  rainbow: {},
  dark: {},
  'departure-set': {},
  // The building that goes up a floor an hour, and the garden: lib/level/events.ts.
  tower: {},
  garden: {},
};

const DRAWINGS: { readonly [K in Kind]: Painters<K> } = {
  ...BUS, ...BUS_STOP, ...BOARDING, ...ROOF, ...THINGS, ...FORECAST, ...WEEK, ...STATIONS, ...GEAR_FOUND, ...OBSTACLES, ...ELSEWHERE,
};

export function drawProp<K extends Kind>(frame: Frame, l: Level, prop: Of<K>, layer: Layer, at: At, hx: number) {
  const painters: Painters<K> = DRAWINGS[prop.kind as K];
  painters[layer]?.(frame, l, at(prop.x), prop, at, hx);
}

// Every prop with something on a layer, in the order the level was built.
export function drawProps(frame: Frame, l: Level, layer: Layer, at: At, hx: number) {
  for (const prop of l.props) {
    if (!DRAWINGS[prop.kind][layer]) continue;
    // A thing is culled by where it is drawn: on a bus, that is not where it is met.
    const x = at(prop.kind === 'thing' ? thingX(l, prop) : prop.x);
    if (x > W + 280 || x < -320 - ('w' in prop ? prop.w : 0)) continue;
    drawProp(frame, l, prop, layer, at, hx);
  }
}
