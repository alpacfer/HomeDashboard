// The town between the square and the Lidl in Vangede: what is where. The parts are in
// lib/street/town/:
//   roads      the main roads, as lines with a width; places along them and back
//   crossings  the two junctions with lights: arms, zebras, stop lines; how high one stands
//   places     bus stops, zebras without lights, the Lidl and its door, lamps, parked cars
//   homes      the houses that somebody comes out of: their drive, their door, the way between.
//              Written by `npm run town:homes`
//   carpark    the Lidl's: its bays, the way round it, and the stand for bicycles
//   rail       the S-train line and its cutting
//   tiles      houses, hedges, trees and side streets, a square of 128 m at a time
//   portraits  how the houses beside the road look, a line for each, from Street View
//   fronts     and what runs along the pavement in front of them
//   map        the tiles as text, and the heights of the ground for lib/street/land.ts. Written
//              by `npm run town:build`
//   code       how that text is read, and heights, which reads it for the ground
// How it is drawn is lib/street/model/town.ts.
export { along, crossings as centres, gapAt, halfAt, LANE, nearest, NEXT, roads, STEP, TRACK, WALK, type Road, type RoadName } from './town/roads';
export {
  armGap, armHalf, arms, ENTRY, floor, ISLAND, onArm, pieces, STOP, ZEBRA, ZEBRA_WIDTH, type Arm, type CrossingName, type Piece,
} from './town/crossings';
export {
  bridgePath, haltOf, LIDL, lampsOf, lidl, ordinary, parked, parkedPose, poleOf, stops, zebras, type Parked, type Stop, type StopName,
} from './town/places';
export { DRIVE, homes, kerbOf, type Home } from './town/homes';
export { BED, BRINK, CUTTING, rail } from './town/rail';
export { keyOf, keys, SIDE, tileOf, type Tile } from './town/tiles';
