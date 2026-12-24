// What each vehicle wears: which body, wheels, bumpers and glass, and what sets it
// apart from the others of its style. The number is its paint, its place in the
// list of lib/street/chassis/makes.ts. What is not said here goes by the style.

import { makes, type Style } from '@/lib/street/chassis';
import type { BodyName, Special } from './bodies';
import { pane, tinted } from './panel';

export type Wheels = 'alloy' | 'dark' | 'cap' | 'steel' | 'chrome' | 'aero';
export type Look = {
  body: BodyName | Special;
  wheels: Wheels;
  bumper: 'body' | 'black' | 'chrome';
  glass: number;
  // The mouth: a slot between the lamps, an upright one with a bright rim, a wide
  // low one, or none at all.
  grille: 'slot' | 'rim' | 'low' | 'none';
  // Round headlamps.
  round?: boolean;
  // A bright line under the windows.
  line?: boolean;
  // A wing over the rear window or on the boot, two stripes from end to end, and
  // the spare wheel on the back door.
  wing?: boolean;
  stripe?: number;
  spare?: boolean;
  // Mud along the sills.
  dirty?: boolean;
  // Whose van it is, and the colour of the band behind the words.
  firm?: [name: string, band: number];
  // What lies in an open bed: nothing, a cover, or crates.
  load?: 'cover' | 'crates';
};

const plain: Look = { body: 'hatch', wheels: 'alloy', bumper: 'body', glass: pane, grille: 'slot' };
const styles: Record<Style, Partial<Look>> = {
  city: { body: 'city', wheels: 'cap', round: true },
  hatch: { wheels: 'cap' },
  saloon: { body: 'saloon', line: true },
  estate: { body: 'estate' },
  crossover: { body: 'crossover', bumper: 'black' },
  suv: { body: 'suv', bumper: 'black', glass: tinted, grille: 'rim' },
  coupe: { body: 'coupe', wheels: 'dark', glass: tinted, grille: 'low' },
  carrier: { body: 'carrier', wheels: 'cap' },
  electric: { body: 'electric', wheels: 'aero', glass: tinted, grille: 'none' },
  classic: { body: 'classic', wheels: 'chrome', bumper: 'chrome', grille: 'rim', round: true, line: true },
  beetle: { body: 'beetle', wheels: 'chrome', bumper: 'chrome', round: true },
  van: { body: 'van', wheels: 'steel', bumper: 'black' },
  pickup: { body: 'pickup', wheels: 'steel', bumper: 'black', grille: 'rim' },
  lorry: { body: 'lorry', wheels: 'steel', bumper: 'black' },
  police: { body: 'police', bumper: 'body' },
  freight: { body: 'freight', wheels: 'steel' },
  ambulance: { body: 'ambulance', bumper: 'black' },
  patrol: { body: 'patrol', bumper: 'black', wheels: 'steel' },
  tow: { body: 'tow', wheels: 'steel', bumper: 'black' },
  crane: { body: 'crane', wheels: 'steel', bumper: 'black' },
};
const own: Record<number, Partial<Look>> = {
  0: { body: 'wagon', wheels: 'cap', bumper: 'black' },
  1: { body: 'boxy', wheels: 'steel', bumper: 'black' },
  3: { wheels: 'alloy' },
  4: { wheels: 'dark', glass: tinted },
  5: { body: 'cube', bumper: 'black' },
  6: { body: 'boxy', wheels: 'dark', bumper: 'black', wing: true, stripe: 0x222334 },
  9: { wheels: 'cap', dirty: true },
  12: { wheels: 'dark' },
  13: { wheels: 'alloy', glass: tinted, wing: true },
  15: { firm: ['VVS', 0x2674bc] },
  16: { firm: ['FRAGT', 0x344656] },
  18: { glass: tinted, grille: 'rim' },
  19: { body: 'executive', wheels: 'cap', bumper: 'black', dirty: true },
  23: { body: 'wagon', wheels: 'steel', bumper: 'black' },
  25: { body: 'offroad', wheels: 'steel', round: true, spare: true, dirty: true, glass: pane },
  26: { wheels: 'dark' },
  27: { stripe: 0xefe7ce, wing: true },
  28: { wing: true, stripe: 0x222334 },
  31: { dirty: true },
  34: { wheels: 'alloy' },
  37: { firm: ['BLOMSTER', 0xefe7ce] },
  38: { firm: ['EL', 0x222334], dirty: true },
  39: { dirty: true, load: 'crates' },
  40: { wheels: 'alloy', load: 'cover' },
  41: { firm: ['BAGER', 0xe3b65b] },
  42: { firm: ['FLYTTEBIL', 0xb74732] },
  43: { body: 'executive', wheels: 'cap' },
  46: { glass: tinted, wheels: 'dark' },
  48: { body: 'medic', bumper: 'body' },
  49: { firm: ['AUTOHJÆLP', 0x222334] },
  50: { firm: ['VEJHJÆLP', 0xefe7ce], dirty: true },
  51: { firm: ['KRANVOGN', 0xb32b27] },
};

export const lookOf = (paint: number): Look => ({ ...plain, ...styles[makes[paint].style], ...own[paint] });
