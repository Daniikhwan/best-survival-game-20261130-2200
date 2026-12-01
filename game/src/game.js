// ASHENVALE — the game itself: player, needs, crafting, combat and the
// screens around them. The world owns the valley; this owns the survivor.
import {
  BERRY_FOOD, BERRY_HEAL, CAMPFIRE_LIGHT, COLD_DAMAGE, COOKED_FOOD,
  COOKED_HEAL, DAY_LENGTH, DEHYDRATE_DAMAGE, DRINK_COOLDOWN, DRINK_THIRST,
  HUNGER_DRAIN, HUNGER_DRAIN_NIGHT, MAX_HEALTH, MAX_HUNGER, MAX_THIRST,
  MAX_WARMTH, NIGHT_START, PLAYER_RADIUS, PLAYER_SPEED, RAW_FOOD,
  RECIPES, SCORE_PER_CRAFT, STARVE_DAMAGE, STEP, SWING_TIME, THIRST_DRAIN,
  THIRST_DRAIN_NIGHT, TORCH_DURATION, TORCH_LIGHT, WALL_HEALTH,
  WARMTH_DRAIN_DEEP, WARMTH_DRAIN_NIGHT, WARMTH_RECOVER_FIRE,
  WARMTH_RECOVER_TORCH, WORLD_H, WORLD_W,
} from './config.js';
import { clamp, dist } from './random.js';
import { World } from './world.js';
import { AudioEngine } from './audio.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_PAUSED = 'paused';
export const PHASE_OVER = 'over';

export class Game {
  constructor(seed) {
    this.seed = seed;
    this.audio = new AudioEngine();
    this.reset(seed);
  }

  reset(seed) {
    this.world = new World(seed);
    this.phase = PHASE_TITLE;
    this.phaseTime = 0;
    this.score = 0;
    this.stats = { gathered: 0, kills: 0, crafted: 0, days: 1, cooked: 0 };
    this.player = {
      x: WORLD_W / 2,
      y: WORLD_H / 2,
      vx: 0,
      vy: 0,
      face: -Math.PI / 2,
      health: MAX_HEALTH,
      hunger: MAX_HUNGER,
      thirst: MAX_THIRST,
      warmth: MAX_WARMTH,
      swing: 0,
      swingAngle: 0,
      swingHit: false,
      hurtFlash: 0,
      drinkCd: 0,
      torch: 0,
      hasAxe: false,
      walkCycle: 0,
      moving: false,
      inv: { wood: 0, stone: 0, berries: 0, fiber: 0, meat: 0, cooked: 0 },
    };
    this.camera = { x: this.player.x, y: this.player.y };
    this.message = '';
    this.messageLife = 0;
    this.hint = 0;
    this.best = 0;
  }

  start() {
    this.audio.ensure();
    if (this.phase === PHASE_TITLE || this.phase === PHASE_OVER) {
      if (this.phase === PHASE_OVER) this.reset(this.seed);
      this.phase = PHASE_PLAY;
      this.phaseTime = 0;
      this.world.addToast('Survive! Gather wood, stone and berries — and build a fire before dark.', '#ffd76a');
    }
  }

  togglePause() {
    if (this.phase === PHASE_PLAY) {
      this.phase = PHASE_PAUSED;
    } else if (this.phase === PHASE_PAUSED) {
      this.phase = PHASE_PLAY;
    }
  }

  setMessage(text) {
    this.message = text;
    this.messageLife = 2.4;
  }

  hurtPlayer(damage, fromX, fromY) {
    const p = this.player;
    if (this.phase !== PHASE_PLAY) return;
    p.health -= damage;
    p.hurtFlash = 0.35;
    const a = Math.atan2(p.y - fromY, p.x - fromX);
    p.x += Math.cos(a) * 14;
    p.y += Math.sin(a) * 14;
    p.x = clamp(p.x, 30, WORLD_W - 30);
    p.y = clamp(p.y, 30, WORLD_H - 30);
    this.audio.hurt();
    this.world.burst(p.x, p.y, '#ff5a4e', 8, 160);
    if (p.health <= 0) {
      p.health = 0;
      this.phase = PHASE_OVER;
      this.phaseTime = 0;
      this.best = Math.max(this.best, this.score);
      this.audio.gameOver();
    }
  }

