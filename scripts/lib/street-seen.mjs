// Does the camera mean it? Says of a film, frame by frame, whether there is anybody to see in
// the picture, how much the camera turns, for how long it stays with one shot, and whether
// what is thought and said is there from the first word to the last. For scripts/street-take.mjs.
import { engine } from './versions.mjs';

const turn = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
// As fast as this, in radians a second, the picture is seen to turn. How small somebody may be,
// in pixels of 180, and how near the edge of 320 x 180, to be what one looks at.
export const TURNS = 0.14;
// And as fast as this it is a whip.
export const FAST = 0.8;
const SMALL = 5, EDGE = { x: 24, top: 6, bottom: 172 };
const LIVES = new Set(['walker', 'bike', 'car', 'bus', 'gull']);

// Whether something changes its mind: it goes one way, by more than `least`, and back again before
// `within` seconds are over. Once is a move that ends. Twice so soon is a camera that wavers.
export class Wavers {
  count = 0;
  way = 0;
  since = -Infinity;
  constructor(least, within = 5) {
    Object.assign(this, { least, within });
  }
  step(t, value) {
    this.far ??= value;
    if (!this.way) {
      if (Math.abs(value - this.far) > this.least) [this.way, this.far, this.at] = [Math.sign(value - this.far), value, t];
    } else if ((value - this.far) * this.way >= 0) [this.far, this.at] = [value, t];
    else if ((this.far - value) * this.way > this.least) {
      if (t - this.at < this.within && this.at - this.since < this.within) this.count++;
      [this.since, this.way, this.far, this.at] = [this.at, -this.way, value, t];
    }
  }
}

