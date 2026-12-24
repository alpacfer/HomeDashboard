// The obstacles, all of them: the lists of the files that draw them, joined.
// To draw a new one, add it to the list of the file it belongs in.

import { CRANES } from './obstacles-cranes';
import { HAZARDS } from './obstacles-hazards';
import { RIDDEN } from './obstacles-ridden';
import { THROUGH } from './obstacles-through';
import { THROWN } from './obstacles-thrown';
import { UNDER } from './obstacles-under';
import { WATER } from './obstacles-water';
import type { Drawings, Kind } from './painter';

export const OBSTACLES = { ...UNDER, ...THROUGH, ...THROWN, ...RIDDEN, ...WATER, ...CRANES, ...HAZARDS } satisfies Drawings;

export const OBSTACLE_KINDS = Object.keys(OBSTACLES) as ReadonlyArray<keyof typeof OBSTACLES>;
// Drawn again over her: what she goes into or behind.
export const FRONT_KINDS: readonly Kind[] = OBSTACLE_KINDS.filter(kind => 'front' in OBSTACLES[kind]);
