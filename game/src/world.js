// The valley: terrain, resource nodes, campfires, walls, wolves, and the
// particles and floating text the game throws off. Generation is seeded,
// so the same seed builds the same valley every time.
import {
  COUNT_BUSHES, COUNT_FLOWERS, COUNT_PONDS, COUNT_ROCKS, COUNT_TREES,
  COUNT_TUFTS, CAMPFIRE_LIGHT, DAY_LENGTH, NIGHT_START, SCORE_PER_GATHER, SWING_ARC,
  SWING_DAMAGE_AXE, SWING_DAMAGE_HAND, SWING_REACH, TREE_HITS, ROCK_HITS,
  BUSH_HITS, TUFT_HITS, WOOD_PER_TREE, STONE_PER_ROCK, BERRIES_PER_BUSH,
  FIBER_PER_TUFT, WALL_HEALTH, WOLF_ATTACK_COOLDOWN, WOLF_ATTACK_RANGE,
  WOLF_DAMAGE, WOLF_HEALTH, WOLF_MAX_ALIVE, WOLF_RADIUS, WOLF_SPEED_DAY,
  WOLF_SPEED_NIGHT, WOLF_SPAWN_INTERVAL, WOLF_SPAWN_NIGHT_EXTRA,
  WORLD_H, WORLD_W,
} from './config.js';
import { angleTo, clamp, dist, intRange, mulberry32, pick, range } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_TUFT = 'tuft';
export const KIND_FLOWER = 'flower';

