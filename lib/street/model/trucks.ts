// What is bigger than a car: the ambulance, the goods vehicle, the recovery
// truck and the buses. Each is one rigid mesh. ./vehicles puts the first two on
// the motorway, ./emergency sends out the ambulance and the recovery truck, and
// ./frame drives the buses.

import { ENTRY, EXIT } from '@/lib/street/platform';
import { Model, type Point } from '@/lib/street/render';
import { PI, turn, white, metal, dark, glass, gold, lamp, reflection, enamel, ribbed, letters } from './materials';
import { model } from './shapes';
import { wheel } from './cars/wheels';

const green = 0x087151;
// Handles, mirrors, chevrons and arches, only worth drawing close by.
function ambulanceTrim(m: Model, p: Model, side: number) {
  p.wall(-1.97, 2.46, 0, 3.94, 0.08, green);
  m.box(1.04, 0.57, side * 1.045 - 0.02, 0.04, 1.73, 0.04, metal);
  m.box(1.19, 1.19, side * 1.055 - 0.025, 0.22, 0.06, 0.05, dark);
  m.box(2.28, 1.46, side * 1.14 - 0.14, 0.08, 0.08, 0.28, metal);
  m.box(2.24, 1.47, side * 1.27 - 0.1, 0.14, 0.36, 0.2, dark);
  m.box(-3.11, 1.65, side * 0.49 - 0.38, 0.04, 0.62, 0.76, glass, reflection);
  m.box(-3.13, 1.32, side * 0.13 - 0.03, 0.06, 0.21, 0.06, dark);
  const rear = m.at(-3.135, 0, 0, turn);
  for (let j = 0; j < 3; j++) {
    const y = 0.67 + 0.24 * j;
    rear.face([[0,y,0],[side*0.93,y+0.29,0],[side*0.93,y+0.41,0],[0,y+0.12,0]],0xe9512c);
  }
  for (const axle of [-1.92, 2.23]) {
    const arch = m.at(axle, 0.44, side * 1.065, side > 0 ? 0 : PI);
    const arc = (i: number, r: number): Point => [r * Math.cos(i * PI / 8), r * Math.sin(i * PI / 8), 0];
    for (let j = 0; j < 8; j++) arch.face([arc(j,0.46),arc(j+1,0.46),arc(j+1,0.53),arc(j,0.53)], metal);
  }
}

// Coachbuilt patient box and a lower cab with a raked windscreen.
export function ambulance(m: Model, close: boolean) {
  const yellow = 0xf6e945, blue = 0x13691ff;
  m.box(-3.1, 0.46, -0.86, 6.18, 0.45, 1.72, dark);
  m.box(-3.08, 0.93, -1.17, 3.99, 1.77, 2.34, yellow, enamel);
  m.box(-3.04, 2.7, -1.12, 3.9, 0.1, 2.24, white);
  m.box(0.91, 0.93, -1.02, 2.13, 0.36, 2.04, yellow, enamel);
  m.box(0.91, 1.29, -1.01, 1.07, 1.04, 2.02, yellow);
  m.box(0.9, 2.33, -1.03, 1.23, 0.13, 2.06, yellow);
  m.face([[2.09,2.34,-1],[2.09,2.34,1],[2.72,1.29,1],[2.72,1.29,-1]], glass, reflection);
  m.box(3.04, 0.53, -1.02, 0.08, 0.23, 2.04, metal);
  m.box(3.04, 0.76, -0.61, 0.06, 0.41, 1.22, dark);
  m.box(-3.15, 0.49, -1.15, 0.18, 0.16, 2.3, metal);
  for (const [x, w] of [[-3.08,0.66],[-1.42,3.15],[2.73,0.31]])
    m.box(x, 0.51, -1.03, w, 0.42, 2.06, yellow);
  for (const side of [-1, 1]) {
    const p = m.at(-1.09, 0, side * 1.18, side > 0 ? 0 : PI);
    for (let j = 0; j < 10; j++) p.wall(-1.97 + j * 0.394, 0.97 + 0.31 * (j % 2), 0, 0.394, 0.31, green);
    p.wall(-1.79, 1.83, 0, 2.75, 0.42, 0x104e39, letters('AMBULANCE'), true);
    p.wall(1.13, 1.93, 0, 0.65, 0.22, green);
    p.wall(1.35, 1.72, 0, 0.21, 0.64, green);
    m.face([[1.1,1.38,1.03*side],[2.62,1.38,1.03*side],[2.02,2.27,1.03*side],[1.1,2.27,1.03*side]],glass, reflection);
    m.box(3.04, 0.92, side * 0.82 - 0.18, 0.05, 0.22, 0.36, lamp);
    m.box(-3.12, 0.71, side * 1.04 - 0.09, 0.06, 0.57, 0.18, 0x1e33227);
    m.box(-3.12, 2.47, side * 1.01 - 0.14, 0.34, 0.2, 0.28, blue);
    if (!close) {
      for (const axle of [-1.92, 2.23]) wheel(m, axle, side * 1.06, 0.44);
      continue;
    }
    ambulanceTrim(m, p, side);
  }
  m.box(-3.12, 0.65, -0.025, 0.05, 2.02, 0.05, metal);
  m.box(1.46, 2.46, -0.75, 0.51, 0.12, 1.5, dark);
  if (close) {
    m.box(-1.8, 2.8, -0.48, 0.92, 0.12, 0.96, white);
    for (let j = 0; j < 3; j++) m.box(3.1, 0.81 + 0.12 * j, -0.53, 0.02, 0.03, 1.06, metal);
    m.box(3.13, 0.57, -0.26, 0.02, 0.12, 0.52, white);
  }
}
export const ambulanceBody = model(m => ambulance(m, true));

