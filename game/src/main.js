// ASHENVALE — boot and main loop. ?shot=start|play|night stages a
// screenshot scene instead of starting the title screen; ?seed= picks the
// valley. Otherwise the game opens on the title screen.
import { Game, PHASE_OVER, PHASE_PLAY, PHASE_TITLE } from './game.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { stageShot } from './shots.js';
import { VIEW_H, VIEW_W } from './config.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const input = new Input(canvas);
const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') || '7', 10);
const seed = Number.isFinite(seedParam) ? seedParam : 7;
const game = new Game(seed);
const renderer = new Renderer(canvas);
const shot = params.get('shot');
window.__game = game;

if (shot) {
  // Screenshot mode: stage the scene, render one frame, signal readiness.
  try {
    stageShot(shot, game);
    renderer.draw(game, input);
    window.__shotReady = true;
  } catch (err) {
    console.error('shot staging failed', err);
    window.__shotReady = true;
    window.__shotError = String(err && err.message ? err.message : err);
  }
} else {
  let last = performance.now();
  let acc = 0;
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (input.anyKey) game.audio.ensure();
    // Title: any key or click starts. Game over: R or click restarts.
    if (game.phase === PHASE_TITLE && (input.mousePressed || input.hit('Enter') || input.hit(' '))) {
      game.start();
      input.clearPressed();
    } else if (game.phase === PHASE_OVER && (input.mousePressed || input.hit('r') || input.hit('R') || input.hit('Enter'))) {
      game.start();
      input.clearPressed();
    }
    acc += dt;
    const STEP = 1 / 60;
    let guard = 0;
    let firstStep = true;
    while (acc >= STEP && guard < 8) {
      game.step(input, STEP);
      // One tap must fire once per frame, not once per simulation step.
      if (firstStep) {
        input.clearPressed();
        firstStep = false;
      }
      acc -= STEP;
      guard += 1;
    }
    if (guard >= 8) acc = 0;
    renderer.draw(game, input);
    input.endFrame();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
