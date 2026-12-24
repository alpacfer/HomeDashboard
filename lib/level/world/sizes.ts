// The numbers more than one part of the level stands on: the screen, where the
// ground is, how fast she goes, how long a loop is, and the measure of a bus.
// A number only one part needs is in that part.

export const LEVEL_WIDTH = 320;
export const LEVEL_HEIGHT = 180;
// The header and the footer, and the strip of world between them.
export const HUD_HEIGHT = 11;
export const FOOTER_TOP = 158;
// Where the ground's surface is when nothing has raised or lowered it.
export const BASE = 142;
export const WATER_TOP = 150;
// Grid pixels a second at a run: two a frame at thirty frames a second, so the
// ground moves by the same whole step every frame. And where she stands.
export const SPEED = 60;
export const STEP_SECONDS = 1 / 30;
// Asked for reduced motion, the display shows a still and, this long after,
// the still from this much further on.
export const REDUCED_STEP_SECONDS = 5;
export const CAMERA_X = 96;
// The whole of the information comes round once in this long, at the least
// (a minute and a half, which leaves the bag room for its set pieces):
// the last stretch of the bag takes what the sections before it left. A
// section that runs over (a late bus waited for) makes the loop longer, and
// nothing may make it as long as MAX_CYCLE_SECONDS.
export const CYCLE_SECONDS = 90;
export const MAX_CYCLE_SECONDS = 120;

// ---------- the bus ----------

// Long enough for four times to a deck, then a door and a cab with its driver.
export const BUS_WIDTH = 272;
// Where on a vehicle she rides: far enough along that all of it is on screen.
// A bus then holds still on the screen for BUS_DRIVE at its pace, which is the
// time there is to read its side.
export const BUS_RIDE_AT = 60;
export const BUS_DRIVE = 200;
export const BUS_PACE = 1.25;

// ---------- her, and what is remembered ----------

// How tall she stands, for keeping her head under the header.
export const HERO_TALL = 22;
// How long, in seconds, the level remembers what it has laid and what she has
// found: neither comes twice in that time while there is anything else.
export const REMEMBER = 600;
// The flat ground after an obstacle, and the least of a stretch worth starting
// another obstacle in.
export const BREATHER = 0.9;
