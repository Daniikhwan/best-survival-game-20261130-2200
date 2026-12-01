// ASHENVALE — tuning constants. One place for every number that shapes
// how the survival feels: speeds, drain rates, costs, spawn rules.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2600;
export const WORLD_H = 1700;

// Fixed timestep: the whole simulation advances in 1/60 s steps so a
// replayed input sequence always produces the same game.
export const STEP = 1 / 60;

export const PLAYER_SPEED = 235;
export const PLAYER_RADIUS = 17;
export const MAX_HEALTH = 100;
export const MAX_HUNGER = 100;
export const MAX_THIRST = 100;
export const MAX_WARMTH = 100;

// A full day is 120 s: 75 s of daylight, 45 s of night.
export const DAY_LENGTH = 120;
export const DAYLIGHT = 75;
export const NIGHT_START = DAYLIGHT;

// Needs drain per second. Hunger and thirst fall slowly in the day and a
// little faster at night; warmth falls only after dark, faster still in
// the deep night, and recovers near a lit campfire or while a torch burns.
export const HUNGER_DRAIN = 0.55;
export const HUNGER_DRAIN_NIGHT = 0.7;
export const THIRST_DRAIN = 0.75;
export const THIRST_DRAIN_NIGHT = 0.9;
export const WARMTH_DRAIN_NIGHT = 1.6;
export const WARMTH_DRAIN_DEEP = 2.4;
export const WARMTH_RECOVER_FIRE = 9;
export const WARMTH_RECOVER_TORCH = 3;
export const STARVE_DAMAGE = 2.2;
export const COLD_DAMAGE = 3.0;
export const DEHYDRATE_DAMAGE = 2.6;

// Gathering: how many hits a node takes, what it yields, and how long the
// swing takes to land.
export const SWING_TIME = 0.34;
export const SWING_REACH = 78;
export const TREE_HITS = 3;
export const ROCK_HITS = 4;
export const BUSH_HITS = 1;
export const TUFT_HITS = 1;
export const WOOD_PER_TREE = 3;
export const STONE_PER_ROCK = 3;
export const BERRIES_PER_BUSH = 2;
export const FIBER_PER_TUFT = 2;

// Eating and drinking.
export const BERRY_FOOD = 14;
export const BERRY_HEAL = 2;
export const COOKED_FOOD = 38;
export const COOKED_HEAL = 8;
export const RAW_FOOD = 8;
export const DRINK_THIRST = 45;
export const DRINK_COOLDOWN = 1.2;

// Wolves: faster than the player at night, slower by day; they spawn after
// dark and keep coming while the night lasts.
export const WOLF_SPEED_DAY = 150;
export const WOLF_SPEED_NIGHT = 258;
export const WOLF_RADIUS = 16;
export const WOLF_HEALTH = 30;
export const WOLF_DAMAGE = 9;
export const WOLF_ATTACK_RANGE = 42;
export const WOLF_ATTACK_COOLDOWN = 1.1;
export const WOLF_SPAWN_INTERVAL = 14;
export const WOLF_SPAWN_NIGHT_EXTRA = 8;
export const WOLF_MAX_ALIVE = 6;
export const WOLF_MEAT_DROP = 1;

// Combat: the player's swing. An axe doubles the damage and the gather
// speed; bare hands still work, slowly.
export const SWING_DAMAGE_HAND = 8;
export const SWING_DAMAGE_AXE = 16;
export const SWING_ARC = 1.9;

// Crafting recipes: [wood, stone, berries, fiber, meat].
export const RECIPES = {
  campfire: { wood: 5, stone: 3, berries: 0, fiber: 0, meat: 0, label: 'Campfire', key: '1' },
  torch: { wood: 1, stone: 0, berries: 0, fiber: 1, meat: 0, label: 'Torch', key: '2' },
  axe: { wood: 2, stone: 2, berries: 0, fiber: 0, meat: 0, label: 'Stone Axe', key: '3' },
  wall: { wood: 6, stone: 0, berries: 0, fiber: 0, meat: 0, label: 'Wood Wall', key: '4' },
};
export const CAMPFIRE_LIGHT = 260;
export const TORCH_LIGHT = 150;
export const TORCH_DURATION = 75;
export const WALL_HEALTH = 60;

// World counts, laid out by the seeded generator.
export const COUNT_TREES = 64;
export const COUNT_ROCKS = 34;
export const COUNT_BUSHES = 30;
export const COUNT_TUFTS = 42;
export const COUNT_FLOWERS = 90;
export const COUNT_PONDS = 3;

// Scoring: a day survived is worth the most; kills and gathering add up.
export const SCORE_PER_DAY = 100;
export const SCORE_PER_KILL = 25;
export const SCORE_PER_GATHER = 2;
export const SCORE_PER_CRAFT = 10;
