// Embervale boot: canvas, input, sound, world, renderer and the fixed-step
// loop. ?shot=<cover|day|night|craft>&seed=<n> stages a screenshot scene and
// freezes the day clock so the capture is stable.
import { CONFIG } from './config.js';
import { Input } from './input.js';
import { Sound } from './sound.js';
import { World, PHASES } from './world.js';
import { Renderer } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = CONFIG.viewW;
canvas.height = CONFIG.viewH;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '7') || 7;
const shotName = params.get('shot') || '';

const world = new World(seed);
const input = new Input(canvas);
const sound = new Sound();
const renderer = new Renderer(canvas);

if (shotName) {
  applyShot(world, shotName);
  world.camera.x = world.player.x;
  world.camera.y = world.player.y;
} else {
  world.phase = PHASES.TITLE;
}

// Title screen: click or Enter starts; R restarts after game over.
function startGame() {
  if (world.phase === PHASES.TITLE || world.phase === PHASES.OVER) {
    const fresh = new World(seed);
    copyWorld(world, fresh);
    world.phase = PHASES.PLAY;
    sound.ensure();
    world.say('Day 1 — gather wood and stone before dark!');
  }
}

// Keep the staged world object (renderer + shots hold it) while resetting play.
function copyWorld(dst, src) {
  for (const k of Object.keys(src)) {
    if (k === 'rng') continue;
    dst[k] = src[k];
  }
  dst.rng = src.rng;
}

canvas.addEventListener('mousedown', () => {
  sound.ensure();
  if (world.phase === PHASES.TITLE || world.phase === PHASES.OVER) startGame();
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && (world.phase === PHASES.TITLE || world.phase === PHASES.OVER)) startGame();
  if (e.code === 'KeyR' && world.phase === PHASES.OVER) startGame();
});

// Fixed-step loop with an accumulator: the game runs the same at any refresh.
let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  while (acc >= STEP) {
    acc -= STEP;
    if (world.phase === PHASES.PLAY && !world.shotFrozen) {
      world.update(STEP, input, sound);
    } else if (world.phase === PHASES.PLAY && world.shotFrozen) {
      // Staged screenshot: animate flames and particles, hold the clock.
      world.time += STEP;
      world.spawnParticles(STEP);
      for (const pt of world.particles) { pt.t += STEP; pt.x += pt.vx * STEP; pt.y += pt.vy * STEP; }
      world.particles = world.particles.filter((pt) => pt.t < pt.life);
    } else {
      world.time += STEP;
      if (world.phase === PHASES.TITLE) world.spawnParticles(STEP);
    }
    if (world.phase === PHASES.PAUSED && input.hit('KeyP', 'Escape')) world.phase = PHASES.PLAY;
    if (input.hit('Enter') && world.phase === PHASES.TITLE) startGame();
    if (input.hit('KeyR') && world.phase === PHASES.OVER) startGame();
    sound.musicTick(STEP, world.isDark);
    input.endFrame();
  }
  renderer.render(world, input, world.time);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
