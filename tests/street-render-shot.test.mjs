import test from 'node:test';
import assert from 'node:assert/strict';
import { neighbourhood } from '../lib/street/model.ts';
import { land } from '../lib/street/land.ts';
import { Model, StreetView, orbit } from '../lib/street/render.ts';
import { HeightMap } from '../lib/street/render/shadows.ts';
import { Street } from '../lib/street/street.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';

const day = neighbourhood(false), night = neighbourhood(true);
const at = new Date('2026-12-19T14:30:25Z');
const weather = (kind) => forecastView(demoWeatherHours(at, kind), at);
const here = orbit(6), there = orbit(70), elsewhere = orbit(120);
const world = (view) => new Uint32Array(view.frame.data.buffer).slice();
const differ = (a, b) => a.reduce((n, colour, i) => n + (colour !== b[i]), 0);

// Plays a view at 30 frames a second. `cut` asks for another camera until it is
// ready, as the street does, and says how many frames that took.
function player(light = 'day', forecast = null, zoom = 2) {
  const view = new StreetView(zoom);
  // The page's own pixels where the size changes, the tools' everywhere else.
  view.doubled = zoom === 2;
  let seconds = 1, camera = here;
  const turn = (to) => (forecast = to);
  const show = (actors = [], as = light) => {
    seconds += 1 / 30;
    view.draw(camera, as, as === 'night' ? night : day, actors, forecast, seconds);
    return world(view);
  };
  // The same moment by a view that has nothing to go on from.
  const fresh = (actors = [], as = light) => {
    const other = new StreetView(view.lens.zoom);
    other.doubled = view.doubled;
    other.draw(camera, as, as === 'night' ? night : day, actors, forecast, seconds);
    return world(other);
  };
  const cut = (to, during = () => show()) => {
    let frames = 0;
    while (!view.ready(to, seconds + 1 / 30)) {
      during(frames);
      assert.ok(++frames < 60, 'never ready');
    }
    camera = to;
    return frames;
  };
  return { view, show, fresh, cut, turn };
}

test('a cut is made over many frames, and is then the picture that one frame would have made', () => {
  for (const [light, forecast] of [['day', null], ['dusk', weather('fog')], ['night', null]]) {
    const { show, fresh, cut } = player(light, forecast);
    show();
    for (const to of [there, elsewhere, here]) {
      const before = show();
      const frames = cut(to, () => assert.ok(differ(show(), before) < 6000, 'the old shot has gone'));
      // Ten for the picture, and the rest for the small things round a place nobody has been to.
      assert.ok(frames > 9 && frames < 26, frames + ' frames');
      assert.equal(differ(show(), fresh()), 0, light);
      for (let i = 0; i < 5; i++) show();
      assert.equal(differ(show(), fresh()), 0, light + ' later');
    }
  }
});

test('water and snow are on the ground from the first frame after a cut', () => {
  for (const [kind, light] of [['snow', 'day'], ['heavy-rain', 'night']]) {
    const { view, show, fresh, cut } = player(light, weather(kind));
    show();
    cut(there);
    const first = show(), expected = fresh();
    assert.ok(view.shot.weathered);
    // Ripples and drifts are as old as their part of the shot, and no older.
    assert.ok(differ(first, expected) < expected.length * 0.05, kind + ' ' + differ(first, expected));
    for (let i = 0; i < 14; i++) show();
    assert.ok(differ(show(), fresh()) < expected.length * 0.05, kind);
  }
});

