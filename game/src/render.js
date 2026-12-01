// Every pixel ASHENVALE draws: the valley, its creatures, the night and
// its lights, and the HUD and screens. All art is drawn shapes — no images.
import {
  CAMPFIRE_LIGHT, DAY_LENGTH, MAX_HEALTH, MAX_HUNGER, MAX_THIRST,
  MAX_WARMTH, NIGHT_START, PLAYER_RADIUS, RECIPES, TORCH_LIGHT, VIEW_H,
  VIEW_W, WORLD_H, WORLD_W,
} from './config.js';
import { clamp, lerp } from './random.js';
import { KIND_BUSH, KIND_FLOWER, KIND_ROCK, KIND_TREE, KIND_TUFT } from './world.js';
import { PHASE_OVER, PHASE_PAUSED, PHASE_PLAY, PHASE_TITLE } from './game.js';

const TAU = Math.PI * 2;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ground = this.makeGround();
    this.nightCanvas = document.createElement('canvas');
    this.nightCanvas.width = VIEW_W;
    this.nightCanvas.height = VIEW_H;
    this.nightCtx = this.nightCanvas.getContext('2d');
  }

  /** Pre-render the grass base once: patches, speckles and a soft vignette. */
  makeGround() {
    const off = document.createElement('canvas');
    off.width = WORLD_W;
    off.height = WORLD_H;
    const g = off.getContext('2d');
    g.fillStyle = '#5d8a48';
    g.fillRect(0, 0, WORLD_W, WORLD_H);
    let seed = 1234567;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 5200; i += 1) {
      const x = rnd() * WORLD_W;
      const y = rnd() * WORLD_H;
      const r = 2 + rnd() * 9;
      g.fillStyle = rnd() < 0.5 ? 'rgba(70,110,52,0.35)' : 'rgba(120,165,85,0.30)';
      g.beginPath();
      g.ellipse(x, y, r * 1.6, r, rnd() * Math.PI, 0, TAU);
      g.fill();
    }
    for (let i = 0; i < 2600; i += 1) {
      const x = rnd() * WORLD_W;
      const y = rnd() * WORLD_H;
      g.fillStyle = rnd() < 0.5 ? 'rgba(40,70,30,0.5)' : 'rgba(150,195,110,0.4)';
      g.fillRect(x, y, 2, 2);
    }
    // Soft dark edge so the valley feels bounded.
    const grad = g.createRadialGradient(WORLD_W / 2, WORLD_H / 2, WORLD_H * 0.42, WORLD_W / 2, WORLD_H / 2, WORLD_W * 0.62);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(10,25,8,0.45)');
    g.fillStyle = grad;
    g.fillRect(0, 0, WORLD_W, WORLD_H);
    return off;
  }

  draw(game, input) {
    const ctx = this.ctx;
    const world = game.world;
    const p = game.player;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    const camX = clamp(game.camera.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    const camY = clamp(game.camera.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
    ctx.save();
    ctx.translate(-camX, -camY);

    // Ground (only the visible region) and ponds.
    ctx.drawImage(this.ground, camX, camY, VIEW_W, VIEW_H, camX, camY, VIEW_W, VIEW_H);
    for (const pond of world.ponds) {
      const wob = Math.sin(game.phaseTime * 1.4 + pond.x * 0.01) * 3;
      ctx.fillStyle = '#3f7fb8';
      ctx.beginPath();
      ctx.ellipse(pond.x, pond.y, pond.r, pond.r * 0.72, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(140,200,240,0.5)';
      ctx.beginPath();
      ctx.ellipse(pond.x - pond.r * 0.25, pond.y - pond.r * 0.18, pond.r * 0.55, pond.r * 0.32, -0.3, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(220,240,255,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pond.x, pond.y, pond.r * 0.6 + wob, pond.r * 0.4, 0, 0.4, 2.2);
      ctx.stroke();
    }

    // Resource nodes, sorted so nearer things draw over farther ones.
    const drawables = [];
    for (const n of world.nodes) drawables.push({ y: n.y, kind: 'node', n });
    for (const f of world.fires) drawables.push({ y: f.y, kind: 'fire', f });
    for (const w of world.walls) drawables.push({ y: w.y, kind: 'wall', w });
    for (const w of world.wolves) drawables.push({ y: w.y, kind: 'wolf', w });
    drawables.push({ y: p.y, kind: 'player' });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) {
      if (d.kind === 'node') this.drawNode(d.n, game.phaseTime);
      else if (d.kind === 'fire') this.drawFire(d.f, game.phaseTime);
      else if (d.kind === 'wall') this.drawWall(d.w);
      else if (d.kind === 'wolf') this.drawWolf(d.w);
      else this.drawPlayer(game, input);
    }

    // Particles and floating text.
    for (const pt of world.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px system-ui, sans-serif';
    for (const fl of world.floats) {
      ctx.globalAlpha = clamp(fl.life / fl.max, 0, 1);
      ctx.fillStyle = fl.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 3;
      ctx.strokeText(fl.text, fl.x, fl.y);
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;

    // Night: a dark veil with holes cut for every light. The veil lives on
    // its own canvas — cutting holes in the main canvas would erase the
    // world underneath, not just the dark.
    const daylight = world.daylight;
    if (daylight < 0.55) {
      const darkness = clamp((0.55 - daylight) / 1.1, 0, 0.7);
      const ng = this.nightCtx;
      ng.clearRect(0, 0, VIEW_W, VIEW_H);
      ng.globalCompositeOperation = 'source-over';
      ng.fillStyle = `rgba(6,10,34,${darkness.toFixed(3)})`;
      ng.fillRect(0, 0, VIEW_W, VIEW_H);
      ng.globalCompositeOperation = 'destination-out';
      const lights = game.lights();
      lights.push({ x: p.x, y: p.y, r: 120 });
      for (const l of lights) {
        const grad = ng.createRadialGradient(l.x - camX, l.y - camY, 8, l.x - camX, l.y - camY, l.r);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(0.55, 'rgba(0,0,0,0.85)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ng.fillStyle = grad;
        ng.beginPath();
        ng.arc(l.x - camX, l.y - camY, l.r, 0, TAU);
        ng.fill();
      }
      ng.globalCompositeOperation = 'source-over';
      // Inside the translated context: the veil canvas is screen-sized, so
      // draw it at the camera's world offset to land on screen (0, 0).
      ctx.drawImage(this.nightCanvas, camX, camY);
      // Warm glow pools around the fires.
      ctx.globalCompositeOperation = 'lighter';
      for (const l of lights) {
        const grad = ctx.createRadialGradient(l.x, l.y, 6, l.x, l.y, l.r * 0.7);
        grad.addColorStop(0, 'rgba(255,170,60,0.16)');
        grad.addColorStop(1, 'rgba(255,170,60,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(l.x, l.y, l.r * 0.7, 0, TAU);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // Day tint: warm at noon, orange at dusk.
    if (!world.isNight) {
      const warmth = 1 - Math.abs(world.time - NIGHT_START / 2) / (NIGHT_START / 2);
      ctx.fillStyle = `rgba(255,180,90,${(0.06 * warmth).toFixed(3)})`;
      ctx.fillRect(camX, camY, VIEW_W, VIEW_H);
    }
    ctx.restore();

    this.drawHud(game);
    if (game.phase === PHASE_TITLE) this.drawTitle(game);
    if (game.phase === PHASE_PAUSED) this.drawPaused();
    if (game.phase === PHASE_OVER) this.drawGameOver(game);
    if (game.player.hurtFlash > 0) {
      ctx.fillStyle = `rgba(255,40,30,${(game.player.hurtFlash * 0.5).toFixed(3)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  drawNode(n, t) {
    const ctx = this.ctx;
    const sway = Math.sin(t * 1.2 + n.sway) * 0.03 * (n.sway < 0.5 ? 1 : 0);
    if (n.kind === KIND_TREE) {
      const h = 34 + (n.seed % 10);
      ctx.fillStyle = '#6b4a2b';
      ctx.fillRect(n.x - 4, n.y - 6, 8, 22);
      ctx.save();
      ctx.translate(n.x, n.y - 8);
      ctx.rotate(sway);
      ctx.fillStyle = '#2f6b2f';
      ctx.beginPath();
      ctx.moveTo(0, -h - 18);
      ctx.lineTo(-20, -h + 12);
      ctx.lineTo(20, -h + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3d8540';
      ctx.beginPath();
      ctx.moveTo(0, -h - 6);
      ctx.lineTo(-16, -h + 22);
      ctx.lineTo(16, -h + 22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      if (n.hits > 0) {
        ctx.fillStyle = 'rgba(255,220,120,0.9)';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('…', n.x, n.y - h - 24);
      }
    } else if (n.kind === KIND_ROCK) {
      ctx.fillStyle = '#8d8d99';
      ctx.beginPath();
      ctx.moveTo(n.x - 18, n.y + 8);
      ctx.lineTo(n.x - 12, n.y - 12);
      ctx.lineTo(n.x + 4, n.y - 18);
      ctx.lineTo(n.x + 18, n.y - 4);
      ctx.lineTo(n.x + 14, n.y + 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a9a9b5';
      ctx.beginPath();
      ctx.moveTo(n.x - 12, n.y - 12);
      ctx.lineTo(n.x + 4, n.y - 18);
      ctx.lineTo(n.x + 10, n.y - 6);
      ctx.lineTo(n.x - 4, n.y - 2);
      ctx.closePath();
      ctx.fill();
    } else if (n.kind === KIND_BUSH) {
      ctx.fillStyle = '#2c6b34';
      ctx.beginPath();
      ctx.arc(n.x - 8, n.y, 11, 0, TAU);
      ctx.arc(n.x + 8, n.y - 2, 11, 0, TAU);
      ctx.arc(n.x, n.y - 9, 12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#e26d9c';
      const berries = [[-8, -4], [6, -8], [0, 2], [10, 2], [-2, -10]];
      for (const [bx, by] of berries) {
        ctx.beginPath();
        ctx.arc(n.x + bx, n.y + by, 3, 0, TAU);
        ctx.fill();
      }
    } else if (n.kind === KIND_TUFT) {
      ctx.strokeStyle = '#c9d66b';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(n.x + i * 4, n.y + 6);
        ctx.quadraticCurveTo(n.x + i * 5, n.y - 8, n.x + i * 7, n.y - 12);
        ctx.stroke();
      }
    } else if (n.kind === KIND_FLOWER) {
      const cols = ['#ff8ab0', '#ffd76a', '#c9a7ff', '#ffffff'];
      const c = cols[Math.floor(n.seed * 4) % 4];
      ctx.strokeStyle = '#3d8540';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(n.x, n.y + 4);
      ctx.lineTo(n.x, n.y - 6);
      ctx.stroke();
      ctx.fillStyle = c;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * TAU;
        ctx.beginPath();
        ctx.arc(n.x + Math.cos(a) * 4, n.y - 8 + Math.sin(a) * 4, 3, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#ffcf3f';
      ctx.beginPath();
      ctx.arc(n.x, n.y - 8, 2.5, 0, TAU);
      ctx.fill();
    }
  }

  drawFire(f, t) {
    const ctx = this.ctx;
    ctx.fillStyle = '#7a7a85';
    ctx.beginPath();
    ctx.ellipse(f.x, f.y + 6, 20, 8, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#5d5d68';
    ctx.beginPath();
    ctx.ellipse(f.x - 8, f.y + 2, 9, 5, 0.4, 0, TAU);
    ctx.ellipse(f.x + 9, f.y + 3, 8, 5, -0.4, 0, TAU);
    ctx.fill();
    // Logs.
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(f.x - 12, f.y + 2);
    ctx.lineTo(f.x + 12, f.y - 2);
    ctx.moveTo(f.x - 12, f.y - 2);
    ctx.lineTo(f.x + 12, f.y + 2);
    ctx.stroke();
    // Flame, flickering.
    const fl = 1 + (f.flicker - 0.5) * 0.5 + Math.sin(t * 9 + f.x) * 0.12;
    ctx.fillStyle = '#ff7a2a';
    ctx.beginPath();
    ctx.moveTo(f.x, f.y - 30 * fl);
    ctx.quadraticCurveTo(f.x + 12, f.y - 8, f.x + 6, f.y + 2);
    ctx.quadraticCurveTo(f.x, f.y - 4, f.x - 6, f.y + 2);
    ctx.quadraticCurveTo(f.x - 12, f.y - 8, f.x, f.y - 30 * fl);
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.moveTo(f.x, f.y - 18 * fl);
    ctx.quadraticCurveTo(f.x + 7, f.y - 4, f.x + 3, f.y + 2);
    ctx.quadraticCurveTo(f.x, f.y - 2, f.x - 3, f.y + 2);
    ctx.quadraticCurveTo(f.x - 7, f.y - 4, f.x, f.y - 18 * fl);
    ctx.fill();
  }

  drawWall(w) {
    const ctx = this.ctx;
    const hpFrac = w.hp / w.maxHp;
    ctx.fillStyle = '#8a5f36';
    ctx.fillRect(w.x - 22, w.y - 16, 44, 26);
    ctx.fillStyle = '#a97a48';
    ctx.fillRect(w.x - 22, w.y - 16, 44, 7);
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 2;
    ctx.strokeRect(w.x - 22, w.y - 16, 44, 26);
    ctx.beginPath();
    ctx.moveTo(w.x, w.y - 16);
    ctx.lineTo(w.x, w.y + 10);
    ctx.stroke();
    if (hpFrac < 1) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(w.x - 22, w.y - 24, 44, 5);
      ctx.fillStyle = '#ff5a4e';
      ctx.fillRect(w.x - 22, w.y - 24, 44 * hpFrac, 5);
    }
  }

  drawWolf(w) {
    const ctx = this.ctx;
    const dir = w.wander;
    const bob = Math.sin(w.id * 7 + performance.now() * 0.006) * 1.5;
    ctx.save();
    ctx.translate(w.x, w.y + bob);
    if (w.flash > 0) ctx.filter = 'brightness(2.2)';
    // Body, with a faint rim so the silhouette reads at night.
    ctx.fillStyle = '#6d7280';
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 11, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,210,230,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Head toward the wander direction.
    const hx = Math.cos(dir) * 20;
    const hy = Math.sin(dir) * 10;
    ctx.fillStyle = '#7d8290';
    ctx.beginPath();
    ctx.arc(hx, hy - 4, 10, 0, TAU);
    ctx.fill();
    // Ears and snout.
    ctx.fillStyle = '#5a5f6d';
    ctx.beginPath();
    ctx.moveTo(hx - 6, hy - 11);
    ctx.lineTo(hx - 2, hy - 19);
    ctx.lineTo(hx + 2, hy - 11);
    ctx.moveTo(hx + 4, hy - 11);
    ctx.lineTo(hx + 8, hy - 19);
    ctx.lineTo(hx + 10, hy - 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4a4f5c';
    ctx.beginPath();
    ctx.ellipse(hx + Math.cos(dir) * 8, hy - 4 + Math.sin(dir) * 4, 6, 4, dir, 0, TAU);
    ctx.fill();
    // Eyes glow red at night, with a halo so the wolf reads in the dark.
    ctx.fillStyle = 'rgba(255,59,48,0.4)';
    ctx.beginPath();
    ctx.arc(hx + 1, hy - 6.5, 12, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(hx - 2, hy - 7, 3, 0, TAU);
    ctx.arc(hx + 4, hy - 6, 3, 0, TAU);
    ctx.fill();
    // Tail.
    ctx.strokeStyle = '#5a5f6d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-18, -2);
    ctx.quadraticCurveTo(-28, -8, -30, -2 + Math.sin(performance.now() * 0.004 + w.id) * 3);
    ctx.stroke();
    ctx.restore();
    // Health bar when hurt.
    if (w.hp < w.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(w.x - 18, w.y - 30, 36, 5);
      ctx.fillStyle = '#ff5a4e';
      ctx.fillRect(w.x - 18, w.y - 30, 36 * (w.hp / w.maxHp), 5);
    }
  }

  drawPlayer(game, input) {
    const ctx = this.ctx;
    const p = game.player;
    const bob = p.moving ? Math.sin(p.walkCycle) * 2 : 0;
    const swing = p.swing > 0 ? (1 - p.swing / 0.34) : -1;
    ctx.save();
    ctx.translate(p.x, p.y + bob * 0.4);
    if (p.hurtFlash > 0) ctx.filter = 'brightness(1.8) saturate(0.4)';
    // A soft halo so the survivor always reads, even in the dark.
    ctx.fillStyle = 'rgba(255,225,160,0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, TAU);
    ctx.fill();
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 14, 5, 0, 0, TAU);
    ctx.fill();
    // Legs.
    const legSwing = p.moving ? Math.sin(p.walkCycle) * 5 : 0;
    ctx.strokeStyle = '#3a2e22';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5, 2);
    ctx.lineTo(-5 + legSwing, 12);
    ctx.moveTo(5, 2);
    ctx.lineTo(5 - legSwing, 12);
    ctx.stroke();
    // Body: a green tunic.
    ctx.fillStyle = '#4a7c43';
    ctx.beginPath();
    ctx.ellipse(0, -2, 13, 14, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(-13, 6, 26, 4);
    // Head and hair.
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(0, -20, 10, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#5a3a1e';
    ctx.beginPath();
    ctx.arc(0, -22, 10, Math.PI, TAU);
    ctx.fill();
    ctx.fillRect(-10, -24, 20, 4);
    // Eyes toward facing.
    const fx = Math.cos(p.face) * 3;
    const fy = Math.sin(p.face) * 2;
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(-3.5 + fx, -20 + fy, 1.6, 0, TAU);
    ctx.arc(3.5 + fx, -20 + fy, 1.6, 0, TAU);
    ctx.fill();
    // Arm + tool, swinging.
    const armAngle = swing >= 0 ? p.swingAngle + Math.sin(swing * Math.PI) * -1.2 : p.face;
    const ax = Math.cos(armAngle) * 18;
    const ay = Math.sin(armAngle) * 12 - 4;
    ctx.strokeStyle = '#f2c89b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    if (p.hasAxe) {
      ctx.strokeStyle = '#6b4a2b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + Math.cos(armAngle) * 12, ay + Math.sin(armAngle) * 8);
      ctx.stroke();
      ctx.fillStyle = '#b8b8c0';
      ctx.beginPath();
      ctx.arc(ax + Math.cos(armAngle) * 14, ay + Math.sin(armAngle) * 9, 6, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = '#8a6a42';
      ctx.beginPath();
      ctx.arc(ax, ay, 4, 0, TAU);
      ctx.fill();
    }
    // Torch glow in hand.
    if (p.torch > 0) {
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(-ax * 0.5, ay * 0.5 - 4, 4 + Math.sin(performance.now() * 0.02) * 1.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    // Swing arc swoosh.
    if (swing >= 0 && swing < 0.8) {
      ctx.save();
      ctx.translate(p.x, p.y - 4);
      ctx.rotate(p.swingAngle);
      ctx.globalAlpha = 0.55 * (1 - swing);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 52, -0.9 + swing * 1.4, 0.5 + swing * 1.4);
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  bar(x, y, w, h, frac, color, label, icon) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 5);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4, 3);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${icon} ${label}`, x + 8, y + h / 2 + 4);
  }

  drawHud(game) {
    const ctx = this.ctx;
    const p = game.player;
    const world = game.world;
    if (game.phase !== PHASE_PLAY && game.phase !== PHASE_PAUSED) return;
    // Top-left: vitals.
    ctx.save();
    this.bar(16, 14, 210, 22, p.health / MAX_HEALTH, p.health < 30 ? '#ff5a4e' : '#e5484d', `${Math.ceil(p.health)}`, '♥');
    this.bar(16, 42, 210, 22, p.hunger / MAX_HUNGER, '#f5a623', `${Math.ceil(p.hunger)}`, '🍖');
    this.bar(16, 70, 210, 22, p.thirst / MAX_THIRST, '#4da3ff', `${Math.ceil(p.thirst)}`, '💧');
    this.bar(16, 98, 210, 22, p.warmth / MAX_WARMTH, '#ff8c42', `${Math.ceil(p.warmth)}`, '🔥');
    ctx.restore();
    // Top-centre: day and clock.
    const dayFrac = world.time / DAY_LENGTH;
    const cx = VIEW_W / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(cx - 130, 12, 260, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Day ${world.day} — ${world.timeOfDayLabel}`, cx, 32);
    // Clock arc: sun/moon dial.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 105, 47);
    ctx.lineTo(cx + 105, 47);
    ctx.stroke();
    ctx.fillStyle = world.isNight ? '#c9d4ff' : '#ffd76a';
    ctx.beginPath();
    ctx.arc(cx - 105 + dayFrac * 210, 47, 7, 0, TAU);
    ctx.fill();
    // Sun at the left end, moon at the right end, drawn as shapes.
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(cx - 118, 47, 5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#c9d4ff';
    ctx.beginPath();
    ctx.arc(cx + 118, 47, 5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.arc(cx + 120, 47, 4, 0, TAU);
    ctx.fill();
    // Top-right: score and wolves.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(VIEW_W - 226, 12, 210, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Score ${game.score}`, VIEW_W - 30, 32);
    ctx.fillStyle = '#fff';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`🐺 ${world.wolves.length} wolves   Day ${world.day}`, VIEW_W - 30, 50);
    // Bottom: inventory + crafting.
    const inv = p.inv;
    const items = [
      { icon: '🪵', n: inv.wood, label: 'Wood' },
      { icon: '🪨', n: inv.stone, label: 'Stone' },
      { icon: '🫐', n: inv.berries, label: 'Berries' },
      { icon: '🌾', n: inv.fiber, label: 'Fiber' },
      { icon: '🥩', n: inv.meat, label: 'Raw meat' },
      { icon: '🍗', n: inv.cooked, label: 'Cooked' },
    ];
    const bw = 96;
    const totalW = items.length * bw + 10;
    const bx = (VIEW_W - totalW) / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(bx, VIEW_H - 58, totalW, 46, 10);
    ctx.fill();
    ctx.textAlign = 'center';
    items.forEach((it, i) => {
      const x = bx + 10 + i * bw + bw / 2;
      ctx.font = '17px system-ui, sans-serif';
      ctx.fillText(`${it.icon} ${it.n}`, x, VIEW_H - 38);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillText(it.label, x, VIEW_H - 22);
      ctx.fillStyle = '#fff';
    });
    // Crafting hints, right above the inventory.
    const crafts = ['campfire', 'torch', 'axe', 'wall'];
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const parts = crafts.map((name) => {
      const r = RECIPES[name];
      const ok = game.canAfford(r);
      const cost = Object.entries(r).filter(([k, v]) => v > 0 && k !== 'label' && k !== 'key')
        .map(([k, v]) => `${v} ${k}`).join(' + ');
      return { text: `[${r.key}] ${r.label} (${cost})`, ok };
    });
    const hintText = parts.map((pt) => pt.text).join('    ');
    const hintW = ctx.measureText(hintText).width + 24;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - hintW / 2, VIEW_H - 88, hintW, 24, 8);
    ctx.fill();
    let hx = VIEW_W / 2 - hintW / 2 + 12;
    ctx.textAlign = 'left';
    parts.forEach((pt, i) => {
      ctx.fillStyle = pt.ok ? '#a5e075' : 'rgba(255,255,255,0.75)';
      ctx.fillText(pt.text, hx, VIEW_H - 72);
      hx += ctx.measureText(pt.text).width + 24;
    });
    // Context hint: what the nearest thing offers.
    let ctxHint = '';
    const node = world.nearestNode(p.x, p.y, 90, null);
    if (node) {
      ctxHint = node.kind === 'tree' ? 'Click / Space: chop the tree'
        : node.kind === 'rock' ? 'Click / Space: mine the rock'
        : node.kind === 'bush' ? 'Click / Space: pick the berries'
        : 'Click / Space: gather fiber';
    } else if (world.nearestPond(p.x, p.y, 60)) {
      ctxHint = '[R] Drink from the pond';
    } else if (world.nearestFire(p.x, p.y, 130) && p.inv.meat > 0) {
      ctxHint = '[C] Cook raw meat at the campfire';
    } else if (world.isNight && world.wolves.length > 0) {
      ctxHint = 'Wolves! Click / Space to fight — stay near the fire';
    }
    if (ctxHint) {
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 3;
      ctx.strokeText(ctxHint, VIEW_W / 2, VIEW_H - 122);
      ctx.fillText(ctxHint, VIEW_W / 2, VIEW_H - 122);
    }
    // Controls reminder, above the crafting bar.
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('WASD move · Click/Space gather & fight · E eat berry · Q cooked · R drink · C cook · P pause · M mute', 16, VIEW_H - 98);
    if (game.messageLife > 0) {
      ctx.globalAlpha = clamp(game.messageLife, 0, 1);
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd76a';
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 4;
      ctx.strokeText(game.message, VIEW_W / 2, 120);
      ctx.fillText(game.message, VIEW_W / 2, 120);
      ctx.globalAlpha = 1;
    }
    // Toasts, top centre under the clock.
    ctx.textAlign = 'center';
    world.toasts.forEach((t, i) => {
      ctx.globalAlpha = clamp(t.life / 1, 0, 1);
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillStyle = t.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 4;
      const y = 150 + i * 24;
      ctx.strokeText(t.text, VIEW_W / 2, y);
      ctx.fillText(t.text, VIEW_W / 2, y);
    });
    ctx.globalAlpha = 1;
    // Torch timer.
    if (p.torch > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.roundRect(VIEW_W - 226, 64, 210, 20, 8);
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`🔥 Torch ${Math.ceil(p.torch)}s`, VIEW_W - 30, 78);
    }
  }

  panel(x, y, w, h) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(8,14,10,0.82)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,106,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  drawTitle(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(6,12,8,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const cx = VIEW_W / 2;
    this.panel(cx - 330, 110, 660, 480);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 58px Georgia, serif';
    ctx.fillText('ASHENVALE', cx, 185);
    ctx.fillStyle = '#fff';
    ctx.font = 'italic 20px Georgia, serif';
    ctx.fillText('Survive the long night.', cx, 220);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const lines = [
      'You wake in a wild valley with nothing but your hands.',
      'Chop wood, mine stone, pick berries, drink from the ponds.',
      'Build a campfire before dark — the cold bites, and wolves hunt at night.',
      'Craft an axe, raise walls, cook your meat. How many days can you last?',
    ];
    lines.forEach((line, i) => ctx.fillText(line, cx, 262 + i * 26));
    ctx.fillStyle = '#a5e075';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('▶  Click or press Enter to begin', cx, 420);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('WASD / Arrows — move      Mouse / Space — gather & fight', cx, 462);
    ctx.fillText('1 Campfire   2 Torch   3 Axe   4 Wall      E eat · Q cooked · R drink · C cook', cx, 486);
    ctx.fillText('P pause · M mute', cx, 510);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('An original game — art, sound and music drawn and synthesised for this bounty.', cx, 556);
  }

  drawPaused() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(6,12,8,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const cx = VIEW_W / 2;
    this.panel(cx - 200, 250, 400, 180);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText('Paused', cx, 315);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText('The valley waits. Press P or Esc to carry on.', cx, 355);
    ctx.fillText('M — mute · R — drink at a pond', cx, 385);
  }

  drawGameOver(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(10,4,4,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const cx = VIEW_W / 2;
    this.panel(cx - 300, 130, 600, 440);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8a7a';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText('The valley claims you', cx, 200);
    ctx.fillStyle = '#fff';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(`You survived ${game.stats.days} day${game.stats.days === 1 ? '' : 's'} in Ashenvale.`, cx, 250);
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(`Score: ${game.score}`, cx, 300);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const rows = [
      `🌲 Gathered ${game.stats.gathered} times`,
      `🐺 Wolves slain: ${game.stats.kills}`,
      `🔨 Crafted ${game.stats.crafted} things · Cooked ${game.stats.cooked} meals`,
    ];
    rows.forEach((row, i) => ctx.fillText(row, cx, 340 + i * 26));
    ctx.fillStyle = '#a5e075';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('Press R or click to try again', cx, 452);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('Tip: a campfire before nightfall, walls behind it, and an axe in hand.', cx, 500);
  }
}
