// The street in Node, for every tool that plays it: one way to start it, with the buses
// and the weather of the demo, everything painted at once, and nothing fetched.
//
//   const play = await openStreet({ seed: 3, weather: 'snow', light: 'night' });
//   for (let i = 0; i < 300; i++) play.paint(i / FPS);
//
// The same options are the same street, to the last pixel. The modules come from the
// folder this process was started in, or from `root`, so a tool can play any version of the
// engine: see ./versions.mjs.
import { engine } from './versions.mjs';

export const FPS = 30, START = Date.parse('2026-12-19T14:30:25Z');
// How long the buses of one timetable last, in seconds. The page asks as often.
const TIMETABLE = 120;

// `light` is day, night, dawn or dusk, `weather` a condition, `half` the 320 x 180 street.
// `shot` keeps to one way of filming, as ?shot= does. `crew` is given the class that makes
// plates and says who does; without it the street makes its own. `filmed: false` is a street
// with no camera at all: nobody is out of the picture then, and everybody moves in full on
// every frame (lib/street/physics/watch.ts).
export async function openStreet({ seed = 0, weather: condition = 'clear', light = 'day', start = START, half = false, filmed = true, shot, crew, root } = {}) {
  const { Street, streetDemo } = await engine('street/street.ts', root);
  const { demoTransitData } = await engine('data/transit-demo.ts', root);
  const { demoWeatherHours } = await engine('data/weather-demo.ts', root);
  const { forecastView } = await engine('data/forecast-view.ts', root);
  const weather = forecastView(demoWeatherHours(new Date(start), condition), new Date(start));
  const street = new Street(seed, !half, !filmed, { shot, ...(crew ? { crew: await crew() } : {}) });
  let transit, slot;
  // All that the street is told about a moment.
  const moment = (seconds) => {
    const at = Math.floor(seconds / TIMETABLE), now = start + seconds * 1000;
    if (slot !== at) transit = streetDemo(demoTransitData(start + (slot = at) * TIMETABLE * 1000));
    return { seconds, now, time: now, weather, transit, light };
  };
  return {
    street, weather, moment,
    // Everybody moves, and nothing is drawn.
    advance: (seconds) => street.advance(moment(seconds)),
    // A frame as the page has it. `simulated` is called between moving and drawing.
    paint: (seconds, simulated) => street.paint(moment(seconds), false, simulated),
  };
}
