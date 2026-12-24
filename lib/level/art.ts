// Who runs the level and what stands in her way. This is the way in: whatever
// draws or measures one of them imports it from here, and each is drawn in a
// file of its own in art/. See docs/LEVEL.md and docs/ASSET_GUIDE.md.
//
//   art/creatures.ts     what she jumps: creatures, flyers, the snowman
//   art/furniture.ts     what she vaults: crates, bins, postboxes
//   art/things.ts        both, recoloured, measured and made into sprites
//   art/fox.ts           the fox: her grid, standing, in the air, running
//   art/fox-moves.ts     her other moves: vaults, climbs, slides, dashes
//   art/clothes.ts       coats and hats, by the weather and by the day
//   art/people.ts        who drives the buses and who rides them
//   art/small-things.ts  the coin and the umbrella

export { RAMPS, SKINS, THING_LIMITS, thingGrip, thingSize, thingSprite, type ThingFrame } from './art/things';
export { HERO, HERO_HEIGHT, HERO_RUN, HERO_WAIT, HERO_WIDTH, RUN_STEP } from './art/fox';
export {
  BALL_SIZE, DASH_GHOST, DASH_HEIGHT, DUCK_HEIGHT, HERO_BALL, HERO_CART, HERO_CLIMB, HERO_CROUCH, HERO_DASH, HERO_DIVE, HERO_DUCK, HERO_KONG,
  HERO_LAUNCH, HERO_PAWS, HERO_SLIDE, HERO_SURF, HERO_THROUGH, SLIDE_HEIGHT, VAULT_HEIGHT,
} from './art/fox-moves';
export { COATS, HOLIDAY_HATS, WARDROBE, type Coat, type Look, type OutfitKind, type Piece } from './art/clothes';
export { DRIVER_HEIGHT, DRIVERS, PASSENGER_HEIGHT, PASSENGERS } from './art/people';
export { COIN, UMBRELLA, UMBRELLA_GRIP } from './art/small-things';
