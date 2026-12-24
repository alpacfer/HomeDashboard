// What a drawing of a thing in the level is: the shape every group of them
// keeps to. A group (bus-roof.ts, week.ts, obstacles-water.ts, ...) opens with
// the list of the kinds of Prop it draws, each with its drawing by the layer it
// is drawn on; props.ts joins the lists.

import type { Level, Prop } from '@/lib/level/world';
import type { Frame } from '@/lib/shared/pixel';

export type Kind = Prop['kind'];
export type Of<K extends Kind> = Extract<Prop, { kind: K }>;
// Where on the screen a place in the level is.
export type At = (x: number) => number;

// `x` is where the prop is on the screen, and `hx` where she is. Most drawings
// need no more than the first four.
export type Painter<K extends Kind> = (frame: Frame, l: Level, x: number, prop: Of<K>, at: At, hx: number) => void;

// The layers, in the order they are drawn. The first three are behind her.
export type Layer = 'street' | 'ride' | 'over' | 'front';
export type Painters<K extends Kind> = {
  // What stands on the street or is hung across it.
  street?: Painter<K>;
  // What she rides, over the street furniture it drives past.
  ride?: Painter<K>;
  // What rides on a bus's roof or flies over it.
  over?: Painter<K>;
  // Drawn over her: what she goes into or behind.
  front?: Painter<K>;
};
// What a group draws. `satisfies Drawings` on its list gives every drawing in
// it the right prop, and leaves props.ts able to see which kinds it has.
export type Drawings = { [K in Kind]?: Painters<K> };
