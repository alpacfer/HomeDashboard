// An offline frame of the same renderer the page uses. This cannot verify
// browser layout or frame pacing. Those still need the Chrome tools.
import { Street, streetDemo } from '../../lib/street/street.ts';
import { debugFlags, pinnedNow } from '../../lib/shared/debug-flags.ts';
import { demoTransitData } from '../../lib/data/transit-demo.ts';
import { demoWeatherHours } from '../../lib/data/weather-demo.ts';
import { forecastView } from '../../lib/data/forecast-view.ts';
import { lightAt } from '../../lib/shared/light.ts';
import { createFrame } from '../../lib/shared/pixel.ts';
import { pageUrl } from './browser.mjs';
import { png } from './png.mjs';

export function streetFrame(options) {
  const seconds = options.streetFrame;
  const url = new URL(pageUrl(options));
  const flags = debugFlags(url.search);
  if (
    !Number.isFinite(seconds) ||
    seconds < 0 ||
    flags.transit !== 'demo' ||
    !['off', 'demo'].includes(flags.weather)
  ) {
    throw new Error('Use --street-frame <seconds> --offline --transit-demo for direct rendering.');
  }
  const instant = pinnedNow(flags.time, new Date('2026-12-19T14:30:25Z'));
  const time = instant.getTime();
  const weather = forecastView(demoWeatherHours(instant, flags.condition), instant);
  const transit = streetDemo(demoTransitData(time - (seconds % 120) * 1000));
  const street = new Street(options.streetSeed ?? 0, flags.quality !== 'half', url.searchParams.get('camera') === 'diagnostic', { shot: flags.shot ?? undefined });
  // Run in at the same cadence as the display to capture local reactions.
  if (!options.reducedMotion) {
    for (let i = Math.min(2700, Math.floor(seconds * 30)); i > 0; i--) {
      const dt = i / 30;
      street.advance({
        seconds: seconds - dt,
        now: time - dt * 1000,
        time,
        weather,
        transit,
        light: flags.sky ?? lightAt(time),
      });
    }
  }
  // Optional close inspection of a subject in the final offline frame.
  // Leave every simulation step unchanged.
  const subject = url.searchParams.get('inspect');
  if (subject && street.live && !options.reducedMotion) {
    street.live.director.frame = ({ actors }) => {
      const a = actors.find(a => a.service === subject || a.key === subject ||
        (subject === 'mechanic' && a.key?.startsWith('mechanic:')) ||
        (subject === 'reverse' && a.kind === 'bike' && a.intent === 'reverse'));
      if (!a) throw new Error('No visible subject in simulation for ' + subject);
      const angle = -a.angle + Number(url.searchParams.get('offset') ?? 0.6);
      const c = Math.cos(angle), s = Math.sin(angle);
      const distance = subject === 'reverse' ? 4 : 8;
      return { shot: 'inspect', next: { camera: { x: a.x + distance * s, z: a.z + distance * c, height: 2.2,
        angle, c, s, pitch: Math.atan2(1, distance) } } };
    };
  }
  const frame = street.draw(
    { seconds, now: time, time, weather, transit, light: flags.sky ?? lightAt(time) },
    options.reducedMotion,
  );
  const output = createFrame(frame.width * 2, frame.height * 2);
  const source = new Uint32Array(frame.data.buffer),
    target = new Uint32Array(output.data.buffer);
  for (let y = 0; y < output.height; y++) {
    for (let x = 0; x < output.width; x++) target[y * output.width + x] = source[(y >> 1) * frame.width + (x >> 1)];
  }
  return png(output);
}