  canAfford(recipe) {
    const inv = this.player.inv;
    return inv.wood >= recipe.wood && inv.stone >= recipe.stone
      && inv.berries >= recipe.berries && inv.fiber >= recipe.fiber
      && inv.meat >= recipe.meat;
  }

  pay(recipe) {
    const inv = this.player.inv;
    inv.wood -= recipe.wood;
    inv.stone -= recipe.stone;
    inv.berries -= recipe.berries;
    inv.fiber -= recipe.fiber;
    inv.meat -= recipe.meat;
  }

  craft(name) {
    const p = this.player;
    if (this.phase !== PHASE_PLAY) return;
    const recipe = RECIPES[name];
    if (!recipe) return;
    if (name === 'axe' && p.hasAxe) {
      this.setMessage('You already carry a stone axe.');
      this.audio.fail();
      return;
    }
    if (!this.canAfford(recipe)) {
      const missing = [];
      if (p.inv.wood < recipe.wood) missing.push(`${recipe.wood - p.inv.wood} wood`);
      if (p.inv.stone < recipe.stone) missing.push(`${recipe.stone - p.inv.stone} stone`);
      if (p.inv.fiber < recipe.fiber) missing.push(`${recipe.fiber - p.inv.fiber} fiber`);
      this.setMessage(`Need ${missing.join(', ')} for ${recipe.label}.`);
      this.audio.fail();
      return;
    }
    this.pay(recipe);
    if (name === 'campfire') {
      this.world.fires.push({ x: p.x + Math.cos(p.face) * 46, y: p.y + Math.sin(p.face) * 46, flicker: Math.random() });
      this.world.addToast('Campfire built — warmth, light and cooking.', '#ffb347');
    } else if (name === 'torch') {
      p.torch = TORCH_DURATION;
      this.world.addToast('Torch lit — it burns for a while and keeps the cold off.', '#ffd76a');
    } else if (name === 'axe') {
      p.hasAxe = true;
      this.world.addToast('Stone axe crafted — chop and fight twice as hard.', '#a5e075');
    } else if (name === 'wall') {
      const wx = p.x + Math.cos(p.face) * 52;
      const wy = p.y + Math.sin(p.face) * 52;
      this.world.walls.push({ x: wx, y: wy, hp: WALL_HEALTH, maxHp: WALL_HEALTH });
      this.world.addToast('Wood wall raised — wolves must chew through it.', '#c98f5f');
    }
    this.score += SCORE_PER_CRAFT;
    this.stats.crafted += 1;
    this.audio.craft();
    this.world.burst(p.x, p.y, '#ffd76a', 12, 140);
  }

  eatBerry() {
    const p = this.player;
    if (this.phase !== PHASE_PLAY) return;
    if (p.inv.berries <= 0) {
      this.setMessage('No berries — pick them from berry bushes.');
      this.audio.fail();
      return;
    }
    p.inv.berries -= 1;
    p.hunger = clamp(p.hunger + BERRY_FOOD, 0, MAX_HUNGER);
    p.health = clamp(p.health + BERRY_HEAL, 0, MAX_HEALTH);
    this.world.addFloat(p.x, p.y - 26, `+${BERRY_FOOD} food`, '#ff9ec4');
    this.audio.eat();
  }

  eatCooked() {
    const p = this.player;
    if (this.phase !== PHASE_PLAY) return;
    if (p.inv.cooked <= 0) {
      this.setMessage('No cooked meat — cook raw meat at a campfire with C.');
      this.audio.fail();
      return;
    }
    p.inv.cooked -= 1;
    p.hunger = clamp(p.hunger + COOKED_FOOD, 0, MAX_HUNGER);
    p.health = clamp(p.health + COOKED_HEAL, 0, MAX_HEALTH);
    this.world.addFloat(p.x, p.y - 26, `+${COOKED_FOOD} food`, '#ffb347');
    this.audio.eat();
  }

