import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetMeter, browserName, chipText, perfText } from '../lib/street/perf.ts';

const SILK = 'Mozilla/5.0 (Linux; Android 9; AFTSSS Build/PS7633) AppleWebKit/537.36 (KHTML, like Gecko) Silk/112.5.1 like Chrome/112.0.5615.213 Safari/537.36';

test('the meter reports the last five seconds: what a picture took, stage by stage, and how evenly they came on', () => {
  const meter = new StreetMeter();
  assert.equal(meter.read().fps, 0);
  for (let i = 0; i < 300; i++) {
    const stamp = i * 50, slow = i === 10 || i === 290 ? 40 : 0;
    meter.add(stamp, stamp + 4, stamp + 14 + slow, stamp + 16 + slow);
    // Made ahead, and shown evenly.
    meter.on(stamp + 300);
  }
  const reading = meter.read();
  assert.ok(Math.abs(reading.fps - 20) < 1e-9);
  assert.deepEqual(
    [reading.usual, reading.worst, reading.simulation, reading.drawing, reading.handover, reading.gap],
    [16, 56, 4, 10, 2, 50],
  );
});

test('the panel names the browser and the stick, also when neither says much', () => {
  assert.equal(browserName(SILK), 'Chromium 112.0.5615.213  Silk 112.5.1  AFTSSS');
  assert.equal(browserName('Mozilla/5.0 (X11; Linux x86_64) Chrome/143.0.0.0 Safari/537.36'), 'Chromium 143.0.0.0');
  assert.equal(browserName('something else'), 'Chromium unknown');
});

test('the panel has every figure and stays narrow enough to read from the sofa', () => {
  const meter = new StreetMeter();
  for (let i = 0; i < 60; i++) {
    meter.add(0, 104.44, 212.26, 219.31);
    meter.on(i * 50);
  }
  const text = perfText(meter.read(), { rate: 20, hertz: 59.94 }, {
    agent: SILK, width: 1280, height: 720, ratio: 1, cores: 4, webgl: true, webgl2: false, offscreen: true, gpu: 'PowerVR Rogue GE8300',
  }, { width: 640, height: 360 });
  for (const part of ['20.0 frames a second, aiming for 20 on a 60 Hz screen', 'street 640 x 360', '219.3 ms usual', 'simulation 104.4, drawing 107.8, handing over 7.1',
    'Chromium 112', '1280 x 720 at 1x, 4 cores', 'WebGL yes, WebGL 2 no, OffscreenCanvas yes', 'PowerVR Rogue GE8300']) assert.ok(text.includes(part), part);
  // 860 px of 24 px monospace.
  assert.ok(text.split('\n').every((line) => line.length <= 59), text);
});

test('the panel of the chip says how busy it is, and what each part of a picture takes', () => {
  const sizes = ['1280', '960', '640', 'shadows', 'street', 'holes'].map((size, i) => ({ size, took: i + 1 }));
  const chip = { width: 1280, height: 720, rate: 30, refresh: 1000 / 60, draws: 80, corners: 600_400, triangles: 39_600, smooth: 4 }, reading = { fps: 30, gap: 34, picture: 1.7, usual: 21, worst: 40 };
  const device = { agent: 'Chrome/138.0', width: 960, height: 481, ratio: 2, cores: 4, webgl: true, webgl2: true, offscreen: true, gpu: 'PowerVR' };
  const early = chipText(reading, chip, 15, device), later = chipText(reading, { ...chip, busy: 21.44, trial: sizes }, 15, device);
  assert.match(early, /chip busy \.\.\. of 33 ms\nchip is timed/);
  assert.match(later, /chip busy 21\.4 of 33 ms\nchip 1280: 1\.0, 960: 2\.0, 640: 3\.0, shadows: 4\.0 ms\nof it street: 5\.0, holes: 6\.0 ms\n80 pieces of 40 thousand triangles/);
});
