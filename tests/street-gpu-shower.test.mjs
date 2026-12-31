import test from 'node:test';
import assert from 'node:assert/strict';
import { AIR, END, Frame, Shower } from '../lib/street/gpu.ts';
import { AHEAD } from '../lib/street/gpu/shower.ts';
import { atmosphere, GroundWeather, swarm } from '../lib/street/weather.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { forecastView } from '../lib/data/forecast-view.ts';

const NOW = new Date('2026-12-19T14:30:25Z');
const lay = { x: 0, z: 0, half: 60, top: 60 };
const aimed = (condition, eye, seconds) => {
  const frame = new Frame(), climate = new GroundWeather().update(forecastView(demoWeatherHours(NOW, condition), NOW), 60);
  frame.aim(eye, 1280, 720, { air: atmosphere(condition, 'day'), climate: { ...climate, seconds }, high: true }, lay, lay, lay);
  return frame;
};

// Where the chip puts a drop: the first lines of ../lib/street/gpu/shaders/falling.ts.
function inPicture({ block: b, view: v }, { x, y, z, speed, number }, i, flake) {
  const middle = [b[16] - AHEAD * b[49] * b[50], b[17] - AHEAD * b[51], b[18] - AHEAD * b[48] * b[50]], more = Math.round((speed[i] / (flake ? 1.15 : 6.8) - 0.78) * 570);
  const at = [x[i] + b[60] + (flake ? 0.34 * Math.sin(b[59] + number[i]) : 0), y[i] - b[56] - b[57] * more, z[i] + b[61]];
  const off = at.map((n, k) => middle[k] + (n - middle[k]) - AIR * Math.floor((n - middle[k]) / AIR + 0.5) - b[16 + k]);
  const on = [0, 1, 3].map((r) => v[r] * off[0] + v[4 + r] * off[1] + v[8 + r] * off[2]);
  return on[2] > 1.6 && on[2] < END && Math.abs(on[0]) < on[2] && Math.abs(on[1]) < on[2];
}

test('no drop or flake that is in the picture is left out, and most of the others are', () => {
  for (const [condition, flake] of [['heavy-rain', false], ['snow', true]]) {
    const drops = swarm(flake, 4000), shower = new Shower(drops);
    let sent = 0, seen = 0, cases = 0;
    for (let k = 0; k < 60; k++) {
      const eye = [k * 13.7 - 400, 1.6 + (k % 5) * 4, 300 - k * 9.1, k * 0.7, ((k % 7) - 3) * 0.12, 1 + (k % 3) * 0.5], frame = aimed(condition, eye, 1000 + k * 77.7), drawn = new Set(), most = k % 2 ? 4000 : 1500;
      shower.look(frame, most, (from, many) => { for (let i = from; i < from + many; i++) { assert.ok(!drawn.has(shower.order[i])); drawn.add(shower.order[i]); } });
      for (let i = 0; i < 4000; i++) if (inPicture(frame, drops, i, flake) && drops.number[i] < most) { seen++; assert.ok(drawn.has(i), `${condition}, picture ${k}, drop ${i}`); }
      for (const i of drawn) assert.ok(drops.number[i] < most);
      sent += drawn.size / most;
      cases++;
    }
    assert.ok(seen > 5000, `${seen} seen`);
    assert.ok(sent / cases < 0.6, `${sent / cases} of them sent`);
  }
});
