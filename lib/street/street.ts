import { copenhagenClock } from '@/lib/shared/copenhagen';
import { StreetDirector, cameraDetails, overlayMoves, streetCamera, platformCamera, impactCamera, type Blinks, type Framing } from './camera';
import { createFrame, sprite, drawSprite, drawText, fillRect, FONT_TEXT, textWidth, type Frame, type Rgb } from '@/lib/shared/pixel';
import { conditionIcon, ICONS, PALETTE as P } from '@/lib/shared/tv-art';
import type { ForecastView } from '@/lib/data/forecast-view';
import type { Light } from '@/lib/shared/light';
import { LINES, BOARD_EXPIRED_MS, BOARD_STALE_MS, boardKey, type TransitData } from '@/lib/data/transit';
import { Film, without, type Note } from './film';
import { Services } from './services';
import { neighbourhood, populationOf, railwayOf, traffic, responders, interact, watched, blinksOf, type Actor } from './model';
import { Talks } from './talk';
import { StreetPhysics } from './physics';
import { alone, HEIGHT, PlateMaker, StreetView, WIDTH, type Camera, type Crew, type Mesh } from './render';
import { streetBuses, type Bus } from './traffic';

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
type Overlay = Framing['overlay'];
export type { Note };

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

// Everything the instruments say. The same reading draws the same pixels, so
// the page repaints them only when this changes.
function reading({ weather, time, now, transit, seconds, light }: StreetState) {
  return {
    // The link remains on the small information glyph after startup.
    credit: seconds < 5,
    clock: copenhagenClock(time),
    temperature: weather && Math.round(weather.temperature) + '°',
    icon: weather && conditionIcon(weather.kind, light === 'night'),
    stale: !!transit && now - transit.generatedAt > BOARD_STALE_MS,
    rows: busHour(transit, now).map(({ line, destination, departures: [next, ...later] }) => {
      const pages = Math.max(1, Math.ceil(later.length / 2));
      const page = Math.floor(seconds / 8) % pages;
      return {
        line,
        destination: destination.toUpperCase(),
        next: next === undefined ? null : copenhagenClock(next),
        soon: next - now <= 240000,
        later: later.slice(page * 2, page * 2 + 2).map(copenhagenClock),
        page,
        pages,
      };
    }),
  };
}

// Keep the centre clear. Thinly shade the street below the lettering, leaving
// the moving foreground visible and keeping the RGB555 world palette intact.
function instruments(f: Frame, { credit, clock, temperature, icon, stale, rows }: ReturnType<typeof reading>) {
  if (credit) label(f, '© OPENSTREETMAP', 101, 253, P.white, 1);
  drawSprite(f, mapInfo, 12, 273);
  label(f, clock, 627, 12, P.white, 3);
  if (temperature && icon) {
    label(f, temperature, 526, 16, P.cream);
    drawSprite(f, ICONS[icon], 460, 13, 3);
  }
  if (!rows.length) {
    label(f, 'BUS TIMES UNAVAILABLE', 444, 328, P.cream);
    return;
  }
  const pixels = new Uint32Array(f.data.buffer);
  for (let y = 270; y < f.height; y++) {
    const amount = Math.max(2, 8 - ((y - 270) >> 2));
    // On the page's own layer the street is not underneath to be shaded, so
    // lay black over it at the same strength and let the compositor do it.
    const veil = Math.max(0, 255 - 32 * amount) << 24;
    for (let i = y * f.width; i < (y + 1) * f.width; i++) {
      const p = pixels[i];
      pixels[i] = p
        ? 0xff100808 | ((((p & 0xf800f8) * amount) >>> 3) & 0xf800f8) | ((((p & 0xf800) * amount) >>> 3) & 0xf800)
        : veil;
    }
  }
  if (stale) label(f, 'STALE TIMES', 382, 249, P.amber);
  for (const [i, row] of rows.entries()) {
    const x = 72 + i * 124;
    const colour = row.line === '150S' ? P.sky : P.yellow;
    const w = textWidth(FONT_TEXT, row.line, 2);
    fillRect(f, x - w / 2 - 6, 268, x + w / 2 + 6, 289, P.ink);
    fillRect(f, x - w / 2 - 4, 270, x + w / 2 + 4, 287, colour);
    drawText(f, FONT_TEXT, row.line, x - w / 2, 272, P.ink, { scale: 2 });
    const centred = (text: string, centre: number, y: number, colour: Rgb, scale = 2) =>
      label(f, text, centre + Math.floor(textWidth(FONT_TEXT, text, scale) / 2), y, colour, scale);
    centred(row.destination, x, 292, P.white);
    if (row.next === null) {
      centred('--:--', x, 316, P.silver);
      continue;
    }
    centred(row.next, x, 311, row.soon ? P.yellow : P.lime, 3);
    for (const [j, text] of row.later.entries()) {
      centred(text, x + (row.later.length === 1 ? 0 : j === 0 ? -29 : 29), 337, P.white);
    }
    if (row.pages > 1)
      for (let j = 0; j < row.pages; j++)
        fillRect(f, x - row.pages * 4 + j * 8, 356, x - row.pages * 4 + j * 8 + 5, 358, row.page === j ? colour : P.slate);
  }
}

