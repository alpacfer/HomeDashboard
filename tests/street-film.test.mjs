import test from 'node:test';
import assert from 'node:assert/strict';
import { Film } from '../lib/street/film.ts';
import { neighbourhood } from '../lib/street/model.ts';
import { alone, PlateMaker, StreetView, orbit } from '../lib/street/render.ts';

const block = neighbourhood(false), FRAME = 1 / 30;
const actors = [{ key: 'car:1', kind: 'car', mesh: [], x: 0, z: 0, angle: 0, y: 0 }];

// A film by a director who does as it is told, `cue`, and a crew that waits for nobody.
function studio(crew = alone(() => new PlateMaker(() => block))) {
  const view = new StreetView(2), cuts = [], stages = [], cue = { next: { camera: orbit(6) }, shot: 'still' };
  const director = {
    frame: (stage, rolling) => { stages.push([stage, rolling]); return cue.now; },
    cut: (t) => { cuts.push(t); cue.now = { shot: 'still' }; },
  };
  cue.now = { next: cue.next, shot: 'still' };
  view.doubled = false;
  const film = new Film(view, director, crew);
  let t = 1;
  const frame = () => film.frame({ t: (t += FRAME), actors, block, forecast: null, light: 'day', trips: [], now: 0 });
  return { film, view, cue, cuts, stages, frame, skip: (seconds) => (t += seconds) };
}
const pan = (i) => ({ moving: { camera: orbit(6 + i / 10) }, shot: 'pan' });

test('every shot comes out of the crew, also one that stands still', () => {
  const { view, cue, cuts, frame } = studio();
  assert.notEqual(frame().picture, view.frame);
  assert.equal(cuts.length, 1);
  // It goes on with nothing said about it.
  for (let i = 0; i < 3; i++) assert.equal(frame().picture.width, 320);
  for (let i = 0; i < 5; i++) {
    cue.now = { ...pan(i), fresh: !i };
    const { picture } = frame();
    assert.notEqual(picture, view.frame);
    assert.equal(picture.width, 320);
  }
  assert.equal(cuts.length, 1);
});

test('whoever is only there for one picture is in that one', () => {
  const { view, cue, frame } = studio(), shown = [], { show } = view;
  view.show = (plate, seen, beams) => {
    shown.push([seen.map(({ key }) => key), beams]);
    return show.call(view, plate, seen, beams);
  };
  const bird = { ...actors[0], key: 'gull' };
  for (const cast of [undefined, [bird], []]) {
    const { moving, shot } = pan(1);
    cue.now = { moving: { ...moving, cast }, shot };
    frame();
  }
  assert.deepEqual(shown.map(([keys]) => keys), [['car:1'], ['car:1', 'gull'], ['car:1']]);
  for (const [, beams] of shown) assert.equal(beams, actors);
});

test('when the crew can do no more the view makes the still shot, and the camera goes on until then', () => {
  let open = true;
  const crew = alone(() => new PlateMaker(() => block)), able = crew.open.bind(crew);
  crew.open = (...asked) => able(...asked) && open;
  const { view, cue, cuts, frame } = studio(crew);
  frame();
  cue.now = { ...pan(0), fresh: true };
  frame();
  cuts.length = 0;
  open = false;
  let frames = 0;
  while (!cuts.length) {
    cue.now = { ...pan(++frames), next: { camera: orbit(70) } };
    // The view has never looked at the town before, and gets that ready first.
    assert.ok(frames < 75, 'the cut never came');
    if (frame().picture === view.frame) assert.equal(cuts.length, 1);
  }
  assert.ok(frames > 9, 'made in ' + frames + ' frames, which somebody will see');
});

test('a still shot that the crew leaves half done is taken over by the view', () => {
  let open = true;
  const crew = alone(() => new PlateMaker(() => block)), able = crew.open.bind(crew), order = crew.order.bind(crew);
  crew.open = (...asked) => able(...asked) && open;
  crew.order = (...asked) => open && order(...asked);
  const { view, frame, cuts } = studio(crew);
  assert.notEqual(frame().picture, view.frame);
  open = false;
  let frames = 0;
  while (frame().picture !== view.frame) assert.ok(++frames < 30, 'nobody took it over');
  assert.equal(cuts.length, 1, 'it is still the same shot');
});

test('whether the plate for a moment is on its way is only asked while one frame follows another', () => {
  const crew = { ahead: 0, open: () => true, order() {}, due() {}, clear() {}, waits: () => true }, { film, frame } = studio(crew);
  assert.equal(film.waits(1), false);
  frame();
  assert.equal(film.waits(1 + 2 * FRAME), true);
  assert.equal(film.waits(60), false);
});

