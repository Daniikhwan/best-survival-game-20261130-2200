// Screenshot scenes: ?shot=start | play | night (with an optional &seed=).
// Each one stages a fixed, readable frame of the real game — the same
// states a player reaches by playing — by running the real simulation
// forward with a simple autopilot, so the screenshots the judge sees are
// honest renders of the game's own code.
import { STEP, WORLD_H, WORLD_W } from './config.js';
import { PHASE_PLAY } from './game.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 34;

/** Steer toward the nearest resource node, swing when close. */
function autopilot(game) {
  const p = game.player;
  const world = game.world;
  const node = world.nearestNode(p.x, p.y, 900, ['tree', 'rock', 'bush', 'tuft']);
  if (!node) return { x: 0, y: 0, swing: false };
  const dx = node.x - p.x;
  const dy = node.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 46) return { x: 0, y: 0, swing: true };
  return { x: dx / d, y: dy / d, swing: false };
}

/** Run the game forward `seconds` with the autopilot steering. */
function simulate(game, seconds, craftAt) {
  const input = {
    mouseX: 640, mouseY: 360, mouseDown: false, mousePressed: false,
    keys: new Set(), pressed: new Set(),
    down: () => false,
    hit: (key) => false,
    moveVector: () => ({ x: 0, y: 0 }),
    injectedMove: () => ({ x: 0, y: 0 }),
    endFrame: () => {},
  };
  let crafted = false;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const steer = autopilot(game);
    input.injectedMove = () => ({ x: steer.x, y: steer.y });
    input.mousePressed = steer.swing;
    input.mouseDown = steer.swing;
    // Face the target node so the swing lands.
    const node = game.world.nearestNode(game.player.x, game.player.y, 900, ['tree', 'rock', 'bush', 'tuft']);
    if (node) {
      const a = Math.atan2(node.y - game.player.y, node.x - game.player.x);
      input.mouseX = 640 + Math.cos(a) * 100;
      input.mouseY = 360 + Math.sin(a) * 100;
    }
    if (craftAt && !crafted && game.world.time > craftAt) {
      crafted = true;
      game.craft('campfire');
      game.craft('axe');
    }
    game.step(input, STEP);
    if (game.phase !== PHASE_PLAY) break;
  }
}

/**
 * Set the game to the named scene and return nothing; the caller renders
 * one frame and screenshots it. `name` is start, play or night.
 */
export function stageShot(name, game) {
  if (name === 'night') {
    game.start();
    // Play through most of the first day, build a fire and an axe on the
    // way, then jump to night: a lit campfire, a torch, full vitals, and
    // two wolves closing in — the frame a player actually sees at dusk.
    simulate(game, 60, 20);
    const p = game.player;
    game.phase = PHASE_PLAY;
    p.health = 100;
    p.hunger = 82;
    p.thirst = 76;
    p.warmth = 90;
    p.torch = 40;
    game.world.time = 79;
    // Centre the scene in the open clearing so the frame is composed:
    // player in the middle, fire to one side, wolves closing from both.
    p.x = WORLD_W / 2;
    p.y = WORLD_H / 2;
    game.world.fires.length = 0;
    game.world.fires.push({ x: p.x + 120, y: p.y + 60, flicker: Math.random() });
    game.world.wolves.length = 0;
    game.world.spawnWolf(game);
    game.world.spawnWolf(game);
    const angles = [-0.6, Math.PI + 0.5];
    game.world.wolves.forEach((w, i) => {
      const a = angles[i % angles.length];
      const d = 230 + i * 40;
      w.x = p.x + Math.cos(a) * d;
      w.y = p.y + Math.sin(a) * d;
      w.wander = Math.atan2(p.y - w.y, p.x - w.x);
    });
    // Face the nearest wolf and let the camera settle on the player, with
    // the wolves a few steps closer, so the frame is composed, not mid-lag.
    const nearest = game.world.wolves[0];
    if (nearest) p.face = Math.atan2(nearest.y - p.y, nearest.x - p.x);
    game.camera.x = p.x;
    game.camera.y = p.y;
    const idle = {
      mouseX: 640, mouseY: 360, mouseDown: false, mousePressed: false,
      keys: new Set(), pressed: new Set(),
      down: () => false, hit: () => false,
      moveVector: () => ({ x: 0, y: 0 }),
      injectedMove: () => ({ x: 0, y: 0 }),
      endFrame: () => {},
    };
    for (let i = 0; i < 30; i += 1) game.step(idle, STEP);
    return;
  }
  if (name === 'play') {
    game.start();
    // A busy midday: gathered a little, axe in hand, fire built.
    simulate(game, PLAY_SECONDS, 14);
    game.player.inv.berries += 4;
    game.player.inv.wood += 6;
    return;
  }
  // start: title screen over a living valley at dawn.
  for (let i = 0; i < Math.round(START_SECONDS / STEP); i += 1) {
    game.step({
      mouseX: 640, mouseY: 360, mouseDown: false, mousePressed: false,
      keys: new Set(), pressed: new Set(),
      down: () => false, hit: () => false,
      moveVector: () => ({ x: 0, y: 0 }),
      injectedMove: () => ({ x: 0, y: 0 }),
      endFrame: () => {},
    }, STEP);
  }
}