function simulate(state: StreetState, seed: number, physics: StreetPhysics, assets: Actor[], services?: Services) {
  const seconds = state.frozen ? 0 : state.seconds;
  const night = state.light === 'night';
  const kind = state.weather?.kind, wet = kind === 'rain' || kind === 'heavy-rain' || kind === 'sleet';
  const actors = traffic(seconds, state.trips, night, seed, state.now, physics, wet);
  const grip =
    kind === 'snow' || kind === 'sleet' ? 0.68 : kind === 'heavy-rain' ? 0.78 : state.weather?.wet ? 0.88 : 1;
  if (services) {
    services.prepare(seconds, populationOf(physics)?.scene);
    responders(services, seconds, actors);
  }
  const bodies = interact(physics, seconds, actors, assets, grip);
  services?.update(seconds, physics);
  return { actors, bodies, seconds, night };
}

export class Street {
  private readonly view: StreetView;
  private readonly live?: Film;
  // `crew` makes the pictures of a camera that moves. Without one there is none, and
  // unless it is given one the street does that by itself, as slowly as that is.
  constructor(
    private readonly seed = 0, full = true, diagnostic = false,
    { shot, crew = alone(() => new PlateMaker((night) => neighbourhood(night))) }: { shot?: string; crew?: Crew<Note> | null } = {},
  ) {
    this.view = new StreetView(full ? 1 : 2);
    if (!diagnostic) this.live = new Film(this.view, new StreetDirector(seed, shot), crew ?? undefined);
    this.talks = new Talks(seed);
    this.small = {
      width: WIDTH / 2,
      height: HEIGHT / 2,
      data: new Uint8ClampedArray(this.view.frame.data.buffer, 0, WIDTH * HEIGHT),
    };
  }
  // The world at half the size, in the same memory.
  private readonly small: Frame;
  private glass?: Frame;
  private shown = '';
  private read?: Pick<StreetState, 'now' | 'light' | 'weather' | 'transit'> & { overlay: Overlay; sway: number };
  private physics = new StreetPhysics();
  private services = new Services();
  readonly talks: Talks;
  private assets: Actor[] = [];
  private night = false;
  private block?: Mesh;
  private trips: Bus[] = [];
  // The square by day and by night. To build one takes the stick more than half a second, so each is
  // kept, and a page that may take its time at the start asks for both of them then.
  private readonly blocks = new Map<boolean, { block: Mesh; assets: readonly Actor[] }>();
  private built(night: boolean) {
    let own = this.blocks.get(night);
    if (!own) {
      const assets: Actor[] = [];
      this.blocks.set(night, (own = { block: neighbourhood(night, assets), assets }));
    }
    return own;
  }
  warm() {
    this.built(false);
    this.built(true);
  }
  private prepare(state: Omit<StreetState, 'trips'>, reduced: boolean) {
    const night = state.light === 'night';
    if (!this.block || this.night !== night) {
      const { block, assets } = this.built(night);
      // The physics writes on them, and in the morning every lamp post stands again.
      this.assets = assets.map((asset) => ({ ...asset }));
      this.block = block;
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
    // Offline probes must copy any poses they keep. The next step can
    // mutate service vehicles, workers and other persistent bodies.
    const framing = this.live?.skip(this.scene(prepared, world.actors, world.seconds));
    if (framing) this.hear(prepared, world.actors, world.seconds, framing.about, framing.camera, framing.ready, !!framing.hide && framing.hide.key === framing.about);
    return { ...world, framing };
  }
  // What is written over the street after `advance`, unless it is what is there already.
  over(state: Omit<StreetState, 'trips'>, { overlay, hide }: Pick<Framing, 'overlay' | 'hide'>, seconds: number, night: boolean) {
    return this.legend({ ...state, trips: this.trips }, overlay, seconds, night, hide && overlay === 'wheel' ? blinksOf(hide, seconds) : undefined);
  }
  // Draw the world at 640 x 360, or at 320 x 180. The smaller size is on screen
  // about half a second later, the larger one once the camera is on the move.
  resize(full: boolean) {
    this.view.wanted = full ? 1 : 2;
  }
  private scene({ trips, now, light, weather }: StreetState, actors: Actor[], t: number) {
    const { physics } = this, { impact } = physics;
    return {
      t, actors, impact, trips, now, light, block: this.block!, forecast: weather, outings: populationOf(physics)?.outings, rail: railwayOf(physics),
      chats: this.talks.chats(populationOf(physics)?.list), company: this.talks.company(populationOf(physics)?.list), talking: this.talks.talking, eager: this.talks.eager, left: (key: string) => this.talks.left(key, populationOf(physics)?.list),
      watch: (on: Camera, next: Camera) => watched(physics, actors, light === 'night', on, next),
    };
  }
  // Whoever the camera is with says or thinks something.
  private hear({ light, weather }: StreetState, actors: Actor[], t: number, about?: string, camera?: Camera, ready?: boolean, own?: boolean) {
    this.talks.step({ t, actors, about, ready, own, night: light === 'night', weather: weather?.kind }, camera, populationOf(this.physics));
  }
  // Simulate, choose the camera and draw what it sees, with nothing over it.
  private film(state: StreetState, reduced: boolean, simulated?: () => void) {
    const { seed, view } = this, { light, weather, trips, now } = state;
    const physics = reduced ? new StreetPhysics() : this.physics;
    const { actors, seconds, night } = simulate(state, seed, physics, this.assets, reduced ? undefined : this.services);
    simulated?.();
    const block = this.block!;
    if (this.live && !reduced) {
      const { picture, overlay, about, ready, own = false, camera, blinks } = this.live.frame(this.scene(state, actors, seconds));
      this.hear(state, actors, seconds, about, camera, ready, own);
      if (picture && camera) this.talks.draw(this.sized(picture), camera, actors, own);
      return { picture, overlay, seconds, night, blinks };
    }
    const diagnostic = streetCamera(seconds, actors, seed);
    const { camera, hide, overlay } = impactCamera(physics.impact, seconds) ?? platformCamera(trips, now, diagnostic.shot) ?? diagnostic;
    const picture = view.draw(camera, light, block, without(actors, hide?.key), weather, seconds);
    return { picture, overlay, seconds, night, blinks: hide && overlay === 'wheel' ? blinksOf(hide, seconds) : undefined };
  }
  // One finished 640 x 360 picture, instruments included, for the tools.
  draw(state: Omit<StreetState, 'trips'>, reduced: boolean) {
    const prepared = this.prepare(state, reduced);
    this.view.doubled = true;
    const { overlay, seconds, night, blinks } = this.film(prepared, reduced);
    const f = this.view.frame;
    cameraDetails(f, overlay, seconds, night, blinks);
    instruments(f, reading(prepared));
    return f;
  }
  // The same picture as the page shows it, in two layers: the world at its own
  // size every frame, for the browser to scale, and the instruments only when
  // they change. No world: the picture on screen stays for another frame. Its memory is
  // only lent until the next call. `simulated` is called between the simulation and the
  // drawing.
  paint(state: Omit<StreetState, 'trips'>, reduced: boolean, simulated?: () => void) {
    // The moment of what is behind everybody, which is not quite this one if it was late.
    const moment = reduced || !this.live ? state.seconds : this.live.moment(state.seconds), off = moment - state.seconds;
    const prepared = this.prepare(off ? { ...state, seconds: moment, now: state.now + off * 1000 } : state, reduced);
    this.view.doubled = false;
    const { picture, overlay, seconds, night, blinks } = this.film(prepared, reduced, simulated);
    const world = picture && this.sized(picture);
    return { world, instruments: this.legend(prepared, overlay, seconds, night, blinks) };
  }
  private sized(picture: Frame) {
    return picture === this.view.frame && !this.view.doubled && this.view.lens.zoom === 2 ? this.small : picture;
  }
  // Whether the picture for this moment had better be made a little later, because what is
  // behind the actors in it is still being painted.
  waits(seconds: number) {
    return !!this.live?.waits(seconds);
  }
  // Forget what the instruments last showed, after the browser has lost it.
  refresh() {
    this.read = undefined;
    this.shown = '';
  }
  // Null while the layer on screen is still right. Read once a second and when
  // an input changes: the clock, a departure and a turned page can wait for
  // the second. Of what is drawn over a shot only the handlebars and the arrows on the dashboard move.
  private legend(state: StreetState, overlay: Overlay, seconds: number, night: boolean, blinks?: Blinks) {
    const sway = overlayMoves(overlay, seconds, blinks);
    const { now, light, weather, transit } = state, last = this.read;
    if (last && Math.floor(now / 1000) === Math.floor(last.now / 1000) && light === last.light &&
        weather === last.weather && transit === last.transit && overlay === last.overlay && sway === last.sway) return null;
    this.read = { now, light, weather, transit, overlay, sway };
    const content = reading(state), key = JSON.stringify([content, overlay, sway, night]);
    if (key === this.shown) return null;
    this.shown = key;
    const f = (this.glass ??= createFrame(WIDTH, HEIGHT));
    f.data.fill(0);
    cameraDetails(f, overlay, seconds, night, blinks);
    instruments(f, content);
    return f;
  }
}