test('what changes while a shot is made does not leave the old state in it', () => {
  const dark = { mesh: [], x: 0, y: 0, z: 0, angle: 0, bulb: 3, broken: true };
  // A lamp goes out, at any point on the way.
  for (const when of [1, 7, 9, 12]) {
    const { show, fresh, cut } = player('night');
    show();
    cut(there, (i) => show(i < when ? [] : [dark]));
    assert.equal(differ(show([dark]), fresh([dark])), 0, 'lamp at ' + when);
  }
  // Night falls: another block, another sky, and the shot starts again.
  const { show, fresh, cut } = player('day');
  show();
  const frames = cut(there, (i) => show([], i < 6 ? 'day' : 'night'));
  assert.ok(frames > 15);
  assert.equal(differ(show([], 'night'), fresh([], 'night')), 0);
  // Dusk: the same block in other colours.
  const evening = player('day');
  evening.show();
  evening.cut(there, (i) => evening.show([], i < 9 ? 'day' : 'dusk'));
  assert.equal(differ(evening.show([], 'dusk'), evening.fresh([], 'dusk')), 0);
  // Snow that melted as it fell begins to lie, when half of the shot is made.
  const cold = weather('snow'), mild = { ...cold, temperature: 12 };
  for (const when of [9, 11, 13]) {
    const winter = player('day', mild);
    winter.show();
    winter.cut(there, (i) => {
      if (i === when) winter.turn({ ...cold, temperature: -3 });
      winter.show();
    });
    const { shot } = winter.view;
    winter.show();
    assert.notEqual(winter.view.shot, shot);
    const { weathered, bare: { lens } } = winter.view.shot, made = weathered.slice();
    winter.view.shot.forget();
    winter.show();
    // Every row looks as it does when all of the shot is made at once.
    for (let row = 0; row < lens.height; row++) {
      const part = (pixels) => pixels.subarray(row * lens.width, (row + 1) * lens.width);
      const wrong = differ(part(made), part(weathered));
      assert.ok(wrong < lens.width / 4, wrong + ' wrong in row ' + row + ' at ' + when);
    }
  }
  // Somebody changes their mind about where to go.
  assert.equal(player('day').view.ready(there, 2), true);
  const other = player('day');
  other.show();
  for (let i = 0; i < 5; i++) {
    assert.equal(other.view.ready(there, 1 + (i + 2) / 30), false);
    other.show();
  }
  other.cut(elsewhere);
  assert.equal(differ(other.show(), other.fresh()), 0);
});

test('a smaller picture is made beside the one on screen, and a larger one waits for the cut', () => {
  for (const [light, forecast] of [['day', null], ['night', weather('heavy-rain')], ['day', weather('snow')]]) {
    const { view, show, fresh, cut } = player(light, forecast, 1);
    // What is on screen, whichever of the two sizes it has.
    const seen = (pixels) => pixels.slice(0, view.lens.width * view.lens.height);
    const same = (label) => assert.equal(differ(seen(show()), seen(fresh())), 0, light + ' ' + label);
    // Ripples go round the ground in three frames.
    const settle = () => { for (let i = 0; i < 4; i++) show(); };
    settle();
    view.wanted = 2;
    const { shadows, maps } = view.scene;
    const frames = cut(here, () => {
      show();
      assert.equal(view.lens.width, 640, 'changed before it was ready');
    });
    assert.ok(frames > 9 && frames < 20, frames + ' frames');
    show();
    assert.equal(view.lens.width, 320);
    if (!forecast) same('small');
    // Nothing that is known of the block was thrown away.
    assert.equal(view.scene.shadows, shadows);
    assert.equal(view.scene.maps, maps);
    view.wanted = 1;
    assert.equal(cut(here), 0);
    settle();
    assert.equal(view.lens.width, 320, 'changed in the middle of a shot');
    assert.ok(cut(there) > 9);
    show();
    assert.equal(view.lens.width, 640);
    if (!forecast) same('large');
  }
});

test('another size is there at once when the view has nothing to go on from', () => {
  const view = new StreetView(1);
  view.draw(here, 'day', day, [], null, 1);
  view.wanted = 2;
  assert.equal(view.ready(there, 90), true);
  const pixels = view.draw(there, 'day', day, [], null, 90).data;
  assert.equal(view.lens.width, 320);
  assert.deepEqual(pixels, new StreetView(2).draw(there, 'day', day, [], null, 90).data);
});

