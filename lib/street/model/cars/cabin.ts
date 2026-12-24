// The cabin: its roof, its posts and its glass, and the driver behind it.

import { Model, solid, type Point } from '@/lib/street/render';
import { dark } from '../materials';
import { jackets } from '../people';
import { between, chrome, glint, inset, keep, panel, screen, shaded, type Outline } from './panel';
import type { Shape } from './shape';
import type { Detail } from './shell';

// A flat piece of the side of the cabin, `out` in front of it.
function sheet(m: Model, shape: Shape, hand: number, outline: Outline, colour: number, out = 0, gain = 1) {
  if (outline.length < 3) return;
  panel(m, outline.map(([x, y]): Point => [x, y, hand * (shape.pillar(x, y) + out)]), colour, gain);
}

function glass(m: Model, shape: Shape, hand: number, { near, open }: Detail) {
  const { sideways, body, look, door } = shape, [from, to] = body.glass, posts = body.posts ?? [];
  const area = between(inset(sideways, near ? 0.05 : 0.06), from, to);
  // From afar one post, that of the door, tells a car from a coupe.
  const edges = [from, ...(near ? posts : posts.slice(0, 1)).flatMap((x) => [x + 0.035, x - 0.035]), to].sort((a, b) => a - b);
  for (let i = 0; i < edges.length; i += 2) {
    const piece = between(area, edges[i], edges[i + 1]);
    // An open door has taken its own window along.
    if (open && hand < 0 && edges[i] > door[0] - 0.1) continue;
    sheet(m, shape, hand, piece, look.glass, 0.008);
    if (!near || piece.length < 3) continue;
    // The sky in it: a band from corner to corner.
    const x = (Math.min(...piece.map((p) => p[0])) + Math.max(...piece.map((p) => p[0]))) / 2 + (i % 4 ? 0.1 : -0.05);
    const y = shape.deckAt(x);
    sheet(m, shape, hand, keep(keep(piece, 1, -0.6, x - 0.6 * y - 0.2), -1, 0.6, -(x - 0.6 * y - 0.06)), shaded(glint, 0.8), 0.014);
  }
  if (look.line && near) {
    const wire = (x: number): Point => [x, shape.deckAt(x) + 0.03, hand * (shape.pillar(x, shape.deckAt(x)) + 0.02)];
    m.wire(wire(shape.cabin[0][0] + 0.1), wire(open && hand < 0 ? door[0] : shape.cabin[shape.cabin.length - 1][0] - 0.1), chrome);
  }
}

// The windscreen and the rear window, up to the edge of the roof.
function windows(m: Model, shape: Shape, { near }: Detail) {
  const { cabin, eaves, roof, pillar, brow, window, look, cover, make } = shape;
  for (const forward of [true, false]) {
    const i = forward ? roof.length - 1 : 0, [x, y] = cabin[forward ? cabin.length - 1 : 0];
    const low = pillar(x, y), high = pillar(...eaves[i]), over = brow(i);
    const frame: Point[] = [
      [...roof[i], -over], [...roof[i], over], [...eaves[i], high], [x, y, low], [x, y, -low], [...eaves[i], -high],
    ];
    panel(m, frame, forward ? screen : cover, forward ? 0.96 : 1);
    const pane = (a: number, b: number, c: number, d: number, colour: number, slant = 0, out = 0.01) =>
      m.face([window(forward, a + slant, d, out), window(forward, b + slant, d, out), window(forward, b, c, out), window(forward, a, c, out)],
        colour, solid, forward ? 1 : 0.92);
    if (forward) {
      if (!near) continue;
      pane(-0.55, -0.3, 0.03, 0.96, glint, 0.42);
      pane(-0.2, -0.12, 0.03, 0.96, glint, 0.42);
      for (const s of [-0.75, 0.05]) m.wire(window(true, s, 0.04, 0.02), window(true, s + 0.6, 0.1, 0.02), dark);
      continue;
    }
    if (make.style === 'van') {
      for (const s of [-0.9, 0.08]) pane(s, s + 0.82, 0.18, 0.84, look.glass);
      continue;
    }
    const steep = cabin[0][0] + 0.3 > roof[0][0];
    pane(-0.88, 0.88, steep ? 0.12 : 0.05, 0.9, look.glass);
    if (near) pane(-0.35, -0.05, steep ? 0.12 : 0.05, 0.9, shaded(glint, 0.8), 0.3, 0.016);
  }
}

