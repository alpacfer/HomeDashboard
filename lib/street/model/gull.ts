// A herring gull on the wing: white, with a grey back, black ends to its wings and a
// yellow beak. It is put together from a body, a head that looks about, and wings with a
// joint in the middle, so that the ends of them come after the rest.
//
// Nobody meets one: it only flies ahead of the camera of lib/street/camera/rigs/flight.ts,
// which says where it is.
import { solid, type Mesh, type Model, type Point } from '@/lib/street/render';
import { land } from '@/lib/street/land';
import type { Actor } from './actor';
import { Parts } from './parts';
import { model } from './shapes';

const plumage = 0xf4f1e8, mantle = 0x98a4b2, slate = 0x7f8b9b, black = 0x20222c, beak = 0xf4b32c;
// Where the wings are joined to the body, where they bend and how long the end of one is.
const SHOULDER = { y: 0.045, z: 0.055 }, ARM = 0.35, HAND = 0.46, NECK = { x: 0.2, y: 0.045 };

// Round, from one ring to the next: how far ahead each is, how high, half as high and
// half as wide. `colour` goes by the side, of which there are eight, the first on top.
type Ring = readonly [number, number, number, number];
function loft(m: Model, rings: readonly Ring[], colour: (side: number, ring: number) => number) {
  const at = ([x, y, tall, wide]: Ring, i: number): Point => {
    const a = ((i - 0.5) * Math.PI) / 4;
    return [x, y + tall * Math.cos(a), wide * Math.sin(a)];
  };
  for (let r = 1; r < rings.length; r++) for (let i = 0; i < 8; i++)
    m.face([at(rings[r], i), at(rings[r], i + 1), at(rings[r - 1], i + 1), at(rings[r - 1], i)], colour(i, r), solid, 0.84 + 0.18 * Math.cos((i * Math.PI) / 4));
}
const ontop = (side: number) => side < 2 || side > 6;

const body = model((m) => {
  loft(m, [[-0.27, 0.012, 0.012, 0.045], [-0.2, 0.01, 0.045, 0.06], [-0.06, 0, 0.082, 0.088], [0.08, 0, 0.086, 0.09], [0.17, 0.022, 0.068, 0.068], [0.25, 0.045, 0.052, 0.052]],
    (side, ring) => (ontop(side) && ring > 1 && ring < 5 ? mantle : plumage));
  // The tail is a fan, and the feet are folded under it.
  for (const s of [-1, 1]) {
    m.face([[-0.2, 0.024, 0], [-0.2, 0.024, s * 0.05], [-0.41, 0.012, s * 0.105], [-0.43, 0.016, 0]], plumage, solid, s < 0 ? 1.02 : 0.93);
    m.box(-0.33, -0.028, s * 0.026 - 0.011, 0.13, 0.018, 0.022, 0xe0a08c);
  }
});

// Around the place where it is joined to the neck.
const head = model((m) => {
  loft(m, [[-0.03, -0.004, 0.05, 0.05], [0.035, 0.022, 0.066, 0.06], [0.095, 0.024, 0.056, 0.05], [0.135, 0.012, 0.026, 0.024]], () => plumage);
  loft(m, [[0.125, 0.012, 0.02, 0.017], [0.19, 0.008, 0.019, 0.014], [0.225, -0.012, 0.006, 0.005]], () => beak);
  m.box(0.182, -0.014, -0.0155, 0.022, 0.012, 0.031, 0xd2402c);
  for (const s of [-1, 1]) m.face([[0.075, 0.056, s * 0.0585], [0.103, 0.054, s * 0.0545], [0.103, 0.028, s * 0.0545], [0.075, 0.028, s * 0.0595]], black);
});