export class World {
  constructor(seed) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.time = 6; // seconds into the current day (starts at dawn)
    this.day = 1;
    this.nodes = [];
    this.ponds = [];
    this.fires = [];
    this.walls = [];
    this.wolves = [];
    this.particles = [];
    this.floats = [];
    this.toasts = [];
    this.spawnTimer = WOLF_SPAWN_INTERVAL;
    this.wolfId = 0;
    this.generate();
  }

  generate() {
    const rng = this.rng;
    // Ponds first: nodes keep clear of the water.
    for (let i = 0; i < COUNT_PONDS; i += 1) {
      this.ponds.push({
        x: range(rng, 300, WORLD_W - 300),
        y: range(rng, 300, WORLD_H - 300),
        r: range(rng, 90, 140),
      });
    }
    const inPond = (x, y, pad) => this.ponds.some((p) => dist(x, y, p.x, p.y) < p.r + pad);
    const place = (kind, count, radius) => {
      let made = 0;
      let guard = 0;
      while (made < count && guard < count * 40) {
        guard += 1;
        const x = range(rng, 60, WORLD_W - 60);
        const y = range(rng, 60, WORLD_H - 60);
        if (inPond(x, y, 30)) continue;
        if (dist(x, y, WORLD_W / 2, WORLD_H / 2) < 120) continue; // clear spawn clearing
        this.nodes.push({ kind, x, y, r: radius, hits: 0, sway: rng() * Math.PI * 2, seed: rng() });
        made += 1;
      }
    };
    place(KIND_TREE, COUNT_TREES, 22);
    place(KIND_ROCK, COUNT_ROCKS, 20);
    place(KIND_BUSH, COUNT_BUSHES, 16);
    place(KIND_TUFT, COUNT_TUFTS, 12);
    place(KIND_FLOWER, COUNT_FLOWERS, 6);
    // A few starter nodes near the spawn clearing so the first minute teaches.
    const near = [
      { kind: KIND_TREE, x: WORLD_W / 2 + 130, y: WORLD_H / 2 - 60 },
      { kind: KIND_TREE, x: WORLD_W / 2 - 150, y: WORLD_H / 2 + 90 },
      { kind: KIND_BUSH, x: WORLD_W / 2 + 90, y: WORLD_H / 2 + 130 },
      { kind: KIND_ROCK, x: WORLD_W / 2 - 90, y: WORLD_H / 2 - 140 },
      { kind: KIND_TUFT, x: WORLD_W / 2 + 170, y: WORLD_H / 2 + 40 },
    ];
    for (const n of near) this.nodes.push({ ...n, r: 20, hits: 0, sway: rng() * Math.PI * 2, seed: rng() });
  }

  get isNight() {
    return this.time >= NIGHT_START;
  }

  /** 0 at dawn, 1 at midday, 0 at dusk; negative through the night. */
  get daylight() {
    if (!this.isNight) return Math.sin((this.time / NIGHT_START) * Math.PI);
    const t = (this.time - NIGHT_START) / (DAY_LENGTH - NIGHT_START);
    return -(0.55 + 0.45 * Math.sin(t * Math.PI));
  }

  get timeOfDayLabel() {
    if (this.time < 12) return 'Dawn';
    if (this.time < 45) return 'Day';
    if (this.time < NIGHT_START) return 'Dusk';
    if (this.time < 100) return 'Night';
    return 'Deep night';
  }

  nearestNode(x, y, maxDist, kinds) {
    let best = null;
    let bestD = maxDist;
    for (const n of this.nodes) {
      if (kinds && !kinds.includes(n.kind)) continue;
      const d = dist(x, y, n.x, n.y) - n.r;
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  nearestPond(x, y, maxDist) {
    for (const p of this.ponds) {
      if (dist(x, y, p.x, p.y) < p.r + maxDist) return p;
    }
    return null;
  }

  nearestFire(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const f of this.fires) {
      const d = dist(x, y, f.x, f.y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  addToast(text, color) {
    this.toasts.push({ text, color: color || '#ffffff', life: 3.2, max: 3.2 });
    if (this.toasts.length > 4) this.toasts.shift();
  }

  addFloat(x, y, text, color) {
    this.floats.push({ x, y, text, color: color || '#ffffff', life: 1.1, max: 1.1 });
  }

  burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40,
        life: 0.5 + Math.random() * 0.4, max: 0.9, size: 2 + Math.random() * 3, color,
      });
    }
  }

  /** A swing at (x, y) in direction `angle`: hits the nearest node or wolf in the arc. */
  swing(x, y, angle, hasAxe, game) {
    let hitSomething = false;
    // Wolves first — they are the urgent target.
    let bestWolf = null;
    let bestWolfD = SWING_REACH + WOLF_RADIUS;
    for (const w of this.wolves) {
      const d = dist(x, y, w.x, w.y);
      if (d > bestWolfD) continue;
      const a = angleTo(x, y, w.x, w.y);
      let diff = Math.abs(a - angle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < SWING_ARC / 2 + 0.3) {
        bestWolfD = d;
        bestWolf = w;
      }
    }
    if (bestWolf) {
      const dmg = hasAxe ? SWING_DAMAGE_AXE : SWING_DAMAGE_HAND;
      bestWolf.hp -= dmg;
      bestWolf.flash = 0.15;
      bestWolf.kx = Math.cos(angle) * 260;
      bestWolf.ky = Math.sin(angle) * 260;
      this.burst(bestWolf.x, bestWolf.y, '#ff5a4e', 10, 180);
      this.addFloat(bestWolf.x, bestWolf.y - 20, `-${dmg}`, '#ff8a7a');
      game.audio.wolfHit();
      hitSomething = true;
      if (bestWolf.hp <= 0) this.killWolf(bestWolf, game);
      return hitSomething;
    }
    // Then resource nodes.
    const node = this.nearestNode(x, y, SWING_REACH, [KIND_TREE, KIND_ROCK, KIND_BUSH, KIND_TUFT]);
    if (!node) return false;
    const a = angleTo(x, y, node.x, node.y);
    let diff = Math.abs(a - angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > SWING_ARC / 2 + 0.5) return false;
    const gatherSpeed = hasAxe ? 2 : 1;
    node.hits += gatherSpeed;
    node.sway = 0.5;
    const need = node.kind === KIND_TREE ? TREE_HITS : node.kind === KIND_ROCK ? ROCK_HITS : node.kind === KIND_BUSH ? BUSH_HITS : TUFT_HITS;
    const colors = { tree: '#7ec850', rock: '#b8b8c0', bush: '#e26d9c', tuft: '#c9d66b' };
    this.burst(node.x, node.y, colors[node.kind] || '#ffffff', 8, 140);
    game.audio.chop();
    if (node.hits >= need) {
      this.harvest(node, game);
      hitSomething = true;
    } else {
      hitSomething = true;
    }
    return hitSomething;
  }

  harvest(node, game) {
    const inv = game.player.inv;
    if (node.kind === KIND_TREE) {
      inv.wood += WOOD_PER_TREE;
      this.addFloat(node.x, node.y - 24, `+${WOOD_PER_TREE} wood`, '#a5e075');
      this.burst(node.x, node.y, '#7ec850', 16, 200);
    } else if (node.kind === KIND_ROCK) {
      inv.stone += STONE_PER_ROCK;
      this.addFloat(node.x, node.y - 24, `+${STONE_PER_ROCK} stone`, '#d5d5dd');
      this.burst(node.x, node.y, '#b8b8c0', 16, 200);
    } else if (node.kind === KIND_BUSH) {
      inv.berries += BERRIES_PER_BUSH;
      this.addFloat(node.x, node.y - 24, `+${BERRIES_PER_BUSH} berries`, '#ff9ec4');
      this.burst(node.x, node.y, '#e26d9c', 12, 160);
    } else if (node.kind === KIND_TUFT) {
      inv.fiber += FIBER_PER_TUFT;
      this.addFloat(node.x, node.y - 24, `+${FIBER_PER_TUFT} fiber`, '#e8f29a');
      this.burst(node.x, node.y, '#c9d66b', 12, 160);
    }
    game.score += SCORE_PER_GATHER;
    game.stats.gathered += 1;
    game.audio.pickup();
    const index = this.nodes.indexOf(node);
    if (index !== -1) this.nodes.splice(index, 1);
    // The valley regrows: a fresh node of the same kind sprouts elsewhere.
    this.regrow(node.kind);
  }

  regrow(kind) {
    const rng = this.rng;
    for (let tries = 0; tries < 30; tries += 1) {
      const x = range(rng, 60, WORLD_W - 60);
      const y = range(rng, 60, WORLD_H - 60);
      if (this.ponds.some((p) => dist(x, y, p.x, p.y) < p.r + 30)) continue;
      const radius = kind === KIND_TREE ? 22 : kind === KIND_ROCK ? 20 : kind === KIND_BUSH ? 16 : 12;
      this.nodes.push({ kind, x, y, r: radius, hits: 0, sway: rng() * Math.PI * 2, seed: rng() });
      return;
    }
  }

  killWolf(wolf, game) {
    const index = this.wolves.indexOf(wolf);
    if (index !== -1) this.wolves.splice(index, 1);
    game.player.inv.meat += 1;
    game.score += 25;
    game.stats.kills += 1;
    this.burst(wolf.x, wolf.y, '#8a8f9e', 22, 240);
    this.addFloat(wolf.x, wolf.y - 24, '+1 meat  +25', '#ffb347');
    this.addToast('Wolf down — +1 raw meat', '#ffb347');
    game.audio.wolfDie();
  }

  spawnWolf(game) {
    if (this.wolves.length >= WOLF_MAX_ALIVE) return;
    const p = game.player;
    const angle = Math.random() * Math.PI * 2;
    const r = 560 + Math.random() * 160;
    const x = clamp(p.x + Math.cos(angle) * r, 40, WORLD_W - 40);
    const y = clamp(p.y + Math.sin(angle) * r, 40, WORLD_H - 40);
    this.wolves.push({
      id: this.wolfId += 1, x, y, hp: WOLF_HEALTH, maxHp: WOLF_HEALTH,
      kx: 0, ky: 0, attackCd: 0, flash: 0, wander: Math.random() * Math.PI * 2,
    });
    game.audio.howl();
  }

  update(dt, game) {
    const prevTime = this.time;
    this.time += dt;
    if (this.time >= DAY_LENGTH) {
      this.time -= DAY_LENGTH;
      this.day += 1;
      game.score += 100;
      game.stats.days = this.day;
      this.addToast(`Day ${this.day} — you survived the night!  +100`, '#ffd76a');
      game.audio.dawn();
      game.audio.startPad('day');
    }
    // Dusk warning and the pad change, once per crossing.
    if (prevTime < NIGHT_START && this.time >= NIGHT_START) {
      this.addToast('Night falls — wolves are coming. Stay by the fire.', '#ff9a7a');
      game.audio.dusk();
      game.audio.startPad('night');
    }
    // Wolf spawning: a slow trickle by day, a pack by night. Day one is a
    // grace period — no wolves while the player is still learning.
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = this.isNight ? WOLF_SPAWN_NIGHT_EXTRA : WOLF_SPAWN_INTERVAL;
      if (this.isNight || (this.day >= 2 && Math.random() < 0.15)) this.spawnWolf(game);
    }
    // Wolves hunt.
    const p = game.player;
    for (const w of this.wolves) {
      w.flash = Math.max(0, w.flash - dt);
      w.attackCd = Math.max(0, w.attackCd - dt);
      const d = dist(w.x, w.y, p.x, p.y);
      let speed = this.isNight ? WOLF_SPEED_NIGHT : WOLF_SPEED_DAY;
      // Wolves shy from firelight: a campfire is a real safe zone.
      if (this.nearestFire(w.x, w.y, CAMPFIRE_LIGHT * 0.8)) speed *= 0.6;
      // A wall between wolf and player blocks the wolf: it chews the wall.
      let blocked = false;
      for (const wall of this.walls) {
        if (wall.hp <= 0) continue;
        if (dist(w.x, w.y, wall.x, wall.y) < 46 && d > 60) {
          blocked = true;
          wall.hp -= dt * 14;
          this.burst(wall.x, wall.y, '#c98f5f', 1, 60);
          if (wall.hp <= 0) {
            this.addToast('A wall was torn down!', '#ff9a7a');
            this.burst(wall.x, wall.y, '#c98f5f', 18, 200);
          }
          break;
        }
      }
      if (!blocked && d > WOLF_ATTACK_RANGE) {
        const a = angleTo(w.x, w.y, p.x, p.y);
        w.x += Math.cos(a) * speed * dt;
        w.y += Math.sin(a) * speed * dt;
        w.wander = a;
      } else if (!blocked && w.attackCd <= 0 && game.phase === 'play') {
        w.attackCd = WOLF_ATTACK_COOLDOWN;
        game.hurtPlayer(WOLF_DAMAGE, w.x, w.y);
      }
      // Knockback decay.
      w.x += w.kx * dt;
      w.y += w.ky * dt;
      w.kx *= Math.max(0, 1 - dt * 6);
      w.ky *= Math.max(0, 1 - dt * 6);
      w.x = clamp(w.x, 20, WORLD_W - 20);
      w.y = clamp(w.y, 20, WORLD_H - 20);
    }
    this.walls = this.walls.filter((wall) => wall.hp > 0);
    // Campfire flicker.
    for (const f of this.fires) f.flicker = Math.random();
    // Particles and floating text.
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
    for (const fl of this.floats) {
      fl.life -= dt;
      fl.y -= 34 * dt;
    }
    this.floats = this.floats.filter((fl) => fl.life > 0);
    for (const t of this.toasts) t.life -= dt;
    this.toasts = this.toasts.filter((t) => t.life > 0);
  }
}