function top(m: Model, shape: Shape) {
  const { roof, eaves, pillar, brow, cover } = shape;
  for (let i = 1; i < roof.length; i++) {
    const a = roof[i - 1], b = roof[i], p = brow(i - 1), q = brow(i);
    panel(m, [[...a, -p], [...b, -q], [...b, q], [...a, p]], cover);
    for (const hand of [-1, 1])
      panel(m, [[...a, hand * p], [...b, hand * q], [...eaves[i], hand * pillar(...eaves[i])], [...eaves[i - 1], hand * pillar(...eaves[i - 1])]], cover);
  }
}

export function cabin(m: Model, shape: Shape, detail: Detail) {
  const { sideways, cover, door: [from, to], eaves, look } = shape;
  for (const hand of [-1, 1]) {
    if (detail.open && hand < 0) {
      sheet(m, shape, hand, between(sideways, -9, from), cover);
      sheet(m, shape, hand, between(sideways, to, 9), cover);
      const above = Math.max(...eaves.map((p) => p[1])) - 0.06;
      sheet(m, shape, hand, keep(between(sideways, from, to), 0, 1, above), cover);
    } else sheet(m, shape, hand, sideways, cover);
    glass(m, shape, hand, detail);
    // The inside of the far side.
    if (detail.open && hand > 0) sheet(m, shape, hand, inset(sideways, 0.05), look.glass, -0.02);
  }
  windows(m, shape, detail);
  top(m, shape);
}

// Who sits at the wheel, painted on the glass: head and shoulders, `at` saying where on
// a window something is that far across and up from between the eyes. Whoever sits
// further in, or behind another window, is darker.
export function bust(m: Model, paint: number, at: (across: number, up: number) => Point, gain: number) {
  const skin = [0xf2bd8e, 0x9a5d40, 0xd89868, 0x77412e, 0xe4a278][paint % 5], coat = jackets[(paint * 5) % jackets.length];
  const outline = (points: Outline) => points.map(([a, b]) => at(a, b));
  m.face(outline([[-0.09, -0.12], [0.09, -0.12], [0.22, -0.22], [0.22, -9], [-0.22, -9], [-0.22, -0.22]]), shaded(coat, gain));
  m.face(outline([[-0.06, 0.11], [0.06, 0.11], [0.1, 0], [0.06, -0.13], [-0.06, -0.13], [-0.1, 0]]), shaded(skin, gain));
}

// Through the windscreen, and through the windows of both sides.
export function driver(m: Model, shape: Shape) {
  const { window, pillar, deckAt, door: [from, to], roof, paint } = shape;
  const foot = window(true, 0, 0), head = window(true, 0, 1), rise = head[1] - foot[1], wide = window(true, 1, 0.4)[2];
  const eyes = Math.min(deckAt(to) + 0.29, roof[roof.length - 1][1] - 0.19), middle = (eyes - foot[1]) / rise;
  // As tall as they are along the glass, however flat that lies.
  const size = Math.hypot(head[0] - foot[0], rise), seat = -0.46;
  bust(m, paint, (z, up) => window(true, (seat + z) / wide, Math.max(0.03, middle + up / size), 0.012), 0.85);
  const x = (from * 2 + to) / 3 + 0.04;
  for (const hand of [-1, 1]) bust(m, paint, (across, up) => {
    const u = x + across * 0.8, y = Math.max(deckAt(x) + 0.06, eyes + up);
    return [u, y, hand * (pillar(u, y) + 0.016)];
  }, hand < 0 ? 0.86 : 0.6);
}