export async function watcher({ root, fps }) {
  const { project, headOf } = await engine('street/talk/place.ts', root), { land } = await engine('street/land.ts', root);
  const sum = { fast: 0, frames: 0, empty: 0, turning: 0, lost: 0, about: 0 }, spans = [], shots = [], lines = [], by = new Map(), rates = [];
  // By how much it has to pan or tilt, in radians, and to rise, in metres, for anybody to see it.
  const wavers = { pan: new Wavers(0.12), tilt: new Wavers(0.08), height: new Wavers(1.2) };
  let pan = 0;
  let last, gone = 0, way = 0, turned = 0, backs = 0, line, before = new Map();

  // Whether somebody is in the picture, large enough, with nothing in between.
  const sees = (camera, space, a, room = 1) => {
    const high = a.kind === 'bus' ? 3 : a.kind === 'car' ? 1.6 : 1.8, y = land(a.x, a.z) + a.y + (a.lift ?? 0) + high * 0.6, at = project(camera, a.x, a.z, y);
    if (at.far < 0.5 || Math.max(high, 0.6 * (a.length ?? 0)) * at.size < SMALL * room) return false;
    if (at.x < EDGE.x * room || at.x > 320 - EDGE.x * room || at.y < EDGE.top || at.y > EDGE.bottom) return false;
    return space.reach(camera.x, camera.z, camera.height, a.x, a.z, y) > 0.93;
  };
  return {
    step(t, { framing, actors, space, shot, view, voices, travels }) {
      const { camera, about, hide } = framing, what = shot + (view ? '/' + view : '');
      sum.frames++;
      const part = by.get(shot) ?? by.set(shot, { frames: 0, empty: 0, turning: 0 }).get(shot);
      part.frames++;
      // Another shot, or another angle within a long one: a decision, either way.
      if (shots.at(-1)?.what !== what) shots.push({ what, from: t, to: t });
      shots.at(-1).to = t;
      if (last) {
        const rate = Math.hypot(turn(camera.angle - last.angle) * Math.max(0.25, Math.cos(camera.pitch)), camera.pitch - last.pitch) * fps, side = Math.sign(turn(camera.angle - last.angle));
        rates.push(rate);
        if (rate > TURNS) {
          sum.turning++;
          part.turning++;
          turned += rate / fps;
          if (rate > FAST) sum.fast++;
          if (way && side !== way && turned > 0.12) [backs, turned] = [backs + 1, 0];
          way = side;
        }
      }
      if (last) pan += turn(camera.angle - last.angle) * Math.max(0.25, Math.cos(camera.pitch));
      wavers.pan.step(t, pan);
      wavers.tilt.step(t, camera.pitch);
      wavers.height.step(t, camera.height);
      last = { ...camera };
      // Who moves, now and then, is what there is to see. A parked car is not.
      if (sum.frames % 5 === 0) {
        const some = !!hide || actors.some((a) => {
          if (!LIVES.has(a.kind) && !a.key?.startsWith('train:') && a.kind) return false;
          const was = a.key && before.get(a.key), moves = !a.key || a.kind === 'walker' || (was && Math.hypot(a.x - was.x, a.z - was.z) > 0.05);
          return moves && sees(camera, space, a);
        });
        for (const a of actors) if (a.key) before.set(a.key, { x: a.x, z: a.z });
        if (!some) {
          sum.empty += 5;
          part.empty += 5;
          gone += 5 / fps;
        } else {
          if (gone > 2) spans.push({ t: t - gone, seconds: gone, shot: what });
          gone = 0;
        }
        const one = about && !hide && actors.find(({ key }) => key === about);
        if (one) {
          sum.about += 5;
          if (!sees(camera, space, one, 0.4)) sum.lost += 5;
        }
      }
      const said = voices?.said;
      if (line && said !== line.said) {
        line.ended = t - line.said.began;
        line = undefined;
      }
      if (said && !line) lines.push((line = { said, t, seconds: said.lasts, dialog: !!voices.dialog, seen: 0, frames: 0, late: 0, shot: what }));
      if (line) {
        line.frames++;
        const who = actors.find(({ key }) => key === said.who), own = hide && said.who === about;
        let there = own;
        if (who && !own && voices.speech) {
          const head = headOf(who, camera);
          there = head.far > 0.4 && head.far < 21 * (camera.tele ?? 1) && head.x > 0 && head.x < 320 && head.y > 0 && head.y < 165 && space.reach(camera.x, camera.z, camera.height, who.x, who.z, land(who.x, who.z) + who.y + 1.5) > 0.9;
        }
        if (there) line.seen++;
        else if (who && voices.speech) {
          const head = headOf(who, camera), why = head.far > 21 * (camera.tele ?? 1) ? 'far' : head.x < 0 || head.x > 320 || head.y < 0 || head.y > 165 || head.far < 0.4 ? 'out' : 'hidden';
          line.why = { ...line.why, [why]: (line.why?.[why] ?? 0) + 1 };
        } else line.why = { ...line.why, gone: (line.why?.gone ?? 0) + 1 };
        if (travels) line.late++;
      }
    },
    end() {
      const minutes = sum.frames / fps / 60, long = shots.map(({ from, to }) => to - from).sort((a, b) => a - b), at = (list, u) => list.sort((a, b) => a - b)[Math.floor(list.length * u)] ?? 0;
      const told = lines.filter((one) => one.ended !== undefined), whole = told.filter((one) => one.ended > one.seconds - 0.2), faced = told.filter((one) => one.seen > 0.9 * one.frames);
      return {
        empty: sum.empty / sum.frames, spans, turning: sum.turning / sum.frames, fast: sum.fast / sum.frames, backs: backs / minutes, wavers: (wavers.pan.count + wavers.tilt.count + wavers.height.count) / minutes, lost: sum.lost / (sum.about || 1), rate: [at(rates, 0.5), at(rates, 0.9), at(rates, 0.99)],
        shots: { perMinute: shots.length / minutes, usual: at(long, 0.5), short: long.filter((s) => s < 5).length / long.length },
        speech: { lines: told.length, whole: whole.length, faced: faced.length, missed: told.filter((one) => !whole.includes(one) || !faced.includes(one)).map(({ t, seconds, ended, seen, frames, late, dialog, shot, said, why }) => ({ why, t, seconds, ended, seen: seen / frames, late: late / frames, dialog, shot, who: said.who })) },
        by: [...by].map(([shot, one]) => ({ shot, seconds: one.frames / fps, empty: one.empty / one.frames, turning: one.turning / one.frames })).sort((a, b) => b.seconds - a.seconds), list: shots,
      };
    },
  };
}