// `close` leaves out the wheels that turn, at the axles of its make.
export function commercial(m: Model, close = false) {
  m.box(-4.38, 0.48, -1.1, 8.5, 0.49, 2.2, metal);
  m.box(4.32, 0.44, -1.12, 0.09, 0.3, 2.24, metal);
  m.box(-4.38, 0.84, -1.18, 6.48, 2.74, 2.36, 0xe9e3ce, ribbed);
  m.box(2.1, 0.54, -1.14, 2.25, 1.96, 2.28, 0xb74732, enamel);
  m.box(4.35, 1.43, -1.04, 0.03, 0.88, 2.08, glass, reflection);
  m.box(4.35, 0.79, -0.67, 0.04, 0.48, 1.34, dark);
  for (const side of [-1, 1]) {
    const p = m.at(0, 0, side * 1.193, side > 0 ? 0 : PI);
    const mid = -1.14 * side;
    p.wall(side * 3.225 - 0.98, 1.49, -0.04, 1.96, 0.78, glass, reflection);
    for (const x of close ? [-1.35] : [3.1, -2.5, -1.35]) wheel(m, x, side * 1.15, 0.46);
    m.box(4.35, 0.87, side * 0.91 - 0.17, 0.05, 0.19, 0.34, lamp);
    m.box(-4.43, 0.87, side * 0.91 - 0.17, 0.05, 0.19, 0.34, 0x1de3928);
    p.wall(mid - 3.1, 1.22, 0, 6.2, 0.16, 0xb64c38);
    p.wall(mid - 1.9, 1.89, 0, 3.8, 0.71, 0x344656, letters('FRAGT'), true);
  }
  m.box(-4.42, 1.04, -0.028, 0.045, 2.52, 0.056, metal);
}

export const recoveryTruck = model(m => {
  m.box(-3.12, 0.46, -1.11, 6.24, 0.35, 2.22, metal);
  m.box(1.25, 0.77, -1.12, 1.86, 1.52, 2.24, 0xf39124);
  m.box(1.31, 1.38, -1.14, 1.82, 0.69, 2.28, glass);
  m.box(3.12, 0.87, -0.62, 0.04, 0.3, 1.24, dark);
  for (const side of [-1, 1]) {
    m.box(-3.12, 0.64, side * 1.1 - 0.05, 4.37, 0.2, 0.1, 0xffae26);
    for (let i = 0; i < 7; i++)
      m.box(-3 + i * 0.6, 0.64, side * 1.16 - 0.02, 0.28, 0.2, 0.04, dark);
    for (const x of [-2.26, -1.26, 2.34]) wheel(m, x, side * 1.08, 0.44);
    m.box(3.11, 0.97, side * 0.86 - 0.16, 0.05, 0.19, 0.32, lamp);
    m.box(-3.16, 0.53, side * 0.85 - 0.14, 0.06, 0.18, 0.28, 0x1ff4426);
  }
});

function bus(m: Model, line: string) {
  m.floor(-6.3, 0.068, -1.53, 12.5, 3, 0x35313a);
  m.box(-6, 0.29, -1.26, 12, 2.92, 2.52, gold);
  m.box(-5.95, 1.23, -1.29, 11.9, 1.66, 2.58, dark);
  m.box(-6.017, 0.27, -1.29, 12.034, 0.27, 2.58, line === '150S' ? 0x2674bc : metal);
  m.box(-4, 3.21, -0.91, 6, 0.25, 1.82, white);
  for (const side of [-1, 1]) {
    const sideWall = m.at(0, 0, side * 1.3, side === 1 ? 0 : PI);
    for (let i = 0; i < 8; i++) sideWall.wall(-5.76 + i * 1.46, 1.39, 0, 1.38, 1.34, glass, reflection);
    sideWall.wall(0.13, 2, 0.02, 2.6, 0.86, dark);
    sideWall.wall(0.29, 2.09, 0.04, 2.28, 0.65, lamp, letters(line), true);
    for (const x of [-3.88, 3.52]) wheel(m, x, side * 1.3, 0.51);
    const end = m.at(side * 6.02, 0, 0, -side * turn);
    end.wall(-1.18, 1.02, 0, 2.36, 1.98, dark);
    end.wall(-1.1, 1.17, 0.02, 2.2, 1.16, glass, reflection);
    end.wall(-0.9, 2.48, 0.02, 1.8, 0.46, lamp, letters(line), true);
    for (const x of [-1, 0.58]) end.wall(x, 0.57, 0, 0.42, 0.24, side > 0 ? lamp : 0x1ff3834);
  }
  for (const x of [EXIT, ENTRY]) {
    m.wall(x - 0.69, 0.31, 1.333, 1.38, 2.54, 0x151723);
    m.box(x - 0.64, 0.3, 1.34, 1.28, 0.08, 0.15, metal);
    m.wall(x - 0.63, 0.37, 1.35, 1.26, 0.054, gold);
    for (const side of [-1, 1]) m.wall(x + side * 0.52, 0.45, 1.35, 0.039, 1.9, gold);
    m.wall(x - 0.56, 2.64, 1.35, 1.12, 0.046, lamp);
  }
}
export const buses = new Map(['184', '150S', '164'].map((line) => [line, model((m) => bus(m, line))]));
for (const mesh of [ambulanceBody, recoveryTruck]) mesh.beams = 3.1;
for (const mesh of buses.values()) mesh.beams = 6;

// Half of a bus door. The frame slides two of them apart in each doorway.
export const busLeaf = model((m) => {
  m.box(-0.334, 0.34, 0, 0.668, 2.47, 0.04, dark);
  m.wall(-0.278, 0.6, 0.044, 0.556, 1.98, glass, reflection);
  m.wall(-0.29, 1.31, 0.047, 0.58, 0.068, gold);
});
