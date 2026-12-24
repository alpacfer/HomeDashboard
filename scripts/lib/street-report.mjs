import { StreetView } from '../../lib/street/render.ts';
import { neighbourhood } from '../../lib/street/model.ts';
import { createFrame, drawText, FONT_TEXT } from '../../lib/shared/pixel.ts';
import { png } from './png.mjs';

// A second pass avoids retaining live meshes or replaying a truncated
// history. Compare the same camera and instant, with and without the actor.
export function measureVisibility(step, events) {
  const checks = new Map();
  for (const e of events) {
    if (!['vanish','appear'].includes(e.type)) continue;
    const tick = e.tick - Number(e.type === 'vanish');
    if (!checks.has(tick)) checks.set(tick,[]);
    checks.get(tick).push(e);
  }
  const view = new StreetView(2), block = neighbourhood(false,[]);
  for (let tick=0; checks.size; tick++) {
    const world = step(tick);
    if (!checks.has(tick)) continue;
    const { framing: { camera }, actors, forecast, seconds } = world;
    const draw = list => new Uint32Array(view.draw(camera,'day',block,list,forecast,seconds).data.buffer);
    let original;
    for (const e of checks.get(tick)) {
      const key = e.actors[0].key;
      const actor = actors.find(a => a.key === key);
      if (!actor) continue;
      original ??= draw(actors).slice();
      const other = draw(actors.filter(a => a !== actor && a.parentKey !== key));
      let pixels = 0;
      // The timetable covers the bottom quarter of the picture.
      for (let i=0; i<640*268; i++) if (other[i] !== original[i]) pixels++;
      e.pixels = pixels;
    }
    checks.delete(tick);
  }
}

export function strip(step, run, event, angle) {
  const { tick } = event;
  if (!Number.isFinite(angle) || !Number.isInteger(tick) || tick < 0 || tick > run.ticks)
    throw Error('Invalid angle or replay tick');
  const focus = event.actors.find(a => a.kind === 'walker') ??
    event.actors.find(a => !['wall','pole','parked'].includes(a.kind)) ?? event.actors[0];
  const distance = focus.kind === 'walker' ? 5 : 10;
  const c = Math.cos(angle), s = Math.sin(angle);
  const camera = { angle,c,s,x:focus.x+s*distance,z:focus.z+c*distance,
    height:distance*0.7+1, pitch:Math.atan(0.7) };
  const view = new StreetView(1), block = neighbourhood(false,[]);
  const frames = [Math.max(0,tick-1),tick,Math.min(run.ticks,tick+Math.ceil(run.hz*0.4))];
  const result = createFrame(1920,360);
  for (let i=0; i<=frames[2]; i++) {
    const { actors, seconds, forecast, bodies } = step(i);
    if (!frames.includes(i)) continue;
    if (i===tick) {
      const match = bodies.find(a => a.key === focus.key);
      if (event.type === 'vanish' ? match : !match || Math.hypot(match.x-focus.x,match.z-focus.z)>0.01)
        console.warn('Replay differs from report. Re-scan after simulation changes.');
    }
    const frame = view.draw(camera,'day',block,actors,forecast,seconds);
    drawText(frame,FONT_TEXT,seconds.toFixed(3)+' S',8,8,[255,255,255],{scale:2,outline:{colour:[20,20,20],radius:1}});
    for (const [col,n] of frames.entries()) if (i === n) {
      for (let y=0;y<360;y++) result.data.set(frame.data.subarray(y*2560,(y+1)*2560),(y*3+col)*2560);
    }
  }
  return png(result);
}
