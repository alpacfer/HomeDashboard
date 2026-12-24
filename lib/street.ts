import { copenhagenClock } from './copenhagen';
import { StreetDirector, cameraDetails, streetCamera, platformCamera, impactCamera } from './street-camera';
import { sprite, drawSprite, drawText, fillRect, FONT_TEXT, textWidth, type Frame, type Rgb } from './pixel';
import { conditionIcon, ICONS, PALETTE as P } from './tv-art';
import { type ForecastView, type Light } from './tv-script';
import { LINES, BOARD_EXPIRED_MS, BOARD_STALE_MS, boardKey, type TransitData } from './transit';
import { Services } from './street-services';
import { neighbourhood, traffic, responders, interact, type Actor } from './street-model';
import { StreetPhysics } from './street-physics';
import { StreetView, type Mesh } from './street-render';
import { streetBuses, type Bus } from './street-traffic';

// Leave room for compositing and data refreshes. These rates divide a
// 60 Hz display evenly. Separate thresholds keep a busy shot from making
// the cadence oscillate. A single slow frame (e.g. baking shadows) is capped.
export class StreetCadence {
  private average = 0;
  private rate = 30;
  private next = 0;
  private frozen = false;

  due(stamp: number, reduced: boolean) {
    if (reduced === this.frozen && stamp < this.next - 1) return false;
    const interval = 1000 / (reduced ? 1 : this.rate);
    if (this.frozen !== reduced || stamp - this.next > interval / 2) this.next = stamp;
    this.frozen = reduced;
    this.next += interval;
    return true;
  }

  record(milliseconds: number) {
    if (this.frozen) return;
    this.average += (Math.min(100, milliseconds) - this.average) / 12;
    if (this.average > 45) this.rate = 15;
    else if (this.average < 24) this.rate = 30;
    else if ((this.rate === 30 && this.average > 30) || (this.rate === 15 && this.average < 39)) this.rate = 20;
  }
}

type StreetState = {
  time: number;
  now: number;
  seconds: number;
  light: Light;
  weather: ForecastView | null;
  transit: TransitData | null;
  trips: Bus[];
  frozen?: boolean;
};

// Put two calls inside the demo's two-minute refresh interval. Both the
// board and the model use this same time, only with ?transit=demo.
export function streetDemo(data: TransitData | null): TransitData | null {
  const board = data?.boards['164:west'];
  if (!data || !board?.length) return data;
  const expected = data.generatedAt + 8000;
  const boards: TransitData['boards'] = {
    ...data.boards,
    '164:west': [{ ...board[0], expected, scheduled: expected }, ...board.slice(1)],
  };
  const south = data.boards['150S:south'];
  if (south?.length) {
    const arrival = data.generatedAt + 31000;
    boards['150S:south'] = [{ ...south[0], expected: arrival, scheduled: arrival }, ...south.slice(1)];
  }
  return { ...data, boards };
}

// The same rolling hour feeds the visible board and the screen reader.
export function busHour(data: TransitData | null, now: number) {
  if (data?.status !== 'ready' || now - data.generatedAt > BOARD_EXPIRED_MS) return [];
  return LINES.filter((line) => line.style !== 's-train').flatMap((line) =>
    line.directions.map((direction) => {
      const calls = data.boards[boardKey(line.id, direction.key)] ?? [];
      const departures = calls
        .filter((d) => !d.cancelled && d.expected >= now && d.expected <= now + 3600000)
        .map((d) => d.expected)
        .sort((a, b) => a - b);
      return { line: line.id, destination: direction.destination, departures };
    }),
  );
}

export function streetSummary(time: number, now: number, weather: ForecastView | null, data: TransitData | null) {
  const boards = busHour(data, now).map(
    (row) =>
      row.line +
      ' to ' +
      row.destination +
      ' ' +
      (row.departures.length ? row.departures.map(copenhagenClock).join(', ') : 'no departures in the next hour'),
  );
  return [
    'Kildegårds Plads',
    copenhagenClock(time),
    weather ? Math.round(weather.temperature) + '°C' : 'Weather unavailable',
    ...(boards.length ? boards : ['Bus times unavailable']),
  ].join(', ');
}