  eatRaw() {
    const p = this.player;
    if (this.phase !== PHASE_PLAY) return;
    if (p.inv.meat <= 0) {
      this.setMessage('No raw meat — wolves drop it.');
      this.audio.fail();
      return;
    }
    p.inv.meat -= 1;
    p.hunger = clamp(p.hunger + RAW_FOOD, 0, MAX_HUNGER);
    p.health = clamp(p.health - 3, 0, MAX_HEALTH);
    this.world.addFloat(p.x, p.y - 26, `+${RAW_FOOD} food  -3 hp`, '#d98a7a');
    this.audio.eat();
  }

  drink() {
    const p = this.player;
    if (this.phase !== PHASE_PLAY) return;
    if (p.drinkCd > 0) return;
    const pond = this.world.nearestPond(p.x, p.y, 60);
    if (!pond) {
      this.setMessage('No water here — find a pond (blue) to drink.');
      this.audio.fail();
      return;
    }
    p.drinkCd = DRINK_COOLDOWN;
    p.thirst = clamp(p.thirst + DRINK_THIRST, 0, MAX_THIRST);
    this.world.addFloat(p.x, p.y - 26, `+${DRINK_THIRST} water`, '#7ac4ff');
    this.audio.drink();
  }

  cook() {
    const p = this.player;
    if (this.phase !== PHASE_PLAY) return;
    const fire = this.world.nearestFire(p.x, p.y, 130);
    if (!fire) {
      this.setMessage('Stand by a campfire to cook.');
      this.audio.fail();
      return;
    }
    if (p.inv.meat <= 0) {
      this.setMessage('No raw meat to cook.');
      this.audio.fail();
      return;
    }
    p.inv.meat -= 1;
    p.inv.cooked += 1;
    this.stats.cooked += 1;
    this.world.addFloat(p.x, p.y - 26, '+1 cooked meat', '#ffb347');
    this.world.burst(fire.x, fire.y - 10, '#ffb347', 10, 120);
    this.audio.craft();
  }