test('a shot is taken at once when there is nothing on screen to go on from', () => {
  const view = new StreetView(2);
  assert.equal(view.ready(here, 1), true);
  view.draw(here, 'day', day, [], null, 1);
  // The same one, a clock that stands still or goes back, a device that slept.
  assert.equal(view.ready(here, 1.03), true);
  for (const seconds of [1, 0.5, 1.4, 90]) assert.equal(view.ready(there, seconds), true, seconds + ' s');
  assert.equal(view.ready(there, 1.03), false);
});

test('the live street holds the old shot while it makes the next, and never two at once', () => {
  // A device that cannot make pictures of a camera that moves.
  const street = new Street(0, true, false, { crew: null }), now = Date.parse('2026-07-12T12:15:00Z'), wanted = [], shown = [];
  const { director } = street.live, frame = director.frame.bind(director), film = street.view.film.bind(street.view);
  director.frame = (...args) => {
    const cue = frame(...args);
    wanted.push(cue.next?.camera);
    return cue;
  };
  street.view.film = (camera, ...rest) => {
    shown.push(camera);
    return film(camera, ...rest);
  };
  for (let i = 0; i < 30 * 64; i++)
    street.paint({ time: now + i * 33, now: now + i * 33, seconds: 0.5 + i / 30, light: 'day', weather: null, transit: null }, false);
  const asked = wanted.findIndex((camera, i) => i && camera), cut = shown.findIndex((camera) => camera !== shown[0]);
  assert.ok(asked > 30 * 35);
  // 17 to 26 on eight streets, by what there is in the new picture. Never as long as a second.
  assert.ok(cut - asked > 9 && cut - asked < 30, cut - asked + ' frames late');
  assert.equal(shown[cut], wanted[asked]);
  assert.equal(shown[0], wanted[0]);
});

test('a height map comes out the same whether it is made at once or in the quiet frames', () => {
  for (const vertical of [false, true]) {
    const whole = new HeightMap(day, vertical), bit = new HeightMap(day, vertical);
    let turns = 0;
    while (bit.grow(400)) turns++;
    assert.ok(turns > 20);
    assert.ok(Buffer.from(bit.whole.buffer).equals(Buffer.from(whole.whole.buffer)));
    const half = new HeightMap(day, vertical);
    half.grow(3000);
    assert.ok(Buffer.from(half.whole.buffer).equals(Buffer.from(whole.whole.buffer)));
  }
});

test('a bulb that something small passes in front of loses its whole halo, and gets it back', () => {
  const { view, show, fresh } = player('night');
  show();
  const { glows, bare: { lens } } = view.shot, { pitch, c, s, x, z, height } = here;
  assert.ok(glows.length > 1);
  for (const bulb of glows.slice(0, 6)) {
    const mesh = [], away = 1.2;
    new Model(mesh).wall(-0.012, -0.012, 0, 0.024, 0.024, 0x336699);
    const side = ((bulb.u + 0.5 - lens.width / 2) / lens.focal) * away, drop = ((bulb.v + 0.5 - lens.height / 2) / lens.focal) * away;
    const cp = Math.cos(pitch), sp = Math.sin(pitch), ahead = cp * away - sp * drop;
    const at = [x + side * c - ahead * s, z - side * s - ahead * c];
    const fly = { mesh, angle: -here.angle, y: height - sp * away - cp * drop - land(...at), x: at[0], z: at[1] };
    const lit = show();
    const covered = show([fly]);
    assert.equal(bulb.shown, false);
    assert.ok(differ(lit, covered) > 40, 'only ' + differ(lit, covered) + ' pixels');
    assert.equal(differ(covered, fresh([fly])), 0);
    assert.equal(differ(show(), lit), 0);
    assert.equal(bulb.shown, true);
  }
});