function label(frame: Frame, text: string, right: number, y: number, colour: Rgb, scale = 2) {
  const x = right - textWidth(FONT_TEXT, text, scale);
  const stroke = scale > 2 ? 2 : 1;
  drawText(frame, FONT_TEXT, text, x, y, colour, { scale, outline: { colour: P.ink, radius: stroke } });
  if (scale > 2) drawText(frame, FONT_TEXT, text, x + 1, y, colour, { scale });
}

const mapInfo = sprite(
  [
    '...wwwww...',
    '.wwkkkkkww.',
    '.wkkkwkkkw.',
    'wkkkkkkkkkw',
    'wkkkwwkkkkw',
    'wkkkkwkkkkw',
    'wkkkkwkkkkw',
    'wkkkwwwkkkw',
    '.wkkkkkkkw.',
    '.wwkkkkkww.',
    '...wwwww...',
  ],
  { w: P.silver, k: P.ink },
  P.ink,
);

// Keep the centre clear. Thinly shade the street below the lettering, leaving
// the moving foreground visible and keeping the RGB555 world palette intact.
function instruments(f: Frame, state: StreetState) {
  const { weather, time, now, transit, seconds } = state;
  // The link remains on the small information glyph after startup.
  if (seconds < 5) label(f, '© OPENSTREETMAP', 101, 253, P.white, 1);
  drawSprite(f, mapInfo, 12, 273);
  label(f, copenhagenClock(time), 627, 12, P.white, 3);
  if (weather) {
    label(f, Math.round(weather.temperature) + '°', 526, 16, P.cream);
    drawSprite(f, ICONS[conditionIcon(weather.kind, state.light === 'night')], 460, 13, 3);
  }
  const rows = busHour(transit, now);
  if (!rows.length) {
    label(f, 'BUS TIMES UNAVAILABLE', 444, 328, P.cream);
    return;
  }
  const pixels = new Uint32Array(f.data.buffer);
  for (let y = 270; y < f.height; y++) {
    const amount = Math.max(2, 8 - ((y - 270) >> 2));
    for (let i = y * f.width; i < (y + 1) * f.width; i++) {
      const p = pixels[i];
      pixels[i] =
        0xff100808 | ((((p & 0xf800f8) * amount) >>> 3) & 0xf800f8) | ((((p & 0xf800) * amount) >>> 3) & 0xf800);
    }
  }
  if (transit && now - transit.generatedAt > BOARD_STALE_MS) label(f, 'STALE TIMES', 382, 249, P.amber);
  for (const [i, row] of rows.entries()) {
    const x = 72 + i * 124;
    const colour = row.line === '150S' ? P.sky : P.yellow;
    const w = textWidth(FONT_TEXT, row.line, 2);
    fillRect(f, x - w / 2 - 6, 268, x + w / 2 + 6, 289, P.ink);
    fillRect(f, x - w / 2 - 4, 270, x + w / 2 + 4, 287, colour);
    drawText(f, FONT_TEXT, row.line, x - w / 2, 272, P.ink, { scale: 2 });
    const centred = (text: string, centre: number, y: number, colour: Rgb, scale = 2) =>
      label(f, text, centre + Math.floor(textWidth(FONT_TEXT, text, scale) / 2), y, colour, scale);
    centred(row.destination.toUpperCase(), x, 292, P.white);
    const [next, ...later] = row.departures;
    if (next === undefined) {
      centred('--:--', x, 316, P.silver);
      continue;
    }
    centred(copenhagenClock(next), x, 311, next - now <= 240000 ? P.yellow : P.lime, 3);
    const pages = Math.max(1, Math.ceil(later.length / 2));
    const page = Math.floor(seconds / 8) % pages;
    const pair = later.slice(page * 2, page * 2 + 2);
    for (const [j, expected] of pair.entries()) {
      centred(copenhagenClock(expected), x + (pair.length === 1 ? 0 : j === 0 ? -29 : 29), 337, P.white);
    }
    if (pages > 1)
      for (let j = 0; j < pages; j++)
        fillRect(f, x - pages * 4 + j * 8, 356, x - pages * 4 + j * 8 + 5, 358, page === j ? colour : P.slate);
  }
}