  /** One fixed step of play. `input` is the keyboard/mouse state. */
  step(input, dt) {
    this.phaseTime += dt;
    const p = this.player;
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    p.drinkCd = Math.max(0, p.drinkCd - dt);
    this.messageLife = Math.max(0, this.messageLife - dt);
    // Pause toggles from play or from pause itself, so it must be checked
    // before the phase gate below returns early.
    if (input.hit('p') || input.hit('Escape')) {
      if (this.phase === PHASE_PLAY || this.phase === PHASE_PAUSED) this.togglePause();
    }
    if (this.phase === PHASE_TITLE) {
      // Attract mode: the valley lives behind the title.
      this.world.update(dt, this);
      this.camera.x = WORLD_W / 2;
      this.camera.y = WORLD_H / 2;
      return;
    }
    if (this.phase !== PHASE_PLAY) return;

    // Face the mouse; movement is WASD / arrows.
    const cam = this.camera;
    const worldMouseX = input.mouseX + (cam.x - 640);
    const worldMouseY = input.mouseY + (cam.y - 360);
    if (dist(p.x, p.y, worldMouseX, worldMouseY) > 24) {
      p.face = Math.atan2(worldMouseY - p.y, worldMouseX - p.x);
    }
    let mv = input.moveVector();
    if (mv.x === 0 && mv.y === 0) mv = input.injectedMove();
    p.moving = mv.x !== 0 || mv.y !== 0;
    if (p.moving) p.walkCycle += dt * 10;
    const speed = PLAYER_SPEED * (p.swing > 0 ? 0.55 : 1);
    p.x = clamp(p.x + mv.x * speed * dt, 30, WORLD_W - 30);
    p.y = clamp(p.y + mv.y * speed * dt, 30, WORLD_H - 30);
    // Walls and fires are solid.
    for (const wall of this.world.walls) {
      const d = dist(p.x, p.y, wall.x, wall.y);
      if (d < 34) {
        const a = Math.atan2(p.y - wall.y, p.x - wall.x);
        p.x = wall.x + Math.cos(a) * 34;
        p.y = wall.y + Math.sin(a) * 34;
      }
    }
    for (const f of this.world.fires) {
      const d = dist(p.x, p.y, f.x, f.y);
      if (d < 26) {
        const a = Math.atan2(p.y - f.y, p.x - f.x);
        p.x = f.x + Math.cos(a) * 26;
        p.y = f.y + Math.sin(a) * 26;
      }
    }
    // Pond wading: slower in the water.
    if (this.world.nearestPond(p.x, p.y, 0)) {
      p.x -= mv.x * speed * dt * 0.45;
      p.y -= mv.y * speed * dt * 0.45;
    }

    // Swing: click, Space, or hold the mouse.
    if ((input.mousePressed || input.hit(' ') || input.mouseDown) && p.swing <= 0) {
      p.swing = SWING_TIME;
      p.swingAngle = p.face;
      p.swingHit = false;
      this.audio.ensure();
    }
    if (p.swing > 0) {
      p.swing -= dt;
      if (!p.swingHit && p.swing < SWING_TIME * 0.55) {
        p.swingHit = true;
        this.world.swing(p.x, p.y, p.swingAngle, p.hasAxe, this);
      }
    }

    // Needs drain.
    const night = this.world.isNight;
    p.hunger -= (night ? HUNGER_DRAIN_NIGHT : HUNGER_DRAIN) * dt;
    p.thirst -= (night ? THIRST_DRAIN_NIGHT : THIRST_DRAIN) * dt;
    const nearFire = this.world.nearestFire(p.x, p.y, CAMPFIRE_LIGHT * 0.55);
    const deepNight = night && this.world.time > 100;
    if (night) {
      p.warmth -= (deepNight ? WARMTH_DRAIN_DEEP : WARMTH_DRAIN_NIGHT) * dt;
      if (nearFire) p.warmth += WARMTH_RECOVER_FIRE * dt;
      else if (p.torch > 0) p.warmth += WARMTH_RECOVER_TORCH * dt;
    } else {
      p.warmth = clamp(p.warmth + 6 * dt, 0, MAX_WARMTH);
    }
    if (p.torch > 0) p.torch -= dt;
    p.hunger = clamp(p.hunger, 0, MAX_HUNGER);
    p.thirst = clamp(p.thirst, 0, MAX_THIRST);
    p.warmth = clamp(p.warmth, 0, MAX_WARMTH);
    if (p.hunger <= 0) p.health -= STARVE_DAMAGE * dt;
    if (p.thirst <= 0) p.health -= DEHYDRATE_DAMAGE * dt;
    if (p.warmth <= 0) p.health -= COLD_DAMAGE * dt;
    if (p.health <= 0) {
      p.health = 0;
      this.phase = PHASE_OVER;
      this.phaseTime = 0;
      this.best = Math.max(this.best, this.score);
      this.audio.gameOver();
      return;
    }
    if (nearFire) this.audio.crackle(dt);

    // One-off key actions.
    if (input.hit('1')) this.craft('campfire');
    if (input.hit('2')) this.craft('torch');
    if (input.hit('3')) this.craft('axe');
    if (input.hit('4')) this.craft('wall');
    if (input.hit('e')) this.eatBerry();
    if (input.hit('q')) this.eatCooked();
    if (input.hit('r')) this.drink();
    if (input.hit('c')) this.cook();
    if (input.hit('m')) this.audio.toggleMute();

    // Hints that teach the loop, one at a time, early on.
    this.hint += dt;
    this.world.update(dt, this);

    // Camera eases after the player.
    this.camera.x += (p.x - this.camera.x) * Math.min(1, dt * 5);
    this.camera.y += (p.y - this.camera.y) * Math.min(1, dt * 5);
  }

  /** Advance the game by `dt` seconds in fixed 1/60 steps. */
  update(input, dt) {
    let remaining = dt;
    while (remaining > 0) {
      const stepDt = Math.min(STEP, remaining);
      this.step(input, stepDt);
      remaining -= stepDt;
    }
  }

  /** Light sources for the night renderer: campfires, torch, player. */
  lights() {
    const out = [];
    for (const f of this.world.fires) {
      out.push({ x: f.x, y: f.y, r: CAMPFIRE_LIGHT * (0.92 + f.flicker * 0.16) });
    }
    if (this.player.torch > 0) {
      out.push({ x: this.player.x, y: this.player.y, r: TORCH_LIGHT });
    }
    return out;
  }
}