test('a camera moves by the clock, and knows at which moment those are whom it follows', () => {
  const times = [], asked = [], late = { ahead: 0.1, open: () => true, moment: (seconds) => seconds - 0.02, order: (...what) => times.push(what[2]), due: (seconds) => void asked.push(seconds), clear() {} };
  const { film, cue, stages } = studio(late), scene = { actors, block, forecast: null, light: 'day', trips: [], now: 0 }, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' and not ' + b);
  assert.equal(film.moment(1), 1, 'nothing has been on yet');
  film.frame({ ...scene, t: 1 });
  cue.now = pan(1);
  const t = film.moment(1 + FRAME);
  near(t, 1 + FRAME - 0.02);
  film.frame({ ...scene, t });
  const [stage] = stages[1];
  near(stage.t, 1 + FRAME);
  assert.equal(stage.moment, t);
  near(stage.moment + stage.ahead, 1 + FRAME + 0.1);
  near(times[1], 1 + FRAME + 0.1);
  near(asked[1], 1 + FRAME);
  // After a pause that would be too far ahead to know, and there is no plate for it.
  late.moment = (seconds) => seconds - 0.2;
  film.frame({ ...scene, t: film.moment(1 + 9 * FRAME) });
  assert.equal(times.length, 2);
});

test('without a crew nothing moves, and a late picture leaves the one before it on screen', () => {
  const none = studio(null);
  none.frame();
  assert.equal(none.stages[0][1], false);
  // A crew that never delivers.
  const busy = { ahead: 0.1, open: () => true, order() {}, due() {}, clear() {} }, late = studio(busy);
  assert.ok(late.frame().picture);
  assert.equal(late.stages[0][0].ahead, 0.1);
  late.cue.now = { ...pan(1), fresh: true };
  // The still shot stays, and the street in it goes on.
  assert.equal(late.frame().picture, late.view.frame);
});

test('whom the camera is inside of is left out, and is still there for the lights', () => {
  const { view, cue, frame } = studio(), seen = [];
  frame();
  const show = view.show.bind(view);
  view.show = (plate, cast, beams) => { seen.push([cast.length, beams.length]); return show(plate, cast, beams); };
  cue.now = { moving: { camera: orbit(6), hide: { key: 'car:1' }, overlay: 'wheel' }, fresh: true, shot: 'dash' };
  assert.equal(frame().overlay, 'wheel');
  assert.deepEqual(seen, [[0, 1]]);
});

test('a device that slept starts with nothing on order', () => {
  let cleared = 0;
  const crew = { ahead: 0, open: () => true, order() {}, due() {}, clear: () => cleared++ }, { frame, skip } = studio(crew);
  frame();
  frame();
  cleared = 0;
  frame();
  assert.equal(cleared, 0);
  skip(3600);
  frame();
  assert.equal(cleared, 1);
});

test('a skipped frame keeps the shot and its camera, for the tools', () => {
  const { film, cue } = studio(), scene = { t: 2, actors, block, forecast: null, light: 'day', trips: [], now: 0 };
  assert.deepEqual(film.skip(scene), { shot: 'still', camera: orbit(6) });
  assert.equal(film.skip({ ...scene, t: 2.1 }).camera.x, orbit(6).x);
  cue.now = pan(3);
  assert.deepEqual(film.skip({ ...scene, t: 2.2 }), { shot: 'pan', camera: orbit(6.3) });
});

test('a far place is ready before the cut to it, and the street goes on in the meantime', () => {
  const { film, view, cue, stages, frame } = studio(), far = { ...orbit(6), x: -600, z: -500 };
  frame();
  cue.now = { ...pan(0), fresh: true };
  frame();
  const near = () => stages.at(-1)[0].near(far.x + 20, far.z);
  assert.equal(stages.at(-1)[0].near(0, 0), true, 'the square is always there');
  assert.equal(near(), false);
  let frames = 0, most = 0;
  while (!near()) {
    cue.now = { ...pan(++frames), soon: far };
    const before = view.afar.work;
    assert.ok(frame().picture, 'the picture stopped');
    most = Math.max(most, view.afar.work - before);
    assert.ok(frames < 600, 'never ready');
  }
  assert.ok(frames > 20 && most < 1200, `${frames} frames, ${most} in one`);
  assert.equal(stages.at(-1)[0].near(-300, -100), false);
  // And then nothing has to be made for the first picture from there.
  const { work } = view.afar;
  cue.now = { moving: { camera: far }, fresh: true, shot: 'far' };
  assert.ok(frame().picture);
  assert.ok(view.afar.work - work < 1200, (view.afar.work - work) + ' in the first frame');
  // At dusk other houses stand there, and all of it starts again.
  film.block = undefined;
  cue.now = { shot: 'still' };
  frame();
  assert.equal(near(), false);
});

test('whom the camera is with, and whether it has their eyes, is told with the picture they are in', () => {
  const { cue, frame } = studio(), seen = [];
  for (const [about, hide] of [['car:1'], ['car:1', actors[0]], [undefined]]) {
    const { moving, shot } = pan(1);
    cue.now = { moving: { ...moving, about, hide }, shot };
    const { about: whom, own, camera } = frame();
    seen.push([whom, own]);
    assert.ok(camera);
  }
  assert.deepEqual(seen, [['car:1', false], ['car:1', true], [undefined, false]]);
});