function simulate(state: StreetState, seed: number, physics: StreetPhysics, assets: Actor[], services?: Services) {
  const seconds = state.frozen ? 0 : state.seconds;
  const night = state.light === 'night';
  const actors = traffic(seconds, state.trips, night, seed, state.now, physics);
  const kind = state.weather?.kind;
  const grip =
    kind === 'snow' || kind === 'sleet' ? 0.68 : kind === 'heavy-rain' ? 0.78 : state.weather?.wet ? 0.88 : 1;
  if (services) {
    services.prepare(seconds);
    responders(services, seconds, actors);
  }
  const bodies = interact(physics, seconds, actors, assets, grip);
  services?.update(seconds, bodies, physics.impact);
  return { actors, bodies, seconds, night };
}

export function drawStreet(
  view: StreetView,
  block: Mesh,
  state: StreetState,
  seed = 0,
  physics = new StreetPhysics(),
  assets: Actor[] = [],
  director?: StreetDirector,
  services?: Services,
) {
  const { actors, seconds, night } = simulate(state, seed, physics, assets, services);
  const diagnostic = director ? undefined : streetCamera(seconds, actors, seed);
  const { camera, hide, overlay } = diagnostic
    ? impactCamera(physics.impact, seconds) ?? platformCamera(state.trips, state.now, diagnostic.shot) ?? diagnostic
    : director!.frame(seconds, actors, seed, physics.impact, state.trips, state.now);
  const f = view.draw(
    camera,
    state.light,
    block,
    hide ? actors.filter((a) => a !== hide) : actors,
    state.weather,
    seconds,
  );
  cameraDetails(f, overlay, seconds, night);
  instruments(f, state);
  return f;
}

export class Street {
  private readonly view: StreetView;
  private director?: StreetDirector;
  constructor(private readonly seed = 0, fullDetail = false, diagnostic = false) {
    if (!diagnostic) this.director = new StreetDirector();
    this.view = new StreetView(fullDetail ? 1 : 2);
  }
  private physics = new StreetPhysics();
  private services = new Services();
  private assets: Actor[] = [];
  private night = false;
  private block?: Mesh;
  private trips: Bus[] = [];
  private prepare(state: Omit<StreetState, 'trips'>, reduced: boolean) {
    const night = state.light === 'night';
    if (!this.block || this.night !== night) {
      this.assets = [];
      this.block = neighbourhood(night, this.assets);
      this.night = night;
    }
    this.trips = reduced ? [] : streetBuses(state.transit, state.now, this.trips, state.seconds);
    const time = reduced ? Math.floor(state.time / 60000) * 60000 : state.time;
    return { ...state, time, frozen: reduced, trips: this.trips };
  }
  // Direct captures can advance the same simulation without rasterising
  // every intermediate frame. The live display never replays lost frames.
  advance(state: Omit<StreetState, 'trips'>) {
    const prepared = this.prepare(state, false);
    const world = simulate(prepared, this.seed, this.physics, this.assets, this.services);
    const framing = this.director?.frame(world.seconds, world.actors, this.seed, this.physics.impact, prepared.trips, state.now);
    // Offline probes must copy any poses they keep. The next step can
    // mutate service vehicles, workers and other persistent bodies.
    return { ...world, camera: framing?.camera };
  }
  draw(state: Omit<StreetState, 'trips'>, reduced: boolean) {
    const prepared = this.prepare(state, reduced);
    return drawStreet(
      this.view,
      this.block!,
      prepared,
      this.seed,
      reduced ? new StreetPhysics() : this.physics,
      this.assets,
      reduced ? undefined : this.director,
      reduced ? undefined : this.services,
    );
  }
}