// Both sides of a wing, from places given by how far ahead they are and how far out.
// Dark or light, it is a little darker from below.
const vane = (m: Model, s: number, colour: number, under: number, ...edge: readonly (readonly [number, number])[]) => {
  m.face(edge.map(([x, z]): Point => [x, 0.008, s * z]), colour);
  m.face(edge.map(([x, z]): Point => [x, -0.008, s * z]), under, solid, 0.8);
};
const arms = [-1, 1].map((s) => model((m) => {
  vane(m, s, mantle, plumage, [0.115, -0.01], [0.19, ARM + 0.01], [-0.04, ARM + 0.01], [-0.075, -0.01]);
  vane(m, s, slate, plumage, [0.118, -0.01], [0.194, ARM + 0.01], [0.155, ARM + 0.01], [0.08, -0.01]);
  // The white edge behind.
  vane(m, s, plumage, plumage, [-0.075, -0.01], [-0.04, ARM + 0.01], [-0.085, ARM + 0.01], [-0.12, -0.01]);
}));
const hands = [-1, 1].map((s) => model((m) => {
  vane(m, s, mantle, plumage, [0.19, -0.005], [0.165, 0.13], [0.115, 0.22], [-0.055, 0.17], [-0.04, -0.005]);
  vane(m, s, slate, plumage, [0.194, -0.005], [0.17, 0.13], [0.12, 0.22], [0.09, 0.2], [0.135, 0.12], [0.155, -0.005]);
  vane(m, s, plumage, plumage, [-0.04, -0.005], [-0.055, 0.17], [-0.095, 0.16], [-0.085, -0.005]);
  // The feathers at the end, each shorter than the one before it, and the white on them.
  vane(m, s, black, black, [0.12, 0.215], [0.05, 0.34], [-0.075, HAND], [-0.105, HAND - 0.02], [-0.06, 0.34], [-0.07, 0.3], [-0.055, 0.26], [-0.095, 0.16], [-0.02, 0.18]);
  m.face(([[-0.02, 0.375], [-0.048, 0.408], [-0.07, 0.392], [-0.042, 0.358]] as const).map(([x, z]): Point => [x, 0.011, s * z]), plumage);
}));

// Where it is and how it holds itself: `height` is above the sea, `slope` how steeply it
// climbs, `bank` how far its right wing is up, `beat` where the wings are, from -1 to 1,
// `after` where the ends of them are, and `gaze` how far it looks to the right.
export type Flight = { x: number; z: number; height: number; angle: number; slope: number; bank: number; beat: number; after: number; gaze: number };

// One gull. Each picture of it is an actor of its own, because pictures are ordered some
// frames before they are drawn, but only one of them is put together at a time.
export function gullOf() {
  const parts = new Parts();
  return (flight: Flight): Actor => {
    const { x, z, height, angle, slope, bank, beat, after, gaze } = flight, c = Math.cos(angle), s = Math.sin(angle);
    // A part so far ahead, above and to the right of the middle of the body, level with it.
    const put = (mesh: Mesh, ahead: number, up: number, aside: number, roll: number) => {
      const part = parts.add(mesh), v = aside * Math.cos(bank) - up * Math.sin(bank);
      part.x = x + ahead * c - v * s;
      part.z = z + ahead * s + v * c;
      part.y = height + slope * ahead + up * Math.cos(bank) + aside * Math.sin(bank) - land(part.x, part.z);
      part.angle = angle;
      part.pitch = slope;
      part.roll = roll;
      // Turned about its own middle, and not pushed askew like the body of a car.
      part.pivot = 0;
      return part;
    };
    return {
      mesh: body, x, z, y: height - land(x, z), angle,
      assemble() {
        parts.clear();
        put(body, 0, 0, 0, bank);
        put(head, NECK.x, NECK.y, 0, bank * 0.4).angle += gaze;
        // Held out, the arms are up a little and the hands hang down from there.
        const arm = 0.2 + 0.62 * beat, hand = arm - 0.34 + 0.55 * after;
        for (const [i, side] of [-1, 1].entries()) {
          put(arms[i], 0, SHOULDER.y, side * SHOULDER.z, bank + side * arm);
          put(hands[i], 0, SHOULDER.y + ARM * Math.sin(arm), side * (SHOULDER.z + ARM * Math.cos(arm)), bank + side * hand);
        }
        return parts.close();
      },
    };
  };
}
