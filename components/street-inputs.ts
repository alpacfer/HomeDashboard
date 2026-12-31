import type { DebugFlags } from '@/lib/shared/debug-flags';
import { pinnedNow } from '@/lib/shared/debug-flags';
import { lightAt, type Light } from '@/lib/shared/light';
import { forecastView } from '@/lib/data/forecast-view';
import type { TransitData } from '@/lib/data/transit';
import type { WeatherHour } from '@/lib/data/weather';
import { streetDemo, streetSummary } from '@/lib/street/street';

// What the page knows of the world outside, as the street wants it: the light, the weather and the
// buses of a moment. Worked out again when something new has come in, and every ten seconds.

export type Latest = { hours: WeatherHour[] | null; data: TransitData | null; reduced: boolean };

export class StreetInputs {
  private update = 0;
  private minute = -1;
  private previous: Latest | null = null;
  private weather = null as ReturnType<typeof forecastView>;
  private transit: TransitData | null = null;
  private light: Light = 'day';

  // `label` is what a screen reader says of the street.
  constructor(private readonly flags: DebugFlags, private readonly label: (text: string) => void) {}

  // `now` is the time of day that a picture will be on at, and `moment` the same on the page's clock.
  read(state: Latest, now: number, moment: number) {
    const { flags } = this, at = pinnedNow(flags.time, new Date(now)), time = at.getTime();
    if (state !== this.previous || moment >= this.update) {
      if (state.hours !== this.previous?.hours || this.minute !== Math.floor(now / 60000)) {
        this.weather = forecastView(state.hours, at);
        this.minute = Math.floor(now / 60000);
      }
      this.transit = flags.transit === 'demo' ? streetDemo(state.data) : state.data;
      this.light = flags.sky ?? lightAt(time);
      this.label(streetSummary(time, now, this.weather, this.transit));
      this.update = moment + 10000;
      this.previous = state;
    }
    return { now, time, light: this.light, transit: this.transit, weather: this.weather };
  }
}
