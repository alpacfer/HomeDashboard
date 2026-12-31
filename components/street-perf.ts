import { ChipMeter, chipText, StreetMeter, perfText, type Device } from '@/lib/street/perf';
import type { StreetCadence } from '@/lib/street/pace';
import type { Frame } from '@/lib/shared/pixel';
import type { StreetCrew } from './street-crew';
import type { Stats } from './street-gpu/player';

// The ?perf=1 panel of the street page: what the device is and how it copes,
// written over the picture to be read from the sofa. The page imports this file
// only with the flag, so the display downloads and runs none of it.

function describe(): Device {
  const probe = document.createElement('canvas');
  const second = probe.getContext('webgl2');
  // A canvas keeps the first kind of context it gives out.
  const first = document.createElement('canvas').getContext('webgl');
  const gl = second ?? first;
  const names = gl?.getExtension('WEBGL_debug_renderer_info');
  const gpu = gl ? String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
  // Give the graphics memory back now, not when the garbage is collected.
  for (const context of [first, second]) context?.getExtension('WEBGL_lose_context')?.loseContext();
  return {
    agent: navigator.userAgent,
    width: window.innerWidth,
    height: window.innerHeight,
    ratio: window.devicePixelRatio,
    cores: navigator.hardwareConcurrency,
    webgl: !!first,
    webgl2: !!second,
    offscreen: 'OffscreenCanvas' in window,
    gpu,
  };
}

function openPanel(beside: HTMLElement) {
  const panel = document.createElement('pre');
  panel.className = 'street-perf';
  beside.after(panel);
  return panel;
}

// The same panel where the graphics chip draws the street.
export function openChipPerf(beside: HTMLElement) {
  const panel = openPanel(beside), device = describe(), meter = new ChipMeter();
  let written = -Infinity;
  return {
    made(began: number, took: number) { meter.made(began, took); },
    shown(stamp: number, stats: Stats, moments: number) {
      meter.on(stamp, stats);
      if (stamp - written < 1000) return;
      written = stamp;
      panel.textContent = chipText(meter.read(), stats, moments, device);
    },
    close() { panel.remove(); },
  };
}

export function openPerf(beside: HTMLElement, cadence: StreetCadence, crew?: StreetCrew['crew']) {
  const panel = openPanel(beside), device = describe(), meter = new StreetMeter();
  let simulated = 0, written = -Infinity;
  return {
    simulated() { simulated = performance.now(); },
    // One was made, and one came on.
    frame(began: number, drawn: number, done: number, world: Frame) {
      meter.add(began, simulated, drawn, done);
      if (began - written < 1000) return;
      written = began;
      panel.textContent = perfText(meter.read(), { rate: cadence.rate, hertz: cadence.hertz }, device, world, crew?.report);
    },
    shown(stamp: number) { meter.on(stamp); },
    close() { panel.remove(); },
  };
}
